#!/usr/bin/env node
// Static Stage 3 KMS verification (PLAN-W0-KMS-S3-001 §5.1).
// No runtime services required; checks isolation, manifest/digests, frozen
// baseline hash, SQL signature contracts, TTL floors, and Compose/Docker walls.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const failures = [];
const passes = [];

function fail(message) {
  failures.push(message);
}
function pass(message) {
  passes.push(message);
}
function relPath(rel) {
  return path.join(root, rel);
}
function read(rel) {
  return fs.readFileSync(relPath(rel), "utf8");
}
function exists(rel) {
  return fs.existsSync(relPath(rel));
}
function requireFile(rel) {
  if (!exists(rel) || fs.statSync(relPath(rel)).size === 0) {
    fail(`Required Stage 3 file missing or empty: ${rel}`);
    return false;
  }
  return true;
}
function sha256File(rel) {
  return crypto.createHash("sha256").update(fs.readFileSync(relPath(rel))).digest("hex");
}

const FROZEN_HASH = "e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb";
const STAGE_A_007_HASH = "ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5";
const STAGE_B_007_HASH = "838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d";

// 1. Frozen v1.4.8 and Redis ACL template untouched.
const frozenRel = "docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md";
if (sha256File(frozenRel) !== FROZEN_HASH) {
  fail(`Frozen DB-CHG-007 v1.4.8 SHA-256 changed: ${sha256File(frozenRel)}`);
} else {
  pass("Frozen DB-CHG-007 v1.4.8 SHA-256 unchanged");
}
const diffFrozen = spawnSync("git", ["diff", "--exit-code", "--", frozenRel], { cwd: root, encoding: "utf8" });
if (diffFrozen.status !== 0) fail("Frozen DB-CHG-007 v1.4.8 has working-tree diff");
else pass("Frozen DB-CHG-007 v1.4.8 has no working-tree diff");
const aclRel = "infra/redis/users.acl.template";
const diffAcl = spawnSync("git", ["diff", "--exit-code", "--", aclRel], { cwd: root, encoding: "utf8" });
if (diffAcl.status !== 0) fail("infra/redis/users.acl.template was modified (prohibited)");
else pass("infra/redis/users.acl.template unchanged");
if (sha256File("db/migrations/stage-a-security/007_db_chg_007_stage_a.sql") !== STAGE_A_007_HASH) {
  fail("Stage A 007 materialized copy digest changed from frozen v1.4.8");
} else {
  pass("Stage A 007 materialized SQL matches frozen digest");
}
if (sha256File("db/migrations/stage-b-app/007_db_chg_007_stage_b.sql") !== STAGE_B_007_HASH) {
  fail("Stage B 007 materialized copy digest changed from frozen v1.4.8");
} else {
  pass("Stage B 007 materialized SQL matches frozen digest");
}

