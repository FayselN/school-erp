-- ============================================================================
-- DB-CHG-007-KMS (v1.0.0) contract verification SQL (disposable PG 18 ONLY)
-- Covers Stage A 008 (CR-KMS-001/003) always; Stage B 008 (CR-KMS-001/002)
-- transition contract when installed. All test data is synthetic and the
-- entire script runs inside one transaction that always rolls back.
-- ============================================================================
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '120s';

-- Test-only helpers created inside this rolled-back transaction.
CREATE FUNCTION public._kms_test_expect_error(p_sql TEXT, p_expected TEXT, p_label TEXT)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  v_code TEXT;
  v_msg  TEXT;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_code = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_code IS DISTINCT FROM p_expected THEN
      RAISE EXCEPTION 'FAIL %: expected SQLSTATE %, got % (%)', p_label, p_expected, v_code, v_msg;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: expected SQLSTATE % but statement succeeded', p_label, p_expected;
END;
$$;

CREATE FUNCTION public._kms_test_sign_env(p_kid TEXT, p_secret BYTEA, p_payload JSONB)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_b64   TEXT;
  v_input TEXT;
BEGIN
  v_b64 := encode(convert_to(p_payload::text, 'UTF8'), 'base64');
  v_input := 'v2.' || p_kid || '.' || v_b64;
  RETURN v_input || '.' || encode(
    pgsodium.crypto_sign_detached(convert_to(v_input, 'UTF8'), p_secret),
    'hex'
  );
END;
$$;

CREATE FUNCTION public._kms_test_verify_expect_error(
  p_env             TEXT,
  p_expected        TEXT,
  p_label           TEXT,
  p_historical      BOOLEAN DEFAULT FALSE,
  p_request_id      UUID DEFAULT '01900000-0000-7000-8000-000000000201',
  p_response_status TEXT DEFAULT 'SUCCEEDED',
  p_school          UUID DEFAULT '33333333-3333-4333-8333-333333333333',
  p_pepper          SMALLINT DEFAULT 1,
  p_op              UUID DEFAULT '44444444-4444-4444-8444-444444444444',
  p_arn             TEXT DEFAULT 'arn:local-kms:local-dev-only:key/local-test-target',
  p_operation       TEXT DEFAULT 'SCHEDULE_KEY_DELETION'
) RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  v_sql  TEXT;
  v_code TEXT;
  v_msg  TEXT;
BEGIN
  v_sql := format(
    'SELECT auth.verify_kms_evidence_%s(%L::text, %L::uuid, %L::smallint, %L::uuid, %L::uuid, %L::text, %L::text, %L::text)',
    CASE WHEN p_historical THEN 'historical' ELSE 'live' END,
    p_env, p_school, p_pepper, p_op, p_request_id, p_arn, p_operation, p_response_status
  );
  BEGIN
    EXECUTE v_sql;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_code = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_code IS DISTINCT FROM p_expected THEN
      RAISE EXCEPTION 'FAIL %: expected SQLSTATE %, got % (%)', p_label, p_expected, v_code, v_msg;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: expected SQLSTATE % but verification succeeded', p_label, p_expected;
END;
$$;

-- Test-only mirror of the transition ACL/owner assertion matrix used in
-- Stage B 008, audit 002, and this script.
CREATE FUNCTION public._kms_test_transition_grant_violations()
RETURNS BIGINT
LANGUAGE sql
STABLE
AS $$
  WITH fns(sig) AS (VALUES
    ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
  ),
  public_exec AS (
    SELECT 1
    FROM fns
    JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fns.sig)
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
    WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
  ),
  direct_acl AS (
    SELECT 1
    FROM fns
    JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fns.sig)
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
    LEFT JOIN pg_catalog.pg_roles r ON r.oid = a.grantee
    WHERE a.privilege_type = 'EXECUTE'
      AND a.grantee <> 0
      AND r.rolname IS DISTINCT FROM 'app_maintenance'
  ),
  missing_allow AS (
    SELECT 1
    FROM fns
    WHERE NOT pg_catalog.has_function_privilege('app_maintenance', fns.sig, 'EXECUTE')
  ),
  unexpected_roles AS (
    SELECT 1
    FROM fns
    CROSS JOIN (VALUES
      ('app_owner'),('app_runtime'),('app_event_consumer'),('app_platform_runtime'),
      ('app_outbox_relay'),('app_controlled_writer'),('sec_compliance_auditor'),
      ('kms_registry_provisioner'),('svc_migrator_login'),
      ('svc_sec_anchor_login'),('svc_compliance_auditor_login'),('svc_api_login'),
      ('svc_worker_login'),('svc_outbox_relay_login'),('svc_platform_login'),
      ('svc_checkpoint_repl_login'),('svc_kms_registry_login')
    ) AS roles(role_name)
    WHERE pg_catalog.has_function_privilege(roles.role_name, fns.sig, 'EXECUTE')
  )
  SELECT (SELECT count(*) FROM public_exec)
       + (SELECT count(*) FROM direct_acl)
       + (SELECT count(*) FROM missing_allow)
       + (SELECT count(*) FROM unexpected_roles);
$$;

CREATE FUNCTION public._kms_test_transition_owner_violations()
RETURNS BIGINT
LANGUAGE sql
STABLE
AS $$
  WITH fns(sig) AS (VALUES
    ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
  )
  SELECT count(*)
  FROM fns
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fns.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.oid IS NULL OR r.rolname IS DISTINCT FROM 'app_owner';
$$;

CREATE FUNCTION public._kms_test_audit_owner_violations()
RETURNS BIGINT
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN pg_catalog.to_regclass('internal_migrations.migration_audit_logs') IS NULL THEN 1
    WHEN EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
      WHERE n.nspname = 'internal_migrations'
        AND c.relname = 'migration_audit_logs'
        AND c.relkind IN ('r', 'p')
        AND r.rolname = 'app_owner'
    ) THEN 0
    ELSE 1
  END;
$$;

-- Generate two synthetic Ed25519 keypairs with pgsodium (disposable test only).
SELECT encode(public, 'hex') AS pub1, encode(secret, 'hex') AS sec1
FROM pgsodium.crypto_sign_new_keypair() \gset
SELECT encode(public, 'hex') AS pub2, encode(secret, 'hex') AS sec2
FROM pgsodium.crypto_sign_new_keypair() \gset
SELECT encode(public, 'hex') AS pub3, encode(secret, 'hex') AS sec3
FROM pgsodium.crypto_sign_new_keypair() \gset

SELECT set_config('test.kid1', 'kms-test-key-1', true);
SELECT set_config('test.kid2', 'kms-test-key-2', true);
SELECT set_config('test.kid3', 'kms-test-key-3', true);
SELECT set_config('test.pub1', :'pub1', true);
SELECT set_config('test.sec1', :'sec1', true);
SELECT set_config('test.pub2', :'pub2', true);
SELECT set_config('test.sec2', :'sec2', true);
SELECT set_config('test.pub3', :'pub3', true);
SELECT set_config('test.sec3', :'sec3', true);

-- ---------------------------------------------------------------------------
-- 1. Stage A 008 catalog / ownership / ACL assertions
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_fail TEXT;
  v_code TEXT;
  v_msg  TEXT;
BEGIN
  IF pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)') IS NULL
     OR pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)') IS NULL
     OR pg_catalog.to_regprocedure('auth._verify_kms_evidence_core(text,uuid,smallint,uuid,uuid,text,text,text,boolean)') IS NULL THEN
    RAISE EXCEPTION 'FAIL: Stage A 008 verifier signatures missing';
  END IF;

  IF pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,text,text)') IS NOT NULL
     OR pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,text,text)') IS NOT NULL
     OR pg_catalog.to_regprocedure('auth._verify_kms_evidence_core(text,uuid,smallint,uuid,text,text,boolean)') IS NOT NULL
     OR pg_catalog.to_regprocedure('auth.verify_kms_evidence_envelope(text,uuid,smallint,uuid,text,text,boolean)') IS NOT NULL
     OR pg_catalog.to_regprocedure('auth.verify_kms_evidence_envelope(text,uuid,smallint,uuid,text,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: old Stage A verifier overload/signature still present';
  END IF;

  SELECT string_agg(fn.sig, ', ') INTO v_fail
  FROM (VALUES
    ('auth.register_kms_evidence_verification_key(text,bytea)'),
    ('auth.retire_kms_evidence_verification_key(text)'),
    ('auth.revoke_kms_evidence_verification_key(text,text)')
  ) AS fn(sig)
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fn.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.oid IS NULL OR NOT p.prosecdef OR r.rolname IS DISTINCT FROM 'sec_trust_anchor_owner'
     OR p.proconfig IS NULL OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'])
     OR NOT pg_catalog.has_function_privilege('kms_registry_provisioner', p.oid, 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_owner', p.oid, 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_runtime', p.oid, 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_maintenance', p.oid, 'EXECUTE')
     OR pg_catalog.has_function_privilege('sec_compliance_auditor', p.oid, 'EXECUTE')
     OR EXISTS (
       SELECT 1 FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
       WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
     );
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: provisioning function catalog violation: %', v_fail;
  END IF;

  IF NOT pg_catalog.has_function_privilege('app_owner',
       'auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)', 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_maintenance',
       'auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)', 'EXECUTE')
     OR NOT pg_catalog.has_function_privilege('sec_compliance_auditor',
       'auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)', 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_owner',
       'auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: verifier execute grants mismatch';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='kms_registry_provisioner'
                 AND NOT rolcanlogin AND NOT rolinherit AND NOT rolsuper AND NOT rolbypassrls)
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='svc_kms_registry_login'
                    AND rolcanlogin AND NOT rolinherit AND NOT rolsuper AND NOT rolbypassrls) THEN
    RAISE EXCEPTION 'FAIL: E1b roles missing or misconfigured';
  END IF;

  IF pg_catalog.has_schema_privilege('kms_registry_provisioner','auth','CREATE')
     OR NOT pg_catalog.has_schema_privilege('kms_registry_provisioner','auth','USAGE') THEN
    RAISE EXCEPTION 'FAIL: kms_registry_provisioner auth schema privilege mismatch';
  END IF;

  -- Zero table/column privileges for runtime/worker/provisioner roles.
  SELECT string_agg(r.r || ':' || p.priv, ', ') INTO v_fail
  FROM (VALUES
    ('app_owner'),('app_runtime'),('app_event_consumer'),('app_platform_runtime'),
    ('app_outbox_relay'),('app_maintenance'),('app_controlled_writer'),
    ('sec_compliance_auditor'),('kms_registry_provisioner'),('svc_kms_registry_login')
  ) AS r(r)
  CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) p(priv)
  WHERE pg_catalog.has_table_privilege(r.r, 'auth.kms_evidence_verification_keys', p.priv) = TRUE;
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: unexpected registry table privileges: %', v_fail;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. E1b provisioning behavior (CR-KMS-003)
-- ---------------------------------------------------------------------------
-- Register three test public keys through the dedicated provisioning role.
SET LOCAL ROLE kms_registry_provisioner;
SELECT auth.register_kms_evidence_verification_key(
  current_setting('test.kid1'), decode(current_setting('test.pub1'), 'hex'));
