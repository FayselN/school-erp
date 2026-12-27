-- ============================================================================
-- DB-CHG-007-KMS (v1.0.0) — STAGE A 008: KMS PROVISIONING + VERIFIER CONTRACT
-- Principal: svc_sec_anchor_login -> SET LOCAL ROLE sec_trust_anchor_owner
-- Implements: CR-KMS-003 Option E1b provisioning functions and CR-KMS-001
-- Option A1 verifier signature/status/requestId updates (owner: sec_trust_anchor_owner).
-- Prerequisite: Stage A 007 (DB-CHG-007 v1.4.8) committed; bootstrap roles 003/004.
-- Never edits DB-CHG-007 v1.4.8 or 007 files.
-- ============================================================================
BEGIN;
SET LOCAL ROLE sec_trust_anchor_owner;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '5min';

-- 1. Preflight (fail closed)
DO $$
DECLARE
  v_missing TEXT;
BEGIN
  IF session_user IS DISTINCT FROM 'svc_sec_anchor_login' THEN
    RAISE EXCEPTION 'Stage A 008 abort: expected session_user svc_sec_anchor_login, got %', session_user
      USING ERRCODE = '42501';
  END IF;
  IF current_user IS DISTINCT FROM 'sec_trust_anchor_owner' THEN
    RAISE EXCEPTION 'Stage A 008 abort: expected SET LOCAL ROLE sec_trust_anchor_owner, got %', current_user
      USING ERRCODE = '42501';
  END IF;
  IF NOT pg_catalog.pg_has_role(session_user, 'sec_trust_anchor_owner', 'MEMBER') THEN
    RAISE EXCEPTION 'Stage A 008 abort: session_user lacks sec_trust_anchor_owner membership'
      USING ERRCODE = '42501';
  END IF;

  IF pg_catalog.to_regprocedure('pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea)') IS NULL THEN
    RAISE EXCEPTION 'Stage A 008 abort: pgsodium verifier unavailable' USING ERRCODE = '23514';
  END IF;

  IF pg_catalog.to_regclass('auth.kms_evidence_verification_keys') IS NULL THEN
    RAISE EXCEPTION 'Stage A 008 abort: Stage A 007 table auth.kms_evidence_verification_keys missing'
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
                 WHERE tgrelid = 'auth.kms_evidence_verification_keys'::regclass
                   AND tgname = 'trg_kevk_immutable_pubkey' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
                    WHERE tgrelid = 'auth.kms_evidence_verification_keys'::regclass
                      AND tgname = 'trg_kevk_block_truncate' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Stage A 008 abort: Stage A 007 append-only/truncate triggers missing'
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'kms_registry_provisioner'
                 AND NOT rolcanlogin AND NOT rolinherit AND NOT rolsuper)
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'svc_kms_registry_login'
                    AND rolcanlogin AND NOT rolinherit AND NOT rolsuper) THEN
    RAISE EXCEPTION 'Stage A 008 abort: bootstrap E1b roles missing or misconfigured'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_auth_members m
    JOIN pg_catalog.pg_roles granted ON granted.oid = m.roleid
    JOIN pg_catalog.pg_roles member ON member.oid = m.member
    WHERE member.rolname = 'svc_kms_registry_login'
      AND (granted.rolname <> 'kms_registry_provisioner'
           OR m.inherit_option
           OR NOT m.set_option
           OR m.admin_option)
  ) THEN
    RAISE EXCEPTION 'Stage A 008 abort: svc_kms_registry_login has unexpected role memberships or membership options'
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_auth_members m
    JOIN pg_catalog.pg_roles granted ON granted.oid = m.roleid
    JOIN pg_catalog.pg_roles member ON member.oid = m.member
    WHERE granted.rolname = 'kms_registry_provisioner'
      AND member.rolname = 'svc_kms_registry_login'
      AND NOT m.inherit_option
      AND m.set_option
      AND NOT m.admin_option
  ) THEN
    RAISE EXCEPTION 'Stage A 008 abort: svc_kms_registry_login missing exact kms_registry_provisioner membership (INHERIT FALSE, SET TRUE, ADMIN FALSE)'
      USING ERRCODE = '23514';
  END IF;

  IF pg_catalog.to_regclass('auth.kms_evidence_verification_keys') IS NULL
     OR pg_catalog.to_regprocedure('auth.prevent_verification_key_mutation()') IS NULL THEN
    RAISE EXCEPTION 'Stage A 008 abort: missing Stage A 007 table or trigger function'
      USING ERRCODE = '23514';
  END IF;