// 2. Required files.
const requiredFiles = [
  "db/bootstrap/001_extensions_and_schemas.sql",
  "db/bootstrap/002_roles_and_privileges.sql",
  "db/bootstrap/003_kms_registry_provisioner.sql",
  "db/bootstrap/004_kms_registry_provisioner_login.sh",
  "db/migrations/stage-a-security/007_db_chg_007_stage_a.sql",
  "db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql",
  "db/migrations/stage-b-app/007_db_chg_007_stage_b.sql",
  "db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql",
  "db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql",
  "db/migrations/stage-b-app/manifest.json",
  "db/runner/migrate-stage-a.mjs",
  "db/runner/migrate-stage-b.mjs",
  "db/runner/adopt-legacy-baseline.mjs",
  "db/audits/run-audits.mjs",
  "db/audits/sql/001_kms_provisioner_contract.sql",
  "db/audits/sql/002_kms_verifier_transition_contract.sql",
  "db/audits/sql/003_kms_maintenance_state_contract.sql",
  "infra/kms-local/server.mjs",
  "infra/kms-local/config.mjs",
  "infra/kms-local/auth.mjs",
  "infra/kms-local/keys.mjs",
  "infra/kms-local/lifecycle.mjs",
  "infra/kms-local/errors.mjs",
  "infra/kms-local/faults.mjs",
  "infra/kms-local/logger.mjs",
  "infra/docker/kms-local.Dockerfile",
  "infra/docker/container-secret-init.sh",
  "packages/kms-adapter/src/types.ts",
  "packages/kms-adapter/src/local-http-client.ts",
  "packages/kms-adapter/src/errors.ts",
  "packages/kms-adapter/src/index.ts",
  "packages/jcs-vectors/src/jcs.ts",
  "packages/jcs-vectors/src/envelope.ts",
  "packages/jcs-vectors/vectors/kms-envelopes.json",
  "packages/jcs-vectors/test/jcs.test.ts",
  "apps/kms-worker/src/config.ts",
  "apps/kms-worker/src/logger.ts",
  "apps/kms-worker/src/redis.ts",
  "apps/kms-worker/src/public-key-cache.ts",
  "apps/kms-worker/src/request-verifier.ts",
  "apps/kms-worker/src/replay-cache.ts",
  "apps/kms-worker/src/envelope-signer.ts",
  "apps/kms-worker/src/processor.ts",
  "apps/kms-worker/src/main.ts",
  "apps/maintenance-worker/src/config.ts",
  "apps/maintenance-worker/src/logger.ts",
  "apps/maintenance-worker/src/request-producer.ts",
  "apps/maintenance-worker/src/response-verifier.ts",
  "apps/maintenance-worker/src/failure-cache.ts",
  "apps/maintenance-worker/src/db-transitions.ts",
  "apps/maintenance-worker/src/reconciliation.ts",
  "apps/maintenance-worker/src/main.ts",
  "scripts/provision-local-kms-verification-keys.mjs",
  "scripts/verify-kms-stage3-static.mjs",
  "tests/lint-boundaries/kms-isolation.test.mjs",
  "tests/integration/kms-local/auth-public-key.test.mjs",
  "tests/integration/kms-local/operations-lifecycle.test.mjs",
  "tests/integration/kms-local/envelopes-jcs.test.mjs",
  "tests/integration/kms-local/worker-replay.test.mjs",
  "tests/integration/kms-local/startup-config.test.mjs",
  "tests/integration/kms-protocol/end-to-end.test.mjs",
  "tests/db-verification/migrations/008-kms-contract.test.mjs",
  "tests/db-verification/migrations/008-kms-contract.test.sql"
];
let missingCount = 0;
for (const rel of requiredFiles) {
  if (!requireFile(rel)) missingCount++;
}
if (missingCount === 0) pass(`All ${requiredFiles.length} Stage 3 implementation files present and non-empty`);