SELECT auth.register_kms_evidence_verification_key(
  current_setting('test.kid2'), decode(current_setting('test.pub2'), 'hex'));
SELECT auth.register_kms_evidence_verification_key(
  current_setting('test.kid3'), decode(current_setting('test.pub3'), 'hex'));
RESET ROLE;

DO $$
DECLARE
  v_fail TEXT;
BEGIN
  IF (SELECT count(*) FROM auth.kms_evidence_verification_keys
      WHERE kid IN ('kms-test-key-1','kms-test-key-2','kms-test-key-3')
        AND key_state='ACTIVE_SIGNING' AND retired_at IS NULL
        AND revoked_at IS NULL AND revocation_reason IS NULL
        AND octet_length(public_key_bytes)=32) <> 3 THEN
    RAISE EXCEPTION 'FAIL: registered keys not ACTIVE_SIGNING with expected fields';
  END IF;
END $$;

-- Duplicate and invalid register calls fail closed.
DO $$
DECLARE
  v_pub TEXT := current_setting('test.pub2');
BEGIN
  PERFORM public._kms_test_expect_error(
    format('SELECT auth.register_kms_evidence_verification_key(%L, decode(%L, ''hex''))',
      current_setting('test.kid1'), current_setting('test.pub1')),
    '23505', 'duplicate kid register');
  PERFORM public._kms_test_expect_error(
    format('SELECT auth.register_kms_evidence_verification_key(%L, decode(%L, ''hex''))', 'bad kid/slash', v_pub),
    '23514', 'register invalid kid character');
  PERFORM public._kms_test_expect_error(
    format('SELECT auth.register_kms_evidence_verification_key(%L, decode(%L, ''hex''))', repeat('k', 129), v_pub),
    '23514', 'register overlong kid');
  PERFORM public._kms_test_expect_error(
    format('SELECT auth.register_kms_evidence_verification_key(%L, decode(%L, ''hex''))', '', v_pub),
    '23514', 'register empty kid');
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.register_kms_evidence_verification_key(NULL::text, decode(repeat('ab', 32), 'hex'))$q$,
    '23514', 'register null kid');
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.register_kms_evidence_verification_key('valid-kid-null-key', NULL::bytea)$q$,
    '23514', 'register null public key');
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.register_kms_evidence_verification_key('valid-kid-short-key', decode(repeat('ab', 31), 'hex'))$q$,
    '23514', 'register 31-byte public key');
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.register_kms_evidence_verification_key('valid-kid-long-key', decode(repeat('ab', 33), 'hex'))$q$,
    '23514', 'register 33-byte public key');
END $$;

-- Role isolation: runtime/login roles cannot invoke provisioning functions or
-- read/modify the registry table directly.
SET LOCAL ROLE app_runtime;
DO $$
BEGIN
  PERFORM public._kms_test_expect_error(
    format('SELECT auth.register_kms_evidence_verification_key(%L, decode(%L, ''hex''))',
      current_setting('test.kid3'), current_setting('test.pub3')),
    '42501', 'app_runtime execute provisioning denied');
  PERFORM public._kms_test_expect_error(
    'SELECT kid FROM auth.kms_evidence_verification_keys',
    '42501', 'app_runtime select registry denied');
END $$;
RESET ROLE;

SET LOCAL ROLE svc_kms_registry_login;
DO $$
BEGIN
  -- NOINHERIT login cannot call directly; it must SET ROLE provisioner.
  PERFORM public._kms_test_expect_error(
    format('SELECT auth.retire_kms_evidence_verification_key(%L)', current_setting('test.kid1')),
    '42501', 'svc_kms_registry_login direct execute denied');
  PERFORM public._kms_test_expect_error(
    'SELECT kid FROM auth.kms_evidence_verification_keys',
    '42501', 'svc_kms_registry_login direct select denied');
END $$;
RESET ROLE;

SET LOCAL ROLE kms_registry_provisioner;
DO $$
BEGIN
  PERFORM public._kms_test_expect_error(
    'SELECT kid FROM auth.kms_evidence_verification_keys',
    '42501', 'kms_registry_provisioner select registry denied');
END $$;
RESET ROLE;

-- Append-only / immutability triggers.
DO $$
BEGIN
  PERFORM public._kms_test_expect_error(
    $q$UPDATE auth.kms_evidence_verification_keys SET public_key_bytes = decode(repeat('cc', 32), 'hex') WHERE kid = 'kms-test-key-2'$q$,
    '42501', 'update public key material rejected');
  PERFORM public._kms_test_expect_error(
    $q$UPDATE auth.kms_evidence_verification_keys SET kid = 'renamed-kid' WHERE kid = 'kms-test-key-2'$q$,
    '42501', 'update kid rejected');
  PERFORM public._kms_test_expect_error(
    $q$DELETE FROM auth.kms_evidence_verification_keys WHERE kid = 'kms-test-key-2'$q$,
    '42501', 'delete registry row rejected');
  PERFORM public._kms_test_expect_error(
    $q$TRUNCATE auth.kms_evidence_verification_keys$q$,
    '42501', 'truncate registry rejected');
END $$;

-- Retire key1 (rotation overlap), then revoke key3 directly while active.
SET LOCAL ROLE kms_registry_provisioner;
SELECT auth.retire_kms_evidence_verification_key(current_setting('test.kid1'));
SELECT auth.revoke_kms_evidence_verification_key(current_setting('test.kid3'), '  synthetic active-key compromise  ');
RESET ROLE;

DO $$
DECLARE
  v_row RECORD;
BEGIN
  SELECT * INTO v_row FROM auth.kms_evidence_verification_keys WHERE kid='kms-test-key-1';
  IF v_row.key_state <> 'RETIRED_VERIFY_ONLY' OR v_row.retired_at IS NULL
     OR v_row.revoked_at IS NOT NULL OR v_row.revocation_reason IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: retired key row invalid';
  END IF;
  SELECT * INTO v_row FROM auth.kms_evidence_verification_keys WHERE kid='kms-test-key-3';
  IF v_row.key_state <> 'REVOKED_COMPROMISED' OR v_row.revoked_at IS NULL
     OR v_row.revocation_reason <> 'synthetic active-key compromise' OR v_row.retired_at IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: directly revoked key row invalid';
  END IF;

  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.retire_kms_evidence_verification_key('kms-test-key-1')$q$,
    '23514', 'retire already retired key rejected');
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.retire_kms_evidence_verification_key('kms-test-key-3')$q$,
    '23514', 'retire revoked key rejected');
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.retire_kms_evidence_verification_key('missing-test-kid')$q$,
    '23514', 'retire missing key rejected');
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.retire_kms_evidence_verification_key(NULL::text)$q$,
    '23514', 'retire null kid rejected');
  PERFORM public._kms_test_expect_error(
    $q$UPDATE auth.kms_evidence_verification_keys SET key_state='ACTIVE_SIGNING' WHERE kid='kms-test-key-1'$q$,
    '23514', 'retired key reactivation rejected');

  -- Invalid revocation reasons must not mutate active key2.
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.revoke_kms_evidence_verification_key('kms-test-key-2', NULL::text)$q$,
    '23514', 'revoke null reason rejected');
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.revoke_kms_evidence_verification_key('kms-test-key-2', '   ')$q$,
    '23514', 'revoke blank reason rejected');
  PERFORM public._kms_test_expect_error(
    format('SELECT auth.revoke_kms_evidence_verification_key(%L, %L)', 'kms-test-key-2', repeat('r', 513)),
    '23514', 'revoke overlong reason rejected');
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.revoke_kms_evidence_verification_key('missing-test-kid', 'valid synthetic reason')$q$,
    '23514', 'revoke missing key rejected');
  IF (SELECT key_state FROM auth.kms_evidence_verification_keys WHERE kid='kms-test-key-2') <> 'ACTIVE_SIGNING' THEN
    RAISE EXCEPTION 'FAIL: failed revocation mutated active key2';
  END IF;
  PERFORM public._kms_test_expect_error(
    $q$SELECT auth.revoke_kms_evidence_verification_key('kms-test-key-3', 'second revoke attempt')$q$,
    '23514', 'terminal revoked key cannot be revoked again');
END $$;

