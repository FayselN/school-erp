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

