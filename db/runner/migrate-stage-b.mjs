#!/usr/bin/env node
// Stage B manifest runner per Doc 4.4 / PLAN-W0-KMS-S3-001, phase-aware under
// the approved fresh-install sequence (DEC-01 Option 1):
//   stage-a-007 -> stage-b-baseline -> stage-a-008 -> stage-b-008
// - validates manifest.json contiguous entries, identities and exact SHA-256
// - fails closed on P1 missing baseline SQL (never fabricates/rewrites digests)
// - verifies all file digests before execution
// - invokes psql directly (direct 5432, svc_migrator_login) with files owning
//   their explicit BEGIN; SET LOCAL ROLE app_owner; ... COMMIT; transaction
// - re-evaluates audit-table visibility on every read (no stale startup cache)
// - validates committed audit prefix and live fingerprint transitions; treats
//   a competing runner's committed target as safe clean exit.
// - phase selection is mandatory; implicit sequencing is not permitted.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const dir = path.join(root, "db/migrations/stage-b-app");
const manifestPath = path.join(dir, "manifest.json");
const ALLOWED_LEGACY = new Set(["V1_0", "V1_1", "V1_2", "V1_3", "V1_4_EQUIVALENT"]);
const phases = {
  "stage-b-baseline": {
    label: "Stage B 001-007 baseline",
    endSeq: 7
  },
  "stage-b-008": {
    label: "Stage B 008-009 KMS contract",
    endSeq: 9
  }
};

function fail(msg, code = 1) {
  console.error(`ERROR: ${msg}`);
  process.exit(code);
}
function sha256(p) {
  return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

const argv = process.argv.slice(2);
let phase = null;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--phase") {
    if (phase !== null) fail("Duplicate --phase argument", 2);
    phase = argv[++i];
    if (!phase) fail("--phase requires a value: stage-b-baseline | stage-b-008", 2);
  } else {
    fail(`Unknown argument: ${argv[i]}`, 2);
  }
}

function loadManifest() {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (e) {
    fail(`Invalid manifest.json: ${e.message}`);
  }
  if (!Array.isArray(manifest.entries) || manifest.entries.length === 0) fail("manifest.json has no entries");
  manifest.entries.forEach((entry, idx) => {
    if (entry.seq !== idx + 1) fail(`manifest contiguous sequence violation at index ${idx}`);
    if (!entry.file || !entry.migration_id || !entry.migration_version || !entry.post_fingerprint) {
      fail(`manifest entry ${entry.seq} missing required identity/fingerprint fields`);
    }
    if (idx === 0) {
      if (entry.predecessor !== "EMPTY_BOOTSTRAPPED" || entry.pre_fingerprint !== null) {
        fail("manifest entry 1 lineage must be predecessor=EMPTY_BOOTSTRAPPED and pre_fingerprint=null");
      }
    } else {
      const prev = manifest.entries[idx - 1];
      if (
        typeof entry.predecessor !== "object" ||
        entry.predecessor?.migration_id !== prev.migration_id ||
        entry.predecessor?.migration_version !== prev.migration_version ||
        entry.pre_fingerprint !== prev.post_fingerprint
      ) {
        fail(`manifest entry ${entry.seq} predecessor/fingerprint lineage mismatch`);
      }
    }
    const filePath = path.join(dir, entry.file);
    if (entry.sha256 !== null && !/^[0-9a-f]{64}$/.test(entry.sha256)) {
      fail(`manifest entry ${entry.seq} has invalid sha256`);
    }
    if (!fs.existsSync(filePath) || entry.sha256 === null) {
      console.error(
        `BLOCKED: prerequisite P1 unresolved — ${entry.file} is missing (sha256=${entry.sha256}); ` +
        `materialize approved frozen baseline SQL verbatim before Stage B execution.`
      );
      process.exit(2);
    }
  });
  return manifest;
}

if (phase === null) {
  fail(
    "Explicit --phase is required: stage-b-baseline | stage-b-008 " +
      "(approved order: Stage A 007 -> Stage B 001-007 -> Stage A 008 -> Stage B 008)",
    2
  );
}
const phaseConfig = phases[phase];
if (!phaseConfig) fail(`Unknown --phase: ${phase} (expected stage-b-baseline | stage-b-008)`, 2);

