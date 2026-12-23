# DB-CHG-007 (v1.4.8) — Final Consolidated Implementation-Ready Migration

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 3 → Phase 4 Implementation Readiness  
**Version:** 1.4.8 (Supersedes v1.4.2–v1.4.7)  
**Status:** APPROVED — FROZEN (Specification ready; Gate 2 runtime verification PENDING)  
**Last Updated:** 2026-12-23

**Artifact:** `DB-CHG-007 (v1.4.8)` (Consolidated final script superseding v1.4.2–v1.4.7; Phase 2 v1.3 and Phase 3 Activities 3.1–3.5 architectures remain **APPROVED — FROZEN**)

**Gate Status:** Migration Implementation Readiness complete; **Gate 2** remains **PENDING** execution and archival of all mandatory PostgreSQL 18 runtime verification suites (`ST-1–ST-7`, `P2/P3/P4-ALIGN-ST1`, `P3-ST1–P3-ST10`, `P4-ST1–P4-ST8`, `INT-ST1–INT-ST49`, `DB-CR22–DB-CR30`, `UI-ST1–UI-ST14`, `OPS-ST1–OPS-ST13`).

## 1. Stage A — Security Bootstrap (`DB-CHG-007 v1.4.8`)

- **Execution Principal:** `svc_sec_anchor_login` (dedicated direct connection, bypassing PgBouncer).

- **Ordering Rule:** Stage A must commit cleanly before Stage B is invoked.
```sql
-- ============================================================================
-- DB-CHG-007 v1.4.8 — STAGE A: SECURITY BOOTSTRAP
-- Principal: svc_sec_anchor_login
-- Prerequisite: sec_trust_anchor_owner & sec_compliance_auditor provisioned at
--               cluster bootstrap with USAGE, CREATE on schema auth granted to
--               sec_trust_anchor_owner.
-- ============================================================================
BEGIN;
SET LOCAL ROLE sec_trust_anchor_owner;

-- 1. Preflight: verify pgsodium detached Ed25519 verifier exists
DO $$
BEGIN
  IF pg_catalog.to_regprocedure('pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea)') IS NULL THEN
    RAISE EXCEPTION 'CR-16 abort: pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea) is required'
      USING ERRCODE = '23514';
  END IF;
END $$;

-- 2. Create or upgrade auth.kms_evidence_verification_keys (Finding 1 + R4)
CREATE TABLE IF NOT EXISTS auth.kms_evidence_verification_keys (
  kid               TEXT PRIMARY KEY,
  algorithm         TEXT NOT NULL DEFAULT 'Ed25519' CHECK (algorithm = 'Ed25519'),
  public_key_bytes  BYTEA NOT NULL CHECK (octet_length(public_key_bytes) = 32),
  key_state         TEXT NOT NULL DEFAULT 'ACTIVE_SIGNING',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  retired_at        TIMESTAMPTZ,
  revoked_at        TIMESTAMPTZ,
  revocation_reason TEXT
);

DO $$
DECLARE
  v_has_is_active      BOOLEAN;
  v_has_key_state      BOOLEAN;
  v_missing_retired_ts BIGINT;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = 'auth.kms_evidence_verification_keys'::regclass
      AND attname = 'is_active' AND attnum > 0 AND NOT attisdropped
  ) INTO v_has_is_active;

  SELECT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = 'auth.kms_evidence_verification_keys'::regclass
      AND attname = 'key_state' AND attnum > 0 AND NOT attisdropped
  ) INTO v_has_key_state;

  IF NOT v_has_key_state THEN
    ALTER TABLE auth.kms_evidence_verification_keys
      ADD COLUMN key_state         TEXT,
      ADD COLUMN IF NOT EXISTS revoked_at        TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS revocation_reason TEXT;
  ELSE
    ALTER TABLE auth.kms_evidence_verification_keys
      ADD COLUMN IF NOT EXISTS revoked_at        TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS revocation_reason TEXT;
  END IF;

  IF v_has_is_active THEN
    SELECT COUNT(*) INTO v_missing_retired_ts
    FROM auth.kms_evidence_verification_keys
    WHERE is_active = FALSE AND retired_at IS NULL;

    IF v_missing_retired_ts > 0 THEN
      RAISE EXCEPTION 'Finding 1 abort: % previously inactive Ed25519 keys lack a defensible retired_at timestamp; explicit migration disposition required',
        v_missing_retired_ts USING ERRCODE = '23514';
    END IF;

    UPDATE auth.kms_evidence_verification_keys
    SET key_state = CASE
      WHEN is_active = TRUE  THEN 'ACTIVE_SIGNING'
      WHEN is_active = FALSE THEN 'RETIRED_VERIFY_ONLY'
    END
    WHERE key_state IS NULL;

    -- R4: Explicit null-safe consistency validation between is_active and key_state before dropping is_active
    IF EXISTS (
      SELECT 1
      FROM auth.kms_evidence_verification_keys
      WHERE (is_active = TRUE  AND key_state IS DISTINCT FROM 'ACTIVE_SIGNING')
         OR (is_active = FALSE AND key_state IS DISTINCT FROM 'RETIRED_VERIFY_ONLY')
         OR is_active IS NULL
    ) THEN
      RAISE EXCEPTION 'R4 abort: legacy key-state consistency validation failed between is_active and key_state'
        USING ERRCODE = '23514';
    END IF;

    ALTER TABLE auth.kms_evidence_verification_keys DROP COLUMN is_active;
  END IF;

  ALTER TABLE auth.kms_evidence_verification_keys
    ALTER COLUMN key_state SET DEFAULT 'ACTIVE_SIGNING',
    ALTER COLUMN key_state SET NOT NULL;
END $$;

ALTER TABLE auth.kms_evidence_verification_keys
  DROP CONSTRAINT IF EXISTS chk_kevk_retired,
  DROP CONSTRAINT IF EXISTS chk_kevk_state;

ALTER TABLE auth.kms_evidence_verification_keys
  ADD CONSTRAINT chk_kevk_state CHECK (
    (key_state = 'ACTIVE_SIGNING' AND retired_at IS NULL AND revoked_at IS NULL AND revocation_reason IS NULL)
    OR (key_state = 'RETIRED_VERIFY_ONLY' AND retired_at IS NOT NULL AND revoked_at IS NULL AND revocation_reason IS NULL)
    OR (key_state = 'REVOKED_COMPROMISED' AND revoked_at IS NOT NULL AND NULLIF(trim(revocation_reason), '') IS NOT NULL)
  );

-- 3. Immutability, monotonic key-state transitions & TRUNCATE protection (OBS-02, OBS-03)
CREATE OR REPLACE FUNCTION auth.prevent_verification_key_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'auth.kms_evidence_verification_keys is append-only; % is prohibited', TG_OP
      USING ERRCODE = '42501';
  END IF;

  IF NEW.kid IS DISTINCT FROM OLD.kid
     OR NEW.algorithm IS DISTINCT FROM OLD.algorithm
     OR NEW.public_key_bytes IS DISTINCT FROM OLD.public_key_bytes THEN
    RAISE EXCEPTION 'Registered Ed25519 public key material is immutable' USING ERRCODE = '42501';
  END IF;

  IF OLD.key_state = 'REVOKED_COMPROMISED' AND NEW.key_state IS DISTINCT FROM 'REVOKED_COMPROMISED' THEN
    RAISE EXCEPTION 'REVOKED_COMPROMISED key % is terminal and cannot be reactivated or retired', OLD.kid
      USING ERRCODE = '23514';
  END IF;

  IF OLD.key_state = 'RETIRED_VERIFY_ONLY' AND NEW.key_state = 'ACTIVE_SIGNING' THEN
    RAISE EXCEPTION 'RETIRED_VERIFY_ONLY key % cannot be reactivated to ACTIVE_SIGNING', OLD.kid
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_kevk_immutable_pubkey ON auth.kms_evidence_verification_keys;
CREATE TRIGGER trg_kevk_immutable_pubkey
  BEFORE UPDATE OR DELETE ON auth.kms_evidence_verification_keys
  FOR EACH ROW EXECUTE FUNCTION auth.prevent_verification_key_mutation();

DROP TRIGGER IF EXISTS trg_kevk_block_truncate ON auth.kms_evidence_verification_keys;
CREATE TRIGGER trg_kevk_block_truncate
  BEFORE TRUNCATE ON auth.kms_evidence_verification_keys
  FOR EACH STATEMENT EXECUTE FUNCTION auth.prevent_verification_key_mutation();

REVOKE ALL ON TABLE auth.kms_evidence_verification_keys
  FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;

-- 4. Private core verifier + separated live vs. historical interfaces (Finding 2, OBS-01)
DROP FUNCTION IF EXISTS auth.verify_kms_evidence_envelope(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT, BOOLEAN);
DROP FUNCTION IF EXISTS auth.verify_kms_evidence_envelope(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT);

CREATE OR REPLACE FUNCTION auth._verify_kms_evidence_core(
  p_signed_envelope         TEXT,
  p_expected_school_id      UUID,
  p_expected_pepper_version SMALLINT,
  p_expected_operation_id   UUID,
  p_expected_kms_key_arn    TEXT,
  p_expected_operation_type TEXT,
  p_enforce_live_freshness  BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_parts       TEXT[];
  v_kid         TEXT;
  v_payload_b64 TEXT;
  v_sig_bytes   BYTEA;
  v_key_row     RECORD;
  v_signed_msg  BYTEA;
  v_env         JSONB;
  v_issued_at   TIMESTAMPTZ;
BEGIN
  IF p_signed_envelope IS NULL THEN
    RAISE EXCEPTION 'Missing signed KMS evidence envelope' USING ERRCODE = '42501';
  END IF;

  v_parts := string_to_array(p_signed_envelope, '.');
  IF array_length(v_parts, 1) IS DISTINCT FROM 4 OR v_parts[1] IS DISTINCT FROM 'v2' THEN
    RAISE EXCEPTION 'Malformed Ed25519 KMS evidence envelope' USING ERRCODE = '42501';
  END IF;

  v_kid         := v_parts[2];
  v_payload_b64 := v_parts[3];

  BEGIN
    v_sig_bytes := decode(v_parts[4], 'hex');
    v_env       := convert_from(decode(v_payload_b64, 'base64'), 'UTF8')::jsonb;
  EXCEPTION WHEN data_exception THEN
    RAISE EXCEPTION 'Invalid KMS evidence encoding' USING ERRCODE = '42501';
  END;

  IF octet_length(v_sig_bytes) IS DISTINCT FROM 64 OR jsonb_typeof(v_env) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid Ed25519 signature length or JSON type' USING ERRCODE = '42501';
  END IF;

  BEGIN
    v_issued_at := (v_env->>'issuedAt')::timestamptz;
  EXCEPTION WHEN data_exception THEN
    RAISE EXCEPTION 'Malformed KMS evidence issuedAt' USING ERRCODE = '23514';
  END;

  IF v_issued_at IS NULL THEN
    RAISE EXCEPTION 'Missing KMS evidence issuedAt' USING ERRCODE = '23514';
  END IF;

  SELECT k.public_key_bytes, k.key_state, k.retired_at
  INTO v_key_row
  FROM auth.kms_evidence_verification_keys k
  WHERE k.kid = v_kid AND k.algorithm = 'Ed25519';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown Ed25519 KMS verification key %', v_kid USING ERRCODE = '42501';
  END IF;

  IF v_key_row.key_state = 'REVOKED_COMPROMISED' THEN
    RAISE EXCEPTION 'KMS verification key % was revoked due to compromise', v_kid USING ERRCODE = '42501';
  ELSIF v_key_row.key_state = 'RETIRED_VERIFY_ONLY' AND v_issued_at > v_key_row.retired_at THEN
    RAISE EXCEPTION 'Envelope issuedAt (%) postdates retirement of key % (%)', v_issued_at, v_kid, v_key_row.retired_at
      USING ERRCODE = '42501';
  END IF;

  IF p_enforce_live_freshness THEN
    IF v_issued_at < NOW() - INTERVAL '15 minutes' OR v_issued_at > NOW() + INTERVAL '5 seconds' THEN
      RAISE EXCEPTION 'Expired or future-dated live KMS evidence timestamp' USING ERRCODE = '23514';
    END IF;
  END IF;

  v_signed_msg := convert_to('v2.' || v_kid || '.' || v_payload_b64, 'UTF8');
  IF pgsodium.crypto_sign_verify_detached(v_sig_bytes, v_signed_msg, v_key_row.public_key_bytes) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Invalid Ed25519 KMS evidence signature' USING ERRCODE = '42501';
  END IF;

  IF NULLIF(v_env->>'schoolId', '')::uuid IS DISTINCT FROM p_expected_school_id
     OR NULLIF(v_env->>'pepperVersion', '')::smallint IS DISTINCT FROM p_expected_pepper_version
     OR NULLIF(v_env->>'dispositionOperationId', '')::uuid IS DISTINCT FROM p_expected_operation_id
     OR v_env->>'kmsKeyArn' IS DISTINCT FROM p_expected_kms_key_arn
     OR v_env->>'operationType' IS DISTINCT FROM p_expected_operation_type
     OR NULLIF(v_env->>'awsRequestId', '') IS NULL THEN
    RAISE EXCEPTION 'KMS evidence envelope binding mismatch' USING ERRCODE = '23514';
  END IF;

  RETURN v_env;
END;
$$;
REVOKE ALL ON FUNCTION auth._verify_kms_evidence_core(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT, BOOLEAN)
  FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor;

CREATE OR REPLACE FUNCTION auth.verify_kms_evidence_live(
  p_signed_envelope         TEXT,
  p_expected_school_id      UUID,
  p_expected_pepper_version SMALLINT,
  p_expected_operation_id   UUID,
  p_expected_kms_key_arn    TEXT,
  p_expected_operation_type TEXT
)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT auth._verify_kms_evidence_core(
    p_signed_envelope, p_expected_school_id, p_expected_pepper_version,
    p_expected_operation_id, p_expected_kms_key_arn, p_expected_operation_type, TRUE
  );
$$;
REVOKE ALL ON FUNCTION auth.verify_kms_evidence_live(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT)
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor;
GRANT EXECUTE ON FUNCTION auth.verify_kms_evidence_live(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT) TO app_owner;

CREATE OR REPLACE FUNCTION auth.verify_kms_evidence_historical(
  p_signed_envelope         TEXT,
  p_expected_school_id      UUID,
  p_expected_pepper_version SMALLINT,
  p_expected_operation_id   UUID,
  p_expected_kms_key_arn    TEXT,
  p_expected_operation_type TEXT
)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT auth._verify_kms_evidence_core(
    p_signed_envelope, p_expected_school_id, p_expected_pepper_version,
    p_expected_operation_id, p_expected_kms_key_arn, p_expected_operation_type, FALSE
  );
$$;
REVOKE ALL ON FUNCTION auth.verify_kms_evidence_historical(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT)
  FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;
GRANT EXECUTE ON FUNCTION auth.verify_kms_evidence_historical(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT) TO sec_compliance_auditor;

COMMIT;

```
## 2. Stage B — Self-Contained Application Migration (`DB-CHG-007 v1.4.8`)

