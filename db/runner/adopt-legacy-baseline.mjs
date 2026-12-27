#!/usr/bin/env node
// Controlled Legacy Baseline Adoption (Doc 4.4 v1.8 §5.3.B) with manifest
// version validation. Never a bypass for missing 001–006 on fresh installs and
// never eligible for FRESH_DB_CHG_003. Independent authorization is validated
// against the configured change-management API before any write transaction.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const ALLOWED = new Set(["V1_0", "V1_1", "V1_2", "V1_3", "V1_4_EQUIVALENT"]);
const manifestPath = path.join(process.cwd(), "db/migrations/stage-b-app/manifest.json");

function fail(msg, code = 1) {
  console.error(`ERROR: ${msg}`);
  process.exit(code);
}

function validateApprovalUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    fail("Fail-closed: LEGACY_ADOPTION_APPROVAL_URL is not a valid URL");
  }
  if (url.protocol !== "https:") {
    fail("Fail-closed: LEGACY_ADOPTION_APPROVAL_URL must use HTTPS");
  }
  if (url.username !== "" || url.password !== "") {
    fail("Fail-closed: LEGACY_ADOPTION_APPROVAL_URL must not contain embedded credentials");
  }
  const rawAllowlist = process.env.LEGACY_ADOPTION_APPROVAL_HOST_ALLOWLIST;
  if (!rawAllowlist || rawAllowlist.trim() === "") {
    fail("Fail-closed: LEGACY_ADOPTION_APPROVAL_HOST_ALLOWLIST is required (comma-separated host[:port])");
  }
  const allowed = rawAllowlist
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (allowed.length === 0) {
    fail("Fail-closed: LEGACY_ADOPTION_APPROVAL_HOST_ALLOWLIST is empty");
  }
  const normalizedAllowed = allowed.map((entry) => {
    if (!/^[A-Za-z0-9.-]+(?::[0-9]{1,5})?$/.test(entry)) {
      fail("Fail-closed: LEGACY_ADOPTION_APPROVAL_HOST_ALLOWLIST contains an invalid host/port entry");
    }
    const [hostPart, portPart] = entry.toLowerCase().split(":");
    const host = hostPart;
    const port = portPart ?? "443";
    const numericPort = Number(port);
    if (!host || !Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) {
      fail("Fail-closed: LEGACY_ADOPTION_APPROVAL_HOST_ALLOWLIST contains an invalid port");
    }
    return `${host}:${port}`;
  });
  const urlPort = url.port || "443";
  const key = `${url.hostname.toLowerCase()}:${urlPort}`;
  if (!normalizedAllowed.includes(key)) {
    fail(`Fail-closed: approval URL host ${url.hostname}${url.port ? `:${url.port}` : ""} is not in configured allowlist`);
  }
  return url;
}

let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
} catch (e) {
  fail(`Invalid manifest.json: ${e.message}`);
}
if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
  fail("Invalid manifest.json structure");
}
if (!/^\d+\.\d+\.\d+$/.test(manifest.manifest_version || "")) fail("manifest version invalid");
if (manifest.stage !== "stage-b-app") fail("manifest stage must be stage-b-app");
if (!Array.isArray(manifest.entries) || manifest.entries.length === 0) {
  fail("manifest.json has no entries");
}
manifest.entries.forEach((entry, idx) => {
  if (!entry || typeof entry !== "object") fail(`manifest entry ${idx + 1} invalid`);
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
  if (entry.sha256 !== null && !/^[0-9a-f]{64}$/.test(entry.sha256)) {
    fail(`manifest entry ${entry.seq} has invalid sha256`);
  }
});
const manifestDigest = crypto.createHash("sha256").update(fs.readFileSync(manifestPath)).digest("hex");

const url = process.env.MIGRATOR_DB_URL;
if (!url) fail("MIGRATOR_DB_URL is required", 2);
const baseline = process.env.LEGACY_ADOPTION_BASELINE;
const approvalUrlRaw = process.env.LEGACY_ADOPTION_APPROVAL_URL;
const approvalToken = process.env.LEGACY_ADOPTION_APPROVAL_TOKEN;
const environmentId = process.env.LEGACY_ADOPTION_ENVIRONMENT_ID;
const operator = String(process.env.LEGACY_OPERATOR_IDENTITY || "").trim();
if (!baseline || !ALLOWED.has(baseline)) {
  fail("LEGACY_ADOPTION_BASELINE must be one of V1_0, V1_1, V1_2, V1_3, V1_4_EQUIVALENT (FRESH_DB_CHG_003 is excluded)");
}
if (!approvalUrlRaw || !approvalToken || !environmentId) {
  fail("Independent approval API configuration is required (URL/token/environment); ticket strings are never proof");
}
if (!operator) fail("LEGACY_OPERATOR_IDENTITY is required");