-- ---------------------------------------------------------------------------
-- 3. Verifier state/signature/binding/CR-KMS-001 negative tests
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_kid1 TEXT := current_setting('test.kid1');
  v_kid2 TEXT := current_setting('test.kid2');
  v_kid3 TEXT := current_setting('test.kid3');
  v_sec1 BYTEA := decode(current_setting('test.sec1'), 'hex');
  v_sec2 BYTEA := decode(current_setting('test.sec2'), 'hex');
  v_sec3 BYTEA := decode(current_setting('test.sec3'), 'hex');
  v_ts_now TEXT := to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_ts_no_offset TEXT := to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"');
  v_ts_offset_zero TEXT := replace(to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'Z', '+00:00');
  v_ts_old TEXT := to_char((NOW() - interval '30 days') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_ts_stale TEXT := to_char((NOW() - interval '16 minutes') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_ts_future TEXT := to_char((NOW() + interval '10 seconds') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_ts_retired_before TEXT := to_char((NOW() - interval '1 second') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_ts_retired_after TEXT := to_char((NOW() + interval '1 second') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_payload JSONB;
  v_variant JSONB;
  v_env TEXT;
  v_out JSONB;
  v_tampered TEXT;
BEGIN
  v_payload := jsonb_build_object(
    'requestId', '01900000-0000-7000-8000-000000000201',
    'dispositionOperationId', '44444444-4444-4444-8444-444444444444',
    'operationType', 'SCHEDULE_KEY_DELETION',
    'responseStatus', 'SUCCEEDED',
    'schoolId', '33333333-3333-4333-8333-333333333333',
    'pepperVersion', 1,
    'kmsKeyArn', 'arn:local-kms:local-dev-only:key/local-test-target',
    'awsRequestId', 'local-aws-valid-1',
    'issuedAt', v_ts_now,
    'effectiveAt', to_char((NOW() + interval '1 hour') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );

  -- Happy path with active key2.
  v_env := public._kms_test_sign_env(v_kid2, v_sec2, v_payload);
  v_out := auth.verify_kms_evidence_live(
    v_env, '33333333-3333-4333-8333-333333333333'::uuid, 1::smallint,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '01900000-0000-7000-8000-000000000201'::uuid,
    'arn:local-kms:local-dev-only:key/local-test-target',
    'SCHEDULE_KEY_DELETION', 'SUCCEEDED');
  IF v_out->>'requestId' <> '01900000-0000-7000-8000-000000000201'
     OR v_out->>'responseStatus' <> 'SUCCEEDED' THEN
    RAISE EXCEPTION 'FAIL: valid live evidence not returned';
  END IF;

  -- Explicit numeric UTC offset is accepted independently of session timezone.
  v_variant := jsonb_set(v_payload, '{issuedAt}', to_jsonb(v_ts_offset_zero));
  v_env := public._kms_test_sign_env(v_kid2, v_sec2, v_variant);
  v_out := auth.verify_kms_evidence_live(
    v_env, '33333333-3333-4333-8333-333333333333'::uuid, 1::smallint,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '01900000-0000-7000-8000-000000000201'::uuid,
    'arn:local-kms:local-dev-only:key/local-test-target',
    'SCHEDULE_KEY_DELETION', 'SUCCEEDED');
  IF v_out IS NULL THEN RAISE EXCEPTION 'FAIL: explicit offset issuedAt not accepted'; END IF;

  -- Historical wrapper accepts stale timestamps from active key; live rejects.
  v_variant := jsonb_set(v_payload, '{issuedAt}', to_jsonb(v_ts_old));
  v_env := public._kms_test_sign_env(v_kid2, v_sec2, v_variant);
  v_out := auth.verify_kms_evidence_historical(
    v_env, '33333333-3333-4333-8333-333333333333'::uuid, 1::smallint,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '01900000-0000-7000-8000-000000000201'::uuid,
    'arn:local-kms:local-dev-only:key/local-test-target',
    'SCHEDULE_KEY_DELETION', 'SUCCEEDED');
  IF v_out IS NULL THEN RAISE EXCEPTION 'FAIL: historical verification failed'; END IF;
  PERFORM public._kms_test_verify_expect_error(v_env, '23514', 'live stale evidence rejected');

  -- Rotation overlap: key1 retired now; before-retirement historical accepted,
  -- after-retirement historical rejected.
  v_variant := jsonb_set(v_payload, '{issuedAt}', to_jsonb(v_ts_retired_before));
  v_env := public._kms_test_sign_env(v_kid1, v_sec1, v_variant);
  v_out := auth.verify_kms_evidence_historical(
    v_env, '33333333-3333-4333-8333-333333333333'::uuid, 1::smallint,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '01900000-0000-7000-8000-000000000201'::uuid,
    'arn:local-kms:local-dev-only:key/local-test-target',
    'SCHEDULE_KEY_DELETION', 'SUCCEEDED');
  IF v_out IS NULL THEN RAISE EXCEPTION 'FAIL: retired overlap verification failed'; END IF;

  v_variant := jsonb_set(v_payload, '{issuedAt}', to_jsonb(v_ts_retired_after));
  v_env := public._kms_test_sign_env(v_kid1, v_sec1, v_variant);
  PERFORM public._kms_test_verify_expect_error(
    v_env, '42501', 'retired key post-retirement evidence rejected', p_historical => TRUE);

  -- Revoked active key3 rejected.
  v_env := public._kms_test_sign_env(v_kid3, v_sec3, v_payload);
  PERFORM public._kms_test_verify_expect_error(v_env, '42501', 'revoked active key rejected');
  PERFORM public._kms_test_verify_expect_error(
    v_env, '42501', 'revoked active key rejected historical', p_historical => TRUE);

  -- Revoke retired key1; now rotational historical evidence must fail too.
  EXECUTE 'SET LOCAL ROLE kms_registry_provisioner';
  PERFORM auth.revoke_kms_evidence_verification_key(v_kid1, 'synthetic retired key compromised');
  EXECUTE 'RESET ROLE';
  v_variant := jsonb_set(v_payload, '{issuedAt}', to_jsonb(v_ts_retired_before));
  v_env := public._kms_test_sign_env(v_kid1, v_sec1, v_variant);
  PERFORM public._kms_test_verify_expect_error(
    v_env, '42501', 'revoked retired key rejected historical', p_historical => TRUE);
  IF (SELECT key_state FROM auth.kms_evidence_verification_keys WHERE kid=v_kid1) <> 'REVOKED_COMPROMISED'
     OR (SELECT retired_at FROM auth.kms_evidence_verification_keys WHERE kid=v_kid1) IS NULL THEN
    RAISE EXCEPTION 'FAIL: revoking retired key did not preserve retired_at or set terminal state';
  END IF;

  -- Signature/encoding/key lookup failures.
  v_env := public._kms_test_sign_env(v_kid2, v_sec2, v_payload);
  PERFORM public._kms_test_verify_expect_error(NULL, '42501', 'null envelope rejected');
  PERFORM public._kms_test_verify_expect_error('', '42501', 'empty envelope rejected');
  PERFORM public._kms_test_verify_expect_error('v3.kid.payload.sig', '42501', 'wrong prefix rejected');
  PERFORM public._kms_test_verify_expect_error('v2.kms-test-key-2.!!!.zz', '42501', 'invalid encoding rejected');
  v_tampered := left(v_env, length(v_env) - 1) || CASE WHEN right(v_env, 1) = '0' THEN '1' ELSE '0' END;
  PERFORM public._kms_test_verify_expect_error(v_tampered, '42501', 'tampered signature rejected');
  v_tampered := split_part(v_env, '.', 1) || '.' || split_part(v_env, '.', 2) || '.'
    || split_part(v_env, '.', 3) || '.' || upper(split_part(v_env, '.', 4));
  PERFORM public._kms_test_verify_expect_error(
    v_tampered, '42501', 'uppercase signature hex rejected');
  v_variant := jsonb_set(v_payload, '{issuedAt}', to_jsonb(v_ts_no_offset));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'offset-less issuedAt rejected');
  v_variant := jsonb_set(v_payload, '{awsRequestId}', to_jsonb('local-aws-other'::text));
  v_tampered := split_part(v_env, '.', 1) || '.' || split_part(v_env, '.', 2) || '.'
    || encode(convert_to(v_variant::text, 'UTF8'), 'base64') || '.' || split_part(v_env, '.', 4);
  PERFORM public._kms_test_verify_expect_error(
    v_tampered, '42501', 'payload altered without re-sign rejected');
  PERFORM public._kms_test_verify_expect_error(
    replace(v_env, v_kid2, 'unknown-kid'), '42501', 'unknown kid rejected');
  -- Signature from wrong key over same payload.
  PERFORM public._kms_test_verify_expect_error(
    replace(v_env, v_kid2 || '.' || split_part(v_env, '.', 3), v_kid3 || '.' || split_part(v_env, '.', 3)),
    '42501', 'wrong key signature/kid rejected');

  -- Freshness failures on live wrapper.
  v_variant := jsonb_set(v_payload, '{issuedAt}', to_jsonb(v_ts_stale));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'stale live evidence rejected');
  v_variant := jsonb_set(v_payload, '{issuedAt}', to_jsonb(v_ts_future));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'future-dated live evidence rejected');

  -- requestId canonical UUIDv7 checks and binding mismatch.
  v_variant := v_payload - 'requestId';
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'missing requestId rejected');
  v_variant := jsonb_set(v_payload, '{requestId}', '12345'::jsonb);
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'non-string requestId rejected');
  v_variant := jsonb_set(v_payload, '{requestId}', to_jsonb('01900000-0000-7000-8000-00000000020A'::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'uppercase requestId rejected');
  v_variant := jsonb_set(v_payload, '{requestId}', to_jsonb('01900000-0000-4000-8000-000000000201'::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'non-UUIDv7 requestId rejected');
  v_variant := jsonb_set(v_payload, '{requestId}', to_jsonb('01900000-0000-7000-c000-000000000201'::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'invalid UUIDv7 variant requestId rejected');
  v_variant := jsonb_set(v_payload, '{requestId}', to_jsonb('{01900000-0000-7000-8000-000000000201}'::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'braced requestId rejected');
  PERFORM public._kms_test_verify_expect_error(
    v_env, '23514', 'requestId binding mismatch rejected',
    p_request_id => '01900000-0000-7000-8000-000000000299');
  PERFORM public._kms_test_verify_expect_error(
    v_env, '23514', 'null expected requestId rejected', p_request_id => NULL::uuid);

  -- responseStatus checks (only SUCCEEDED DB evidence allowed).
  v_variant := v_payload - 'responseStatus';
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'missing responseStatus rejected');
  v_variant := jsonb_set(v_payload, '{responseStatus}', '1'::jsonb);
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'non-string responseStatus rejected');
  v_variant := jsonb_set(v_payload, '{responseStatus}', to_jsonb('FAILED'::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'FAILED responseStatus rejected');
  v_variant := jsonb_set(v_payload, '{responseStatus}', to_jsonb('SUCCEEDED'::text))
    || jsonb_build_object('errorCode', 'KMS_UNAVAILABLE', 'retryable', true);
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'failure metadata rejected as DB evidence');
  v_variant := v_payload || jsonb_build_object('retryable', false);
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'retryable field rejected as DB evidence');
  PERFORM public._kms_test_verify_expect_error(
    v_env, '23514', 'expected responseStatus FAILED rejected',
    p_response_status => 'FAILED');
  PERFORM public._kms_test_verify_expect_error(
    v_env, '23514', 'expected responseStatus null rejected', p_response_status => NULL);

  -- Binding mismatch checks with valid signatures.
  v_variant := jsonb_set(v_payload, '{schoolId}', to_jsonb('55555555-5555-4555-8555-555555555555'::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'schoolId binding mismatch rejected');
  v_variant := jsonb_set(v_payload, '{pepperVersion}', '2'::jsonb);
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'pepperVersion binding mismatch rejected');
  v_variant := jsonb_set(v_payload, '{dispositionOperationId}', to_jsonb('66666666-6666-4666-8666-666666666666'::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'operation binding mismatch rejected');
  v_variant := jsonb_set(v_payload, '{kmsKeyArn}', to_jsonb('arn:local-kms:local-dev-only:key/other-key'::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'ARN binding mismatch rejected');
  v_variant := jsonb_set(v_payload, '{operationType}', to_jsonb('CANCEL_KEY_DELETION'::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'operationType binding mismatch rejected');
  v_variant := jsonb_set(v_payload, '{awsRequestId}', to_jsonb(''::text));
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'empty awsRequestId rejected');
  v_variant := v_payload - 'awsRequestId';
  PERFORM public._kms_test_verify_expect_error(
    public._kms_test_sign_env(v_kid2, v_sec2, v_variant), '23514', 'missing awsRequestId rejected');
END $$;

-- ---------------------------------------------------------------------------
-- 4. Stage B 008 transition contract (when installed)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_installed BOOLEAN := pg_catalog.to_regprocedure(
    'internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)') IS NOT NULL;
BEGIN
  IF NOT v_installed THEN
    RAISE NOTICE 'BLOCKED_STAGE_B_P1: Stage B 008 transition functions are not installed; transition tests not executed.';
    RETURN;
  END IF;

  -- Ownership/security/search_path/grants/old overload absence.
  DECLARE
    v_fail TEXT;
  BEGIN
    SELECT string_agg(fn.sig, ', ') INTO v_fail
    FROM (VALUES
      ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
      ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
      ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
      ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
    ) AS fn(sig)
    LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fn.sig)
    LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
    WHERE p.oid IS NULL OR NOT p.prosecdef OR r.rolname IS DISTINCT FROM 'app_owner'
       OR p.proconfig IS NULL OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp']);
    IF v_fail IS NOT NULL THEN
      RAISE EXCEPTION 'FAIL: Stage B transition catalog violation: %', v_fail;
    END IF;

    IF pg_catalog.to_regprocedure('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,text,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,text,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,text,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,text,text)') IS NOT NULL THEN
      RAISE EXCEPTION 'FAIL: old 5-argument transition overloads still present';
    END IF;

    IF public._kms_test_transition_grant_violations() <> 0 THEN
      RAISE EXCEPTION 'FAIL: transition execute grant matrix violation (count=%)',
        public._kms_test_transition_grant_violations();
    END IF;
    IF public._kms_test_transition_owner_violations() <> 0 THEN
      RAISE EXCEPTION 'FAIL: transition function owner regression (count=%)',
        public._kms_test_transition_owner_violations();
    END IF;
    IF public._kms_test_audit_owner_violations() <> 0 THEN
      RAISE EXCEPTION 'FAIL: migration_audit_logs missing or owner is not app_owner';
    END IF;

    IF pg_catalog.to_regclass('internal_migrations.migration_audit_logs') IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM internal_migrations.migration_audit_logs
         WHERE migration_id='DB-CHG-007-KMS' AND migration_version='1.0.0'
           AND metadata_jsonb->>'post_fingerprint' = 'FP_DB_CHG_007_KMS_V1_0_0'
       ) THEN
      RAISE EXCEPTION 'FAIL: Stage B 008 audit row missing or fingerprint mismatch';
    END IF;

    IF pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)') IS NULL THEN
      RAISE EXCEPTION 'FAIL: Stage A 008 verifier missing under Stage B';
    END IF;
  END;
END $$;

-- Negative regression assertions: inject ACL/owner violations inside rolled-back
-- subtransactions and prove the assertion matrix detects each one.
DO $$
DECLARE
  v_installed BOOLEAN := pg_catalog.to_regprocedure(
    'internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)') IS NOT NULL;
  v_sentinel CONSTANT TEXT := '__kms_test_rollback_probe__';
BEGIN
  IF NOT v_installed THEN
    RETURN;
  END IF;

  -- Unexpected role execute grant detected.
  BEGIN
    EXECUTE 'GRANT EXECUTE ON FUNCTION internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text) TO app_runtime';
    IF public._kms_test_transition_grant_violations() = 0 THEN
      RAISE EXCEPTION 'FAIL: injected app_runtime execute grant was not detected';
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = v_sentinel;
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM IS DISTINCT FROM v_sentinel THEN RAISE; END IF;
  END;

  -- Direct PUBLIC execute grant detected.
  BEGIN
    EXECUTE 'GRANT EXECUTE ON FUNCTION internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text) TO PUBLIC';
    IF public._kms_test_transition_grant_violations() = 0 THEN
      RAISE EXCEPTION 'FAIL: injected PUBLIC execute grant was not detected';
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = v_sentinel;
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM IS DISTINCT FROM v_sentinel THEN RAISE; END IF;
  END;

  -- Missing app_maintenance execute grant detected.
  BEGIN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text) FROM app_maintenance';
    IF public._kms_test_transition_grant_violations() = 0 THEN
      RAISE EXCEPTION 'FAIL: revoked app_maintenance execute grant was not detected';
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = v_sentinel;
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM IS DISTINCT FROM v_sentinel THEN RAISE; END IF;
  END;

  -- Wrong transition function owner detected.
  BEGIN
    EXECUTE 'ALTER FUNCTION internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text) OWNER TO sec_trust_anchor_owner';
    IF public._kms_test_transition_owner_violations() = 0 THEN
      RAISE EXCEPTION 'FAIL: injected transition function owner regression was not detected';
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = v_sentinel;
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM IS DISTINCT FROM v_sentinel THEN RAISE; END IF;
  END;

  IF public._kms_test_transition_grant_violations() <> 0
     OR public._kms_test_transition_owner_violations() <> 0 THEN
    RAISE EXCEPTION 'FAIL: rollback probes did not restore transition ACL/owner baseline';
  END IF;
