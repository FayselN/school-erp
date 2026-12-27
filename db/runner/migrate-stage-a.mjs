#!/usr/bin/env node
// Stage A migration runner: phase-aware, fail-closed execution under the
// approved fresh-install sequence (DEC-01 Option 1):
//   stage-a-007 -> stage-b-baseline (Stage B 001-007) -> stage-a-008 -> stage-b-008
// Connects directly to PostgreSQL 18 (5432) as svc_sec_anchor_login via
// SEC_ANCHOR_DB_URL; never wraps files in an outer transaction and never passes
// --single-transaction (each file owns BEGIN; SET LOCAL ROLE ...; COMMIT;).
// Phase selection is mandatory; implicit sequencing is not permitted.
// `--only 007|008` is accepted as a legacy alias for the corresponding phase,
// but still enforces all phase prerequisites and fail-closed ordering checks.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const dir = path.join(root, "db/migrations/stage-a-security");
const phases = {
  "stage-a-007": {
    file: "007_db_chg_007_stage_a.sql",
    version: "DB-CHG-007/1.4.8",
    label: "Stage A 007"
  },
  "stage-a-008": {
    file: "008_db_chg_007_stage_a_kms_provisioning.sql",
    version: "DB-CHG-007-KMS/1.0.0",
    label: "Stage A 008"
  }
};

function fail(msg, code = 1) {
  console.error(`ERROR: ${msg}`);
  process.exit(code);
}
function sha256(p) {
  return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

const args = process.argv.slice(2);
let phase = null;
let only = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--phase") {
    if (phase !== null) fail("Duplicate --phase argument", 2);
    phase = args[++i];
    if (!phase) fail("--phase requires a value: stage-a-007 | stage-a-008", 2);
  } else if (args[i] === "--only") {
    if (only !== null) fail("Duplicate --only argument", 2);
    only = args[++i];
    if (!only) fail("--only requires a value: 007 | 008", 2);
  } else {
    fail(`Unknown argument: ${args[i]}`, 2);
  }
}

if (only !== null) {
  let mapped = null;
  for (const [name, entry] of Object.entries(phases)) {
    if (entry.file.startsWith(only) || entry.file === only || name.endsWith(only)) {
      if (mapped) fail(`Ambiguous --only target: ${only}`, 2);
      mapped = name;
    }
  }
  if (!mapped) fail(`Unknown --only target: ${only} (expected 007 or 008)`, 2);
  if (phase !== null && phase !== mapped) {
    fail(`Conflicting --phase ${phase} and --only ${only}`, 2);
  }
  phase = mapped;
}

if (phase === null) {
  fail(
    "Explicit --phase is required: stage-a-007 | stage-a-008 " +
      "(approved order: Stage A 007 -> Stage B 001-007 -> Stage A 008 -> Stage B 008)",
    2
  );
}
const entry = phases[phase];
if (!entry) fail(`Unknown --phase: ${phase} (expected stage-a-007 | stage-a-008)`, 2);

const url = process.env.SEC_ANCHOR_DB_URL;
if (!url) fail("SEC_ANCHOR_DB_URL is required (svc_sec_anchor_login, direct 5432)", 2);

function psqlValue(sql) {
  const res = spawnSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-X", "-At", "-c", sql], {
    encoding: "utf8",
    env: process.env
  });
  if (res.error) fail(`Unable to invoke psql: ${res.error.message}`);
  if (res.status !== 0) {
    fail(`Unable to inspect Stage A phase prerequisites: ${res.stderr.trim() || res.stdout.trim()}`);
  }
  return res.stdout.trim();
}

function catalogState() {
  const raw = psqlValue(
    "SELECT json_build_object(" +
      "'auditTable', pg_catalog.to_regclass('internal_migrations.migration_audit_logs') IS NOT NULL, " +
      "'registryTable', pg_catalog.to_regclass('auth.kms_evidence_verification_keys') IS NOT NULL, " +
      "'oldVerifier', pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,text,text)') IS NOT NULL " +
        "AND pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,text,text)') IS NOT NULL, " +
      "'newVerifier', pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)') IS NOT NULL " +
        "AND pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)') IS NOT NULL, " +
      "'provisioningFunctions', pg_catalog.to_regprocedure('auth.register_kms_evidence_verification_key(text,bytea)') IS NOT NULL " +
        "AND pg_catalog.to_regprocedure('auth.retire_kms_evidence_verification_key(text)') IS NOT NULL " +
        "AND pg_catalog.to_regprocedure('auth.revoke_kms_evidence_verification_key(text,text)') IS NOT NULL, " +
      "'baselineSchema', pg_catalog.to_regclass('public.school_tenants') IS NOT NULL " +
        "AND pg_catalog.to_regclass('public.verified_payments') IS NOT NULL " +
        "AND pg_catalog.to_regclass('public.tenant_memberships') IS NOT NULL " +
        "AND pg_catalog.to_regclass('public.payment_allocations') IS NOT NULL " +
        "AND pg_catalog.to_regclass('public.financial_operation_idempotency') IS NOT NULL " +
        "AND pg_catalog.to_regclass('public.outbox_events') IS NOT NULL " +
        "AND pg_catalog.to_regclass('public.payment_allocation_batches') IS NOT NULL " +
        "AND pg_catalog.to_regclass('auth.tenant_closure_peppers') IS NOT NULL " +
        "AND pg_catalog.to_regclass('auth.tenant_closure_disposition_events') IS NOT NULL, " +
      "'stageB007', pg_catalog.to_regprocedure('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,text,text)') IS NOT NULL, " +
      "'stageB008', pg_catalog.to_regprocedure('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)') IS NOT NULL" +
      ")::text;"
  );
  try {
    return JSON.parse(raw);
  } catch {
    fail(`Unable to parse Stage A catalog state: ${raw}`);
  }
}