const manifest = loadManifest();

const url = process.env.MIGRATOR_DB_URL;
if (!url) fail("MIGRATOR_DB_URL is required (svc_migrator_login, direct 5432)", 2);

// Pre-execution SHA-256 verification for every entry (never auto-update digests).
for (const entry of manifest.entries) {
  const actual = sha256(path.join(dir, entry.file));
  if (actual !== entry.sha256) {
    fail(`SHA-256 digest mismatch for ${entry.file}: manifest=${entry.sha256} actual=${actual}`);
  }
}

function psql(sql, { tuples = true } = {}) {
  const args = [url, "-v", "ON_ERROR_STOP=1", "-X"];
  if (tuples) args.push("-At");
  args.push("-c", sql);
  const res = spawnSync("psql", args, { encoding: "utf8", env: process.env });
  if (res.error) fail(`Unable to invoke psql: ${res.error.message}`);
  if (res.status !== 0) fail(`SQL query failed: ${res.stderr.trim() || res.stdout.trim()}`);
  return res.stdout.trim();
}

function readCommitted() {
  // Re-evaluate audit-table visibility on every call: on a fresh bootstrap the
  // table is created by Stage B 001 after runner startup.
  const hasTable = psql(
    "SELECT pg_catalog.to_regclass('internal_migrations.migration_audit_logs') IS NOT NULL;"
  ) === "t";
  if (!hasTable) return [];
  const raw = psql(
    "SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.executed_at, t.id), '[]'::json) FROM (" +
    "SELECT id, migration_id, migration_version, executed_at, metadata_jsonb, starting_schema_variant " +
    "FROM internal_migrations.migration_audit_logs) t;"
  );
  return JSON.parse(raw || "[]");
}

function catalogState() {
  const raw = psql(
    "SELECT json_build_object(" +
      "'auditTable', pg_catalog.to_regclass('internal_migrations.migration_audit_logs') IS NOT NULL, " +
      "'registryTable', pg_catalog.to_regclass('auth.kms_evidence_verification_keys') IS NOT NULL, " +
      "'extensions', (SELECT count(*) FROM pg_catalog.pg_extension WHERE extname IN ('pgsodium','pgaudit')) = 2, " +
      "'oldVerifier', pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,text,text)') IS NOT NULL " +
        "AND pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,text,text)') IS NOT NULL, " +
      "'newVerifier', pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)') IS NOT NULL " +
        "AND pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)') IS NOT NULL, " +
      "'provisioningFunctions', pg_catalog.to_regprocedure('auth.register_kms_evidence_verification_key(text,bytea)') IS NOT NULL " +
        "AND pg_catalog.to_regprocedure('auth.retire_kms_evidence_verification_key(text)') IS NOT NULL " +
        "AND pg_catalog.to_regprocedure('auth.revoke_kms_evidence_verification_key(text,text)') IS NOT NULL, " +
      "'provisioningGrant', EXISTS (SELECT 1 FROM pg_catalog.pg_proc p WHERE p.oid = " +
        "pg_catalog.to_regprocedure('auth.register_kms_evidence_verification_key(text,bytea)') " +
        "AND pg_catalog.has_function_privilege('kms_registry_provisioner', p.oid, 'EXECUTE')), " +
      "'stageB007', pg_catalog.to_regprocedure('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,text,text)') IS NOT NULL, " +
      "'stageB008', pg_catalog.to_regprocedure('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)') IS NOT NULL, " +
      "'stageB009', pg_catalog.to_regprocedure('internal_maintenance.get_kms_pending_operation(uuid)') IS NOT NULL " +
        "AND pg_catalog.to_regclass('internal_maintenance.kms_pending_operations') IS NOT NULL, " +
      "'appTables', (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace " +
        "WHERE n.nspname IN ('public','app_writes','internal_maintenance') AND c.relkind IN ('r','p'))" +
      ")::text;"
  );
  try {
    return JSON.parse(raw);
  } catch {
    fail(`Unable to parse Stage B catalog state: ${raw}`);
  }
}