END $$;

-- Transition behavior tests run only if Stage B 008 is installed.
DO $$
DECLARE
  v_installed BOOLEAN := pg_catalog.to_regprocedure(
    'internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)') IS NOT NULL;
  c_school UUID := '33333333-3333-4333-8333-333333333333';
  c_arn TEXT := 'arn:local-kms:local-dev-only:key/local-test-target';
  c_op_sched UUID := '44444444-4444-4444-8444-444444444444';
  c_op_cancel UUID := '44444444-4444-4444-8444-444444444445';
  c_op_confirm UUID := '44444444-4444-4444-8444-444444444446';
  c_op_cf UUID := '44444444-4444-4444-8444-444444444447';
  c_req_sched UUID := '01900000-0000-7000-8000-000000000301';
  c_req_cancel UUID := '01900000-0000-7000-8000-000000000302';
  c_req_confirm UUID := '01900000-0000-7000-8000-000000000303';
  c_req_cf UUID := '01900000-0000-7000-8000-000000000304';
  c_req_bad UUID := '01900000-0000-7000-8000-000000000399';
  v_kid2 TEXT := current_setting('test.kid2');
  v_sec2 BYTEA := decode(current_setting('test.sec2'), 'hex');
  v_ts_now TEXT;
  v_payload JSONB;
  v_env TEXT;
  v_code TEXT;
  v_msg TEXT;
  v_row_before JSONB;
  v_events_before BIGINT;
  v_outbox_before BIGINT;
  v_result TEXT;