END $$;

-- 2. E1b provisioning functions (CR-KMS-003 Option E1b)
CREATE OR REPLACE FUNCTION auth.register_kms_evidence_verification_key(
  p_kid TEXT,
  p_public_key_bytes BYTEA
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF p_kid IS NULL OR p_kid !~ '^[A-Za-z0-9._:-]{1,128}$' THEN
    RAISE EXCEPTION 'Invalid KMS verification kid: must match ^[A-Za-z0-9._:-]{1,128}$'
      USING ERRCODE = '23514';
  END IF;
  IF p_public_key_bytes IS NULL OR octet_length(p_public_key_bytes) IS DISTINCT FROM 32 THEN
    RAISE EXCEPTION 'Invalid Ed25519 public key: expected exactly 32 bytes'
      USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.kms_evidence_verification_keys WHERE kid = p_kid) THEN
    RAISE EXCEPTION 'KMS verification key % already registered', p_kid USING ERRCODE = '23505';
  END IF;

  INSERT INTO auth.kms_evidence_verification_keys (
    kid, algorithm, public_key_bytes, key_state, created_at
  ) VALUES (
    p_kid, 'Ed25519', p_public_key_bytes, 'ACTIVE_SIGNING', NOW()
  );
END;
$$;

CREATE OR REPLACE FUNCTION auth.retire_kms_evidence_verification_key(
  p_kid TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_state TEXT;
BEGIN
  IF p_kid IS NULL OR p_kid !~ '^[A-Za-z0-9._:-]{1,128}$' THEN
    RAISE EXCEPTION 'Invalid KMS verification kid' USING ERRCODE = '23514';
  END IF;

  SELECT key_state INTO v_state
  FROM auth.kms_evidence_verification_keys
  WHERE kid = p_kid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'KMS verification key % not found', p_kid USING ERRCODE = '23514';
  END IF;
  IF v_state IS DISTINCT FROM 'ACTIVE_SIGNING' THEN
    RAISE EXCEPTION 'KMS verification key % cannot be retired from state %', p_kid, v_state
      USING ERRCODE = '23514';
  END IF;

  UPDATE auth.kms_evidence_verification_keys
  SET key_state = 'RETIRED_VERIFY_ONLY',
      retired_at = NOW()
  WHERE kid = p_kid;
END;
$$;

CREATE OR REPLACE FUNCTION auth.revoke_kms_evidence_verification_key(
  p_kid TEXT,
  p_reason TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_state TEXT;
  v_trimmed TEXT := NULLIF(trim(COALESCE(p_reason, '')), '');
BEGIN
  IF p_kid IS NULL OR p_kid !~ '^[A-Za-z0-9._:-]{1,128}$' THEN
    RAISE EXCEPTION 'Invalid KMS verification kid' USING ERRCODE = '23514';
  END IF;
  IF v_trimmed IS NULL OR length(v_trimmed) > 512 THEN
    RAISE EXCEPTION 'Invalid KMS revocation reason: must be non-empty and <= 512 characters'
      USING ERRCODE = '23514';
  END IF;

  SELECT key_state INTO v_state
  FROM auth.kms_evidence_verification_keys
  WHERE kid = p_kid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'KMS verification key % not found', p_kid USING ERRCODE = '23514';
  END IF;
  IF v_state = 'REVOKED_COMPROMISED' THEN
    RAISE EXCEPTION 'KMS verification key % is already terminally revoked', p_kid
      USING ERRCODE = '23514';
  END IF;

  UPDATE auth.kms_evidence_verification_keys
  SET key_state = 'REVOKED_COMPROMISED',
      revoked_at = NOW(),
      revocation_reason = v_trimmed
  WHERE kid = p_kid;
END;
$$;

ALTER FUNCTION auth.register_kms_evidence_verification_key(TEXT, BYTEA) OWNER TO sec_trust_anchor_owner;
ALTER FUNCTION auth.retire_kms_evidence_verification_key(TEXT) OWNER TO sec_trust_anchor_owner;
ALTER FUNCTION auth.revoke_kms_evidence_verification_key(TEXT, TEXT) OWNER TO sec_trust_anchor_owner;

REVOKE ALL ON FUNCTION auth.register_kms_evidence_verification_key(TEXT, BYTEA) FROM PUBLIC,
  app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay,
  app_maintenance, app_controlled_writer, sec_compliance_auditor,
  svc_sec_anchor_login, svc_migrator_login, svc_compliance_auditor_login,
  svc_api_login, svc_worker_login, svc_maintenance_login, svc_outbox_relay_login,
  svc_platform_login, svc_checkpoint_repl_login, svc_kms_registry_login;
REVOKE ALL ON FUNCTION auth.retire_kms_evidence_verification_key(TEXT) FROM PUBLIC,
  app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay,
  app_maintenance, app_controlled_writer, sec_compliance_auditor,
  svc_sec_anchor_login, svc_migrator_login, svc_compliance_auditor_login,
  svc_api_login, svc_worker_login, svc_maintenance_login, svc_outbox_relay_login,
  svc_platform_login, svc_checkpoint_repl_login, svc_kms_registry_login;
REVOKE ALL ON FUNCTION auth.revoke_kms_evidence_verification_key(TEXT, TEXT) FROM PUBLIC,
  app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay,
  app_maintenance, app_controlled_writer, sec_compliance_auditor,
  svc_sec_anchor_login, svc_migrator_login, svc_compliance_auditor_login,
  svc_api_login, svc_worker_login, svc_maintenance_login, svc_outbox_relay_login,
  svc_platform_login, svc_checkpoint_repl_login, svc_kms_registry_login;

GRANT EXECUTE ON FUNCTION auth.register_kms_evidence_verification_key(TEXT, BYTEA) TO kms_registry_provisioner;
GRANT EXECUTE ON FUNCTION auth.retire_kms_evidence_verification_key(TEXT) TO kms_registry_provisioner;
GRANT EXECUTE ON FUNCTION auth.revoke_kms_evidence_verification_key(TEXT, TEXT) TO kms_registry_provisioner;

REVOKE ALL ON SCHEMA auth FROM kms_registry_provisioner;
GRANT USAGE ON SCHEMA auth TO kms_registry_provisioner;

-- Defensive table ACL hardening: zero runtime/worker/provisioner table privileges.
REVOKE ALL ON TABLE auth.kms_evidence_verification_keys FROM PUBLIC,
  app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay,
  app_maintenance, app_controlled_writer, sec_compliance_auditor,
  kms_registry_provisioner, svc_kms_registry_login, svc_sec_anchor_login, svc_migrator_login,
  svc_compliance_auditor_login, svc_api_login, svc_worker_login, svc_maintenance_login,
  svc_outbox_relay_login, svc_platform_login, svc_checkpoint_repl_login;

-- 3. CR-KMS-001 Option A1 verifier replacement (owned by sec_trust_anchor_owner)
DROP FUNCTION IF EXISTS auth.verify_kms_evidence_envelope(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT, BOOLEAN);
DROP FUNCTION IF EXISTS auth.verify_kms_evidence_envelope(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS auth.verify_kms_evidence_live(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS auth.verify_kms_evidence_historical(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS auth._verify_kms_evidence_core(TEXT, UUID, SMALLINT, UUID, TEXT, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION auth._verify_kms_evidence_core(
  p_signed_envelope          TEXT,
  p_expected_school_id       UUID,
  p_expected_pepper_version  SMALLINT,
  p_expected_operation_id    UUID,
  p_expected_request_id      UUID,
  p_expected_kms_key_arn     TEXT,
  p_expected_operation_type  TEXT,
  p_expected_response_status TEXT,
  p_enforce_live_freshness   BOOLEAN
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_parts        TEXT[];
  v_kid          TEXT;
  v_payload_b64  TEXT;
  v_sig_bytes    BYTEA;
  v_key_row      RECORD;
  v_signed_msg   BYTEA;
  v_env          JSONB;
  v_issued_at    TIMESTAMPTZ;
  v_request_id   TEXT;
  v_response_status TEXT;
BEGIN
  IF p_signed_envelope IS NULL THEN
    RAISE EXCEPTION 'Missing signed KMS evidence envelope' USING ERRCODE = '42501';
  END IF;
  IF p_expected_request_id IS NULL THEN
    RAISE EXCEPTION 'Missing expected KMS evidence requestId' USING ERRCODE = '23514';
  END IF;
  IF p_expected_response_status IS DISTINCT FROM 'SUCCEEDED' THEN
    RAISE EXCEPTION 'Invalid expected KMS responseStatus: only SUCCEEDED is PostgreSQL-verifiable evidence'
      USING ERRCODE = '23514';
  END IF;

  v_parts := string_to_array(p_signed_envelope, '.');
  IF array_length(v_parts, 1) IS DISTINCT FROM 4 OR v_parts[1] IS DISTINCT FROM 'v2' THEN
    RAISE EXCEPTION 'Malformed Ed25519 KMS evidence envelope' USING ERRCODE = '42501';
  END IF;

  v_kid         := v_parts[2];
  v_payload_b64 := v_parts[3];

  -- Signature hex must be canonical lowercase (128 hex characters = 64 bytes).
  IF v_parts[4] IS NULL OR v_parts[4] !~ '^[0-9a-f]{128}$' THEN
    RAISE EXCEPTION 'Invalid KMS evidence signature encoding: expected 128 lowercase hex characters'
      USING ERRCODE = '42501';
  END IF;

  BEGIN
    v_sig_bytes := decode(v_parts[4], 'hex');
    v_env       := convert_from(decode(v_payload_b64, 'base64'), 'UTF8')::jsonb;
  EXCEPTION WHEN data_exception THEN
    RAISE EXCEPTION 'Invalid KMS evidence encoding' USING ERRCODE = '42501';
  END;

  IF octet_length(v_sig_bytes) IS DISTINCT FROM 64 OR jsonb_typeof(v_env) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid Ed25519 signature length or JSON type' USING ERRCODE = '42501';
  END IF;

  -- Require an explicit RFC3339 timestamp with UTC (Z) or numeric offset so
  -- parsing is independent of the session timezone.
  IF jsonb_typeof(v_env->'issuedAt') IS DISTINCT FROM 'string'
     OR (v_env->>'issuedAt') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
    RAISE EXCEPTION 'Missing or malformed KMS evidence issuedAt: expected RFC3339 with explicit UTC offset'
      USING ERRCODE = '23514';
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

  -- CR-KMS-001: requestId must be a JSON string bearing canonical lowercase UUIDv7.
  IF jsonb_typeof(v_env->'requestId') IS DISTINCT FROM 'string' THEN
    RAISE EXCEPTION 'KMS evidence requestId missing or not a string' USING ERRCODE = '23514';
  END IF;
  v_request_id := v_env->>'requestId';
  IF v_request_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'KMS evidence requestId is not canonical lowercase UUIDv7' USING ERRCODE = '23514';
  END IF;
  IF v_request_id IS DISTINCT FROM p_expected_request_id::text THEN
    RAISE EXCEPTION 'KMS evidence requestId binding mismatch' USING ERRCODE = '23514';
  END IF;

  -- CR-KMS-001/005: DB evidence must explicitly be SUCCEEDED and carry no failure-only metadata.
  IF jsonb_typeof(v_env->'responseStatus') IS DISTINCT FROM 'string' THEN
    RAISE EXCEPTION 'KMS evidence responseStatus missing or not a string' USING ERRCODE = '23514';
  END IF;
  v_response_status := v_env->>'responseStatus';
  IF v_response_status IS DISTINCT FROM 'SUCCEEDED' THEN
    RAISE EXCEPTION 'KMS evidence responseStatus must be SUCCEEDED (got %)', v_response_status
      USING ERRCODE = '23514';
  END IF;
  IF v_env ? 'errorCode' OR v_env ? 'retryable' THEN
    RAISE EXCEPTION 'Failure-only metadata is not accepted as PostgreSQL KMS evidence'
      USING ERRCODE = '23514';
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
ALTER FUNCTION auth._verify_kms_evidence_core(TEXT, UUID, SMALLINT, UUID, UUID, TEXT, TEXT, TEXT, BOOLEAN) OWNER TO sec_trust_anchor_owner;
REVOKE ALL ON FUNCTION auth._verify_kms_evidence_core(TEXT, UUID, SMALLINT, UUID, UUID, TEXT, TEXT, TEXT, BOOLEAN)
  FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay,
       app_maintenance, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner,
       svc_sec_anchor_login, svc_migrator_login, svc_compliance_auditor_login, svc_api_login,
       svc_worker_login, svc_maintenance_login, svc_outbox_relay_login, svc_platform_login,
       svc_checkpoint_repl_login, svc_kms_registry_login;

CREATE OR REPLACE FUNCTION auth.verify_kms_evidence_live(
  p_signed_envelope          TEXT,
  p_expected_school_id       UUID,
  p_expected_pepper_version  SMALLINT,
  p_expected_operation_id    UUID,
  p_expected_request_id      UUID,
  p_expected_kms_key_arn     TEXT,
  p_expected_operation_type  TEXT,
  p_expected_response_status TEXT
) RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT auth._verify_kms_evidence_core(
    p_signed_envelope, p_expected_school_id, p_expected_pepper_version,
    p_expected_operation_id, p_expected_request_id, p_expected_kms_key_arn,
    p_expected_operation_type, p_expected_response_status, TRUE
  );
$$;
ALTER FUNCTION auth.verify_kms_evidence_live(TEXT, UUID, SMALLINT, UUID, UUID, TEXT, TEXT, TEXT) OWNER TO sec_trust_anchor_owner;
REVOKE ALL ON FUNCTION auth.verify_kms_evidence_live(TEXT, UUID, SMALLINT, UUID, UUID, TEXT, TEXT, TEXT)
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay,
       app_maintenance, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner,
       svc_sec_anchor_login, svc_migrator_login, svc_compliance_auditor_login, svc_api_login,
       svc_worker_login, svc_maintenance_login, svc_outbox_relay_login, svc_platform_login,
       svc_checkpoint_repl_login, svc_kms_registry_login;
GRANT EXECUTE ON FUNCTION auth.verify_kms_evidence_live(TEXT, UUID, SMALLINT, UUID, UUID, TEXT, TEXT, TEXT) TO app_owner;

CREATE OR REPLACE FUNCTION auth.verify_kms_evidence_historical(
  p_signed_envelope          TEXT,
  p_expected_school_id       UUID,
  p_expected_pepper_version  SMALLINT,
  p_expected_operation_id    UUID,
  p_expected_request_id      UUID,
  p_expected_kms_key_arn     TEXT,
  p_expected_operation_type  TEXT,
  p_expected_response_status TEXT
) RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT auth._verify_kms_evidence_core(
    p_signed_envelope, p_expected_school_id, p_expected_pepper_version,
    p_expected_operation_id, p_expected_request_id, p_expected_kms_key_arn,
    p_expected_operation_type, p_expected_response_status, FALSE
  );
$$;
ALTER FUNCTION auth.verify_kms_evidence_historical(TEXT, UUID, SMALLINT, UUID, UUID, TEXT, TEXT, TEXT) OWNER TO sec_trust_anchor_owner;
REVOKE ALL ON FUNCTION auth.verify_kms_evidence_historical(TEXT, UUID, SMALLINT, UUID, UUID, TEXT, TEXT, TEXT)
  FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay,
       app_maintenance, app_controlled_writer, kms_registry_provisioner,
       svc_sec_anchor_login, svc_migrator_login, svc_compliance_auditor_login, svc_api_login,
       svc_worker_login, svc_maintenance_login, svc_outbox_relay_login, svc_platform_login,
       svc_checkpoint_repl_login, svc_kms_registry_login;
GRANT EXECUTE ON FUNCTION auth.verify_kms_evidence_historical(TEXT, UUID, SMALLINT, UUID, UUID, TEXT, TEXT, TEXT) TO sec_compliance_auditor;

-- 4. Fail-closed catalog/ACL assertions
DO $$
DECLARE
  v_fail TEXT;
  v_fn   RECORD;
BEGIN
  -- Provisioning functions: SECURITY DEFINER, fixed search_path, owner, execute-only grant.
  SELECT string_agg(fn.sig, ', ') INTO v_fail
  FROM (VALUES
    ('auth.register_kms_evidence_verification_key(text,bytea)'),
    ('auth.retire_kms_evidence_verification_key(text)'),
    ('auth.revoke_kms_evidence_verification_key(text,text)')
  ) AS fn(sig)
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fn.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  LEFT JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE p.oid IS NULL
     OR NOT p.prosecdef
     OR r.rolname IS DISTINCT FROM 'sec_trust_anchor_owner'
     OR n.nspname IS DISTINCT FROM 'auth'
     OR p.proconfig IS NULL
     OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'])
     OR EXISTS (
       SELECT 1 FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
       WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
     )
     OR NOT pg_catalog.has_function_privilege('kms_registry_provisioner', p.oid, 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_owner', p.oid, 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_runtime', p.oid, 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_maintenance', p.oid, 'EXECUTE');

  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage A 008 assertion failed for provisioning functions: %', v_fail USING ERRCODE = '23514';
  END IF;

  -- No table/column privileges for runtime/worker/provisioner roles on key registry.
  SELECT string_agg(role_name || ':' || priv, ', ') INTO v_fail
  FROM (VALUES
    ('app_owner'), ('app_runtime'), ('app_event_consumer'), ('app_platform_runtime'),
    ('app_outbox_relay'), ('app_maintenance'), ('app_controlled_writer'),
    ('sec_compliance_auditor'), ('kms_registry_provisioner'), ('svc_kms_registry_login')
  ) AS roles(role_name)
  CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) AS p(priv)
  WHERE pg_catalog.has_table_privilege(role_name, 'auth.kms_evidence_verification_keys'::regclass, priv) = TRUE;
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage A 008 assertion failed: unintended registry table privileges: %', v_fail USING ERRCODE = '23514';
  END IF;

  -- Provisioner schema privilege: USAGE only, never CREATE.
  IF NOT pg_catalog.has_schema_privilege('kms_registry_provisioner', 'auth', 'USAGE')
     OR pg_catalog.has_schema_privilege('kms_registry_provisioner', 'auth', 'CREATE') THEN
    RAISE EXCEPTION 'Stage A 008 assertion failed: kms_registry_provisioner auth schema privilege mismatch'
      USING ERRCODE = '23514';
  END IF;

  -- Verifier functions: owner/security definer/search_path/ACL + new signatures only.
  SELECT string_agg(fn.sig, ', ') INTO v_fail
  FROM (VALUES
    ('auth._verify_kms_evidence_core(text,uuid,smallint,uuid,uuid,text,text,text,boolean)'),
    ('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)'),
    ('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)')
  ) AS fn(sig)
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fn.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.oid IS NULL
     OR NOT p.prosecdef
     OR r.rolname IS DISTINCT FROM 'sec_trust_anchor_owner'
     OR p.proconfig IS NULL
     OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp']);
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage A 008 assertion failed for verifier functions: %', v_fail USING ERRCODE = '23514';
  END IF;

  IF pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,text,text)') IS NOT NULL
     OR pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,text,text)') IS NOT NULL
     OR pg_catalog.to_regprocedure('auth._verify_kms_evidence_core(text,uuid,smallint,uuid,text,text,boolean)') IS NOT NULL THEN
    RAISE EXCEPTION 'Stage A 008 assertion failed: old verifier overload still exists' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
       SELECT 1
       FROM pg_catalog.pg_proc p
       CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
       WHERE p.oid IN (
         pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)'),
         pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)'),
         pg_catalog.to_regprocedure('auth._verify_kms_evidence_core(text,uuid,smallint,uuid,uuid,text,text,text,boolean)')
       )
         AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
     )
     OR NOT pg_catalog.has_function_privilege('app_owner', 'auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)', 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_maintenance', 'auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)', 'EXECUTE')
     OR NOT pg_catalog.has_function_privilege('sec_compliance_auditor', 'auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)', 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_owner', 'auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)', 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_owner', 'auth._verify_kms_evidence_core(text,uuid,smallint,uuid,uuid,text,text,text,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Stage A 008 assertion failed: verifier grants mismatch' USING ERRCODE = '23514';
  END IF;
END $$;

COMMIT;