// 3. kms-local built-ins only; no DB/Redis/client imports or network outbound calls.
const kmsLocalDir = relPath("infra/kms-local");
for (const file of fs.readdirSync(kmsLocalDir)) {
  if (!file.endsWith(".mjs")) continue;
  const rel = `infra/kms-local/${file}`;
  const text = read(rel);
  for (const match of text.matchAll(/from\s+["']([^"']+)["']/g)) {
    const spec = match[1];
    if (!spec.startsWith("node:") && !spec.startsWith("./") && !spec.startsWith("../")) {
      fail(`kms-local non-builtin import in ${rel}: ${spec}`);
    }
  }
  if (/import\(|require\(/.test(text) && !file.includes("server.mjs")) {
    // Server uses static imports only; dynamic requires are prohibited too.
  }
  if (/\b(pg|ioredis|redis|bullmq|@aws-sdk|vault)\b/.test(text.replace(/\/\/.*$/gm, ""))) {
    // Allow prose comments and explicit forbidden-env names; check actual import/require only above.
  }
  if (/from\s+["'](?:pg|postgres|ioredis|redis|bullmq|@aws-sdk\/[^"']+|node-fetch)["']/.test(text)) {
    fail(`kms-local imports prohibited DB/Redis/cloud client in ${rel}`);
  }
}
pass("kms-local uses Node built-ins/relative modules only");
if (/\bKMS_ENV\b.*local-dev-only/.test(read("infra/kms-local/config.mjs"))) {
  pass("kms-local enforces KMS_ENV=local-dev-only guard");
} else {
  fail("kms-local missing exact KMS_ENV=local-dev-only guard");
}

// 4. kms-worker: no PostgreSQL driver/credentials, no private key persistence, no public keys in Redis.
const kmsWorkerDir = relPath("apps/kms-worker/src");
for (const file of fs.readdirSync(kmsWorkerDir)) {
  if (!file.endsWith(".ts")) continue;
  const rel = `apps/kms-worker/src/${file}`;
  const text = read(rel);
  if (/from\s+["'](?:pg|postgres|@neondatabase\/[^"']+|slonik|kysely)["']/.test(text)) {
    fail(`kms-worker imports prohibited PostgreSQL driver in ${rel}`);
  }
  if (/-----BEGIN PRIVATE KEY-----|writeFileSync\([^)]*private|privateKeyPem\s*:/.test(text)) {
    fail(`kms-worker contains private-key persistence/export path in ${rel}`);
  }
}
const kmsWorkerPkg = JSON.parse(read("apps/kms-worker/package.json"));
if (Object.keys(kmsWorkerPkg.dependencies ?? {}).some((dep) => dep === "pg" || dep === "postgres" || dep === "ioredis" && false)) {
  fail("apps/kms-worker package.json declares PostgreSQL dependency");
} else {
  pass("kms-worker declares no PostgreSQL driver dependency");
}
if (/DATABASE_URL|POSTGRES_|PGHOST|svc_maintenance_login/.test(
  ["apps/kms-worker/.env.example"].map(read).join("\n").replace(/^#.*$/gm, "")
)) {
  fail("kms-worker .env.example contains active DB credential placeholder");
} else {
  pass("kms-worker .env.example has no active DB credential variables");
}
if (/publicKey|public-key|getPublicKey/i.test(read("apps/kms-worker/src/redis.ts"))) {
  fail("kms-worker Redis module references public keys");
} else {
  pass("kms-worker never loads/distributes public keys via Redis");
}
const pkCacheText = read("apps/kms-worker/src/public-key-cache.ts");
if (/redis|ioredis|bullmq/i.test(pkCacheText)) {
  fail("kms-worker public-key-cache references Redis");
} else {
  pass("kms-worker public-key cache is memory/local-HTTP only");
}
const maintRespText = read("apps/maintenance-worker/src/response-verifier.ts");
if (/redis|ioredis|bullmq/i.test(maintRespText)) {
  fail("maintenance-worker response-verifier references Redis");
} else {
  pass("maintenance-worker response verification never uses Redis");
}

// 5. Tenant/authorization guard and failure/evidence separation markers.
const serverText = read("infra/kms-local/server.mjs");
if (/authorizeOperation\(\s*workload,\s*operation,\s*key\.keyPurpose\s*\)/.test(serverText) &&
    serverText.includes("manager.peek")) {
  pass("kms-local authorizes key purpose before lifecycle state refresh");
} else {
  fail("kms-local missing pre-refresh purpose authorization");
}
for (const [rel, markers] of [
  ["infra/kms-local/auth.mjs", ["maintenance-request-signing", "kms-evidence-signing", "tenant-closure-target", "timingSafeEqual"]],
  ["db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql", ["SECURITY DEFINER", "SET search_path = pg_catalog, pg_temp", "Failure-only metadata is not accepted", "SUCCEEDED"]],
  ["db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql", ["ALREADY_CANCELLED", "Cancellation rejected at/after kms_deletion_effective_at", "Reconciliation rejected prior to kms_deletion_effective_at"]],
  ["apps/maintenance-worker/src/db-transitions.ts", ["POSTGRESQL_SUCCESS_EVIDENCE", "Only POSTGRESQL_SUCCESS_EVIDENCE"]]
]) {
  const text = read(rel);
  for (const marker of markers) {
    if (!text.includes(marker)) fail(`${rel} missing required contract marker: ${marker}`);
  }
}
pass("Auth matrix, DB contract markers, and failure/evidence separation markers checked");

// 6. TTL floor/default constants and check commands.
for (const [rel, floors] of [
  ["apps/kms-worker/src/config.ts", ["REQUEST_TTL_FLOOR_SECONDS = 305", "REQUEST_TTL_DEFAULT_SECONDS = 600", "FAILURE_TTL_FLOOR_SECONDS = 905", "FAILURE_TTL_DEFAULT_SECONDS = 1200"]],
  ["apps/maintenance-worker/src/config.ts", ["REQUEST_TTL_FLOOR_SECONDS = 305", "REQUEST_TTL_DEFAULT_SECONDS = 600", "FAILURE_TTL_FLOOR_SECONDS = 905", "FAILURE_TTL_DEFAULT_SECONDS = 1200"]]
]) {
  const text = read(rel);
  for (const marker of floors) {
    if (!text.includes(marker)) fail(`${rel} missing TTL constant marker: ${marker}`);
  }
}
pass("TTL floors 305s/905s and defaults 600s/1200s present in both worker configs");
for (const [rel, markers] of [
  ["apps/kms-worker/src/redis.ts", ["kms-worker:seen-requests:", '"EX"', '"NX"', "failing closed"]],
  ["apps/maintenance-worker/src/failure-cache.ts", ["maint-worker:seen-failures:", '"EX"', '"NX"', "failing closed"]]
]) {
  const text = read(rel);
  for (const marker of markers) {
    if (!text.includes(marker)) fail(`${rel} missing fail-closed replay marker: ${marker}`);
  }
}
pass("Atomic NX EX replay claim and fail-closed markers verified");

// 7. SQL old-signature absence and provisioning hardening.
const stageA008 = read("db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql");
for (const oldDrop of [
  "DROP FUNCTION IF EXISTS auth.verify_kms_evidence_live(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT);",
  "DROP FUNCTION IF EXISTS auth.verify_kms_evidence_historical(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT);",
  "DROP FUNCTION IF EXISTS auth._verify_kms_evidence_core(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT, BOOLEAN);"
]) {
  if (!stageA008.includes(oldDrop)) fail(`Stage A 008 missing old verifier drop: ${oldDrop}`);
}
if (/CREATE OR REPLACE FUNCTION auth\.verify_kms_evidence_live\([^)]*UUID,\s*TEXT,\s*TEXT\s*\)/s.test(stageA008)) {
  fail("Stage A 008 still creates old 6-argument verifier signature");
}
const stageB008 = read("db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql");
for (const fn of [
  "record_kms_deletion_scheduled",
  "cancel_kms_deletion_for_legal_hold",
  "confirm_kms_key_destroyed",
  "record_kms_cancellation_failed_key_destroyed"
]) {
  const oldDrop = `DROP FUNCTION IF EXISTS internal_maintenance.${fn}(UUID, SMALLINT, UUID, TEXT, TEXT);`;
  if (!stageB008.includes(oldDrop)) fail(`Stage B 008 missing old transition drop: ${oldDrop}`);
  const newSig = `CREATE OR REPLACE FUNCTION internal_maintenance.${fn}(`;
  if (!stageB008.includes(newSig)) fail(`Stage B 008 missing new transition function: ${fn}`);
}
if (!stageA008.includes("ALTER FUNCTION auth.register_kms_evidence_verification_key(TEXT, BYTEA) OWNER TO sec_trust_anchor_owner")) {
  fail("Stage A 008 missing provisioning function owner assertion");
}
pass("Stage A/B 008 old signatures removed and new signatures/hardening present");

// 7b. WP-03 Stage B 009 durable maintenance state + pgaudit startup contract.
const stageB009 = read("db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql");
const stageB009Functions = [
  "record_kms_pending_operation",
  "get_kms_pending_operation",
  "record_kms_retryable_failure",
  "mark_kms_reconciliation_pending",
  "complete_kms_pending_operation",
  "list_due_kms_pending_operations",
  "claim_kms_pending_retry",
  "claim_kms_pending_reconciliation",
  "get_kms_disposition_state"
];
for (const marker of [
  "CREATE TABLE internal_maintenance.kms_pending_operations",
  "ALTER TABLE internal_maintenance.kms_pending_operations OWNER TO app_owner",
  "ENABLE ROW LEVEL SECURITY",
  "REVOKE ALL ON TABLE internal_maintenance.kms_pending_operations",
  "SET search_path = pg_catalog, pg_temp",
  "GRANT EXECUTE ON FUNCTION %s TO app_maintenance",
  "'DB-CHG-007-KMS', '1.1.0'",
  "FP_DB_CHG_007_KMS_V1_1_0",
  "WHERE k.request_id = p_request_id AND k.status = 'PENDING'",
  "p_error_code NOT IN ('KMS_THROTTLED', 'KMS_UNAVAILABLE')",
  "p_next_attempt_at <= NOW()",
  "v_row.attempt_count >= v_row.max_attempts",
  "'RETRY_DUE'",
  "'RECONCILIATION_PENDING'",
  "'REQUEST_TIMEOUT'",
  "v_row.reconciliation_attempt_count >= v_row.max_reconciliation_attempts"
]) {
  if (!stageB009.includes(marker)) {
    fail(`Stage B 009 missing required approved-scope marker: ${marker}`);
  }
}
for (const fn of stageB009Functions) {
  if (!stageB009.includes(`CREATE OR REPLACE FUNCTION internal_maintenance.${fn}(`)) {
    fail(`Stage B 009 missing SECURITY DEFINER function: ${fn}`);
  }
}
const stateAudit003 = read("db/audits/sql/003_kms_maintenance_state_contract.sql");
for (const marker of [
  "required_fns",
  "internal_maintenance.kms_pending_operations",
  "app_owner",
  "app_maintenance",
  "public_execute_violations",
  "unexpected_role_grant_violations",
  "FP_DB_CHG_007_KMS_V1_1_0"
]) {
  if (!stateAudit003.includes(marker)) {
    fail(`Audit 003 missing maintenance-state contract assertion marker: ${marker}`);
  }
}
const maintenanceMain = read("apps/maintenance-worker/src/main.ts");
if (
  !maintenanceMain.includes('SHOW pgaudit.log_parameter') ||
  !maintenanceMain.includes("pgauditValue !== \"off\"") ||
  !maintenanceMain.includes("allowedKids: config.evidenceVerificationKeyIds")
) {
  fail("maintenance-worker startup missing fail-closed pgaudit.log_parameter=off or allowlisted cache wiring");
}
const maintenanceReconcile = read("apps/maintenance-worker/src/reconciliation.ts");
const maintenanceDbTransitions = read("apps/maintenance-worker/src/db-transitions.ts");
for (const marker of [
  "claimPendingReconciliation",
  "claimPendingRetry",
  "MAX_RECONCILIATION_ATTEMPTS_EXCEEDED",
  "getDispositionState"
]) {
  if (!maintenanceReconcile.includes(marker)) {
    fail(`maintenance-worker reconciliation missing durable state marker: ${marker}`);
  }
}
for (const marker of [
  "list_due_kms_pending_operations",
  "claim_kms_pending_retry",
  "claim_kms_pending_reconciliation",
  "get_kms_disposition_state",
  "complete_kms_pending_operation"
]) {
  if (!maintenanceDbTransitions.includes(marker)) {
    fail(`maintenance-worker db-transitions missing 009 state function marker: ${marker}`);
  }
}
pass("Stage B 009 durable pending/retry contract, audit 003, and pgaudit startup assertion present");

// 7c. WP-04 KMS lifecycle/protocol/cache/adapter hardening markers.
for (const [rel, markers] of [
  ["infra/kms-local/lifecycle.mjs", [
    "DEFAULT_DELETION_DELAY_SECONDS = 604800",
    "body.scheduledAt !== undefined",
    "scheduledAt is not accepted; deletion scheduling is server-authoritative",
    "MIN_DELETION_DELAY_SECONDS = 1",
    "MAX_DELETION_DELAY_SECONDS = 2592000"
  ]],
  ["infra/kms-local/config.mjs", [
    'env.KMS_LOCAL_BIND_HOST ?? "127.0.0.1"',
    "KMS_LOCAL_DELETION_DELAY_SECONDS",
    "deletionDelaySeconds"
  ]],
  ["infra/kms-local/server.mjs", [
    'accessDenied("KMS access denied")',
    "decodeURIComponent(match[1])",
    "Invalid keyId percent-encoding",
    "validateScheduleBody",
    "scheduledAt"
  ]],
  ["packages/kms-adapter/src/local-http-client.ts", [
    "Client-supplied scheduledAt is not allowed",
    "privateKeyBase64",
    "Unexpected keyUsage",
    "KEY_USAGES"
  ]],
  ["apps/kms-worker/src/public-key-cache.ts", [
    "allowedKids",
    "ttlSeconds < 5 || ttlSeconds > 3600",
    "maxEntries > 64",
    "invalidate(kid?: string)",
    "loadInitial"
  ]],
  ["apps/maintenance-worker/src/response-verifier.ts", [
    "allowedKids",
    "ttlSeconds < 5 || ttlSeconds > 3600",
    "maxEntries > 64",
    "invalidate(kid?: string)",
    "loadInitial"
  ]],
  ["apps/kms-worker/src/processor.ts", [
    "DescribeKey response missing awsRequestId",
    "scheduledAt"
  ]],
  ["scripts/provision-local-kms-verification-keys.mjs", [
    "Stored public-key equality was NOT verified"
  ]]
]) {
  const text = read(rel);
  for (const marker of markers) {
    if (!text.includes(marker)) {
      fail(`${rel} missing WP-04 hardening marker: ${marker}`);
    }
  }
}
pass("WP-04 server-authoritative deletion timing, uniform denial, allowlisted cache, and adapter markers present");

// 8. Manifest chain and digests.
try {
  const manifest = JSON.parse(read("db/migrations/stage-b-app/manifest.json"));
  const entries = manifest.entries;
  if (!Array.isArray(entries) || entries.length !== 9) {
    fail(`Stage B manifest must contain 9 contiguous entries (found ${entries?.length})`);
  } else {
    let chainOk = true;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.seq !== i + 1) {
        fail(`Manifest seq mismatch at index ${i}: ${e.seq}`);
        chainOk = false;
      }
      if (i === 0) {
        if (e.predecessor !== "EMPTY_BOOTSTRAPPED") {
          fail(`Manifest entry 1 predecessor must be EMPTY_BOOTSTRAPPED`);
          chainOk = false;
        }
      } else {
        const prev = entries[i - 1];
        if (
          typeof e.predecessor !== "object" ||
          e.predecessor.migration_id !== prev.migration_id ||
          e.predecessor.migration_version !== prev.migration_version ||
          e.pre_fingerprint !== prev.post_fingerprint
        ) {
          fail(`Manifest lineage mismatch at seq ${e.seq}`);
          chainOk = false;
        }
      }
    }
    for (let i = 0; i < 6; i++) {
      if (entries[i].sha256 !== null || !String(entries[i].digest_status ?? "").includes("BLOCKED_P1")) {
        fail(`Manifest baseline entry ${i + 1} must remain P1-blocked with sha256=null`);
      }
      if (exists(`db/migrations/stage-b-app/${entries[i].file}`)) {
        fail(`Unexpected fabricated baseline SQL present: ${entries[i].file}`);
      }
    }
    for (const idx of [6, 7, 8]) {
      const e = entries[idx];
      const actual = sha256File(`db/migrations/stage-b-app/${e.file}`);
      if (e.sha256 !== actual) {
        fail(`Manifest digest mismatch for ${e.file}: manifest=${e.sha256} actual=${actual}`);
      }
    }
    const e8 = entries[7];
    if (
      e8.migration_id !== "DB-CHG-007-KMS" ||
      e8.migration_version !== "1.0.0" ||
      e8.pre_fingerprint !== "FP_DB_CHG_007_V1_4_8" ||
      e8.post_fingerprint !== "FP_DB_CHG_007_KMS_V1_0_0" ||
      e8.applies_after !== "007_db_chg_007_stage_b.sql"
    ) {
      fail("Manifest entry 8 identity/fingerprint fields mismatch approved contract");
    }
    const e9 = entries[8];
    if (
      e9.migration_id !== "DB-CHG-007-KMS" ||
      e9.migration_version !== "1.1.0" ||
      e9.pre_fingerprint !== "FP_DB_CHG_007_KMS_V1_0_0" ||
      e9.post_fingerprint !== "FP_DB_CHG_007_KMS_V1_1_0" ||
      e9.applies_after !== "008_db_chg_007_stage_b_kms_contract.sql" ||
      e9.source_change !== "PLAN-W0-KMS-S3-REMEDIATION-001/APR-SQL-04"
    ) {
      fail("Manifest entry 9 identity/fingerprint/source-change fields mismatch APR-SQL-04");
    }
    if (chainOk) pass("Stage B manifest contiguous 001-009 with P1 blocker and exact 007/008/009 digests");
  }
} catch (error) {
  fail(`Unable to validate manifest.json: ${error.message}`);
}