BEGIN
  IF NOT v_installed THEN
    RETURN;
  END IF;

  v_ts_now := to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

  -- Synthetic minimal fixtures (rolled back at end of script).
  INSERT INTO public.school_tenants (id) VALUES (c_school) ON CONFLICT (id) DO NOTHING;

  -- Pepper 1: DISPOSITION_ELIGIBLE for schedule success/rejection tests.
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id
  ) VALUES (
    c_school, 1, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'DISPOSITION_ELIGIBLE', c_op_sched
  );

  -- Pepper 2: scheduled with legal hold pending, cancellation succeeds before expiry.
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 2, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op_cancel,
    'local-aws-existing-2', NOW() - interval '1 hour', NOW() + interval '1 hour', TRUE
  );

  -- Pepper 3: cancel boundary equality (NOW() >= effective rejects).
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 3, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op_cancel,
    'local-aws-existing-3', NOW() - interval '1 hour', NOW(), TRUE
  );

  -- Pepper 4: cancel boundary past.
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 4, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op_cancel,
    'local-aws-existing-4', NOW() - interval '2 hours', NOW() - interval '1 hour', TRUE
  );

  -- Pepper 5: confirm at equality (accepted).
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 5, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op_confirm,
    'local-aws-existing-5', NOW() - interval '1 hour', NOW(), FALSE
  );

  -- Pepper 6: confirm before effective (rejected).
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 6, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op_confirm,
    'local-aws-existing-6', NOW() - interval '1 hour', NOW() + interval '1 hour', FALSE
  );

  -- Pepper 7: cancel-failed reconciliation before effective (rejected).
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 7, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op_cf,
    'local-aws-existing-7', NOW() - interval '1 hour', NOW() + interval '1 hour', TRUE
  );

  -- Pepper 8: cancel-failed reconciliation at equality (accepted).
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 8, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op_cf,
    'local-aws-existing-8', NOW() - interval '1 hour', NOW(), TRUE
  );

  -- 4.1 SCHEDULE success.
  v_payload := jsonb_build_object(
    'requestId', c_req_sched, 'dispositionOperationId', c_op_sched,
    'operationType', 'SCHEDULE_KEY_DELETION', 'responseStatus', 'SUCCEEDED',
    'schoolId', c_school, 'pepperVersion', 1, 'kmsKeyArn', c_arn,
    'awsRequestId', 'local-aws-schedule-1', 'issuedAt', v_ts_now,
    'effectiveAt', to_char((NOW() + interval '1 hour') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );
  v_env := public._kms_test_sign_env(v_kid2, v_sec2, v_payload);
  EXECUTE 'SET LOCAL ROLE app_maintenance';
  SELECT internal_maintenance.record_kms_deletion_scheduled(c_school, 1::smallint, c_op_sched, c_req_sched, c_arn, v_env);
  EXECUTE 'RESET ROLE';
  IF (SELECT disposition_state FROM auth.tenant_closure_peppers WHERE school_id=c_school AND pepper_version=1) <> 'KMS_DELETION_SCHEDULED'
     OR (SELECT kms_schedule_request_id FROM auth.tenant_closure_peppers WHERE school_id=c_school AND pepper_version=1) <> 'local-aws-schedule-1'
     OR (SELECT count(*) FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=1 AND event_type='KMS_DELETION_SCHEDULED') <> 1 THEN
    RAISE EXCEPTION 'FAIL: schedule success did not apply expected state/event';
  END IF;

  -- Schedule requestId mismatch / null / failure envelope / past effectiveAt fail with zero mutation.
  SELECT to_jsonb(t) INTO v_row_before FROM auth.tenant_closure_peppers t WHERE school_id=c_school AND pepper_version=1;
  SELECT count(*) INTO v_events_before FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=1;
  BEGIN
    PERFORM internal_maintenance.record_kms_deletion_scheduled(c_school, 1::smallint, c_op_sched, c_req_bad, c_arn, v_env);
    RAISE EXCEPTION 'expected requestId mismatch rejection';
  EXCEPTION WHEN SQLSTATE '23514' THEN NULL; END;
  BEGIN
    PERFORM internal_maintenance.record_kms_deletion_scheduled(c_school, 1::smallint, c_op_sched, NULL::uuid, c_arn, v_env);
    RAISE EXCEPTION 'expected null requestId rejection';
  EXCEPTION WHEN SQLSTATE '23514' THEN NULL; END;
  v_payload := jsonb_set(v_payload, '{responseStatus}', to_jsonb('FAILED'::text))
    || jsonb_build_object('errorCode','KMS_UNAVAILABLE','retryable',true);
  v_payload := v_payload - 'schoolId' - 'pepperVersion' - 'kmsKeyArn' - 'awsRequestId' - 'effectiveAt';
  BEGIN
    PERFORM internal_maintenance.record_kms_deletion_scheduled(
      c_school, 1::smallint, c_op_sched, c_req_sched, c_arn,
      public._kms_test_sign_env(v_kid2, v_sec2, v_payload));
    RAISE EXCEPTION 'expected failure envelope rejection';
  EXCEPTION WHEN SQLSTATE '23514' THEN NULL; END;
  IF (SELECT to_jsonb(t) FROM auth.tenant_closure_peppers t WHERE school_id=c_school AND pepper_version=1) IS DISTINCT FROM v_row_before
     OR (SELECT count(*) FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=1) <> v_events_before THEN
    RAISE EXCEPTION 'FAIL: rejected schedule mutated row/events';
  END IF;

  -- 4.2 CANCEL success before effective time, then ALREADY_CANCELLED idempotent branch.
  v_payload := jsonb_build_object(
    'requestId', c_req_cancel, 'dispositionOperationId', c_op_cancel,
    'operationType', 'CANCEL_KEY_DELETION', 'responseStatus', 'SUCCEEDED',
    'schoolId', c_school, 'pepperVersion', 2, 'kmsKeyArn', c_arn,
    'awsRequestId', 'local-aws-cancel-2', 'issuedAt', v_ts_now
  );
  v_env := public._kms_test_sign_env(v_kid2, v_sec2, v_payload);
  EXECUTE 'SET LOCAL ROLE app_maintenance';
  SELECT internal_maintenance.cancel_kms_deletion_for_legal_hold(c_school, 2::smallint, c_op_cancel, c_req_cancel, c_arn, v_env) INTO v_result;
  IF v_result <> 'CANCELLED' THEN RAISE EXCEPTION 'FAIL: expected CANCELLED got %', v_result; END IF;
  SELECT internal_maintenance.cancel_kms_deletion_for_legal_hold(c_school, 2::smallint, c_op_cancel, c_req_cancel, c_arn, v_env) INTO v_result;
  IF v_result <> 'ALREADY_CANCELLED' THEN RAISE EXCEPTION 'FAIL: expected ALREADY_CANCELLED got %', v_result; END IF;
  EXECUTE 'RESET ROLE';
  IF (SELECT disposition_state FROM auth.tenant_closure_peppers WHERE school_id=c_school AND pepper_version=2) <> 'ACTIVE'
     OR (SELECT count(*) FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=2 AND event_type='KMS_DELETION_CANCELLED') <> 1 THEN
    RAISE EXCEPTION 'FAIL: cancel/ALREADY_CANCELLED state or event count invalid';
  END IF;

  -- Cancel boundaries: equality (pepper 3) and past (pepper 4) reject with zero mutation.
  SELECT to_jsonb(t) INTO v_row_before FROM auth.tenant_closure_peppers t WHERE school_id=c_school AND pepper_version=3;
  SELECT count(*) INTO v_events_before FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=3;
  v_payload := jsonb_build_object(
    'requestId', '01900000-0000-7000-8000-000000000312', 'dispositionOperationId', c_op_cancel,
    'operationType', 'CANCEL_KEY_DELETION', 'responseStatus', 'SUCCEEDED',
    'schoolId', c_school, 'pepperVersion', 3, 'kmsKeyArn', c_arn,
    'awsRequestId', 'local-aws-cancel-3', 'issuedAt', v_ts_now
  );
  BEGIN
    PERFORM internal_maintenance.cancel_kms_deletion_for_legal_hold(
      c_school, 3::smallint, c_op_cancel, '01900000-0000-7000-8000-000000000312'::uuid, c_arn,
      public._kms_test_sign_env(v_kid2, v_sec2, v_payload));
    RAISE EXCEPTION 'expected cancel equality rejection';
  EXCEPTION WHEN SQLSTATE '23514' THEN NULL; END;
  IF (SELECT to_jsonb(t) FROM auth.tenant_closure_peppers t WHERE school_id=c_school AND pepper_version=3) IS DISTINCT FROM v_row_before
     OR (SELECT count(*) FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=3) <> v_events_before THEN
    RAISE EXCEPTION 'FAIL: rejected cancel equality mutated row/events';
  END IF;

  v_payload := jsonb_set(v_payload, '{pepperVersion}', '4'::jsonb);
  v_payload := jsonb_set(v_payload, '{requestId}', to_jsonb('01900000-0000-7000-8000-000000000313'::text));
  BEGIN
    PERFORM internal_maintenance.cancel_kms_deletion_for_legal_hold(
      c_school, 4::smallint, c_op_cancel, '01900000-0000-7000-8000-000000000313'::uuid, c_arn,
      public._kms_test_sign_env(v_kid2, v_sec2, v_payload));
    RAISE EXCEPTION 'expected cancel past-effective rejection';
  EXCEPTION WHEN SQLSTATE '23514' THEN NULL; END;
  IF (SELECT disposition_state FROM auth.tenant_closure_peppers WHERE school_id=c_school AND pepper_version=4) <> 'KMS_DELETION_SCHEDULED' THEN
    RAISE EXCEPTION 'FAIL: rejected cancel past-effective mutated row';
  END IF;

  -- 4.3 CONFIRM: before effective (pepper 6) rejects; equality (pepper 5) accepts.
  SELECT to_jsonb(t) INTO v_row_before FROM auth.tenant_closure_peppers t WHERE school_id=c_school AND pepper_version=6;
  SELECT count(*) INTO v_events_before FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=6;
  v_payload := jsonb_build_object(
    'requestId', '01900000-0000-7000-8000-000000000316', 'dispositionOperationId', c_op_confirm,
    'operationType', 'CONFIRM_KEY_DESTROYED', 'responseStatus', 'SUCCEEDED',
    'schoolId', c_school, 'pepperVersion', 6, 'kmsKeyArn', c_arn,
    'awsRequestId', 'local-aws-confirm-6', 'issuedAt', v_ts_now,
    'observedKeyState', 'Deleted'
  );
  BEGIN
    PERFORM internal_maintenance.confirm_kms_key_destroyed(
      c_school, 6::smallint, c_op_confirm, '01900000-0000-7000-8000-000000000316'::uuid, c_arn,
      public._kms_test_sign_env(v_kid2, v_sec2, v_payload));
    RAISE EXCEPTION 'expected confirm before effective rejection';
  EXCEPTION WHEN SQLSTATE '23514' THEN NULL; END;
  IF (SELECT to_jsonb(t) FROM auth.tenant_closure_peppers t WHERE school_id=c_school AND pepper_version=6) IS DISTINCT FROM v_row_before
     OR (SELECT count(*) FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=6) <> v_events_before THEN
    RAISE EXCEPTION 'FAIL: rejected confirm mutated row/events';
  END IF;

  -- Invalid observedKeyState also rejected.
  v_payload := jsonb_set(v_payload, '{pepperVersion}', '5'::jsonb);
  v_payload := jsonb_set(v_payload, '{requestId}', to_jsonb(c_req_confirm));
  v_payload := jsonb_set(v_payload, '{observedKeyState}', to_jsonb('Pending'::text));
  BEGIN
    PERFORM internal_maintenance.confirm_kms_key_destroyed(
      c_school, 5::smallint, c_op_confirm, c_req_confirm, c_arn,
      public._kms_test_sign_env(v_kid2, v_sec2, v_payload));
    RAISE EXCEPTION 'expected invalid observedKeyState rejection';
  EXCEPTION WHEN SQLSTATE '23514' THEN NULL; END;

  v_payload := jsonb_set(v_payload, '{observedKeyState}', to_jsonb('Deleted'::text));
  EXECUTE 'SET LOCAL ROLE app_maintenance';
  SELECT internal_maintenance.confirm_kms_key_destroyed(
    c_school, 5::smallint, c_op_confirm, c_req_confirm, c_arn,
    public._kms_test_sign_env(v_kid2, v_sec2, v_payload));
  EXECUTE 'RESET ROLE';
  IF (SELECT disposition_state FROM auth.tenant_closure_peppers WHERE school_id=c_school AND pepper_version=5) <> 'KMS_KEY_DESTROYED'
     OR (SELECT kms_destruction_confirmed_at FROM auth.tenant_closure_peppers WHERE school_id=c_school AND pepper_version=5) IS NULL
     OR (SELECT count(*) FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=5 AND event_type='KMS_KEY_DESTROYED') <> 1 THEN
    RAISE EXCEPTION 'FAIL: confirm equality did not apply expected state/event';
  END IF;

  -- 4.4 CANCEL_FAILED reconciliation: before effective (pepper 7) rejects with zero
  -- mutation; equality (pepper 8) accepts and inserts event + outbox.
  SELECT to_jsonb(t) INTO v_row_before FROM auth.tenant_closure_peppers t WHERE school_id=c_school AND pepper_version=7;
  SELECT count(*) INTO v_events_before FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=7;
  SELECT count(*) INTO v_outbox_before FROM public.outbox_events WHERE school_id=c_school;
  v_payload := jsonb_build_object(
    'requestId', '01900000-0000-7000-8000-000000000317', 'dispositionOperationId', c_op_cf,
    'operationType', 'CANCEL_FAILED_KEY_DESTROYED', 'responseStatus', 'SUCCEEDED',
    'schoolId', c_school, 'pepperVersion', 7, 'kmsKeyArn', c_arn,
    'awsRequestId', 'local-aws-cf-7', 'issuedAt', v_ts_now,
    'observedKeyState', 'Deleted'
  );
  BEGIN
    PERFORM internal_maintenance.record_kms_cancellation_failed_key_destroyed(
      c_school, 7::smallint, c_op_cf, '01900000-0000-7000-8000-000000000317'::uuid, c_arn,
      public._kms_test_sign_env(v_kid2, v_sec2, v_payload));
    RAISE EXCEPTION 'expected cancel-failed before effective rejection';
  EXCEPTION WHEN SQLSTATE '23514' THEN NULL; END;
  IF (SELECT to_jsonb(t) FROM auth.tenant_closure_peppers t WHERE school_id=c_school AND pepper_version=7) IS DISTINCT FROM v_row_before
     OR (SELECT count(*) FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=7) <> v_events_before
     OR (SELECT count(*) FROM public.outbox_events WHERE school_id=c_school) <> v_outbox_before THEN
    RAISE EXCEPTION 'FAIL: rejected cancel-failed mutated row/events/outbox';
  END IF;

  v_payload := jsonb_set(v_payload, '{pepperVersion}', '8'::jsonb);
  v_payload := jsonb_set(v_payload, '{requestId}', to_jsonb(c_req_cf));
  v_env := public._kms_test_sign_env(v_kid2, v_sec2, v_payload);
  EXECUTE 'SET LOCAL ROLE app_maintenance';
  SELECT internal_maintenance.record_kms_cancellation_failed_key_destroyed(
    c_school, 8::smallint, c_op_cf, c_req_cf, c_arn, v_env);
  EXECUTE 'RESET ROLE';
  IF (SELECT disposition_state FROM auth.tenant_closure_peppers WHERE school_id=c_school AND pepper_version=8) <> 'KMS_DESTROYED_UNDER_LEGAL_HOLD'
     OR (SELECT count(*) FROM auth.tenant_closure_disposition_events WHERE school_id=c_school AND pepper_version=8 AND event_type='KMS_CANCELLATION_FAILED_KEY_ALREADY_DESTROYED') <> 1
     OR (SELECT count(*) FROM public.outbox_events WHERE school_id=c_school AND event_type='compliance.legal_hold.post_kms_destruction.v1') <> 1 THEN
    RAISE EXCEPTION 'FAIL: cancel-failed equality did not apply state/event/outbox';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 5. Stage B 009 durable maintenance pending/retry state (APR-SQL-04)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_installed BOOLEAN := pg_catalog.to_regprocedure(
    'internal_maintenance.record_kms_pending_operation(uuid,smallint,uuid,uuid,text,text,integer,integer)') IS NOT NULL;
  c_school UUID := '33333333-3333-4333-8333-333333333333';
  c_arn TEXT := 'arn:local-kms:local-dev-only:key/local-test-target';
  c_op9 UUID := '44444444-4444-4444-8444-444444444449';
  c_op10 UUID := '44444444-4444-4444-8444-444444444450';
  c_op11 UUID := '44444444-4444-4444-8444-444444444451';
  c_op12 UUID := '44444444-4444-4444-8444-444444444452';
  c_req9 UUID := '01900000-0000-7000-8000-000000000901';
  c_req9b UUID := '01900000-0000-7000-8000-000000000902';
  c_req10 UUID := '01900000-0000-7000-8000-000000000911';
  c_req10b UUID := '01900000-0000-7000-8000-000000000912';
  c_req10c UUID := '01900000-0000-7000-8000-000000000913';
  c_req10d UUID := '01900000-0000-7000-8000-000000000914';
  c_req11 UUID := '01900000-0000-7000-8000-000000000921';
  c_req11b UUID := '01900000-0000-7000-8000-000000000922';
  c_req11c UUID := '01900000-0000-7000-8000-000000000923';
  c_req11d UUID := '01900000-0000-7000-8000-000000000924';
  v_fail TEXT;
  v_status TEXT;
  v_attempt INTEGER;
  v_max INTEGER;
  v_rec RECORD;
  v_count INTEGER;
BEGIN
  IF NOT v_installed THEN
    RAISE NOTICE 'BLOCKED_STAGE_B_009: Stage B 009 durable maintenance state functions are not installed; pending/retry tests not executed.';
    RETURN;
  END IF;

  -- 5.1 Ownership / SECURITY DEFINER / fixed search_path / execute-only ACLs.
  SELECT string_agg(fn.sig, ', ') INTO v_fail
  FROM (VALUES
    ('internal_maintenance.record_kms_pending_operation(uuid,smallint,uuid,uuid,text,text,integer,integer)'),
    ('internal_maintenance.get_kms_pending_operation(uuid)'),
    ('internal_maintenance.record_kms_retryable_failure(uuid,text,timestamp with time zone)'),
    ('internal_maintenance.mark_kms_reconciliation_pending(uuid,text)'),
    ('internal_maintenance.complete_kms_pending_operation(uuid,text,text)'),
    ('internal_maintenance.list_due_kms_pending_operations(timestamp with time zone,timestamp with time zone,integer)'),
    ('internal_maintenance.claim_kms_pending_retry(uuid,uuid)'),
    ('internal_maintenance.claim_kms_pending_reconciliation(uuid,uuid,text,timestamp with time zone,timestamp with time zone)'),
    ('internal_maintenance.get_kms_disposition_state(uuid,smallint)')
  ) AS fn(sig)
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fn.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.oid IS NULL OR NOT p.prosecdef OR r.rolname IS DISTINCT FROM 'app_owner'
     OR p.proconfig IS NULL OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp']);
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Stage B 009 state function catalog violation: %', v_fail;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
    WHERE n.nspname = 'internal_maintenance'
      AND c.relname = 'kms_pending_operations'
      AND c.relkind IN ('r', 'p')
      AND c.relrowsecurity = TRUE
      AND r.rolname = 'app_owner'
  ) THEN
    RAISE EXCEPTION 'FAIL: Stage B 009 kms_pending_operations missing or owner/RLS mismatch';
  END IF;

  SELECT string_agg(COALESCE(r.rolname, 'PUBLIC') || ':' || a.privilege_type, ', ') INTO v_fail
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) a
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = a.grantee
  WHERE n.nspname = 'internal_maintenance'
    AND c.relname = 'kms_pending_operations'
    AND a.grantee <> c.relowner;
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Stage B 009 unexpected direct table ACL grants: %', v_fail;
  END IF;

  SELECT string_agg(role_name || ':' || priv, ', ') INTO v_fail
  FROM (VALUES
    ('app_maintenance'),('app_runtime'),('app_event_consumer'),('app_platform_runtime'),
    ('app_outbox_relay'),('app_controlled_writer'),('sec_compliance_auditor'),
    ('kms_registry_provisioner'),('svc_migrator_login'),('svc_sec_anchor_login'),
    ('svc_compliance_auditor_login'),('svc_api_login'),('svc_worker_login'),
    ('svc_outbox_relay_login'),('svc_platform_login'),('svc_checkpoint_repl_login'),
    ('svc_kms_registry_login')
  ) AS roles(role_name)
  CROSS JOIN (VALUES
    ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')
  ) AS privs(priv)
  WHERE pg_catalog.has_table_privilege(role_name, 'internal_maintenance.kms_pending_operations', priv);
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Stage B 009 unexpected effective table privileges: %', v_fail;
  END IF;

  SELECT string_agg(fn.sig, ', ') INTO v_fail
  FROM (VALUES
    ('internal_maintenance.record_kms_pending_operation(uuid,smallint,uuid,uuid,text,text,integer,integer)'),
    ('internal_maintenance.get_kms_pending_operation(uuid)'),
    ('internal_maintenance.record_kms_retryable_failure(uuid,text,timestamp with time zone)'),
    ('internal_maintenance.mark_kms_reconciliation_pending(uuid,text)'),
    ('internal_maintenance.complete_kms_pending_operation(uuid,text,text)'),
    ('internal_maintenance.list_due_kms_pending_operations(timestamp with time zone,timestamp with time zone,integer)'),
    ('internal_maintenance.claim_kms_pending_retry(uuid,uuid)'),
    ('internal_maintenance.claim_kms_pending_reconciliation(uuid,uuid,text,timestamp with time zone,timestamp with time zone)'),
    ('internal_maintenance.get_kms_disposition_state(uuid,smallint)')
  ) AS fn(sig)
  WHERE EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc p
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
    WHERE p.oid = pg_catalog.to_regprocedure(fn.sig)
      AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
  );
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Stage B 009 PUBLIC execute grant present: %', v_fail;
  END IF;

  SELECT string_agg(fn.sig || ':' || COALESCE(r.rolname, 'PUBLIC'), ', ') INTO v_fail
  FROM (VALUES
    ('internal_maintenance.record_kms_pending_operation(uuid,smallint,uuid,uuid,text,text,integer,integer)'),
    ('internal_maintenance.get_kms_pending_operation(uuid)'),
    ('internal_maintenance.record_kms_retryable_failure(uuid,text,timestamp with time zone)'),
    ('internal_maintenance.mark_kms_reconciliation_pending(uuid,text)'),
    ('internal_maintenance.complete_kms_pending_operation(uuid,text,text)'),
    ('internal_maintenance.list_due_kms_pending_operations(timestamp with time zone,timestamp with time zone,integer)'),
    ('internal_maintenance.claim_kms_pending_retry(uuid,uuid)'),
    ('internal_maintenance.claim_kms_pending_reconciliation(uuid,uuid,text,timestamp with time zone,timestamp with time zone)'),
    ('internal_maintenance.get_kms_disposition_state(uuid,smallint)')
  ) AS fn(sig)
  JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fn.sig)
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = a.grantee
  WHERE a.privilege_type = 'EXECUTE'
    AND a.grantee <> 0
    AND r.rolname IS DISTINCT FROM 'app_maintenance';
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Stage B 009 unexpected function ACL grants: %', v_fail;
  END IF;

  SELECT string_agg(fn.sig, ', ') INTO v_fail
  FROM (VALUES
    ('internal_maintenance.record_kms_pending_operation(uuid,smallint,uuid,uuid,text,text,integer,integer)'),
    ('internal_maintenance.get_kms_pending_operation(uuid)'),
    ('internal_maintenance.record_kms_retryable_failure(uuid,text,timestamp with time zone)'),
    ('internal_maintenance.mark_kms_reconciliation_pending(uuid,text)'),
    ('internal_maintenance.complete_kms_pending_operation(uuid,text,text)'),
    ('internal_maintenance.list_due_kms_pending_operations(timestamp with time zone,timestamp with time zone,integer)'),
    ('internal_maintenance.claim_kms_pending_retry(uuid,uuid)'),
    ('internal_maintenance.claim_kms_pending_reconciliation(uuid,uuid,text,timestamp with time zone,timestamp with time zone)'),
    ('internal_maintenance.get_kms_disposition_state(uuid,smallint)')
  ) AS fn(sig)
  WHERE NOT pg_catalog.has_function_privilege('app_maintenance', fn.sig, 'EXECUTE');
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Stage B 009 app_maintenance missing execute grants: %', v_fail;
  END IF;

  SELECT string_agg(fn.sig || ':' || role_name, ', ') INTO v_fail
  FROM (VALUES
    ('internal_maintenance.record_kms_pending_operation(uuid,smallint,uuid,uuid,text,text,integer,integer)'),
    ('internal_maintenance.get_kms_pending_operation(uuid)'),
    ('internal_maintenance.record_kms_retryable_failure(uuid,text,timestamp with time zone)'),
    ('internal_maintenance.mark_kms_reconciliation_pending(uuid,text)'),
    ('internal_maintenance.complete_kms_pending_operation(uuid,text,text)'),
    ('internal_maintenance.list_due_kms_pending_operations(timestamp with time zone,timestamp with time zone,integer)'),
    ('internal_maintenance.claim_kms_pending_retry(uuid,uuid)'),
    ('internal_maintenance.claim_kms_pending_reconciliation(uuid,uuid,text,timestamp with time zone,timestamp with time zone)'),
    ('internal_maintenance.get_kms_disposition_state(uuid,smallint)')
  ) AS fn(sig)
  CROSS JOIN (VALUES
    ('app_owner'),('app_runtime'),('app_event_consumer'),('app_platform_runtime'),
    ('app_outbox_relay'),('app_controlled_writer'),('sec_compliance_auditor'),
    ('kms_registry_provisioner'),('svc_migrator_login'),('svc_sec_anchor_login'),
    ('svc_compliance_auditor_login'),('svc_api_login'),('svc_worker_login'),
    ('svc_outbox_relay_login'),('svc_platform_login'),('svc_checkpoint_repl_login'),
    ('svc_kms_registry_login')
  ) AS roles(role_name)
  WHERE pg_catalog.has_function_privilege(role_name, fn.sig, 'EXECUTE');
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Stage B 009 unexpected state execute grants: %', v_fail;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM internal_migrations.migration_audit_logs
    WHERE migration_id='DB-CHG-007-KMS' AND migration_version='1.1.0'
      AND metadata_jsonb->>'pre_fingerprint' = 'FP_DB_CHG_007_KMS_V1_0_0'
      AND metadata_jsonb->>'post_fingerprint' = 'FP_DB_CHG_007_KMS_V1_1_0'
  ) OR NOT EXISTS (
    SELECT 1 FROM internal_migrations.migration_audit_logs
    WHERE migration_id='DB-CHG-007-KMS' AND migration_version='1.0.0'
      AND metadata_jsonb->>'post_fingerprint' = 'FP_DB_CHG_007_KMS_V1_0_0'
  ) THEN
    RAISE EXCEPTION 'FAIL: Stage B 009 audit row or 1.0.0 predecessor row missing/mismatched';
  END IF;

  -- Direct table DML/SELECT denied to app_maintenance.
  EXECUTE 'SET LOCAL ROLE app_maintenance';
  PERFORM public._kms_test_expect_error(
    'SELECT 1 FROM internal_maintenance.kms_pending_operations LIMIT 1',
    '42501', 'app_maintenance direct pending SELECT denied');
  PERFORM public._kms_test_expect_error(
    $q$INSERT INTO internal_maintenance.kms_pending_operations (school_id, pepper_version, disposition_operation_id, request_id, operation_type, kms_key_arn, max_attempts, max_reconciliation_attempts) VALUES ('33333333-3333-4333-8333-333333333333', 9, '44444444-4444-4444-8444-444444444449', '01900000-0000-7000-8000-000000000999', 'SCHEDULE_KEY_DELETION', 'arn:local-kms:local-dev-only:key/local-test-target', 2, 2)$q$,
    '42501', 'app_maintenance direct pending INSERT denied');
  PERFORM public._kms_test_expect_error(
    'UPDATE internal_maintenance.kms_pending_operations SET status = ''COMPLETED''',
    '42501', 'app_maintenance direct pending UPDATE denied');
  PERFORM public._kms_test_expect_error(
    'DELETE FROM internal_maintenance.kms_pending_operations',
    '42501', 'app_maintenance direct pending DELETE denied');
  EXECUTE 'RESET ROLE';

  -- Synthetic fixtures for durable state tests (current disposition authority).
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id
  ) VALUES (
    c_school, 9, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'DISPOSITION_ELIGIBLE', c_op9
  );
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 10, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op10,
    'local-aws-existing-10', NOW() - interval '1 hour', NOW() + interval '1 hour', TRUE
  );
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 11, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op11,
    'local-aws-existing-11', NOW() - interval '1 hour', NOW() + interval '1 hour', FALSE
  );
  INSERT INTO auth.tenant_closure_peppers (
    school_id, pepper_version, encrypted_pepper_bytes, pepper_verification_digest,
    kms_key_arn, settlement_expires_at, disposition_state, disposition_operation_id,
    kms_schedule_request_id, kms_deletion_scheduled_at, kms_deletion_effective_at,
    legal_hold_cancellation_required
  ) VALUES (
    c_school, 12, decode(repeat('aa', 32), 'hex'), decode(repeat('bb', 32), 'hex'),
    c_arn, NOW() + interval '30 days', 'KMS_DELETION_SCHEDULED', c_op12,
    'local-aws-existing-12', NOW() - interval '1 hour', NOW() + interval '1 hour', TRUE
  );

  -- 5.2 Disposition state read + validation negative probes (as app_maintenance).
  EXECUTE 'SET LOCAL ROLE app_maintenance';
  SELECT * INTO v_rec FROM internal_maintenance.get_kms_disposition_state(c_school, 9::smallint);
  IF v_rec.disposition_state <> 'DISPOSITION_ELIGIBLE'
     OR v_rec.disposition_operation_id <> c_op9
     OR v_rec.kms_key_arn <> c_arn THEN
    RAISE EXCEPTION 'FAIL: get_kms_disposition_state returned unexpected authoritative state';
  END IF;
  PERFORM public._kms_test_expect_error(
    format('SELECT * FROM internal_maintenance.get_kms_disposition_state(%L, NULL::smallint)', c_school),
    '23514', 'disposition state null pepper rejected');
  PERFORM public._kms_test_expect_error(
    format($q$SELECT internal_maintenance.record_kms_pending_operation(%L, 9::smallint, %L, %L, 'CANCEL_KEY_DELETION', %L, 2, 2)$q$,
      c_school, c_op9, c_req9, c_arn),
    '23514', 'operation not valid for disposition state rejected');
  PERFORM public._kms_test_expect_error(
    format($q$SELECT internal_maintenance.record_kms_pending_operation(%L, 10::smallint, %L, %L, 'CONFIRM_KEY_DESTROYED', %L, 2, 2)$q$,
      c_school, c_op10, c_req10, c_arn),
    '23514', 'confirm invalid under legal-hold cancellation requirement rejected');
  PERFORM public._kms_test_expect_error(
    format($q$SELECT internal_maintenance.record_kms_pending_operation(%L, 9::smallint, %L, %L, 'SCHEDULE_KEY_DELETION', %L, 2, 2)$q$,
      c_school, c_op9, c_req9, 'arn:local-kms:local-dev-only:key/other-key'),
    '23514', 'pending binding keyArn mismatch rejected');
  PERFORM public._kms_test_expect_error(
    format($q$SELECT internal_maintenance.record_kms_pending_operation(%L, 9::smallint, %L, %L, 'SCHEDULE_KEY_DELETION', %L, 0, 2)$q$,
      c_school, c_op9, c_req9, c_arn),
    '23514', 'pending max_attempts out of bounds rejected');
  PERFORM public._kms_test_expect_error(
    format($q$SELECT internal_maintenance.record_kms_pending_operation(%L, 9::smallint, %L, %L, 'SCHEDULE_KEY_DELETION', %L, 2, 21)$q$,
      c_school, c_op9, c_req9, c_arn),
    '23514', 'pending max_reconciliation_attempts out of bounds rejected');
  PERFORM public._kms_test_expect_error(
    $q$SELECT * FROM internal_maintenance.get_kms_pending_operation(NULL::uuid)$q$,
    '23514', 'get pending null request_id rejected');
  PERFORM public._kms_test_expect_error(
    format($q$SELECT * FROM internal_maintenance.list_due_kms_pending_operations(NOW(), NOW(), %s)$q$, 0),
    '23514', 'list due limit 0 rejected');
  PERFORM public._kms_test_expect_error(
    $q$SELECT * FROM internal_maintenance.list_due_kms_pending_operations(NOW() - interval '1 minute', NOW(), 10)$q$,
    '23514', 'list due stale_before after now rejected');
  PERFORM public._kms_test_expect_error(
    format($q$SELECT internal_maintenance.complete_kms_pending_operation(%L, 'PENDING', NULL)$q$, c_req9),
    '23514', 'complete invalid final status rejected');

  -- 5.3 Schedule pending, retry lifecycle, dead-letter bound, claim rotation.
  SELECT internal_maintenance.record_kms_pending_operation(
    c_school, 9::smallint, c_op9, c_req9, 'SCHEDULE_KEY_DELETION', c_arn, 2, 2);
  SELECT * INTO v_rec FROM internal_maintenance.get_kms_pending_operation(c_req9);
  IF v_rec.status <> 'PENDING' OR v_rec.attempt_count <> 1 OR v_rec.max_attempts <> 2
     OR v_rec.operation_type <> 'SCHEDULE_KEY_DELETION' THEN
    RAISE EXCEPTION 'FAIL: recorded pending row did not return expected PENDING state';
  END IF;
  PERFORM public._kms_test_expect_error(
    format($q$SELECT internal_maintenance.record_kms_pending_operation(%L, 9::smallint, %L, %L, 'SCHEDULE_KEY_DELETION', %L, 2, 2)$q$,
      c_school, c_op9, c_req9b, c_arn),
    '23505', 'duplicate active pending row rejected');

  -- Only retryable codes and strictly future next_attempt_at accepted.
  PERFORM public._kms_test_expect_error(
    format($q$SELECT * FROM internal_maintenance.record_kms_retryable_failure(%L, 'KMS_ACCESS_DENIED', NOW() + interval '1 minute')$q$, c_req9),
    '23514', 'non-retryable error code rejected');
  PERFORM public._kms_test_expect_error(
    format($q$SELECT * FROM internal_maintenance.record_kms_retryable_failure(%L, 'KMS_THROTTLED', NOW())$q$, c_req9),
    '23514', 'retry next_attempt_at not in future rejected');
  SELECT * INTO v_rec FROM internal_maintenance.record_kms_retryable_failure(
    c_req9, 'KMS_THROTTLED', NOW() + interval '1 minute');
  IF v_rec.status <> 'RETRY_SCHEDULED' OR v_rec.attempt_count <> 1 OR v_rec.max_attempts <> 2 THEN
    RAISE EXCEPTION 'FAIL: retryable failure did not schedule RETRY_SCHEDULED';
  END IF;
  IF EXISTS (SELECT 1 FROM internal_maintenance.get_kms_pending_operation(c_req9)) THEN
    RAISE EXCEPTION 'FAIL: get_kms_pending_operation returned non-PENDING state';
  END IF;
  SELECT * INTO v_rec FROM internal_maintenance.list_due_kms_pending_operations(
    NOW() + interval '2 minutes', NOW() + interval '1 minute', 10)
  WHERE request_id = c_req9;
  IF NOT FOUND OR v_rec.due_reason <> 'RETRY_DUE' THEN
    RAISE EXCEPTION 'FAIL: due retry row missing or wrong due_reason';
  END IF;
  EXECUTE 'RESET ROLE';

  -- Simulate a later transaction where next_attempt_at is now due, then claim.
  UPDATE internal_maintenance.kms_pending_operations
  SET next_attempt_at = NOW() - interval '1 second'
  WHERE request_id = c_req9;
  EXECUTE 'SET LOCAL ROLE app_maintenance';
  SELECT * INTO v_rec FROM internal_maintenance.claim_kms_pending_retry(c_req9, c_req9b);
  IF NOT FOUND OR v_rec.request_id <> c_req9b OR v_rec.status <> 'PENDING'
     OR v_rec.attempt_count <> 2 OR v_rec.next_attempt_at IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: claim_kms_pending_retry did not rotate request_id/attempt';
  END IF;
  IF EXISTS (SELECT 1 FROM internal_maintenance.get_kms_pending_operation(c_req9)) THEN
    RAISE EXCEPTION 'FAIL: claimed pending row kept old request_id';
  END IF;
  -- Attempt bound reached (2/2): next retryable failure dead-letters.
  SELECT * INTO v_rec FROM internal_maintenance.record_kms_retryable_failure(
    c_req9b, 'KMS_UNAVAILABLE', NOW() + interval '1 minute');
  IF v_rec.status <> 'DEAD_LETTERED' OR v_rec.attempt_count <> 2 OR v_rec.next_attempt_at IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: attempt bound did not dead-letter pending operation';
  END IF;
  IF EXISTS (SELECT 1 FROM internal_maintenance.get_kms_pending_operation(c_req9b)) THEN
    RAISE EXCEPTION 'FAIL: dead-lettered operation still returned PENDING';
  END IF;
  PERFORM public._kms_test_expect_error(
    format($q$SELECT internal_maintenance.complete_kms_pending_operation(%L, 'COMPLETED', NULL)$q$, c_req9b),
    '23514', 'complete terminal dead-lettered operation rejected');
  EXECUTE 'RESET ROLE';

  -- 5.4 Reconciliation pending, attempt bound, request-timeout route and complete.
  EXECUTE 'SET LOCAL ROLE app_maintenance';
  SELECT internal_maintenance.record_kms_pending_operation(
    c_school, 10::smallint, c_op10, c_req10, 'CANCEL_KEY_DELETION', c_arn, 3, 2);
  SELECT internal_maintenance.mark_kms_reconciliation_pending(c_req10, 'KMS_KEY_ALREADY_DELETED');
  SELECT * INTO v_rec FROM internal_maintenance.list_due_kms_pending_operations(
    NOW() + interval '1 second', NOW(), 10)
  WHERE request_id = c_req10;
  IF NOT FOUND OR v_rec.status <> 'RECONCILIATION_PENDING'
     OR v_rec.due_reason <> 'RECONCILIATION_PENDING' THEN
    RAISE EXCEPTION 'FAIL: reconciliation pending row not listed with expected due_reason';
  END IF;
  SELECT * INTO v_rec FROM internal_maintenance.claim_kms_pending_reconciliation(
    c_req10, c_req10b, 'CANCEL_KEY_DELETION', NOW(), NOW());
  IF NOT FOUND OR v_rec.request_id <> c_req10b OR v_rec.status <> 'PENDING'
     OR v_rec.reconciliation_attempt_count <> 1 OR v_rec.reconciliation_attempt_count > 2 THEN
    RAISE EXCEPTION 'FAIL: claim_kms_pending_reconciliation did not rotate/increment';
  END IF;
  SELECT internal_maintenance.mark_kms_reconciliation_pending(c_req10b, 'KMS_UNAVAILABLE');
  SELECT * INTO v_rec FROM internal_maintenance.claim_kms_pending_reconciliation(
    c_req10b, c_req10c, 'CANCEL_KEY_DELETION', NOW(), NOW());
  IF NOT FOUND OR v_rec.request_id <> c_req10c OR v_rec.reconciliation_attempt_count <> 2 THEN
    RAISE EXCEPTION 'FAIL: second reconciliation claim did not increment to bound';
  END IF;
  SELECT internal_maintenance.mark_kms_reconciliation_pending(c_req10c, 'KMS_UNAVAILABLE');
  SELECT count(*) INTO v_count FROM internal_maintenance.claim_kms_pending_reconciliation(
    c_req10c, c_req10d, 'CANCEL_KEY_DELETION', NOW(), NOW());
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: reconciliation claim exceeded max attempt bound';
  END IF;
  -- Exhausted reconciliation rows remain listable so the worker sweep can
  -- dead-letter them rather than silently dropping durable state.
  SELECT count(*) INTO v_count FROM internal_maintenance.list_due_kms_pending_operations(
    NOW() + interval '1 second', NOW(), 100)
  WHERE request_id = c_req10c AND due_reason = 'RECONCILIATION_PENDING';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: exhausted reconciliation row must remain listable for dead-letter sweep';
  END IF;
  SELECT internal_maintenance.complete_kms_pending_operation(
    c_req10c, 'DEAD_LETTERED', 'MAX_RECONCILIATION_ATTEMPTS_EXCEEDED');
  PERFORM public._kms_test_expect_error(
    format($q$SELECT * FROM internal_maintenance.claim_kms_pending_reconciliation(%L, %L, 'BOGUS_OPERATION', NOW(), NOW())$q$, c_req10c, c_req10d),
    '23514', 'reconciliation claim invalid operation type rejected');

  -- Stale PENDING request timeout route; claim reconciliation on stale PENDING.
  SELECT internal_maintenance.record_kms_pending_operation(
    c_school, 11::smallint, c_op11, c_req11, 'CONFIRM_KEY_DESTROYED', c_arn, 2, 1);
  SELECT * INTO v_rec FROM internal_maintenance.list_due_kms_pending_operations(
    NOW() + interval '2 minutes', NOW(), 10)
  WHERE request_id = c_req11;
  IF NOT FOUND OR v_rec.due_reason <> 'REQUEST_TIMEOUT' THEN
    RAISE EXCEPTION 'FAIL: stale pending row not listed as REQUEST_TIMEOUT';
  END IF;
  SELECT * INTO v_rec FROM internal_maintenance.claim_kms_pending_reconciliation(
    c_req11, c_req11b, 'CONFIRM_KEY_DESTROYED', NOW() + interval '1 minute', NOW());
  IF NOT FOUND OR v_rec.request_id <> c_req11b OR v_rec.reconciliation_attempt_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: stale PENDING reconciliation claim failed';
  END IF;
  SELECT internal_maintenance.complete_kms_pending_operation(c_req11b, 'COMPLETED', NULL);
  IF EXISTS (SELECT 1 FROM internal_maintenance.get_kms_pending_operation(c_req11b)) THEN
    RAISE EXCEPTION 'FAIL: completed operation still returned PENDING';
  END IF;
  IF EXISTS (
    SELECT 1 FROM internal_maintenance.list_due_kms_pending_operations(
      NOW() + interval '3 minutes', NOW() + interval '2 minutes', 100)
    WHERE request_id IN (c_req10c, c_req11b, c_req9b)
  ) THEN
    RAISE EXCEPTION 'FAIL: terminal/bounded operations unexpectedly listed due';
  END IF;
  -- Completed row may be reused by a fresh operation for the same disposition op.
  SELECT internal_maintenance.record_kms_pending_operation(
    c_school, 11::smallint, c_op11, c_req11c, 'CONFIRM_KEY_DESTROYED', c_arn, 2, 1);
  SELECT * INTO v_rec FROM internal_maintenance.get_kms_pending_operation(c_req11c);
  IF v_rec.status <> 'PENDING' OR v_rec.attempt_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: completed pending row was not reusable';
  END IF;
  PERFORM public._kms_test_expect_error(
    format($q$SELECT internal_maintenance.record_kms_pending_operation(%L, 11::smallint, %L, %L, 'CONFIRM_KEY_DESTROYED', %L, 2, 1)$q$,
      c_school, c_op11, c_req11d, c_arn),
    '23505', 'active PENDING row prevents concurrent duplicate');
  EXECUTE 'RESET ROLE';
END $$;

ROLLBACK;