function executePhaseFile() {
  const filePath = path.join(dir, entry.file);
  if (!fs.existsSync(filePath)) fail(`Missing Stage A migration file: ${entry.file}`);
  const text = fs.readFileSync(filePath, "utf8");
  if (!/^\s*BEGIN;/m.test(text) || !/COMMIT;\s*$/m.test(text)) {
    fail(`Stage A file lacks explicit BEGIN/COMMIT transaction boundary: ${entry.file}`);
  }
  if (/--single-transaction/.test(text)) fail(`Stage A file must not rely on --single-transaction: ${entry.file}`);
  const digest = sha256(filePath);
  console.log(`${entry.label} executing ${entry.file} (${entry.version}) sha256=${digest}`);
  const res = spawnSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-f", filePath], {
    stdio: "inherit",
    env: process.env
  });
  if (res.error) fail(`Unable to invoke psql: ${res.error.message}`);
  if (res.status !== 0) fail(`${entry.label} migration failed: ${entry.file} (exit ${res.status})`, res.status ?? 1);
}

if (phase === "stage-a-007") {
  const state = catalogState();
  if (state.newVerifier || state.stageB008) {
    fail(
      "Fail-closed: Stage A 008/Stage B 008 already applied; stage-a-007 cannot run after Stage A 008 " +
        "(approved order: stage-a-007 -> stage-b-baseline -> stage-a-008 -> stage-b-008)"
    );
  }
  if (state.oldVerifier && state.registryTable) {
    if (state.stageB008) fail("Fail-closed: inconsistent Stage A 007/Stage B 008 state");
    console.log("Stage A 007 already committed; phase stage-a-007 is complete (idempotent skip).");
    process.exit(0);
  }
  if (state.oldVerifier !== state.registryTable) {
    fail("Fail-closed: inconsistent Stage A 007 catalog state (verifier/registry mismatch)");
  }
  if (state.auditTable || state.baselineSchema || state.stageB007) {
    fail(
      "Fail-closed: Stage B baseline objects exist but Stage A 007 is not committed; " +
        "refusing to run stage-a-007 out of order"
    );
  }
  executePhaseFile();
  const after = catalogState();
  if (!after.oldVerifier || !after.registryTable || after.newVerifier || after.stageB008) {
    fail("Fail-closed: Stage A 007 exited 0 but expected Stage A 007 catalog state is not present");
  }
  console.log("Stage A phase stage-a-007 completed cleanly.");
  process.exit(0);
}

if (phase === "stage-a-008") {
  const state = catalogState();
  if (state.stageB008) {
    fail(
      "Fail-closed: Stage B 008 already committed; stage-a-008 cannot run now " +
        "(approved order: stage-a-007 -> stage-b-baseline -> stage-a-008 -> stage-b-008)"
    );
  }
  if (state.newVerifier && state.provisioningFunctions && !state.oldVerifier) {
    if (!state.auditTable || !state.baselineSchema || !state.stageB007) {
      fail(
        "Fail-closed: Stage A 008 is present without committed Stage B 001-007 baseline state; " +
          "catalog is inconsistent"
      );
    }
    console.log("Stage A 008 already committed; phase stage-a-008 is complete (idempotent skip).");
    process.exit(0);
  }
  if (state.newVerifier && state.oldVerifier) {
    fail("Fail-closed: both old and new KMS verifier signatures exist; refusing stage-a-008");
  }
  if (!state.oldVerifier || !state.registryTable) {
    fail(
      "Fail-closed: Stage A 007 must commit before Stage A 008 " +
        "(approved order: stage-a-007 -> stage-b-baseline -> stage-a-008 -> stage-b-008)"
    );
  }
  if (!state.auditTable || !state.baselineSchema || !state.stageB007) {
    fail(
      "Fail-closed: Stage B baseline 001-007 must commit before Stage A 008 " +
        "(approved order: stage-a-007 -> stage-b-baseline -> stage-a-008 -> stage-b-008)"
    );
  }
  if (state.stageB008) fail("Fail-closed: Stage B 008 already applied before Stage A 008");
  executePhaseFile();
  const after = catalogState();
  if (
    !after.newVerifier ||
    !after.provisioningFunctions ||
    after.oldVerifier ||
    after.stageB008 ||
    !after.auditTable ||
    !after.baselineSchema ||
    !after.stageB007
  ) {
    fail("Fail-closed: Stage A 008 exited 0 but expected Stage A 008 catalog state is not present");
  }
  console.log("Stage A phase stage-a-008 completed cleanly.");
  process.exit(0);
}

fail(`Unhandled Stage A phase: ${phase}`, 2);