- **Execution Principal:** `svc_migrator_login` (dedicated direct connection, bypassing PgBouncer).

- **Supported Starting Fingerprints:** `FRESH_DB_CHG_003`, `V1_0`, `V1_1`, `V1_2`, `V1_3`, `V1_4_EQUIVALENT`.
```sql
-- ============================================================================
-- DB-CHG-007 v1.4.8 — STAGE B: SELF-CONTAINED APPLICATION MIGRATION
-- Principal: svc_migrator_login
-- Prerequisite: Stage A (v1.4.8) committed cleanly.
-- ============================================================================
BEGIN;
SET LOCAL ROLE app_owner;

-- 1. Verify Stage A committed + Exact Catalog Fingerprint Detection (R5, R2)
DO $$
DECLARE
  v_missing_prereq TEXT;
  v_has_pab        BOOLEAN := (pg_catalog.to_regclass('public.payment_allocation_batches') IS NOT NULL);
  v_has_peppers    BOOLEAN := (pg_catalog.to_regclass('auth.tenant_closure_peppers') IS NOT NULL);
  v_has_events     BOOLEAN := (pg_catalog.to_regclass('auth.tenant_closure_disposition_events') IS NOT NULL);
  v_has_holds      BOOLEAN := (pg_catalog.to_regclass('auth.financial_idempotency_legal_holds') IS NOT NULL);
  v_has_hmac_tbl   BOOLEAN := (pg_catalog.to_regclass('auth.kms_evidence_signing_keys') IS NOT NULL);
  v_has_disp_col   BOOLEAN := FALSE;
  v_has_evid_col   BOOLEAN := FALSE;
  v_start_variant  TEXT;
BEGIN
  IF pg_catalog.to_regclass('auth.kms_evidence_verification_keys') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_class c
       INNER JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
       WHERE c.oid = 'auth.kms_evidence_verification_keys'::regclass
         AND r.rolname = 'sec_trust_anchor_owner'
     )
     OR EXISTS (
       SELECT 1 FROM pg_catalog.pg_attribute
       WHERE attrelid = 'auth.kms_evidence_verification_keys'::regclass AND attname = 'is_active' AND NOT attisdropped
     )
     OR pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,text,text)') IS NULL
     OR pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,text,text)') IS NULL THEN
    RAISE EXCEPTION 'R5 abort: Stage A (Security Bootstrap) has not committed cleanly; aborting Stage B'
      USING ERRCODE = '23514';
  END IF;

  WITH prereq(rel) AS (
    VALUES ('public.school_tenants'), ('public.verified_payments'), ('public.tenant_memberships'),
           ('public.payment_allocations'), ('public.financial_operation_idempotency'), ('public.outbox_events')
  )
  SELECT string_agg(p.rel, ', ') INTO v_missing_prereq FROM prereq p WHERE pg_catalog.to_regclass(p.rel) IS NULL;
  IF v_missing_prereq IS NOT NULL THEN
    RAISE EXCEPTION 'R2 abort: missing DB-CHG-003 baseline tables: %', v_missing_prereq USING ERRCODE = '23514';
  END IF;

  IF v_has_peppers THEN
    SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid = 'auth.tenant_closure_peppers'::regclass AND attname = 'disposition_state' AND NOT attisdropped) INTO v_has_disp_col;
    SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid = 'auth.tenant_closure_peppers'::regclass AND attname = 'kms_destruction_evidence' AND NOT attisdropped) INTO v_has_evid_col;
  END IF;

  IF NOT v_has_pab AND NOT v_has_peppers AND NOT v_has_events AND NOT v_has_holds AND NOT v_has_hmac_tbl THEN
    v_start_variant := 'FRESH_DB_CHG_003';
  ELSIF v_has_pab AND v_has_peppers AND NOT v_has_disp_col AND NOT v_has_events AND NOT v_has_holds AND NOT v_has_hmac_tbl THEN
    v_start_variant := 'V1_0';
  ELSIF v_has_pab AND v_has_peppers AND v_has_disp_col AND NOT v_has_evid_col AND NOT v_has_events AND NOT v_has_holds AND NOT v_has_hmac_tbl THEN
    v_start_variant := 'V1_1';
  ELSIF v_has_pab AND v_has_peppers AND v_has_disp_col AND v_has_evid_col AND v_has_events AND NOT v_has_holds AND NOT v_has_hmac_tbl THEN
    v_start_variant := 'V1_2';
  ELSIF v_has_pab AND v_has_peppers AND v_has_disp_col AND v_has_evid_col AND v_has_events AND v_has_holds AND v_has_hmac_tbl THEN
    v_start_variant := 'V1_3';
  ELSIF v_has_pab AND v_has_peppers AND v_has_disp_col AND v_has_evid_col AND v_has_events AND v_has_holds AND NOT v_has_hmac_tbl THEN
    v_start_variant := 'V1_4_EQUIVALENT';
  ELSE
    RAISE EXCEPTION 'R2 abort: unrecognized partial DB-CHG-007 catalog fingerprint (pab=%, peppers=%, disp=%, evid=%, events=%, holds=%, hmac=%)',
      v_has_pab, v_has_peppers, v_has_disp_col, v_has_evid_col, v_has_events, v_has_holds, v_has_hmac_tbl
      USING ERRCODE = '23514';
  END IF;

  PERFORM set_config('app.migration_start_variant', v_start_variant, true);
END $$;

DROP TABLE IF EXISTS auth.kms_evidence_signing_keys;

-- 2. Establish append-only helper & migration audit log
CREATE OR REPLACE FUNCTION public.prevent_append_only_mutation()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  RAISE EXCEPTION 'Table %.% is append-only; % is prohibited', TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP USING ERRCODE = '42501';
END;
$$;
ALTER FUNCTION public.prevent_append_only_mutation() OWNER TO app_owner;

CREATE TABLE IF NOT EXISTS internal_migrations.migration_audit_logs (
  id                              UUID PRIMARY KEY DEFAULT uuidv7(),
  migration_id                    TEXT NOT NULL,
  migration_version               TEXT NOT NULL,
  migration_run_id                UUID NOT NULL,
  starting_schema_variant         TEXT NOT NULL,
  synthetic_batch_headers_created BIGINT NOT NULL DEFAULT 0 CHECK (synthetic_batch_headers_created >= 0),
  legacy_allocation_rows_assigned BIGINT NOT NULL DEFAULT 0 CHECK (legacy_allocation_rows_assigned >= 0),
  metadata_jsonb                  JSONB NOT NULL DEFAULT '{}'::jsonb,
  executed_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE internal_migrations.migration_audit_logs ADD COLUMN IF NOT EXISTS starting_schema_variant TEXT NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE internal_migrations.migration_audit_logs OWNER TO app_owner;
REVOKE ALL ON TABLE internal_migrations.migration_audit_logs
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;

-- 3. Lock target tables & create/upgrade payment_allocation_batches + payment_allocations (R3)
LOCK TABLE public.financial_operation_idempotency, public.payment_allocations IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid = 'public.payment_allocations'::regclass AND attname = 'batch_id' AND attnum > 0 AND NOT attisdropped) THEN
    RAISE EXCEPTION 'Unratified column payment_allocations.batch_id detected; canonical column is allocation_batch_id' USING ERRCODE = '23514';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.payment_allocation_batches (
  id                           UUID PRIMARY KEY DEFAULT uuidv7(),
  school_id                    UUID NOT NULL,
  verified_payment_id          UUID NOT NULL,
  created_by_membership_id     UUID NOT NULL,
  expected_allocation_count    INTEGER NOT NULL CHECK (expected_allocation_count >= 1),
  total_allocated_minor        BIGINT NOT NULL CHECK (total_allocated_minor > 0),
  is_synthetic_migration_batch BOOLEAN NOT NULL DEFAULT FALSE,
  created_xid                  xid8 NOT NULL DEFAULT pg_current_xact_id(),
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pab_school_id_payment UNIQUE (school_id, id, verified_payment_id),
  CONSTRAINT fk_pab_school_tenant FOREIGN KEY (school_id) REFERENCES public.school_tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_pab_verified_payment FOREIGN KEY (school_id, verified_payment_id) REFERENCES public.verified_payments (school_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_pab_creator_membership FOREIGN KEY (school_id, created_by_membership_id) REFERENCES public.tenant_memberships (school_id, id) ON DELETE RESTRICT
);
ALTER TABLE public.payment_allocation_batches ADD COLUMN IF NOT EXISTS is_synthetic_migration_batch BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.payment_allocation_batches OWNER TO app_owner;
CREATE INDEX IF NOT EXISTS idx_pab_school_payment_created ON public.payment_allocation_batches (school_id, verified_payment_id, created_at DESC);
REVOKE ALL ON TABLE public.payment_allocation_batches FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;
GRANT SELECT, INSERT ON TABLE public.payment_allocation_batches TO app_runtime;
GRANT SELECT ON TABLE public.payment_allocation_batches TO app_event_consumer;
ALTER TABLE public.payment_allocation_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_pab_tenant_select ON public.payment_allocation_batches;
DROP POLICY IF EXISTS pol_pab_tenant_insert ON public.payment_allocation_batches;
CREATE POLICY pol_pab_tenant_select ON public.payment_allocation_batches FOR SELECT TO app_runtime, app_event_consumer
  USING (school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
CREATE POLICY pol_pab_tenant_insert ON public.payment_allocation_batches FOR INSERT TO app_runtime
  WITH CHECK (school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid AND is_synthetic_migration_batch = FALSE);

-- R3: Verify columns, PK, Unique, Index, Ownership AND full FK semantics (confrelid, conkey, confkey, confdeltype='r')
DO $$
DECLARE
  v_fail TEXT;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c INNER JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
    WHERE c.oid = 'public.payment_allocation_batches'::regclass AND r.rolname = 'app_owner'
  ) THEN
    RAISE EXCEPTION 'R3 abort: public.payment_allocation_batches is not owned by app_owner' USING ERRCODE = '23514';
  END IF;

  WITH req_cols(col, typ) AS (
    VALUES ('id','uuid'), ('school_id','uuid'), ('verified_payment_id','uuid'),
           ('created_by_membership_id','uuid'), ('expected_allocation_count','integer'),
           ('total_allocated_minor','bigint'), ('is_synthetic_migration_batch','boolean'),
           ('created_xid','xid8'), ('created_at','timestamp with time zone')
  )
  SELECT string_agg(rc.col, ', ') INTO v_fail
  FROM req_cols rc
  LEFT JOIN pg_catalog.pg_attribute a
    ON a.attrelid = 'public.payment_allocation_batches'::regclass
   AND a.attname = rc.col AND a.attnum > 0 AND NOT a.attisdropped
  WHERE a.attname IS NULL OR format_type(a.atttypid, a.atttypmod) <> rc.typ OR NOT a.attnotnull;

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'R3 abort: public.payment_allocation_batches column/type/nullability mismatch: %', v_fail USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint c
    WHERE c.conrelid = 'public.payment_allocation_batches'::regclass AND c.contype = 'p' AND c.convalidated = TRUE
      AND (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord)
           JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum) = ARRAY['id']::text[]
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint c
    WHERE c.conrelid = 'public.payment_allocation_batches'::regclass AND c.conname = 'uq_pab_school_id_payment'
      AND c.contype = 'u' AND c.convalidated = TRUE
      AND (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord)
           JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum) = ARRAY['school_id','id','verified_payment_id']::text[]
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_index i INNER JOIN pg_catalog.pg_class ic ON ic.oid = i.indexrelid
    WHERE i.indrelid = 'public.payment_allocation_batches'::regclass AND ic.relname = 'idx_pab_school_payment_created'
      AND i.indisvalid AND i.indisready
  ) THEN
    RAISE EXCEPTION 'R3 abort: public.payment_allocation_batches PK, unique constraint, or index missing/invalid' USING ERRCODE = '23514';
  END IF;

  WITH req_fks(cname, src_cols, ref_rel, ref_cols) AS (
    VALUES
      ('fk_pab_school_tenant',      ARRAY['school_id'],                            'public.school_tenants',     ARRAY['id']),
      ('fk_pab_verified_payment',   ARRAY['school_id','verified_payment_id'],      'public.verified_payments',  ARRAY['school_id','id']),
      ('fk_pab_creator_membership', ARRAY['school_id','created_by_membership_id'], 'public.tenant_memberships', ARRAY['school_id','id'])
  )
  SELECT string_agg(rf.cname, ', ') INTO v_fail
  FROM req_fks rf
  LEFT JOIN pg_catalog.pg_constraint c
    ON c.conrelid = 'public.payment_allocation_batches'::regclass
   AND c.conname = rf.cname AND c.contype = 'f' AND c.convalidated = TRUE
   AND c.confrelid = pg_catalog.to_regclass(rf.ref_rel)
   AND c.confdeltype = 'r'
   AND (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord)
        JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum) = rf.src_cols
   AND (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(c.confkey) WITH ORDINALITY k(attnum, ord)
        JOIN pg_catalog.pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.attnum) = rf.ref_cols
  WHERE c.oid IS NULL;

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'R3 abort: public.payment_allocation_batches FK semantics mismatch on: %', v_fail USING ERRCODE = '23514';
  END IF;
END $$;

-- Synthetic legacy backfill, zero-NULL assertion & migration audit
DROP TRIGGER IF EXISTS trg_pa_immutable_batch_identity ON public.payment_allocations;
DROP TRIGGER IF EXISTS trg_pa_immutable_batch_and_amount ON public.payment_allocations;
DROP FUNCTION IF EXISTS public.prevent_allocation_batch_reparenting();
ALTER TABLE public.payment_allocations ADD COLUMN IF NOT EXISTS allocation_batch_id UUID;

DO $$
DECLARE
  v_run_id        UUID := uuidv7();
  v_start_variant TEXT := current_setting('app.migration_start_variant', true);
  v_batches_made  BIGINT := 0;
  v_rows_linked   BIGINT := 0;
  v_null_remain   BIGINT := 0;
BEGIN
  WITH legacy_groups AS (
    SELECT pa.school_id, pa.verified_payment_id, pa.created_by_membership_id, pa.created_at,
           COUNT(*)::integer AS alloc_count, SUM(pa.amount_minor) AS total_minor, uuidv7() AS new_batch_id
    FROM public.payment_allocations pa WHERE pa.allocation_batch_id IS NULL
    GROUP BY pa.school_id, pa.verified_payment_id, pa.created_by_membership_id, pa.created_at
  ),
  inserted_batches AS (
    INSERT INTO public.payment_allocation_batches (
      id, school_id, verified_payment_id, created_by_membership_id,
      expected_allocation_count, total_allocated_minor, is_synthetic_migration_batch, created_at
    )
    SELECT lg.new_batch_id, lg.school_id, lg.verified_payment_id, lg.created_by_membership_id,
           lg.alloc_count, lg.total_minor, TRUE, lg.created_at
    FROM legacy_groups lg
    RETURNING id, school_id, verified_payment_id, created_by_membership_id, created_at
  ),
  updated_allocs AS (
    UPDATE public.payment_allocations pa SET allocation_batch_id = ib.id
    FROM inserted_batches ib
    WHERE pa.allocation_batch_id IS NULL AND pa.school_id = ib.school_id
      AND pa.verified_payment_id = ib.verified_payment_id
      AND pa.created_by_membership_id = ib.created_by_membership_id AND pa.created_at = ib.created_at
    RETURNING pa.id
  )
  SELECT (SELECT COUNT(*) FROM inserted_batches), (SELECT COUNT(*) FROM updated_allocs) INTO v_batches_made, v_rows_linked;

  SELECT COUNT(*) INTO v_null_remain FROM public.payment_allocations WHERE allocation_batch_id IS NULL;
  IF v_null_remain > 0 THEN
    RAISE EXCEPTION 'Backfill abort: % payment_allocations rows still have NULL allocation_batch_id', v_null_remain USING ERRCODE = '23514';
  END IF;

  INSERT INTO internal_migrations.migration_audit_logs (
    migration_id, migration_version, migration_run_id, starting_schema_variant,
    synthetic_batch_headers_created, legacy_allocation_rows_assigned, metadata_jsonb, executed_at
  ) VALUES (
    'DB-CHG-007', '1.4.8', v_run_id, v_start_variant, v_batches_made, v_rows_linked,
    jsonb_build_object('note', 'Synthetic migration batches only; self-contained Stage B execution'), NOW()
  );
END $$;

ALTER TABLE public.payment_allocations DROP CONSTRAINT IF EXISTS fk_pa_allocation_batch;
ALTER TABLE public.payment_allocations
  ALTER COLUMN allocation_batch_id SET NOT NULL,
  ADD CONSTRAINT fk_pa_allocation_batch
    FOREIGN KEY (school_id, allocation_batch_id, verified_payment_id)
    REFERENCES public.payment_allocation_batches (school_id, id, verified_payment_id)
    MATCH FULL ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_pa_school_batch ON public.payment_allocations (school_id, allocation_batch_id, id ASC);
REVOKE DELETE, TRUNCATE ON TABLE public.payment_allocations FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;

-- Recreate ALL 3 allocation trigger functions & ALL 7 allocation triggers
CREATE OR REPLACE FUNCTION public.prevent_allocation_immutable_mutation() RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NEW.school_id IS DISTINCT FROM OLD.school_id OR NEW.allocation_batch_id IS DISTINCT FROM OLD.allocation_batch_id
     OR NEW.verified_payment_id IS DISTINCT FROM OLD.verified_payment_id OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
     OR NEW.amount_minor IS DISTINCT FROM OLD.amount_minor OR NEW.created_by_membership_id IS DISTINCT FROM OLD.created_by_membership_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Committed payment_allocations batch identity and amount columns are immutable; use a reversal operation' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END; $$;
ALTER FUNCTION public.prevent_allocation_immutable_mutation() OWNER TO app_owner;

CREATE OR REPLACE FUNCTION public.enforce_allocation_same_tx_batch() RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_batch_xid xid8;
BEGIN
  SELECT pab.created_xid INTO v_batch_xid FROM public.payment_allocation_batches pab
  WHERE pab.school_id = NEW.school_id AND pab.id = NEW.allocation_batch_id AND pab.verified_payment_id = NEW.verified_payment_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Allocation batch % not found', NEW.allocation_batch_id USING ERRCODE = '23503'; END IF;
  IF v_batch_xid IS DISTINCT FROM pg_current_xact_id() THEN RAISE EXCEPTION 'Cannot add allocation row to committed batch %', NEW.allocation_batch_id USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END; $$;
ALTER FUNCTION public.enforce_allocation_same_tx_batch() OWNER TO app_owner;

CREATE OR REPLACE FUNCTION public.verify_allocation_batch_completeness() RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_cnt INTEGER; v_sum BIGINT;
BEGIN
  SELECT COUNT(*)::integer, COALESCE(SUM(pa.amount_minor), 0) INTO v_cnt, v_sum FROM public.payment_allocations pa
  WHERE pa.school_id = NEW.school_id AND pa.allocation_batch_id = NEW.id AND pa.verified_payment_id = NEW.verified_payment_id;
  IF v_cnt IS DISTINCT FROM NEW.expected_allocation_count OR v_sum IS DISTINCT FROM NEW.total_allocated_minor THEN
    RAISE EXCEPTION 'Allocation batch % incomplete at COMMIT', NEW.id USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END; $$;
ALTER FUNCTION public.verify_allocation_batch_completeness() OWNER TO app_owner;

DROP TRIGGER IF EXISTS trg_immutable_pab_ud ON public.payment_allocation_batches;
CREATE TRIGGER trg_immutable_pab_ud BEFORE UPDATE OR DELETE ON public.payment_allocation_batches FOR EACH ROW EXECUTE FUNCTION public.prevent_append_only_mutation();
DROP TRIGGER IF EXISTS trg_immutable_pab_trunc ON public.payment_allocation_batches;
CREATE TRIGGER trg_immutable_pab_trunc BEFORE TRUNCATE ON public.payment_allocation_batches FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_append_only_mutation();
DROP TRIGGER IF EXISTS trg_pab_verify_batch_completeness ON public.payment_allocation_batches;
CREATE CONSTRAINT TRIGGER trg_pab_verify_batch_completeness AFTER INSERT ON public.payment_allocation_batches DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.verify_allocation_batch_completeness();
CREATE TRIGGER trg_pa_immutable_batch_and_amount BEFORE UPDATE ON public.payment_allocations FOR EACH ROW EXECUTE FUNCTION public.prevent_allocation_immutable_mutation();
DROP TRIGGER IF EXISTS trg_pa_block_delete ON public.payment_allocations;
CREATE TRIGGER trg_pa_block_delete BEFORE DELETE ON public.payment_allocations FOR EACH ROW EXECUTE FUNCTION public.prevent_append_only_mutation();
DROP TRIGGER IF EXISTS trg_pa_block_truncate ON public.payment_allocations;
CREATE TRIGGER trg_pa_block_truncate BEFORE TRUNCATE ON public.payment_allocations FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_append_only_mutation();
DROP TRIGGER IF EXISTS trg_pa_enforce_same_tx_batch ON public.payment_allocations;
CREATE TRIGGER trg_pa_enforce_same_tx_batch BEFORE INSERT ON public.payment_allocations FOR EACH ROW EXECUTE FUNCTION public.enforce_allocation_same_tx_batch();

-- 4. R1-A through R1-H: auth.tenant_closure_disposition_events Hardening & Complete Catalog Verification
CREATE TABLE IF NOT EXISTS auth.tenant_closure_disposition_events (
  id                       UUID PRIMARY KEY DEFAULT uuidv7(),
  school_id                UUID NOT NULL,
  pepper_version           SMALLINT NOT NULL CONSTRAINT chk_tcde_pepper_version_pos CHECK (pepper_version >= 1),
  disposition_operation_id UUID,
  kms_key_arn              TEXT NOT NULL,
  event_type               TEXT NOT NULL,
  evidence_jsonb           JSONB NOT NULL DEFAULT '{}'::jsonb,
  recorded_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_tcde_school_tenant
    FOREIGN KEY (school_id) REFERENCES public.school_tenants (id) ON DELETE RESTRICT
);

ALTER TABLE auth.tenant_closure_disposition_events OWNER TO app_owner;

ALTER TABLE auth.tenant_closure_disposition_events
  DROP CONSTRAINT IF EXISTS tenant_closure_disposition_events_event_type_check,
  DROP CONSTRAINT IF EXISTS chk_tcde_event_type;

ALTER TABLE auth.tenant_closure_disposition_events
  ADD CONSTRAINT chk_tcde_event_type CHECK (event_type IN (
    'DISPOSITION_ELIGIBLE', 'KMS_DELETION_SCHEDULED', 'KMS_DELETION_CANCELLED',
    'KMS_KEY_DESTROYED', 'KMS_CANCELLATION_FAILED_KEY_ALREADY_DESTROYED', 'DISPOSITION_COMPLETED',
    'LEGAL_HOLD_REGISTERED', 'LEGAL_HOLD_RELEASED',
    'DISPOSITION_ABORTED_BY_LEGAL_HOLD', 'LEGAL_HOLD_ARRIVED_POST_KMS_DESTRUCTION'
  ));

CREATE INDEX IF NOT EXISTS idx_tcde_school_pepper_recorded
  ON auth.tenant_closure_disposition_events (school_id, pepper_version, recorded_at DESC);

-- Self-healing table-level privilege hardening (Option A — R1-G)
REVOKE ALL ON TABLE auth.tenant_closure_disposition_events
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;

ALTER TABLE auth.tenant_closure_disposition_events ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_immutable_tcde_ud ON auth.tenant_closure_disposition_events;
CREATE TRIGGER trg_immutable_tcde_ud
  BEFORE UPDATE OR DELETE ON auth.tenant_closure_disposition_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_append_only_mutation();

DROP TRIGGER IF EXISTS trg_immutable_tcde_trunc ON auth.tenant_closure_disposition_events;
CREATE TRIGGER trg_immutable_tcde_trunc
  BEFORE TRUNCATE ON auth.tenant_closure_disposition_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_append_only_mutation();

-- R1-A through R1-H Fail-Closed Catalog Verification
DO $$
DECLARE
  v_rel_oid           OID := pg_catalog.to_regclass('auth.tenant_closure_disposition_events');
  v_ref_oid           OID;
  v_fail              TEXT;
  v_extra_cols        TEXT;
  v_live_col_count    INTEGER;
  v_expected_evt_expr TEXT;
  v_actual_evt_expr   TEXT;
  v_expected_pv_expr  TEXT;
  v_ref_indoption     INT2[];
  v_ref_indclass      OID[];
  v_ref_indcollation  OID[];
BEGIN
  IF v_rel_oid IS NULL THEN
    RAISE EXCEPTION 'R1 abort: auth.tenant_closure_disposition_events does not exist' USING ERRCODE = '23514';
  END IF;

  -- Build canonical PG 18 reference table & index in pg_temp (defaults, CHECKs, and index metadata)
  DROP TABLE IF EXISTS pg_temp._audit_ref_tcde;
  CREATE TEMP TABLE _audit_ref_tcde (
    id                       UUID PRIMARY KEY DEFAULT uuidv7(),
    school_id                UUID NOT NULL,
    pepper_version           SMALLINT NOT NULL CONSTRAINT _ref_chk_pepper CHECK (pepper_version >= 1),
    disposition_operation_id UUID,
    kms_key_arn              TEXT NOT NULL,
    event_type               TEXT NOT NULL CONSTRAINT _ref_chk_event CHECK (event_type IN (
      'DISPOSITION_ELIGIBLE', 'KMS_DELETION_SCHEDULED', 'KMS_DELETION_CANCELLED',
      'KMS_KEY_DESTROYED', 'KMS_CANCELLATION_FAILED_KEY_ALREADY_DESTROYED', 'DISPOSITION_COMPLETED',
      'LEGAL_HOLD_REGISTERED', 'LEGAL_HOLD_RELEASED',
      'DISPOSITION_ABORTED_BY_LEGAL_HOLD', 'LEGAL_HOLD_ARRIVED_POST_KMS_DESTRUCTION'
    )),
    evidence_jsonb           JSONB NOT NULL DEFAULT '{}'::jsonb,
    recorded_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
  ) ON COMMIT DROP;

  CREATE INDEX _ref_tcde_idx
    ON pg_temp._audit_ref_tcde (school_id ASC, pepper_version ASC, recorded_at DESC);

  v_ref_oid := 'pg_temp._audit_ref_tcde'::regclass;

  -- [1] Ownership & RLS Enabled
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class c
    INNER JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
    WHERE c.oid = v_rel_oid
      AND r.rolname = 'app_owner'
      AND c.relrowsecurity = TRUE
  ) THEN
    RAISE EXCEPTION 'R1 abort: auth.tenant_closure_disposition_events must be owned by app_owner with RLS enabled'
      USING ERRCODE = '23514';
  END IF;

  -- [2] R1-D: Verify ZERO RLS policies exist (strict app_owner-only posture)
  SELECT string_agg(p.polname, ', ') INTO v_fail
  FROM pg_catalog.pg_policy p
  WHERE p.polrelid = v_rel_oid;

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'R1-D abort: unexpected RLS policies exist on auth.tenant_closure_disposition_events: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  -- [3] R1-E: Exact 8-column contract (reject any unexpected additional live columns)
  SELECT COUNT(*)::integer INTO v_live_col_count
  FROM pg_catalog.pg_attribute a
  WHERE a.attrelid = v_rel_oid AND a.attnum > 0 AND NOT a.attisdropped;

  SELECT string_agg(a.attname, ', ') INTO v_extra_cols
  FROM pg_catalog.pg_attribute a
  WHERE a.attrelid = v_rel_oid
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND a.attname NOT IN (
      'id', 'school_id', 'pepper_version', 'disposition_operation_id',
      'kms_key_arn', 'event_type', 'evidence_jsonb', 'recorded_at'
    );

  IF v_live_col_count <> 8 OR v_extra_cols IS NOT NULL THEN
    RAISE EXCEPTION 'R1-E abort: auth.tenant_closure_disposition_events must have exactly 8 live columns (found %, extra: %)',
      v_live_col_count, COALESCE(v_extra_cols, 'NONE')
      USING ERRCODE = '23514';
  END IF;

  -- [4] R1-B: Exact columns, data types, nullability AND canonical default expressions via pg_get_expr()
  SELECT string_agg(ra.attname, ', ') INTO v_fail
  FROM pg_catalog.pg_attribute ra
  LEFT JOIN pg_catalog.pg_attrdef rd
    ON rd.adrelid = ra.attrelid AND rd.adnum = ra.attnum
  LEFT JOIN pg_catalog.pg_attribute aa
    ON aa.attrelid = v_rel_oid AND aa.attname = ra.attname AND aa.attnum > 0 AND NOT aa.attisdropped
  LEFT JOIN pg_catalog.pg_attrdef ad
    ON ad.adrelid = aa.attrelid AND ad.adnum = aa.attnum
  WHERE ra.attrelid = v_ref_oid
    AND ra.attnum > 0
    AND NOT ra.attisdropped
    AND (
      aa.attname IS NULL
      OR format_type(aa.atttypid, aa.atttypmod) IS DISTINCT FROM format_type(ra.atttypid, ra.atttypmod)
      OR aa.attnotnull IS DISTINCT FROM ra.attnotnull
      OR pg_catalog.pg_get_expr(ad.adbin, ad.adrelid) IS DISTINCT FROM pg_catalog.pg_get_expr(rd.adbin, rd.adrelid)
    );

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'R1-B abort: column type, nullability, or default expression mismatch on: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  -- [5] Primary Key: exact (id), validated
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint c
    WHERE c.conrelid = v_rel_oid AND c.contype = 'p' AND c.convalidated = TRUE
      AND (
        SELECT array_agg(a.attname::text ORDER BY k.ord)
        FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord)
        INNER JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
      ) = ARRAY['id']::text[]
  ) THEN
    RAISE EXCEPTION 'R1 abort: auth.tenant_closure_disposition_events primary key is not validated (id)'
      USING ERRCODE = '23514';
  END IF;

  -- [6] Foreign Key: school_id -> public.school_tenants(id) ON DELETE RESTRICT (confdeltype = 'r'), validated
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint c
    WHERE c.conrelid = v_rel_oid
      AND c.contype = 'f'
      AND c.convalidated = TRUE
      AND c.confrelid = 'public.school_tenants'::regclass
      AND c.confdeltype = 'r'
      AND (
        SELECT array_agg(a.attname::text ORDER BY k.ord)
        FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord)
        INNER JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
      ) = ARRAY['school_id']::text[]
      AND (
        SELECT array_agg(a.attname::text ORDER BY k.ord)
        FROM unnest(c.confkey) WITH ORDINALITY k(attnum, ord)
        INNER JOIN pg_catalog.pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.attnum
      ) = ARRAY['id']::text[]
  ) THEN
    RAISE EXCEPTION 'R1 abort: auth.tenant_closure_disposition_events missing validated FK school_id -> public.school_tenants(id) ON DELETE RESTRICT'
      USING ERRCODE = '23514';
  END IF;

  -- [7a] Event-Type CHECK Constraint: validated & matches canonical allowed event-type list
  SELECT pg_catalog.pg_get_constraintdef(c.oid) INTO v_expected_evt_expr
  FROM pg_catalog.pg_constraint c
  WHERE c.conrelid = v_ref_oid AND c.conname = '_ref_chk_event' AND c.contype = 'c';

  SELECT pg_catalog.pg_get_constraintdef(c.oid) INTO v_actual_evt_expr
  FROM pg_catalog.pg_constraint c
  WHERE c.conrelid = v_rel_oid AND c.conname = 'chk_tcde_event_type' AND c.contype = 'c' AND c.convalidated = TRUE;

  IF v_actual_evt_expr IS NULL OR v_actual_evt_expr IS DISTINCT FROM v_expected_evt_expr THEN
    RAISE EXCEPTION 'R1 abort: chk_tcde_event_type missing, unvalidated, or does not match canonical event-type list'
      USING ERRCODE = '23514';
  END IF;

  -- [7b] R1-F: pepper_version >= 1 CHECK Constraint (validated & matches canonical expression)
  SELECT pg_catalog.pg_get_constraintdef(c.oid) INTO v_expected_pv_expr
  FROM pg_catalog.pg_constraint c
  WHERE c.conrelid = v_ref_oid AND c.conname = '_ref_chk_pepper' AND c.contype = 'c';

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint c
    WHERE c.conrelid = v_rel_oid
      AND c.contype = 'c'
      AND c.convalidated = TRUE
      AND pg_catalog.pg_get_constraintdef(c.oid) = v_expected_pv_expr
  ) THEN
    RAISE EXCEPTION 'R1-F abort: auth.tenant_closure_disposition_events missing validated CHECK (pepper_version >= 1) constraint'
      USING ERRCODE = '23514';
  END IF;

  -- [8] R1-C: Complete Index Contract Verification (btree, non-unique, keys, ordering, NULLs, opclasses, collations, no expr/pred)
  SELECT i.indoption::int2[], i.indclass::oid[], i.indcollation::oid[]
  INTO v_ref_indoption, v_ref_indclass, v_ref_indcollation
  FROM pg_catalog.pg_index i
  INNER JOIN pg_catalog.pg_class ic ON ic.oid = i.indexrelid
  WHERE i.indrelid = v_ref_oid AND ic.relname = '_ref_tcde_idx';

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index i
    INNER JOIN pg_catalog.pg_class ic ON ic.oid = i.indexrelid
    INNER JOIN pg_catalog.pg_am am ON am.oid = ic.relam
    WHERE i.indrelid = v_rel_oid
      AND ic.relname = 'idx_tcde_school_pepper_recorded'
      AND am.amname = 'btree'
      AND i.indisunique = FALSE
      AND i.indisprimary = FALSE
      AND i.indisexclusion = FALSE
      AND i.indisvalid = TRUE
      AND i.indisready = TRUE
      AND i.indnkeyatts = 3
      AND i.indnatts = 3
      AND i.indexprs IS NULL
      AND i.indpred IS NULL
      AND i.indoption::int2[] = v_ref_indoption
      AND i.indclass::oid[] = v_ref_indclass
      AND i.indcollation::oid[] = v_ref_indcollation
      AND (
        SELECT array_agg(a.attname::text ORDER BY k.ord)
        FROM unnest(i.indkey::int2[]) WITH ORDINALITY k(attnum, ord)
        INNER JOIN pg_catalog.pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
        WHERE k.ord <= i.indnkeyatts
      ) = ARRAY['school_id', 'pepper_version', 'recorded_at']::text[]
  ) THEN
    RAISE EXCEPTION 'R1-C abort: idx_tcde_school_pepper_recorded does not match complete btree/ordering/opclass/collation/non-partial contract'
      USING ERRCODE = '23514';
  END IF;

  DROP TABLE pg_temp._audit_ref_tcde;

  -- [9] Append-Only Triggers: exact tgtype, tgfoid, and tgenabled = 'O'
  WITH expected_tcde_trgs(trg, req_tgtype, req_fn) AS (
    VALUES
      ('trg_immutable_tcde_ud',    27, 'public.prevent_append_only_mutation()'), -- BEFORE ROW UPDATE|DELETE
      ('trg_immutable_tcde_trunc', 34, 'public.prevent_append_only_mutation()')  -- BEFORE STMT TRUNCATE
  )
  SELECT string_agg(et.trg, ', ') INTO v_fail
  FROM expected_tcde_trgs et
  LEFT JOIN pg_catalog.pg_trigger t
    ON t.tgrelid = v_rel_oid
   AND t.tgname = et.trg
   AND NOT t.tgisinternal
   AND t.tgenabled = 'O'
   AND t.tgtype = et.req_tgtype
   AND t.tgfoid = pg_catalog.to_regprocedure(et.req_fn)
  WHERE t.tgname IS NULL;

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'R1 abort: auth.tenant_closure_disposition_events trigger metadata mismatch on: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  -- [10] R1-A & R1-H: PUBLIC ACL checks (table + column) AND effective role privileges (table + column, including PG 18 MAINTAIN)
  SELECT string_agg(acl.privilege_type, ', ') INTO v_fail
  FROM pg_catalog.pg_class c
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl, ARRAY[]::aclitem[])) AS acl
  WHERE c.oid = v_rel_oid AND acl.grantee = 0::oid;

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'R1-A abort: PUBLIC holds table privileges on auth.tenant_closure_disposition_events: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(a.attname || ':' || acl.privilege_type, ', ') INTO v_fail
  FROM pg_catalog.pg_attribute a
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(a.attacl, ARRAY[]::aclitem[])) AS acl
  WHERE a.attrelid = v_rel_oid AND a.attnum > 0 AND NOT a.attisdropped
    AND acl.grantee = 0::oid;

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'R1-A abort: PUBLIC holds column privileges on auth.tenant_closure_disposition_events: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  -- Effective table-level privileges (direct & inherited), including PostgreSQL 18 MAINTAIN (R1-H)
  SELECT string_agg(r.rname || ':' || p.priv, ', ') INTO v_fail
  FROM (VALUES
    ('app_runtime'), ('app_event_consumer'), ('app_platform_runtime'),
    ('app_outbox_relay'), ('app_maintenance'), ('app_controlled_writer')
  ) AS r(rname)
  INNER JOIN pg_catalog.pg_roles pr ON pr.rolname = r.rname
  CROSS JOIN (VALUES
    ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')
  ) AS p(priv)
  WHERE pg_catalog.has_table_privilege(pr.oid, v_rel_oid, p.priv) = TRUE;

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'R1-A abort: unintended effective table privileges on auth.tenant_closure_disposition_events: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  -- Effective column-level privileges (direct & inherited)
  SELECT string_agg(r.rname || '.' || a.attname || ':' || p.priv, ', ') INTO v_fail
  FROM (VALUES
    ('app_runtime'), ('app_event_consumer'), ('app_platform_runtime'),
    ('app_outbox_relay'), ('app_maintenance'), ('app_controlled_writer')
  ) AS r(rname)
  INNER JOIN pg_catalog.pg_roles pr ON pr.rolname = r.rname
  INNER JOIN pg_catalog.pg_attribute a
    ON a.attrelid = v_rel_oid AND a.attnum > 0 AND NOT a.attisdropped
  CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('REFERENCES')) AS p(priv)
  WHERE pg_catalog.has_column_privilege(pr.oid, v_rel_oid, a.attnum, p.priv) = TRUE;

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'R1-A abort: unintended effective column privileges on auth.tenant_closure_disposition_events: %', v_fail
      USING ERRCODE = '23514';
  END IF;
END $$;

-- 5. R2 & R6: Complete auth.tenant_closure_peppers upgrade + SQL 3VL-safe NULL & state-machine validation
CREATE TABLE IF NOT EXISTS auth.tenant_closure_peppers (
  school_id                        UUID NOT NULL REFERENCES public.school_tenants (id),
  pepper_version                   SMALLINT NOT NULL CHECK (pepper_version >= 1),
  encrypted_pepper_bytes           BYTEA,
  pepper_verification_digest       BYTEA NOT NULL CHECK (octet_length(pepper_verification_digest) = 32),
  kms_key_arn                      TEXT NOT NULL,
  settlement_expires_at            TIMESTAMPTZ NOT NULL,
  disposition_state                TEXT NOT NULL DEFAULT 'ACTIVE',
  disposition_operation_id         UUID,
  kms_schedule_request_id          TEXT,
  kms_deletion_scheduled_at        TIMESTAMPTZ,
  kms_deletion_effective_at        TIMESTAMPTZ,
  kms_destruction_confirmed_at     TIMESTAMPTZ,
  kms_destruction_evidence         JSONB,
  disposition_completed_at         TIMESTAMPTZ,
  legal_hold_cancellation_required BOOLEAN NOT NULL DEFAULT FALSE,
  created_at                       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (school_id, pepper_version)
);
ALTER TABLE auth.tenant_closure_peppers
  ADD COLUMN IF NOT EXISTS pepper_verification_digest       BYTEA,
  ADD COLUMN IF NOT EXISTS kms_key_arn                      TEXT,
  ADD COLUMN IF NOT EXISTS disposition_state                TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS disposition_operation_id         UUID,
  ADD COLUMN IF NOT EXISTS kms_schedule_request_id          TEXT,
  ADD COLUMN IF NOT EXISTS kms_deletion_scheduled_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS kms_deletion_effective_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS kms_destruction_confirmed_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS kms_destruction_evidence         JSONB,
  ADD COLUMN IF NOT EXISTS disposition_completed_at         TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS legal_hold_cancellation_required BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE auth.tenant_closure_peppers OWNER TO app_owner;
REVOKE ALL ON TABLE auth.tenant_closure_peppers FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;

DO $$
DECLARE
  v_null_state_rows BIGINT;
  v_missing_crypto  BIGINT;
  v_invalid_state   BIGINT;
BEGIN
  SELECT COUNT(*) INTO v_null_state_rows
  FROM auth.tenant_closure_peppers
  WHERE disposition_state IS NULL
     OR legal_hold_cancellation_required IS NULL;

  IF v_null_state_rows > 0 THEN
    RAISE EXCEPTION 'R2 abort: % tenant_closure_peppers rows contain NULL in mandatory state fields (disposition_state or legal_hold_cancellation_required)',
      v_null_state_rows USING ERRCODE = '23514';
  END IF;

  SELECT COUNT(*) INTO v_missing_crypto
  FROM auth.tenant_closure_peppers
  WHERE pepper_verification_digest IS NULL
     OR octet_length(pepper_verification_digest) <> 32
     OR NULLIF(trim(kms_key_arn), '') IS NULL;

  IF v_missing_crypto > 0 THEN
    RAISE EXCEPTION 'R6 abort: % legacy tenant_closure_peppers rows lack valid pepper_verification_digest or kms_key_arn',
      v_missing_crypto USING ERRCODE = '23514';
  END IF;

  SELECT COUNT(*) INTO v_invalid_state
  FROM auth.tenant_closure_peppers
  WHERE (
    (disposition_state = 'ACTIVE' AND encrypted_pepper_bytes IS NOT NULL AND disposition_operation_id IS NULL AND kms_schedule_request_id IS NULL AND kms_deletion_scheduled_at IS NULL AND kms_deletion_effective_at IS NULL AND kms_destruction_confirmed_at IS NULL AND kms_destruction_evidence IS NULL AND disposition_completed_at IS NULL AND legal_hold_cancellation_required = FALSE)
    OR (disposition_state = 'DISPOSITION_ELIGIBLE' AND encrypted_pepper_bytes IS NOT NULL AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NULL AND kms_deletion_scheduled_at IS NULL AND kms_deletion_effective_at IS NULL AND kms_destruction_confirmed_at IS NULL AND kms_destruction_evidence IS NULL AND disposition_completed_at IS NULL AND legal_hold_cancellation_required = FALSE)
    OR (disposition_state = 'KMS_DELETION_SCHEDULED' AND encrypted_pepper_bytes IS NOT NULL AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NOT NULL AND kms_deletion_scheduled_at IS NOT NULL AND kms_deletion_effective_at IS NOT NULL AND kms_deletion_effective_at > kms_deletion_scheduled_at AND kms_destruction_confirmed_at IS NULL AND kms_destruction_evidence IS NULL AND disposition_completed_at IS NULL)
    OR (disposition_state = 'KMS_KEY_DESTROYED' AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NOT NULL AND kms_deletion_scheduled_at IS NOT NULL AND kms_deletion_effective_at IS NOT NULL AND kms_destruction_confirmed_at IS NOT NULL AND kms_destruction_confirmed_at >= kms_deletion_effective_at AND kms_destruction_evidence IS NOT NULL AND disposition_completed_at IS NULL AND legal_hold_cancellation_required = FALSE)
    OR (disposition_state = 'KMS_DESTROYED_UNDER_LEGAL_HOLD' AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NOT NULL AND kms_deletion_scheduled_at IS NOT NULL AND kms_deletion_effective_at IS NOT NULL AND kms_destruction_confirmed_at IS NOT NULL AND kms_destruction_evidence IS NOT NULL AND disposition_completed_at IS NULL AND legal_hold_cancellation_required = TRUE)
    OR (disposition_state = 'DISPOSITION_COMPLETED' AND encrypted_pepper_bytes IS NULL AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NOT NULL AND kms_deletion_scheduled_at IS NOT NULL AND kms_deletion_effective_at IS NOT NULL AND kms_destruction_confirmed_at IS NOT NULL AND kms_destruction_evidence IS NOT NULL AND disposition_completed_at IS NOT NULL AND disposition_completed_at >= kms_destruction_confirmed_at AND legal_hold_cancellation_required = FALSE)
  ) IS NOT TRUE;

  IF v_invalid_state > 0 THEN
    RAISE EXCEPTION 'R2/R6 abort: % existing tenant_closure_peppers rows violate disposition state-machine invariants',
      v_invalid_state USING ERRCODE = '23514';
  END IF;
END $$;

ALTER TABLE auth.tenant_closure_peppers
  DROP CONSTRAINT IF EXISTS tenant_closure_peppers_disposition_state_check,
  DROP CONSTRAINT IF EXISTS chk_tcp_disposition_state,
  DROP CONSTRAINT IF EXISTS chk_tcp_state_fields;

ALTER TABLE auth.tenant_closure_peppers
  ALTER COLUMN pepper_verification_digest       SET NOT NULL,
  ALTER COLUMN kms_key_arn                      SET NOT NULL,
  ALTER COLUMN disposition_state                SET DEFAULT 'ACTIVE',
  ALTER COLUMN disposition_state                SET NOT NULL,
  ALTER COLUMN legal_hold_cancellation_required SET DEFAULT FALSE,
  ALTER COLUMN legal_hold_cancellation_required SET NOT NULL,
  ADD CONSTRAINT chk_tcp_disposition_state CHECK (
    disposition_state IN ('ACTIVE','DISPOSITION_ELIGIBLE','KMS_DELETION_SCHEDULED','KMS_KEY_DESTROYED','KMS_DESTROYED_UNDER_LEGAL_HOLD','DISPOSITION_COMPLETED')
  ),
  ADD CONSTRAINT chk_tcp_state_fields CHECK (
    (disposition_state = 'ACTIVE' AND encrypted_pepper_bytes IS NOT NULL AND disposition_operation_id IS NULL AND kms_schedule_request_id IS NULL AND kms_deletion_scheduled_at IS NULL AND kms_deletion_effective_at IS NULL AND kms_destruction_confirmed_at IS NULL AND kms_destruction_evidence IS NULL AND disposition_completed_at IS NULL AND legal_hold_cancellation_required = FALSE)
    OR (disposition_state = 'DISPOSITION_ELIGIBLE' AND encrypted_pepper_bytes IS NOT NULL AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NULL AND kms_deletion_scheduled_at IS NULL AND kms_deletion_effective_at IS NULL AND kms_destruction_confirmed_at IS NULL AND kms_destruction_evidence IS NULL AND disposition_completed_at IS NULL AND legal_hold_cancellation_required = FALSE)
    OR (disposition_state = 'KMS_DELETION_SCHEDULED' AND encrypted_pepper_bytes IS NOT NULL AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NOT NULL AND kms_deletion_scheduled_at IS NOT NULL AND kms_deletion_effective_at IS NOT NULL AND kms_deletion_effective_at > kms_deletion_scheduled_at AND kms_destruction_confirmed_at IS NULL AND kms_destruction_evidence IS NULL AND disposition_completed_at IS NULL)
    OR (disposition_state = 'KMS_KEY_DESTROYED' AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NOT NULL AND kms_deletion_scheduled_at IS NOT NULL AND kms_deletion_effective_at IS NOT NULL AND kms_destruction_confirmed_at IS NOT NULL AND kms_destruction_confirmed_at >= kms_deletion_effective_at AND kms_destruction_evidence IS NOT NULL AND disposition_completed_at IS NULL AND legal_hold_cancellation_required = FALSE)
    OR (disposition_state = 'KMS_DESTROYED_UNDER_LEGAL_HOLD' AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NOT NULL AND kms_deletion_scheduled_at IS NOT NULL AND kms_deletion_effective_at IS NOT NULL AND kms_destruction_confirmed_at IS NOT NULL AND kms_destruction_evidence IS NOT NULL AND disposition_completed_at IS NULL AND legal_hold_cancellation_required = TRUE)
    OR (disposition_state = 'DISPOSITION_COMPLETED' AND encrypted_pepper_bytes IS NULL AND disposition_operation_id IS NOT NULL AND kms_schedule_request_id IS NOT NULL AND kms_deletion_scheduled_at IS NOT NULL AND kms_deletion_effective_at IS NOT NULL AND kms_destruction_confirmed_at IS NOT NULL AND kms_destruction_evidence IS NOT NULL AND disposition_completed_at IS NOT NULL AND disposition_completed_at >= kms_destruction_confirmed_at AND legal_hold_cancellation_required = FALSE)
  );

-- 6. Complete Executable KMS Transition Functions (all invoke auth.verify_kms_evidence_live)
CREATE OR REPLACE FUNCTION internal_maintenance.record_kms_deletion_scheduled(
  p_school_id                UUID,
  p_pepper_version           SMALLINT,
  p_disposition_operation_id UUID,
  p_kms_key_arn              TEXT,
  p_signed_kms_evidence      TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row          RECORD;
  v_env          JSONB;
  v_effective_at TIMESTAMPTZ;
BEGIN
  v_env := auth.verify_kms_evidence_live(
    p_signed_kms_evidence, p_school_id, p_pepper_version, p_disposition_operation_id, p_kms_key_arn, 'SCHEDULE_KEY_DELETION'
  );

  v_effective_at := NULLIF(v_env->>'effectiveAt', '')::timestamptz;
  IF v_effective_at IS NULL OR v_effective_at <= NOW() THEN
    RAISE EXCEPTION 'Authenticated KMS evidence missing future effectiveAt' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_row FROM auth.tenant_closure_peppers
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version FOR UPDATE;

  IF NOT FOUND OR v_row.disposition_state IS DISTINCT FROM 'DISPOSITION_ELIGIBLE'
     OR v_row.disposition_operation_id IS DISTINCT FROM p_disposition_operation_id
     OR v_row.kms_key_arn IS DISTINCT FROM p_kms_key_arn THEN
    RAISE EXCEPTION 'Invalid state or binding for record_kms_deletion_scheduled' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (SELECT 1 FROM public.financial_operation_idempotency WHERE school_id = p_school_id AND legal_hold = TRUE) THEN
    RAISE EXCEPTION 'Cannot schedule KMS deletion while legal_hold is active' USING ERRCODE = '23514';
  END IF;

  UPDATE auth.tenant_closure_peppers
  SET disposition_state         = 'KMS_DELETION_SCHEDULED',
      kms_schedule_request_id   = v_env->>'awsRequestId',
      kms_deletion_scheduled_at = NOW(),
      kms_deletion_effective_at = v_effective_at
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version;

  INSERT INTO auth.tenant_closure_disposition_events (
    school_id, pepper_version, disposition_operation_id, kms_key_arn, event_type, evidence_jsonb
  ) VALUES (
    p_school_id, p_pepper_version, p_disposition_operation_id, p_kms_key_arn, 'KMS_DELETION_SCHEDULED', v_env
  );
END;
$$;
ALTER FUNCTION internal_maintenance.record_kms_deletion_scheduled(UUID, SMALLINT, UUID, TEXT, TEXT) OWNER TO app_owner;
REVOKE ALL ON FUNCTION internal_maintenance.record_kms_deletion_scheduled(UUID, SMALLINT, UUID, TEXT, TEXT)
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_controlled_writer;
GRANT EXECUTE ON FUNCTION internal_maintenance.record_kms_deletion_scheduled(UUID, SMALLINT, UUID, TEXT, TEXT) TO app_maintenance;

CREATE OR REPLACE FUNCTION internal_maintenance.cancel_kms_deletion_for_legal_hold(
  p_school_id                UUID,
  p_pepper_version           SMALLINT,
  p_disposition_operation_id UUID,
  p_kms_key_arn              TEXT,
  p_signed_kms_evidence      TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row RECORD;
  v_env JSONB;
BEGIN
  v_env := auth.verify_kms_evidence_live(
    p_signed_kms_evidence, p_school_id, p_pepper_version, p_disposition_operation_id, p_kms_key_arn, 'CANCEL_KEY_DELETION'
  );

  SELECT * INTO v_row FROM auth.tenant_closure_peppers
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version FOR UPDATE;

  IF NOT FOUND OR v_row.kms_key_arn IS DISTINCT FROM p_kms_key_arn THEN
    RAISE EXCEPTION 'Unknown pepper record or ARN mismatch' USING ERRCODE = '23514';
  END IF;

  IF v_row.disposition_state = 'ACTIVE' AND EXISTS (
    SELECT 1 FROM auth.tenant_closure_disposition_events
    WHERE school_id = p_school_id AND pepper_version = p_pepper_version
      AND disposition_operation_id = p_disposition_operation_id AND event_type = 'KMS_DELETION_CANCELLED'
  ) THEN
    RETURN 'ALREADY_CANCELLED';
  END IF;

  IF v_row.disposition_state IS DISTINCT FROM 'KMS_DELETION_SCHEDULED'
     OR v_row.legal_hold_cancellation_required IS DISTINCT FROM TRUE
     OR v_row.disposition_operation_id IS DISTINCT FROM p_disposition_operation_id THEN
    RAISE EXCEPTION 'Cancellation rejected: requires KMS_DELETION_SCHEDULED with legal_hold_cancellation_required = TRUE'
      USING ERRCODE = '23514';
  END IF;

  UPDATE auth.tenant_closure_peppers
  SET disposition_state                = 'ACTIVE',
      disposition_operation_id         = NULL,
      kms_schedule_request_id          = NULL,
      kms_deletion_scheduled_at        = NULL,
      kms_deletion_effective_at        = NULL,
      legal_hold_cancellation_required = FALSE
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version;

  INSERT INTO auth.tenant_closure_disposition_events (
    school_id, pepper_version, disposition_operation_id, kms_key_arn, event_type, evidence_jsonb
  ) VALUES (
    p_school_id, p_pepper_version, p_disposition_operation_id, p_kms_key_arn, 'KMS_DELETION_CANCELLED', v_env
  );

  RETURN 'CANCELLED';
END;
$$;
ALTER FUNCTION internal_maintenance.cancel_kms_deletion_for_legal_hold(UUID, SMALLINT, UUID, TEXT, TEXT) OWNER TO app_owner;
REVOKE ALL ON FUNCTION internal_maintenance.cancel_kms_deletion_for_legal_hold(UUID, SMALLINT, UUID, TEXT, TEXT)
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_controlled_writer;
GRANT EXECUTE ON FUNCTION internal_maintenance.cancel_kms_deletion_for_legal_hold(UUID, SMALLINT, UUID, TEXT, TEXT) TO app_maintenance;

CREATE OR REPLACE FUNCTION internal_maintenance.confirm_kms_key_destroyed(
  p_school_id                UUID,
  p_pepper_version           SMALLINT,
  p_disposition_operation_id UUID,
  p_kms_key_arn              TEXT,
  p_signed_kms_evidence      TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row RECORD;
  v_env JSONB;
BEGIN
  v_env := auth.verify_kms_evidence_live(
    p_signed_kms_evidence, p_school_id, p_pepper_version, p_disposition_operation_id, p_kms_key_arn, 'CONFIRM_KEY_DESTROYED'
  );

  IF v_env->>'observedKeyState' IS NULL
     OR v_env->>'observedKeyState' NOT IN ('Deleted', 'NotFoundAfterScheduledEffectiveDate') THEN
    RAISE EXCEPTION 'Insufficient KMS destruction identity evidence: observedKeyState=%',
      COALESCE(v_env->>'observedKeyState', 'NULL') USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_row FROM auth.tenant_closure_peppers
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version FOR UPDATE;

  IF NOT FOUND OR v_row.disposition_state IS DISTINCT FROM 'KMS_DELETION_SCHEDULED'
     OR v_row.disposition_operation_id IS DISTINCT FROM p_disposition_operation_id
     OR v_row.kms_key_arn IS DISTINCT FROM p_kms_key_arn THEN
    RAISE EXCEPTION 'Invalid state or binding for confirm_kms_key_destroyed' USING ERRCODE = '23514';
  END IF;

  IF v_row.legal_hold_cancellation_required IS NOT DISTINCT FROM TRUE
     OR EXISTS (SELECT 1 FROM public.financial_operation_idempotency WHERE school_id = p_school_id AND legal_hold = TRUE) THEN
    RAISE EXCEPTION 'Cannot confirm KMS destruction while legal_hold or pending cancellation is active' USING ERRCODE = '23514';
  END IF;

  IF NOW() < v_row.kms_deletion_effective_at THEN
    RAISE EXCEPTION 'Cannot confirm KMS destruction prior to kms_deletion_effective_at' USING ERRCODE = '23514';
  END IF;

  UPDATE auth.tenant_closure_peppers
  SET disposition_state            = 'KMS_KEY_DESTROYED',
      kms_destruction_confirmed_at = NOW(),
      kms_destruction_evidence     = v_env
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version;

  INSERT INTO auth.tenant_closure_disposition_events (
    school_id, pepper_version, disposition_operation_id, kms_key_arn, event_type, evidence_jsonb
  ) VALUES (
    p_school_id, p_pepper_version, p_disposition_operation_id, p_kms_key_arn, 'KMS_KEY_DESTROYED', v_env
  );
END;
$$;
ALTER FUNCTION internal_maintenance.confirm_kms_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT) OWNER TO app_owner;
REVOKE ALL ON FUNCTION internal_maintenance.confirm_kms_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT)
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_controlled_writer;
GRANT EXECUTE ON FUNCTION internal_maintenance.confirm_kms_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT) TO app_maintenance;

CREATE OR REPLACE FUNCTION internal_maintenance.record_kms_cancellation_failed_key_destroyed(
  p_school_id                UUID,
  p_pepper_version           SMALLINT,
  p_disposition_operation_id UUID,
  p_kms_key_arn              TEXT,
  p_signed_kms_evidence      TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row RECORD;
  v_env JSONB;
BEGIN
  v_env := auth.verify_kms_evidence_live(
    p_signed_kms_evidence, p_school_id, p_pepper_version, p_disposition_operation_id, p_kms_key_arn, 'CANCEL_FAILED_KEY_DESTROYED'
  );

  IF v_env->>'observedKeyState' IS NULL
     OR v_env->>'observedKeyState' NOT IN ('Deleted', 'NotFoundAfterScheduledEffectiveDate') THEN
    RAISE EXCEPTION 'Invalid observedKeyState for cancellation-failure reconciliation' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_row FROM auth.tenant_closure_peppers
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version FOR UPDATE;

  IF NOT FOUND OR v_row.disposition_state IS DISTINCT FROM 'KMS_DELETION_SCHEDULED'
     OR v_row.legal_hold_cancellation_required IS DISTINCT FROM TRUE
     OR v_row.disposition_operation_id IS DISTINCT FROM p_disposition_operation_id
     OR v_row.kms_key_arn IS DISTINCT FROM p_kms_key_arn THEN
    RAISE EXCEPTION 'Invalid state for record_kms_cancellation_failed_key_destroyed' USING ERRCODE = '23514';
  END IF;

  UPDATE auth.tenant_closure_peppers
  SET disposition_state            = 'KMS_DESTROYED_UNDER_LEGAL_HOLD',
      kms_destruction_confirmed_at = NOW(),
      kms_destruction_evidence     = v_env
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version;

  INSERT INTO auth.tenant_closure_disposition_events (
    school_id, pepper_version, disposition_operation_id, kms_key_arn, event_type, evidence_jsonb
  ) VALUES (
    p_school_id, p_pepper_version, p_disposition_operation_id, p_kms_key_arn,
    'KMS_CANCELLATION_FAILED_KEY_ALREADY_DESTROYED', v_env
  );

  INSERT INTO public.outbox_events (school_id, aggregate_type, aggregate_id, event_type, payload_json)
  VALUES (
    p_school_id, 'TENANT_CLOSURE_PEPPER', p_disposition_operation_id,
    'compliance.legal_hold.post_kms_destruction.v1',
    jsonb_build_object('severity', 'P1', 'pepperVersion', p_pepper_version, 'kmsKeyArn', p_kms_key_arn, 'reason', 'CANCEL_FAILED_KEY_ALREADY_DESTROYED')
  );
END;
$$;
ALTER FUNCTION internal_maintenance.record_kms_cancellation_failed_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT) OWNER TO app_owner;
REVOKE ALL ON FUNCTION internal_maintenance.record_kms_cancellation_failed_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT)
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_controlled_writer;
GRANT EXECUTE ON FUNCTION internal_maintenance.record_kms_cancellation_failed_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT) TO app_maintenance;

-- 7. Targeted Migration-Contract Assertions
DO $$
DECLARE
  v_fail TEXT;
BEGIN
  IF (SELECT COUNT(*) FROM pg_catalog.pg_attribute
      WHERE attrelid = 'auth.tenant_closure_peppers'::regclass
        AND attname IN ('disposition_state', 'legal_hold_cancellation_required', 'pepper_verification_digest', 'kms_key_arn')
        AND attnotnull = TRUE AND NOT attisdropped) <> 4
     OR (SELECT COUNT(*) FROM pg_catalog.pg_constraint
      WHERE conrelid = 'auth.tenant_closure_peppers'::regclass
        AND conname IN ('chk_tcp_disposition_state', 'chk_tcp_state_fields')
        AND contype = 'c' AND convalidated = TRUE) <> 2 THEN
    RAISE EXCEPTION 'R2 abort: pepper NOT NULL columns or validated CHECK constraints incomplete' USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'payment_allocation_batches'
      AND policyname = 'pol_pab_tenant_select' AND cmd = 'SELECT'
      AND roles @> ARRAY['app_runtime','app_event_consumer']::name[]
      AND qual LIKE '%app.current_tenant_id%'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'payment_allocation_batches'
      AND policyname = 'pol_pab_tenant_insert' AND cmd = 'INSERT'
      AND roles = ARRAY['app_runtime']::name[]
      AND with_check LIKE '%app.current_tenant_id%'
      AND with_check LIKE '%is_synthetic_migration_batch = false%'
  ) THEN
    RAISE EXCEPTION 'RLS policy semantics assertion failed on payment_allocation_batches' USING ERRCODE = '23514';
  END IF;

  IF (SELECT COUNT(*) FROM pg_catalog.pg_proc p
      INNER JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
      INNER JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
      WHERE n.nspname = 'internal_maintenance' AND r.rolname = 'app_owner'
        AND p.proname IN (
          'record_kms_deletion_scheduled', 'cancel_kms_deletion_for_legal_hold',
          'confirm_kms_key_destroyed', 'record_kms_cancellation_failed_key_destroyed'
        )) <> 4 THEN
    RAISE EXCEPTION 'R1 abort: one or more KMS transition functions missing or not owned by app_owner' USING ERRCODE = '23514';
  END IF;

  WITH expected_trgs(rel, trg, req_tgtype, req_fn, req_def, req_initdef) AS (
    VALUES
      ('public.payment_allocation_batches', 'trg_immutable_pab_ud',              27, 'public.prevent_append_only_mutation()',        false, false),
      ('public.payment_allocation_batches', 'trg_immutable_pab_trunc',           34, 'public.prevent_append_only_mutation()',        false, false),
      ('public.payment_allocation_batches', 'trg_pab_verify_batch_completeness',  5, 'public.verify_allocation_batch_completeness()', true,  true),
      ('public.payment_allocations',        'trg_pa_immutable_batch_and_amount', 19, 'public.prevent_allocation_immutable_mutation()',false, false),
      ('public.payment_allocations',        'trg_pa_block_delete',               11, 'public.prevent_append_only_mutation()',        false, false),
      ('public.payment_allocations',        'trg_pa_block_truncate',             34, 'public.prevent_append_only_mutation()',        false, false),
      ('public.payment_allocations',        'trg_pa_enforce_same_tx_batch',       7, 'public.enforce_allocation_same_tx_batch()',    false, false)
  )
  SELECT string_agg(et.rel || '.' || et.trg, ', ') INTO v_fail
  FROM expected_trgs et
  LEFT JOIN pg_catalog.pg_trigger t
    ON t.tgrelid = pg_catalog.to_regclass(et.rel) AND t.tgname = et.trg AND NOT t.tgisinternal
   AND t.tgenabled = 'O' AND t.tgtype = et.req_tgtype AND t.tgfoid = pg_catalog.to_regprocedure(et.req_fn)
   AND t.tgdeferrable = et.req_def AND t.tginitdeferred = et.req_initdef
  WHERE t.tgname IS NULL;

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Trigger metadata assertion failed: %', v_fail USING ERRCODE = '23514';
  END IF;
END $$;

COMMIT;

```
## 3. Consolidated Technical Review Closure Matrix (v1.4.2 → v1.4.8)

