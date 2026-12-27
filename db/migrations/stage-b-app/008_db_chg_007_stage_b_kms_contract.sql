-- ============================================================================
-- DB-CHG-007-KMS (v1.0.0) — STAGE B 008: KMS TRANSITION CONTRACT
-- Principal: svc_migrator_login -> SET LOCAL ROLE app_owner
-- Implements: CR-KMS-001 Option A1 transition requestId/responseStatus binding
-- and CR-KMS-002 Option A effective-time guards while preserving ALREADY_CANCELLED.
-- Prerequisite: Stage A 007 + 008 committed, and Stage B 001–007 committed.
-- ============================================================================
BEGIN;
SET LOCAL ROLE app_owner;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '5min';
SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));

-- 1. Post-lock revalidation (7 mandatory checks before DDL)
DO $$
DECLARE
  v_latest RECORD;
  v_missing TEXT;
BEGIN
  IF session_user IS DISTINCT FROM 'svc_migrator_login' THEN
    RAISE EXCEPTION 'Stage B 008 abort: expected session_user svc_migrator_login' USING ERRCODE = '42501';
  END IF;
  IF current_user IS DISTINCT FROM 'app_owner' THEN
    RAISE EXCEPTION 'Stage B 008 abort: expected SET LOCAL ROLE app_owner' USING ERRCODE = '42501';
  END IF;

  -- Check 1: Stage A 007 + 008 verifier signatures/objects committed.
  IF pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)') IS NULL
     OR pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)') IS NULL
     OR pg_catalog.to_regprocedure('auth._verify_kms_evidence_core(text,uuid,smallint,uuid,uuid,text,text,text,boolean)') IS NULL THEN
    RAISE EXCEPTION 'Stage B 008 abort: Stage A 008 CR-KMS-001 verifier contract not committed'
      USING ERRCODE = '23514';
  END IF;

  -- Check 2: E1b provisioning functions/grants committed in Stage A 008.
  IF pg_catalog.to_regprocedure('auth.register_kms_evidence_verification_key(text,bytea)') IS NULL
     OR pg_catalog.to_regprocedure('auth.retire_kms_evidence_verification_key(text)') IS NULL
     OR pg_catalog.to_regprocedure('auth.revoke_kms_evidence_verification_key(text,text)') IS NULL
     OR NOT pg_catalog.has_function_privilege('kms_registry_provisioner',
          'auth.register_kms_evidence_verification_key(text,bytea)', 'EXECUTE')
     OR pg_catalog.has_table_privilege('app_runtime', 'auth.kms_evidence_verification_keys', 'SELECT') THEN
    RAISE EXCEPTION 'Stage B 008 abort: Stage A 008 E1b provisioning contract invalid'
      USING ERRCODE = '23514';
  END IF;

  -- Check 3: Stage A old verifier overloads absent.
  IF pg_catalog.to_regprocedure('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,text,text)') IS NOT NULL
     OR pg_catalog.to_regprocedure('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,text,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 008 abort: old Stage A verifier overloads still present'
      USING ERRCODE = '23514';
  END IF;

  -- Check 4: prerequisite DB-CHG-007 tables/functions exist.
  SELECT string_agg(tbl, ', ') INTO v_missing
  FROM (VALUES
    ('auth.tenant_closure_peppers'), ('auth.tenant_closure_disposition_events'), ('public.outbox_events')
  ) AS x(tbl) WHERE pg_catalog.to_regclass(tbl) IS NULL;
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 008 abort: missing prerequisite tables: %', v_missing USING ERRCODE = '23514';
  END IF;

  -- Check 5: audit table exists with expected owner app_owner.
  IF pg_catalog.to_regclass('internal_migrations.migration_audit_logs') IS NULL THEN
    RAISE EXCEPTION 'Stage B 008 abort: migration_audit_logs missing' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
    WHERE n.nspname = 'internal_migrations'
      AND c.relname = 'migration_audit_logs'
      AND c.relkind IN ('r', 'p')
      AND r.rolname = 'app_owner'
  ) THEN
    RAISE EXCEPTION 'Stage B 008 abort: migration_audit_logs owner is not app_owner'
      USING ERRCODE = '23514';
  END IF;

  -- Check 6: target migration not already committed (duplicate/replay guard).
  IF EXISTS (
    SELECT 1 FROM internal_migrations.migration_audit_logs
    WHERE migration_id = 'DB-CHG-007-KMS' AND migration_version = '1.0.0'
  ) THEN
    RAISE EXCEPTION 'Stage B 008 abort: DB-CHG-007-KMS 1.0.0 already committed' USING ERRCODE = '23505';
  END IF;

  -- Check 7: strict predecessor lineage (latest committed row must be DB-CHG-007 1.4.8).
  SELECT migration_id, migration_version INTO v_latest
  FROM internal_migrations.migration_audit_logs
  ORDER BY executed_at DESC, id DESC
  LIMIT 1;
  IF NOT FOUND
     OR v_latest.migration_id IS DISTINCT FROM 'DB-CHG-007'
     OR v_latest.migration_version IS DISTINCT FROM '1.4.8' THEN
    RAISE EXCEPTION 'Stage B 008 abort: predecessor lineage mismatch (expected DB-CHG-007/1.4.8)'
      USING ERRCODE = '23514';
  END IF;