function legacyCatalogFingerprint() {
  const raw = psql(
    "WITH s AS (SELECT " +
      "pg_catalog.to_regclass('public.payment_allocation_batches') IS NOT NULL AS has_pab, " +
      "pg_catalog.to_regclass('auth.tenant_closure_peppers') IS NOT NULL AS has_peppers, " +
      "pg_catalog.to_regclass('auth.tenant_closure_disposition_events') IS NOT NULL AS has_events, " +
      "pg_catalog.to_regclass('auth.financial_idempotency_legal_holds') IS NOT NULL AS has_holds, " +
      "pg_catalog.to_regclass('auth.kms_evidence_signing_keys') IS NOT NULL AS has_hmac, " +
      "EXISTS (SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid = " +
        "COALESCE(pg_catalog.to_regclass('auth.tenant_closure_peppers')::oid, 0::oid) " +
        "AND attname = 'disposition_state' AND NOT attisdropped) AS has_disp, " +
      "EXISTS (SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid = " +
        "COALESCE(pg_catalog.to_regclass('auth.tenant_closure_peppers')::oid, 0::oid) " +
        "AND attname = 'kms_destruction_evidence' AND NOT attisdropped) AS has_evid" +
    ") SELECT CASE " +
      "WHEN NOT has_pab AND NOT has_peppers AND NOT has_events AND NOT has_holds AND NOT has_hmac THEN 'FRESH_DB_CHG_003' " +
      "WHEN has_pab AND has_peppers AND NOT has_disp AND NOT has_events AND NOT has_holds AND NOT has_hmac THEN 'V1_0' " +
      "WHEN has_pab AND has_peppers AND has_disp AND NOT has_evid AND NOT has_events AND NOT has_holds AND NOT has_hmac THEN 'V1_1' " +
      "WHEN has_pab AND has_peppers AND has_disp AND has_evid AND has_events AND NOT has_holds AND NOT has_hmac THEN 'V1_2' " +
      "WHEN has_pab AND has_peppers AND has_disp AND has_evid AND has_events AND has_holds AND has_hmac THEN 'V1_3' " +
      "WHEN has_pab AND has_peppers AND has_disp AND has_evid AND has_events AND has_holds AND NOT has_hmac THEN 'V1_4_EQUIVALENT' " +
      "ELSE 'UNKNOWN' END FROM s;"
  );
  return raw || null;
}

function liveFingerprint(committed, state) {
  if (!state.auditTable) {
    // Fresh bootstrap is recognized only after Stage A 007 has committed
    // (old 6-arg verifiers present; Stage A 008 new verifiers absent) with no
    // application tables yet. Stage A 008 must NOT be required here.
    if (
      !state.extensions ||
      !state.registryTable ||
      !state.oldVerifier ||
      state.newVerifier ||
      state.stageB007 ||
      state.stageB008 ||
      state.stageB009 ||
      state.appTables !== 0
    ) {
      return null;
    }
    return "EMPTY_BOOTSTRAPPED";
  }
  if (committed.length === 0) return null;

  const isKmsMaintenanceDone =
    committed.some((r) => r.migration_id === "DB-CHG-007-KMS" && r.migration_version === "1.1.0") &&
    state.stageB009 &&
    state.stageB008 &&
    !state.stageB007 &&
    state.newVerifier &&
    !state.oldVerifier;
  if (isKmsMaintenanceDone) return "FP_DB_CHG_007_KMS_V1_1_0";

  const isKmsDone =
    committed.some((r) => r.migration_id === "DB-CHG-007-KMS" && r.migration_version === "1.0.0") &&
    state.stageB008 &&
    !state.stageB009 &&
    !state.stageB007 &&
    state.newVerifier &&
    !state.oldVerifier;
  if (isKmsDone) return "FP_DB_CHG_007_KMS_V1_0_0";

  const is007 =
    committed.some((r) => r.migration_id === "DB-CHG-007" && r.migration_version === "1.4.8") &&
    state.stageB007 &&
    !state.stageB008 &&
    !state.stageB009;
  if (is007) return "FP_DB_CHG_007_V1_4_8";

  const first = committed[0];
  if (first.migration_id === "LEGACY_BASELINE_ADOPTION") {
    if (committed.length === 1) {
      const adopted = first?.metadata_jsonb?.approved_baseline_id;
      const detected = legacyCatalogFingerprint();
      if (typeof adopted === "string" && ALLOWED_LEGACY.has(adopted) && detected === adopted) {
        return detected;
      }
      return null;
    }
  }

  if (state.stageB007 || state.stageB008 || state.stageB009) return null;
  const latest = committed[committed.length - 1];
  const metaFp = latest?.metadata_jsonb?.post_fingerprint;
  if (typeof metaFp === "string" && metaFp.startsWith("FP_")) return metaFp;
  return null;
}