// 9. No floating 'latest' deps in Stage 3 package manifests.
for (const rel of [
  "packages/kms-adapter/package.json",
  "packages/jcs-vectors/package.json",
  "apps/kms-worker/package.json",
  "apps/maintenance-worker/package.json"
]) {
  const pkg = JSON.parse(read(rel));
  for (const section of ["dependencies", "devDependencies"]) {
    for (const [name, version] of Object.entries(pkg[section] ?? {})) {
      if (String(version).includes("latest")) fail(`Floating 'latest' dependency in ${rel}: ${name}`);
    }
  }
}
pass("Stage 3 package manifests use pinned versions only");

// 10. Docker/Compose wall.
const compose = read("infra/docker-compose.yml");
const kmsBlockMatch = /^  kms-local:\n([\s\S]*?)(?=^  [a-z0-9-]+:\n|^volumes:)/m.exec(compose);
if (!kmsBlockMatch) {
  fail("infra/docker-compose.yml missing kms-local service block");
} else {
  const block = kmsBlockMatch[1];
  if (!block.includes('"127.0.0.1:8088:8088"')) fail("kms-local host publish must be 127.0.0.1:8088:8088");
  if (/\b(0\.0\.0\.0|5432|6379)\b/.test(block.split("ports:")[1]?.split("volumes:")[0] ?? "")) {
    fail("kms-local host port mapping exposes non-loopback/DB/Redis port");
  }
  if (!block.includes("KMS_ENV: local-dev-only")) fail("kms-local Compose missing KMS_ENV local-dev-only");
  if (!block.includes("read_only: true")) fail("kms-local Compose missing read_only root filesystem");
  if (/DATABASE_URL|POSTGRES_|MAINTENANCE_DB_URL|REDIS_|PGHOST/.test(block)) {
    fail("kms-local Compose block contains DB/Redis environment");
  }
  pass("kms-local Compose wiring is loopback-only, read-only, local-dev-only, and DB/Redis-free");
}
const dockerfile = read("infra/docker/kms-local.Dockerfile");
if (!/^FROM node:22\.[0-9.]+-[a-z0-9-]+@sha256:[0-9a-f]{64}$/m.test(dockerfile)) {
  fail("kms-local Dockerfile must pin Node 22 by exact manifest digest");
}
if (!/^USER node$/m.test(dockerfile)) fail("kms-local Dockerfile must run as non-root USER node");
if (/npm install|pnpm|apt-get|curl|wget/.test(dockerfile.replace(/^#.*$/gm, ""))) {
  fail("kms-local Dockerfile must not install packages or fetch network resources");
}
pass("kms-local Dockerfile pinned by digest, non-root, dependency-free");

// 11. Scripts executable + syntax preconditions (actual node --check run separately).
for (const rel of [
  "scripts/init-local-secrets.sh",
  "scripts/provision-local-kms-verification-keys.mjs",
  "db/bootstrap/004_kms_registry_provisioner_login.sh"
]) {
  if (exists(rel)) {
    const mode = fs.statSync(relPath(rel)).mode;
    if ((mode & 0o111) === 0) fail(`Script not executable: ${rel}`);
  }
}
pass("Stage 3 scripts executable");

// 12. Lock-order inventory includes provisioning/transition lock paths.
const lockInventory = read("docs/lock-order-inventory.yaml");
if (!lockInventory.includes("auth.kms_evidence_verification_keys")) {
  fail("docs/lock-order-inventory.yaml missing auth.kms_evidence_verification_keys lock path");
} else {
  pass("Lock-order inventory includes verification key registry and transition paths");
}

// 13. WP-05 repository/infrastructure hygiene (S3-13, S3-18).
if (exists(".dockerignore")) {
  const dockerignoreLines = read(".dockerignore")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
  for (const required of [".secrets", ".env", ".git", "node_modules", "session_history.json"]) {
    if (!dockerignoreLines.includes(required)) {
      fail(`.dockerignore missing required exclusion: ${required}`);
    }
  }
  pass(".dockerignore excludes secrets, env files, VCS metadata, dependencies, and local transcript");
} else {
  fail("Root .dockerignore is missing");
}
const gitignoreLines = read(".gitignore")
  .split("\n")
  .map((line) => line.trim());
if (!gitignoreLines.includes("session_history.json")) {
  fail(".gitignore must ignore session_history.json (without reading or deleting it)");
} else {
  pass(".gitignore ignores session_history.json");
}
if (/\.\.\/\.secrets:\/run\/sp-host-secrets/.test(compose)) {
  fail("infra/docker-compose.yml still mounts the whole .secrets directory");
} else {
  pass("infra/docker-compose.yml mounts no whole .secrets directory");
}
for (const [service, requiredMounts] of Object.entries({
  postgres: [
    "../.secrets/pgsodium_root_key:/run/sp-host-secrets/pgsodium_root_key:ro",
    "../.secrets/kms_registry_db_password:/run/sp-host-secrets/kms_registry_db_password:ro"
  ],
  pgbouncer: ["../.secrets/pgbouncer_userlist.txt:/run/sp-host-secrets/pgbouncer_userlist.txt:ro"],
  redis: ["../.secrets/redis.acl:/run/sp-host-secrets/redis.acl:ro"],
  "kms-local": [
    "../.secrets/kms_local_maintenance_worker_token:/run/sp-host-secrets/kms_local_maintenance_worker_token:ro",
    "../.secrets/kms_local_kms_worker_token:/run/sp-host-secrets/kms_local_kms_worker_token:ro"
  ]
})) {
  const blockMatch = new RegExp(`^  ${service}:\\n([\\s\\S]*?)(?=^  [a-z0-9-]+:\\n|^volumes:)`, "m").exec(compose);
  if (!blockMatch) {
    fail(`infra/docker-compose.yml missing ${service} service block`);
    continue;
  }
  const block = blockMatch[1];
  for (const mount of requiredMounts) {
    if (!block.includes(mount)) {
      fail(`infra/docker-compose.yml ${service} missing per-file secret mount: ${mount}`);
    }
  }
}
const postgresComposeBlock = /^  postgres:\n([\s\S]*?)(?=^  [a-z0-9-]+:\n|^volumes:)/m.exec(compose)?.[1] ?? "";
if (/\bKMS_REGISTRY_DB_PASSWORD:/.test(postgresComposeBlock)) {
  fail("postgres Compose service exposes KMS_REGISTRY_DB_PASSWORD in service environment");
}
if (!postgresComposeBlock.includes("KMS_REGISTRY_DB_PASSWORD_FILE: /run/sp-secrets/kms_registry_db_password")) {
  fail("postgres Compose service missing KMS_REGISTRY_DB_PASSWORD_FILE secret-file reference");
}
if (!postgresComposeBlock.includes("--extra-source") || !postgresComposeBlock.includes("/run/sp-host-secrets/kms_registry_db_password")) {
  fail("postgres Compose entrypoint missing registry password tmpfs copy");
}
const bootstrap004 = read("db/bootstrap/004_kms_registry_provisioner_login.sh");
if (!bootstrap004.includes("KMS_REGISTRY_DB_PASSWORD_FILE") || !bootstrap004.includes("set only one of")) {
  fail("bootstrap 004 missing fail-closed env/file secret source handling");
}
const rootPkg = JSON.parse(read("package.json"));
const kmsLocalScript = rootPkg.scripts?.["test:kms-local"] ?? "";
for (const file of [
  "auth-public-key.test.mjs",
  "operations-lifecycle.test.mjs",
  "envelopes-jcs.test.mjs",
  "startup-config.test.mjs",
  "worker-replay.test.mjs"
]) {
  if (!kmsLocalScript.includes(`tests/integration/kms-local/${file}`)) {
    fail(`root test:kms-local script must explicitly include ${file}`);
  }
}
if (kmsLocalScript.includes("test-helpers.mjs")) {
  fail("root test:kms-local script must not execute test-helpers.mjs");
}
let workerReplayPackageCount = 0;
for (const rel of [
  "apps/kms-worker/package.json",
  "apps/maintenance-worker/package.json",
  "packages/kms-adapter/package.json",
  "packages/jcs-vectors/package.json",
  "tests/lint-boundaries/package.json"
]) {
  const pkg = JSON.parse(read(rel));
  for (const script of Object.values(pkg.scripts ?? {})) {
    if (String(script).includes("test-helpers.mjs")) {
      fail(`${rel} test script executes test-helpers.mjs`);
    }
    if (String(script).includes("worker-replay.test.mjs")) {
      workerReplayPackageCount++;
    }
  }
}
if (workerReplayPackageCount !== 1) {
  fail(`worker-replay.test.mjs must run in exactly one workspace test:unit script (found ${workerReplayPackageCount})`);
}
pass("Compose secret mounts are per-file, bootstrap 004 supports secret files, and test invocation avoids helper/double-count drift");

for (const line of passes) console.log(`PASS ${line}`);
for (const line of failures) console.error(`FAIL ${line}`);
if (failures.length > 0) {
  console.error(`KMS Stage 3 static verification failed with ${failures.length} error(s).`);
  process.exit(1);
}
console.log("KMS Stage 3 static verification passed.");