// Legacy expectation hint is never proof of live catalog state; it may only
// agree with the approved baseline. The authoritative fingerprint is computed
// inside the locked database transaction below.
const fingerprintHint = process.env.LEGACY_LIVE_FINGERPRINT;
if (fingerprintHint !== undefined && fingerprintHint !== baseline) {
  fail("Fail-closed: LEGACY_LIVE_FINGERPRINT expectation does not match approved baseline");
}

const approvalUrl = validateApprovalUrl(approvalUrlRaw);
const response = await fetch(approvalUrl.href, {
  method: "GET",
  headers: { authorization: `Bearer ${approvalToken}`, accept: "application/json" },
  redirect: "manual",
  signal: AbortSignal.timeout(10000)
}).catch(() => null);
if (!response || !response.ok) fail("Fail-closed: approval system unreachable or rejected request");
let approval;
try {
  approval = await response.json();
} catch {
  fail("Fail-closed: approval response was not valid JSON");
}
if (
  approval.status !== "APPROVED" ||
  approval.environment_id !== environmentId ||
  approval.baseline_fingerprint !== baseline ||
  typeof approval.approval_id !== "string" || approval.approval_id.trim() === "" ||
  typeof approval.approved_by !== "string" || approval.approved_by.trim() === ""
) {
  fail("Fail-closed: approval record missing approved state/scope/principal binding");
}

const approvalRef = approval.approval_id.trim();
const psqlEnv = {
  ...process.env,
  LEGACY_ADOPTION_SQL_BASELINE: baseline,
  LEGACY_ADOPTION_SQL_OPERATOR: operator,
  LEGACY_ADOPTION_SQL_APPROVAL_REF: approvalRef,
  LEGACY_ADOPTION_SQL_MANIFEST_VERSION: String(manifest.manifest_version),
  LEGACY_ADOPTION_SQL_MANIFEST_SHA256: manifestDigest
};