function stageA008Applied(state) {
  return (
    state.newVerifier &&
    state.provisioningFunctions &&
    state.provisioningGrant &&
    !state.oldVerifier
  );
}

function committedIndex(committed, entry) {
  return committed.findIndex((r) => r.migration_id === entry.migration_id && r.migration_version === entry.migration_version);
}

function executeEntry(entry) {
  const actual = sha256(path.join(dir, entry.file));
  if (actual !== entry.sha256) fail(`SHA-256 digest mismatch before execution: ${entry.file}`);
  console.log(`Executing ${phaseConfig.label} ${entry.seq}: ${entry.file} (${entry.migration_id}/${entry.migration_version})`);
  const res = spawnSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-X", "-f", path.join(dir, entry.file)], {
    stdio: "inherit",
    env: process.env
  });
  if (res.error) fail(`Unable to invoke psql: ${res.error.message}`);
  if (res.status !== 0) {
    const refreshed = readCommitted();
    if (committedIndex(refreshed, entry) >= 0) {
      return { competing: true };
    }
    fail(`Stage B migration failed: ${entry.file} (exit ${res.status})`, res.status ?? 1);
  }
  return { competing: false };
}

function runEntries(entriesToRun, currentFp, committed) {
  let fp = currentFp;
  let history = committed;
  for (const entry of entriesToRun) {
    const refreshState = () => {
      const freshCommitted = readCommitted();
      const freshState = catalogState();
      const freshFp = liveFingerprint(freshCommitted, freshState);
      return { freshCommitted, freshState, freshFp };
    };

    const preExpected = entry.seq === 1 ? "EMPTY_BOOTSTRAPPED" : entry.pre_fingerprint;
    const legacyAdoption = history[0]?.migration_id === "LEGACY_BASELINE_ADOPTION";
    const legacyPreState =
      legacyAdoption &&
      entry.seq === 7 &&
      history.length === 1 &&
      ALLOWED_LEGACY.has(fp) &&
      history[0]?.metadata_jsonb?.approved_baseline_id === fp;
    if (!legacyPreState && fp !== preExpected) {
      // Competing runner may have committed this target after lock release.
      const fresh = refreshState();
      if (committedIndex(fresh.freshCommitted, entry) >= 0) {
        if (fresh.freshFp !== entry.post_fingerprint) {
          fail(
            `Fail-closed: competing runner committed ${entry.file} but live fingerprint ${fresh.freshFp} ` +
              `does not match expected ${entry.post_fingerprint}`
          );
        }
        history = fresh.freshCommitted;
        fp = fresh.freshFp;
        console.log(`Competing runner already committed ${entry.migration_id}/${entry.migration_version}; advancing.`);
        continue;
      }
      fail(`Fail-closed: pre-migration fingerprint mismatch for ${entry.file}: expected ${preExpected}, live ${fp}${fresh.freshFp !== fp ? ` (now ${fresh.freshFp})` : ""}`);
    }

    const { competing } = executeEntry(entry);
    if (competing) {
      const fresh = refreshState();
      if (committedIndex(fresh.freshCommitted, entry) < 0) {
        fail(`Fail-closed: competitor reported for ${entry.file} but no committed audit row is visible`);
      }
      if (fresh.freshFp !== entry.post_fingerprint) {
        fail(
          `Fail-closed: competing runner committed ${entry.file} but live fingerprint ${fresh.freshFp} ` +
            `does not match expected ${entry.post_fingerprint}`
        );
      }
      history = fresh.freshCommitted;
      fp = fresh.freshFp;
      console.log(`Competing runner committed ${entry.migration_id}/${entry.migration_version}; advancing.`);
      continue;
    }

    history = readCommitted();
    if (committedIndex(history, entry) < 0) {
      fail(`Fail-closed: migration ${entry.file} exited 0 but no committed audit row was found`);
    }
    const stateAfter = catalogState();
    fp = liveFingerprint(history, stateAfter);
    if (fp !== entry.post_fingerprint) {
      fail(`Fail-closed: post-migration fingerprint mismatch for ${entry.file}: expected ${entry.post_fingerprint}, live ${fp}`);
    }
  }
  return { fp, history };
}