| **Review ID**                  | **Revision Closed** | **Resolution Summary**                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------ | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Finding 1, R4**              | v1.4.2 / v1.4.3     | Fail-closed `is_active` → `key_state` migration; aborts if inactive key lacks `retired_at`; null-safe consistency check before dropping `is_active`.                                                                                                                                                                                                                                                                                                                             |
| **Finding 2, OBS-01**          | v1.4.2              | Split into `verify_kms_evidence_live` (15m freshness, `app_owner`) and `verify_kms_evidence_historical` (`sec_compliance_auditor` only).                                                                                                                                                                                                                                                                                                                                         |
| **Finding 3, R1 (v1.4.3)**     | v1.4.2 / v1.4.3     | Zero-placeholder Stage B: full synthetic batch backfill, audit log, 7 allocation triggers, and all 4 executable KMS transition functions.                                                                                                                                                                                                                                                                                                                                        |
| **Finding 4, R5**              | v1.4.2 / v1.4.3     | Explicit `BEGIN; SET LOCAL ROLE ...; COMMIT;` separation (`svc_sec_anchor_login` Stage A → `svc_migrator_login` Stage B) with Stage A commit gate.                                                                                                                                                                                                                                                                                                                               |
| **Finding 5, R6, R2 (v1.4.4)** | v1.4.2–v1.4.4       | SQL 3VL-safe `IS NOT TRUE` pepper validation, explicit `SET NOT NULL` / `SET DEFAULT`, and validated `chk_tcp_disposition_state` + `chk_tcp_state_fields`.                                                                                                                                                                                                                                                                                                                       |
| **Finding 6, R2 (v1.4.3)**     | v1.4.2 / v1.4.3     | Exact 6-variant catalog fingerprint matrix (`FRESH_DB_CHG_003` through `V1_4_EQUIVALENT`); aborts on any partial/unrecognized state.                                                                                                                                                                                                                                                                                                                                             |
| **R3**                         | v1.4.3 / v1.4.4     | Full `payment_allocation_batches` catalog check: 9 columns, PK, unique constraint, index, ownership, and FK semantics (`confrelid`, `conkey`, `confkey`, `confdeltype='r'`).                                                                                                                                                                                                                                                                                                     |
| **OBS-02–OBS-05**              | v1.4.2              | Monotonic key-state trigger (`REVOKED_COMPROMISED` terminal), `BEFORE TRUNCATE` protection, and RLS `cmd`/`roles`/`qual`/`with_check` assertions.                                                                                                                                                                                                                                                                                                                                |
| **R1-A through R1-H**          | v1.4.5–v1.4.8       | Complete fail-closed verification on `auth.tenant_closure_disposition_events`: ownership, RLS enabled, zero RLS policies (`R1-D`), exact 8 columns (`R1-E`), canonical defaults via `pg_get_expr` (`R1-B`), PK/FK/CHECK including `pepper_version >= 1` (`R1-F`), canonical B-tree index contract (`R1-C`), append-only triggers, self-healing table `REVOKE ALL` (`R1-G`), PUBLIC ACL + role table/column privilege checks including PostgreSQL 18 `MAINTAIN` (`R1-A`, `R1-H`). |

---

## Related Documents

- [physical-database-design-and-migration.md](physical-database-design-and-migration.md)
- [DB-CHG-003-admissions-finance-schema.md](DB-CHG-003-admissions-finance-schema.md)
- [database-bootstrap-and-migration-runbook.md](../../05-implementation/database-bootstrap-and-migration-runbook.md)
- [evidence-archival-and-gate-2-closure.md](../../06-testing/evidence-archival-and-gate-2-closure.md)