const sql = `
\\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE app_owner;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '5min';
SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));
\\getenv adoption_baseline LEGACY_ADOPTION_SQL_BASELINE
\\getenv adoption_operator LEGACY_ADOPTION_SQL_OPERATOR
\\getenv adoption_approval_ref LEGACY_ADOPTION_SQL_APPROVAL_REF
\\getenv adoption_manifest_version LEGACY_ADOPTION_SQL_MANIFEST_VERSION
\\getenv adoption_manifest_sha256 LEGACY_ADOPTION_SQL_MANIFEST_SHA256
SELECT set_config('legacy_adoption.baseline', :'adoption_baseline', true);
SELECT set_config('legacy_adoption.operator', :'adoption_operator', true);
SELECT set_config('legacy_adoption.approval_ref', :'adoption_approval_ref', true);
SELECT set_config('legacy_adoption.manifest_version', :'adoption_manifest_version', true);
SELECT set_config('legacy_adoption.manifest_sha256', :'adoption_manifest_sha256', true);

DO $$
DECLARE
  v_baseline TEXT := current_setting('legacy_adoption.baseline', true);
  v_operator TEXT := current_setting('legacy_adoption.operator', true);
  v_approval_ref TEXT := current_setting('legacy_adoption.approval_ref', true);
  v_manifest_version TEXT := current_setting('legacy_adoption.manifest_version', true);
  v_manifest_sha256 TEXT := current_setting('legacy_adoption.manifest_sha256', true);
  v_live_fp TEXT;
  v_count BIGINT;
BEGIN
  IF v_baseline IS NULL OR v_baseline NOT IN ('V1_0','V1_1','V1_2','V1_3','V1_4_EQUIVALENT') THEN
    RAISE EXCEPTION 'Legacy adoption aborted: baseline % is not an approved legacy state', COALESCE(v_baseline, 'NULL')
      USING ERRCODE = '23514';
  END IF;
  IF v_operator IS NULL OR btrim(v_operator) = '' THEN
    RAISE EXCEPTION 'Legacy adoption aborted: operator identity is required' USING ERRCODE = '23514';
  END IF;
  IF v_approval_ref IS NULL OR btrim(v_approval_ref) = '' THEN
    RAISE EXCEPTION 'Legacy adoption aborted: approval reference is required' USING ERRCODE = '23514';
  END IF;
  IF v_manifest_version IS NULL OR v_manifest_version !~ '^[0-9]+\\.[0-9]+\\.[0-9]+$' THEN
    RAISE EXCEPTION 'Legacy adoption aborted: invalid manifest version' USING ERRCODE = '23514';
  END IF;
  IF v_manifest_sha256 IS NULL OR v_manifest_sha256 !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Legacy adoption aborted: invalid manifest digest' USING ERRCODE = '23514';
  END IF;

  IF pg_catalog.to_regclass('internal_migrations.migration_audit_logs') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM internal_migrations.migration_audit_logs' INTO v_count;
    IF v_count <> 0 THEN
      RAISE EXCEPTION 'Legacy adoption aborted: audit records already exist' USING ERRCODE = '23514';
    END IF;
  END IF;

  SELECT CASE
      WHEN NOT has_pab AND NOT has_peppers AND NOT has_events AND NOT has_holds AND NOT has_hmac THEN 'FRESH_DB_CHG_003'
      WHEN has_pab AND has_peppers AND NOT has_disp AND NOT has_events AND NOT has_holds AND NOT has_hmac THEN 'V1_0'
      WHEN has_pab AND has_peppers AND has_disp AND NOT has_evid AND NOT has_events AND NOT has_holds AND NOT has_hmac THEN 'V1_1'
      WHEN has_pab AND has_peppers AND has_disp AND has_evid AND has_events AND NOT has_holds AND NOT has_hmac THEN 'V1_2'
      WHEN has_pab AND has_peppers AND has_disp AND has_evid AND has_events AND has_holds AND has_hmac THEN 'V1_3'
      WHEN has_pab AND has_peppers AND has_disp AND has_evid AND has_events AND has_holds AND NOT has_hmac THEN 'V1_4_EQUIVALENT'
      ELSE 'UNKNOWN'
    END
  INTO v_live_fp
  FROM (
    SELECT
      pg_catalog.to_regclass('public.payment_allocation_batches') IS NOT NULL AS has_pab,
      pg_catalog.to_regclass('auth.tenant_closure_peppers') IS NOT NULL AS has_peppers,
      pg_catalog.to_regclass('auth.tenant_closure_disposition_events') IS NOT NULL AS has_events,
      pg_catalog.to_regclass('auth.financial_idempotency_legal_holds') IS NOT NULL AS has_holds,
      pg_catalog.to_regclass('auth.kms_evidence_signing_keys') IS NOT NULL AS has_hmac,
      EXISTS (
        SELECT 1 FROM pg_catalog.pg_attribute
        WHERE attrelid = COALESCE(pg_catalog.to_regclass('auth.tenant_closure_peppers')::oid, 0::oid)
          AND attname = 'disposition_state' AND NOT attisdropped
      ) AS has_disp,
      EXISTS (
        SELECT 1 FROM pg_catalog.pg_attribute
        WHERE attrelid = COALESCE(pg_catalog.to_regclass('auth.tenant_closure_peppers')::oid, 0::oid)
          AND attname = 'kms_destruction_evidence' AND NOT attisdropped
      ) AS has_evid
  ) s;

  IF v_live_fp IS DISTINCT FROM v_baseline THEN
    RAISE EXCEPTION 'Legacy adoption aborted: live catalog fingerprint % does not match approved baseline %',
      v_live_fp, v_baseline USING ERRCODE = '23514';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS internal_migrations.migration_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuidv7(),
  migration_id TEXT NOT NULL,
  migration_version TEXT NOT NULL,
  migration_run_id UUID NOT NULL DEFAULT uuidv7(),
  starting_schema_variant TEXT NOT NULL DEFAULT 'UNKNOWN',
  synthetic_batch_headers_created BIGINT NOT NULL DEFAULT 0 CHECK (synthetic_batch_headers_created >= 0),
  legacy_allocation_rows_assigned BIGINT NOT NULL DEFAULT 0 CHECK (legacy_allocation_rows_assigned >= 0),
  metadata_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_migration_audit_identity UNIQUE (migration_id, migration_version)
);
ALTER TABLE internal_migrations.migration_audit_logs OWNER TO app_owner;
REVOKE ALL ON TABLE internal_migrations.migration_audit_logs FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;
GRANT SELECT ON TABLE internal_migrations.migration_audit_logs TO sec_compliance_auditor;
CREATE UNIQUE INDEX IF NOT EXISTS uq_migration_audit_single_adoption
  ON internal_migrations.migration_audit_logs (migration_id)
  WHERE migration_id = 'LEGACY_BASELINE_ADOPTION';

DO $$
DECLARE
  v_baseline TEXT := current_setting('legacy_adoption.baseline', true);
  v_operator TEXT := current_setting('legacy_adoption.operator', true);
  v_approval_ref TEXT := current_setting('legacy_adoption.approval_ref', true);
  v_manifest_version TEXT := current_setting('legacy_adoption.manifest_version', true);
  v_manifest_sha256 TEXT := current_setting('legacy_adoption.manifest_sha256', true);
  v_live_fp TEXT;
  v_count BIGINT;
  v_owner TEXT;
BEGIN
  SELECT count(*) INTO v_count FROM internal_migrations.migration_audit_logs;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Legacy adoption aborted: audit records already exist' USING ERRCODE = '23514';
  END IF;

  SELECT r.rolname INTO v_owner
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
  WHERE n.nspname = 'internal_migrations' AND c.relname = 'migration_audit_logs' AND c.relkind IN ('r','p');
  IF v_owner IS DISTINCT FROM 'app_owner' THEN
    RAISE EXCEPTION 'Legacy adoption aborted: migration_audit_logs owner is %, expected app_owner',
      COALESCE(v_owner, 'NULL') USING ERRCODE = '23514';
  END IF;

  SELECT CASE
      WHEN NOT has_pab AND NOT has_peppers AND NOT has_events AND NOT has_holds AND NOT has_hmac THEN 'FRESH_DB_CHG_003'
      WHEN has_pab AND has_peppers AND NOT has_disp AND NOT has_events AND NOT has_holds AND NOT has_hmac THEN 'V1_0'
      WHEN has_pab AND has_peppers AND has_disp AND NOT has_evid AND NOT has_events AND NOT has_holds AND NOT has_hmac THEN 'V1_1'
      WHEN has_pab AND has_peppers AND has_disp AND has_evid AND has_events AND NOT has_holds AND NOT has_hmac THEN 'V1_2'
      WHEN has_pab AND has_peppers AND has_disp AND has_evid AND has_events AND has_holds AND has_hmac THEN 'V1_3'
      WHEN has_pab AND has_peppers AND has_disp AND has_evid AND has_events AND has_holds AND NOT has_hmac THEN 'V1_4_EQUIVALENT'
      ELSE 'UNKNOWN'
    END
  INTO v_live_fp
  FROM (
    SELECT
      pg_catalog.to_regclass('public.payment_allocation_batches') IS NOT NULL AS has_pab,
      pg_catalog.to_regclass('auth.tenant_closure_peppers') IS NOT NULL AS has_peppers,
      pg_catalog.to_regclass('auth.tenant_closure_disposition_events') IS NOT NULL AS has_events,
      pg_catalog.to_regclass('auth.financial_idempotency_legal_holds') IS NOT NULL AS has_holds,
      pg_catalog.to_regclass('auth.kms_evidence_signing_keys') IS NOT NULL AS has_hmac,
      EXISTS (
        SELECT 1 FROM pg_catalog.pg_attribute
        WHERE attrelid = COALESCE(pg_catalog.to_regclass('auth.tenant_closure_peppers')::oid, 0::oid)
          AND attname = 'disposition_state' AND NOT attisdropped
      ) AS has_disp,
      EXISTS (
        SELECT 1 FROM pg_catalog.pg_attribute
        WHERE attrelid = COALESCE(pg_catalog.to_regclass('auth.tenant_closure_peppers')::oid, 0::oid)
          AND attname = 'kms_destruction_evidence' AND NOT attisdropped
      ) AS has_evid
  ) s;

  IF v_live_fp IS DISTINCT FROM v_baseline THEN
    RAISE EXCEPTION 'Legacy adoption aborted: live catalog fingerprint % changed before commit (approved %)',
      v_live_fp, v_baseline USING ERRCODE = '23514';
  END IF;

  INSERT INTO internal_migrations.migration_audit_logs (
    migration_id, migration_version, starting_schema_variant, metadata_jsonb, executed_at
  ) VALUES (
    'LEGACY_BASELINE_ADOPTION', v_manifest_version, v_baseline,
    jsonb_build_object(
      'legacy_starting_fingerprint', v_baseline,
      'approved_baseline_id', v_baseline,
      'validated_approval_ref', v_approval_ref,
      'authenticated_operator_identity', v_operator,
      'manifest_version', v_manifest_version,
      'manifest_sha256', v_manifest_sha256
    ), NOW()
  );
END $$;
COMMIT;
`;
const res = spawnSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-X"], {
  input: sql,
  encoding: "utf8",
  env: psqlEnv
});
if (res.error) fail(res.error.message);
if (res.status !== 0) fail(res.stderr.trim() || res.stdout.trim(), res.status ?? 1);
console.log("Legacy baseline adoption committed.");