let committed = readCommitted();
let state = catalogState();
let fp = liveFingerprint(committed, state);
if (fp === null) fail("Fail-closed: unable to recognize live catalog/bootstrap fingerprint");

// Validate contiguous prefix (or legacy adoption followed by 007/008).
let startIdx = 0;
let expectedIdx = 0;
let legacyOnly = false;
if (committed.length > 0) {
  const first = committed[0];
  const legacyAdoption = first.migration_id === "LEGACY_BASELINE_ADOPTION";
  if (legacyAdoption) {
    startIdx = manifest.entries.findIndex((e) => e.file.startsWith("007_"));
    expectedIdx = startIdx;
    if (startIdx < 0) fail("Manifest missing 007 entry for legacy adoption handoff");
  }
  for (let i = 0; i < committed.length; i++) {
    const rec = committed[i];
    if (rec.migration_id === "LEGACY_BASELINE_ADOPTION" && i === 0) continue;
    const entry = manifest.entries[expectedIdx];
    if (!entry || entry.migration_id !== rec.migration_id || entry.migration_version !== rec.migration_version) {
      fail(`Fail-closed: non-contiguous/out-of-order audit history at ${rec.migration_id}/${rec.migration_version}`);
    }
    expectedIdx++;
  }
  if (legacyAdoption && expectedIdx === startIdx) {
    if (committed.length !== 1) fail("Fail-closed: invalid legacy adoption audit history");
    const adopted = committed[0]?.metadata_jsonb?.approved_baseline_id;
    if (!ALLOWED_LEGACY.has(adopted) || fp !== adopted) {
      fail(`Fail-closed: live legacy catalog fingerprint ${fp} does not match adopted baseline ${adopted}`);
    }
    legacyOnly = true;
  } else {
    const last = manifest.entries[expectedIdx - 1];
    if (last && last.post_fingerprint !== fp) {
      fail(`Fail-closed: live catalog fingerprint ${fp} does not match last committed ${last.post_fingerprint}`);
    }
  }
}

if (phase === "stage-b-baseline") {
  if (expectedIdx > 7) {
    if (
      fp !== "FP_DB_CHG_007_KMS_V1_0_0" &&
      fp !== "FP_DB_CHG_007_KMS_V1_1_0"
    ) {
      fail(`Fail-closed: baseline phase already superseded but live fingerprint is ${fp}`);
    }
    console.log("Stage B baseline phase already complete (through 008/009); skipping.");
    process.exit(0);
  }
  if (expectedIdx === 7) {
    if (fp !== "FP_DB_CHG_007_V1_4_8") {
      fail(`Fail-closed: baseline phase is committed but live fingerprint is ${fp}`);
    }
    console.log("Stage B baseline phase (001-007) already committed; idempotent skip.");
    process.exit(0);
  }
  // Stage B 001-007 require Stage A 007 committed and Stage A 008 NOT yet applied.
  if (!state.oldVerifier || state.newVerifier || !state.registryTable) {
    fail(
      "Fail-closed: stage-b-baseline requires Stage A 007 committed and Stage A 008 not yet applied " +
        "(approved order: stage-a-007 -> stage-b-baseline -> stage-a-008 -> stage-b-008)"
    );
  }
  if (state.stageB007 || state.stageB008 || state.stageB009) {
    fail("Fail-closed: inconsistent Stage B transition functions before baseline completion");
  }
  const entriesToRun = manifest.entries.slice(expectedIdx, 7);
  const result = runEntries(entriesToRun, fp, committed);
  if (result.fp !== "FP_DB_CHG_007_V1_4_8") {
    fail(`Fail-closed: baseline phase ended with unexpected fingerprint ${result.fp}`);
  }
  const after = catalogState();
  if (!after.stageB007 || after.stageB008 || after.stageB009 || after.newVerifier || !after.oldVerifier) {
    fail("Fail-closed: baseline phase ended with inconsistent Stage A/B catalog state");
  }
  console.log("Stage B phase stage-b-baseline (001-007) completed cleanly.");
  process.exit(0);
}