END $$;

-- 2. Replace 5-argument transition functions with requestId-bound 6-argument functions.
DROP FUNCTION IF EXISTS internal_maintenance.record_kms_deletion_scheduled(UUID, SMALLINT, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS internal_maintenance.cancel_kms_deletion_for_legal_hold(UUID, SMALLINT, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS internal_maintenance.confirm_kms_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS internal_maintenance.record_kms_cancellation_failed_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT);

CREATE OR REPLACE FUNCTION internal_maintenance.record_kms_deletion_scheduled(
  p_school_id                UUID,
  p_pepper_version           SMALLINT,
  p_disposition_operation_id UUID,
  p_request_id               UUID,
  p_kms_key_arn              TEXT,
  p_signed_kms_evidence      TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row          RECORD;
  v_env          JSONB;
  v_effective_at TIMESTAMPTZ;
BEGIN
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'Missing requestId for record_kms_deletion_scheduled' USING ERRCODE = '23514';
  END IF;
  v_env := auth.verify_kms_evidence_live(
    p_signed_kms_evidence, p_school_id, p_pepper_version, p_disposition_operation_id,
    p_request_id, p_kms_key_arn, 'SCHEDULE_KEY_DELETION', 'SUCCEEDED'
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

CREATE OR REPLACE FUNCTION internal_maintenance.cancel_kms_deletion_for_legal_hold(
  p_school_id                UUID,
  p_pepper_version           SMALLINT,
  p_disposition_operation_id UUID,
  p_request_id               UUID,
  p_kms_key_arn              TEXT,
  p_signed_kms_evidence      TEXT
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row RECORD;
  v_env JSONB;
BEGIN
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'Missing requestId for cancel_kms_deletion_for_legal_hold' USING ERRCODE = '23514';
  END IF;
  v_env := auth.verify_kms_evidence_live(
    p_signed_kms_evidence, p_school_id, p_pepper_version, p_disposition_operation_id,
    p_request_id, p_kms_key_arn, 'CANCEL_KEY_DELETION', 'SUCCEEDED'
  );

  SELECT * INTO v_row FROM auth.tenant_closure_peppers
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version FOR UPDATE;

  IF NOT FOUND OR v_row.kms_key_arn IS DISTINCT FROM p_kms_key_arn THEN
    RAISE EXCEPTION 'Unknown pepper record or ARN mismatch' USING ERRCODE = '23514';
  END IF;

  -- Preserve CR-KMS-002 idempotent ALREADY_CANCELLED branch (no mutation).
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

  -- CR-KMS-002 Option A: strict pre-effective-time guard (equality rejects).
  IF v_row.kms_deletion_effective_at IS NULL
     OR NOW() >= v_row.kms_deletion_effective_at THEN
    RAISE EXCEPTION 'Cancellation rejected at/after kms_deletion_effective_at' USING ERRCODE = '23514';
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

CREATE OR REPLACE FUNCTION internal_maintenance.confirm_kms_key_destroyed(
  p_school_id                UUID,
  p_pepper_version           SMALLINT,
  p_disposition_operation_id UUID,
  p_request_id               UUID,
  p_kms_key_arn              TEXT,
  p_signed_kms_evidence      TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row RECORD;
  v_env JSONB;
BEGIN
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'Missing requestId for confirm_kms_key_destroyed' USING ERRCODE = '23514';
  END IF;
  v_env := auth.verify_kms_evidence_live(
    p_signed_kms_evidence, p_school_id, p_pepper_version, p_disposition_operation_id,
    p_request_id, p_kms_key_arn, 'CONFIRM_KEY_DESTROYED', 'SUCCEEDED'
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

  IF v_row.kms_deletion_effective_at IS NULL
     OR NOW() < v_row.kms_deletion_effective_at THEN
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

CREATE OR REPLACE FUNCTION internal_maintenance.record_kms_cancellation_failed_key_destroyed(
  p_school_id                UUID,
  p_pepper_version           SMALLINT,
  p_disposition_operation_id UUID,
  p_request_id               UUID,
  p_kms_key_arn              TEXT,
  p_signed_kms_evidence      TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row RECORD;
  v_env JSONB;
BEGIN
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'Missing requestId for record_kms_cancellation_failed_key_destroyed'
      USING ERRCODE = '23514';
  END IF;
  v_env := auth.verify_kms_evidence_live(
    p_signed_kms_evidence, p_school_id, p_pepper_version, p_disposition_operation_id,
    p_request_id, p_kms_key_arn, 'CANCEL_FAILED_KEY_DESTROYED', 'SUCCEEDED'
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

  -- CR-KMS-002 Option A: reconciliation accepted only at/after effective time (equality accepts).
  IF v_row.kms_deletion_effective_at IS NULL
     OR NOW() < v_row.kms_deletion_effective_at THEN
    RAISE EXCEPTION 'Reconciliation rejected prior to kms_deletion_effective_at' USING ERRCODE = '23514';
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

ALTER FUNCTION internal_maintenance.record_kms_deletion_scheduled(UUID, SMALLINT, UUID, UUID, TEXT, TEXT) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.cancel_kms_deletion_for_legal_hold(UUID, SMALLINT, UUID, UUID, TEXT, TEXT) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.confirm_kms_key_destroyed(UUID, SMALLINT, UUID, UUID, TEXT, TEXT) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.record_kms_cancellation_failed_key_destroyed(UUID, SMALLINT, UUID, UUID, TEXT, TEXT) OWNER TO app_owner;

DO $$
DECLARE
  fn TEXT;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'internal_maintenance.record_kms_deletion_scheduled(UUID, SMALLINT, UUID, UUID, TEXT, TEXT)',
    'internal_maintenance.cancel_kms_deletion_for_legal_hold(UUID, SMALLINT, UUID, UUID, TEXT, TEXT)',
    'internal_maintenance.confirm_kms_key_destroyed(UUID, SMALLINT, UUID, UUID, TEXT, TEXT)',
    'internal_maintenance.record_kms_cancellation_failed_key_destroyed(UUID, SMALLINT, UUID, UUID, TEXT, TEXT)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO app_maintenance', fn);
  END LOOP;
END $$;

-- 3. Atomic audit row + contract assertions inside the same transaction.
DO $$
DECLARE
  v_fail TEXT;
  v_run_id UUID := uuidv7();
BEGIN
  -- Transition function ownership/security/search_path + old overload absence.
  SELECT string_agg(fn.sig, ', ') INTO v_fail
  FROM (VALUES
    ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
  ) AS fn(sig)
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fn.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.oid IS NULL
     OR NOT p.prosecdef
     OR r.rolname IS DISTINCT FROM 'app_owner'
     OR p.proconfig IS NULL
     OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp']);
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 008 assertion failed for transition functions: %', v_fail USING ERRCODE = '23514';
  END IF;

  IF pg_catalog.to_regprocedure('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,text,text)') IS NOT NULL
     OR pg_catalog.to_regprocedure('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,text,text)') IS NOT NULL
     OR pg_catalog.to_regprocedure('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,text,text)') IS NOT NULL
     OR pg_catalog.to_regprocedure('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,text,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 008 assertion failed: old 5-argument transition overload still exists'
      USING ERRCODE = '23514';
  END IF;

  -- Grants: app_maintenance only; explicit no-PUBLIC and no runtime/worker grants.
  SELECT string_agg(fn.sig, ', ') INTO v_fail
  FROM (VALUES
    ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
  ) AS fn(sig)
  WHERE EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc p
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
    WHERE p.oid = pg_catalog.to_regprocedure(fn.sig)
      AND a.grantee = 0
      AND a.privilege_type = 'EXECUTE'
  );
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 008 assertion failed: PUBLIC execute grant on transition functions: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(fn.sig || ':' || role_name, ', ') INTO v_fail
  FROM (VALUES
    ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
  ) AS fn(sig)
  CROSS JOIN (VALUES
    ('app_owner'),('app_runtime'),('app_event_consumer'),('app_platform_runtime'),
    ('app_outbox_relay'),('app_controlled_writer'),('sec_compliance_auditor'),
    ('kms_registry_provisioner'),('svc_migrator_login'),
    ('svc_sec_anchor_login'),('svc_compliance_auditor_login'),('svc_api_login'),
    ('svc_worker_login'),('svc_outbox_relay_login'),('svc_platform_login'),
    ('svc_checkpoint_repl_login'),('svc_kms_registry_login')
  ) AS roles(role_name)
  WHERE pg_catalog.has_function_privilege(role_name, fn.sig, 'EXECUTE') = TRUE;
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 008 assertion failed: unexpected transition execute grants: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(fn.sig, ', ') INTO v_fail
  FROM (VALUES
    ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
    ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
  ) AS fn(sig)
  WHERE NOT pg_catalog.has_function_privilege('app_maintenance', fn.sig, 'EXECUTE');
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 008 assertion failed: app_maintenance missing transition execute grants: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  INSERT INTO internal_migrations.migration_audit_logs (
    migration_id, migration_version, migration_run_id, starting_schema_variant,
    synthetic_batch_headers_created, legacy_allocation_rows_assigned, metadata_jsonb, executed_at
  ) VALUES (
    'DB-CHG-007-KMS', '1.0.0', v_run_id, 'DB_CHG_007_V1_4_8',
    0, 0,
    jsonb_build_object(
      'post_fingerprint', 'FP_DB_CHG_007_KMS_V1_0_0',
      'pre_fingerprint', 'FP_DB_CHG_007_V1_4_8',
      'cr_refs', jsonb_build_array('CR-KMS-001','CR-KMS-002'),
      'note', 'Versioned KMS contract migration; frozen v1.4.8 untouched'
    ),
    NOW()
  );
END $$;

COMMIT;