if (phase === "stage-b-008") {
  if (expectedIdx < 7) {
    fail(
      "Fail-closed: Stage B baseline 001-007 must commit before stage-b-008 " +
        "(approved order: stage-a-007 -> stage-b-baseline -> stage-a-008 -> stage-b-008)"
    );
  }
  if (!stageA008Applied(state)) {
    fail(
      "Fail-closed: Stage A 008 must commit before stage-b-008 " +
        "(approved order: stage-a-007 -> stage-b-baseline -> stage-a-008 -> stage-b-008)"
    );
  }
  if (expectedIdx === 9) {
    if (fp !== "FP_DB_CHG_007_KMS_V1_1_0") {
      fail(`Fail-closed: Stage B 009 is committed but live fingerprint is ${fp}`);
    }
    console.log("Stage B phase stage-b-008 already committed through 009; idempotent skip.");
    process.exit(0);
  }
  if (expectedIdx === 8) {
    if (fp !== "FP_DB_CHG_007_KMS_V1_0_0") {
      fail(`Fail-closed: Stage B 008 is committed but live fingerprint is ${fp}`);
    }
    if (!state.stageB008 || state.stageB009) {
      fail("Fail-closed: stage-b-008 resume requires committed Stage B 008 and absent Stage B 009");
    }
    const entry9 = manifest.entries[8];
    if (!entry9 || entry9.migration_id !== "DB-CHG-007-KMS" || entry9.migration_version !== "1.1.0") {
      fail("Fail-closed: manifest entry 9 is not DB-CHG-007-KMS/1.1.0");
    }
    const resumed = runEntries([entry9], fp, committed);
    if (resumed.fp !== "FP_DB_CHG_007_KMS_V1_1_0") {
      fail(`Fail-closed: stage-b-008 resume ended with unexpected fingerprint ${resumed.fp}`);
    }
    const afterResume = catalogState();
    if (!afterResume.stageB008 || !afterResume.stageB009 || afterResume.stageB007 || !stageA008Applied(afterResume)) {
      fail("Fail-closed: stage-b-008 resume ended with inconsistent Stage A/B catalog state");
    }
    console.log("Stage B phase stage-b-008 (009 maintenance state) completed cleanly.");
    process.exit(0);
  }
  if (expectedIdx !== 7) {
    fail(`Fail-closed: unexpected committed manifest index ${expectedIdx} for stage-b-008`);
  }
  if (!state.stageB007 || state.stageB008 || state.stageB009) {
    fail("Fail-closed: stage-b-008 requires committed Stage B 007 transition functions and no Stage B 008/009");
  }
  if (fp !== "FP_DB_CHG_007_V1_4_8") {
    fail(`Fail-closed: stage-b-008 requires fingerprint FP_DB_CHG_007_V1_4_8, live ${fp}`);
  }
  const entry8 = manifest.entries[7];
  if (!entry8 || entry8.migration_id !== "DB-CHG-007-KMS" || entry8.migration_version !== "1.0.0") {
    fail("Fail-closed: manifest entry 8 is not DB-CHG-007-KMS/1.0.0");
  }
  const entry9 = manifest.entries[8];
  if (!entry9 || entry9.migration_id !== "DB-CHG-007-KMS" || entry9.migration_version !== "1.1.0") {
    fail("Fail-closed: manifest entry 9 is not DB-CHG-007-KMS/1.1.0");
  }
  const result = runEntries([entry8, entry9], fp, committed);
  if (result.fp !== "FP_DB_CHG_007_KMS_V1_1_0") {
    fail(`Fail-closed: stage-b-008 ended with unexpected fingerprint ${result.fp}`);
  }
  const after = catalogState();
  if (!after.stageB008 || !after.stageB009 || after.stageB007 || !stageA008Applied(after)) {
    fail("Fail-closed: stage-b-008 ended with inconsistent Stage A/B catalog state");
  }
  console.log("Stage B phase stage-b-008 (008-009 KMS contract) completed cleanly.");
  process.exit(0);
}

fail(`Unhandled Stage B phase: ${phase}`, 2);
