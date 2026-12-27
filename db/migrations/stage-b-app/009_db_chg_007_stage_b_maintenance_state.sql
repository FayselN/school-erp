-- ============================================================================
-- DB-CHG-007-KMS (v1.1.0) — STAGE B 009: DURABLE MAINTENANCE PENDING/RETRY STATE
-- Principal: svc_migrator_login -> SET LOCAL ROLE app_owner
-- Approved scope: PLAN-W0-KMS-S3-REMEDIATION-001 / APR-SQL-04 (S3-03).
-- Adds durable pending-operation/retry-attempt state under internal_maintenance
-- and narrowly scoped SECURITY DEFINER functions for app_maintenance. No direct
-- table privileges are granted to app_maintenance/app_runtime or any runtime role.
-- Prerequisite: Stage B 008 (DB-CHG-007-KMS/1.0.0) committed.
-- ============================================================================
BEGIN;
SET LOCAL ROLE app_owner;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '5min';
SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));

-- 1. Post-lock revalidation before any DDL.
DO $$
DECLARE
  v_latest RECORD;
BEGIN
  IF session_user IS DISTINCT FROM 'svc_migrator_login' THEN
    RAISE EXCEPTION 'Stage B 009 abort: expected session_user svc_migrator_login' USING ERRCODE = '42501';
  END IF;
  IF current_user IS DISTINCT FROM 'app_owner' THEN
    RAISE EXCEPTION 'Stage B 009 abort: expected SET LOCAL ROLE app_owner' USING ERRCODE = '42501';
  END IF;

  IF pg_catalog.to_regprocedure('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)') IS NULL
     OR pg_catalog.to_regprocedure('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)') IS NULL
     OR pg_catalog.to_regprocedure('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)') IS NULL
     OR pg_catalog.to_regprocedure('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)') IS NULL THEN
    RAISE EXCEPTION 'Stage B 009 abort: Stage B 008 KMS transition contract not committed'
      USING ERRCODE = '23514';
  END IF;

  IF pg_catalog.to_regclass('internal_migrations.migration_audit_logs') IS NULL THEN
    RAISE EXCEPTION 'Stage B 009 abort: migration_audit_logs missing' USING ERRCODE = '23514';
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
    RAISE EXCEPTION 'Stage B 009 abort: migration_audit_logs owner is not app_owner'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM internal_migrations.migration_audit_logs
    WHERE migration_id = 'DB-CHG-007-KMS' AND migration_version = '1.1.0'
  ) THEN
    RAISE EXCEPTION 'Stage B 009 abort: DB-CHG-007-KMS 1.1.0 already committed' USING ERRCODE = '23505';
  END IF;

  SELECT migration_id, migration_version INTO v_latest
  FROM internal_migrations.migration_audit_logs
  ORDER BY executed_at DESC, id DESC
  LIMIT 1;
  IF NOT FOUND
     OR v_latest.migration_id IS DISTINCT FROM 'DB-CHG-007-KMS'
     OR v_latest.migration_version IS DISTINCT FROM '1.0.0' THEN
    RAISE EXCEPTION 'Stage B 009 abort: predecessor lineage mismatch (expected DB-CHG-007-KMS/1.0.0)'
      USING ERRCODE = '23514';
  END IF;

  IF pg_catalog.to_regclass('internal_maintenance.kms_pending_operations') IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 009 abort: internal_maintenance.kms_pending_operations already exists'
      USING ERRCODE = '23514';
  END IF;
END $$;

-- 2. Durable pending-operation / retry-attempt state (no direct runtime ACLs).
CREATE TABLE internal_maintenance.kms_pending_operations (
  school_id                        UUID NOT NULL,
  pepper_version                   SMALLINT NOT NULL CHECK (pepper_version >= 1),
  disposition_operation_id         UUID NOT NULL,
  request_id                       UUID NOT NULL UNIQUE,
  operation_type                   TEXT NOT NULL CHECK (operation_type IN (
    'SCHEDULE_KEY_DELETION', 'CANCEL_KEY_DELETION',
    'CONFIRM_KEY_DESTROYED', 'CANCEL_FAILED_KEY_DESTROYED'
  )),
  kms_key_arn                      TEXT NOT NULL CHECK (length(kms_key_arn) > 0),
  status                           TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN (
    'PENDING', 'RETRY_SCHEDULED', 'RECONCILIATION_PENDING', 'COMPLETED', 'DEAD_LETTERED'
  )),
  attempt_count                    INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  max_attempts                     INTEGER NOT NULL CHECK (max_attempts BETWEEN 1 AND 20),
  reconciliation_attempt_count     INTEGER NOT NULL DEFAULT 0 CHECK (reconciliation_attempt_count >= 0),
  max_reconciliation_attempts      INTEGER NOT NULL CHECK (max_reconciliation_attempts BETWEEN 1 AND 20),
  next_attempt_at                  TIMESTAMPTZ,
  last_error_code                  TEXT,
  requested_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at                       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT kms_pending_operations_pkey PRIMARY KEY (school_id, pepper_version, disposition_operation_id),
  CONSTRAINT fk_kms_pending_operations_pepper
    FOREIGN KEY (school_id, pepper_version)
    REFERENCES auth.tenant_closure_peppers (school_id, pepper_version) ON DELETE RESTRICT,
  CONSTRAINT chk_kms_pending_retry_due CHECK (
    status <> 'RETRY_SCHEDULED' OR next_attempt_at IS NOT NULL
  ),
  CONSTRAINT chk_kms_pending_non_retry_next_attempt CHECK (
    status = 'RETRY_SCHEDULED' OR next_attempt_at IS NULL
  )
);

ALTER TABLE internal_maintenance.kms_pending_operations OWNER TO app_owner;
REVOKE ALL ON TABLE internal_maintenance.kms_pending_operations FROM PUBLIC, app_maintenance, app_runtime,
  app_event_consumer, app_platform_runtime, app_outbox_relay, app_controlled_writer,
  sec_compliance_auditor, kms_registry_provisioner;
ALTER TABLE internal_maintenance.kms_pending_operations ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_kms_pending_status_due
  ON internal_maintenance.kms_pending_operations (status, next_attempt_at, requested_at);

-- 3. Narrow SECURITY DEFINER functions (owner app_owner, fixed search_path).
CREATE OR REPLACE FUNCTION internal_maintenance.record_kms_pending_operation(
  p_school_id                  UUID,
  p_pepper_version             SMALLINT,
  p_disposition_operation_id   UUID,
  p_request_id                 UUID,
  p_operation_type             TEXT,
  p_kms_key_arn                TEXT,
  p_max_attempts               INTEGER,
  p_max_reconciliation_attempts INTEGER
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row auth.tenant_closure_peppers%ROWTYPE;
BEGIN
  IF p_school_id IS NULL OR p_pepper_version IS NULL OR p_disposition_operation_id IS NULL
     OR p_request_id IS NULL OR p_kms_key_arn IS NULL OR length(p_kms_key_arn) = 0 THEN
    RAISE EXCEPTION 'record_kms_pending_operation requires non-null binding' USING ERRCODE = '23514';
  END IF;
  IF p_operation_type IS NULL OR p_operation_type NOT IN (
    'SCHEDULE_KEY_DELETION', 'CANCEL_KEY_DELETION',
    'CONFIRM_KEY_DESTROYED', 'CANCEL_FAILED_KEY_DESTROYED'
  ) THEN
    RAISE EXCEPTION 'Invalid KMS operation_type for pending state' USING ERRCODE = '23514';
  END IF;
  IF p_max_attempts IS NULL OR p_max_attempts < 1 OR p_max_attempts > 20
     OR p_max_reconciliation_attempts IS NULL OR p_max_reconciliation_attempts < 1
     OR p_max_reconciliation_attempts > 20 THEN
    RAISE EXCEPTION 'KMS pending attempt bounds must be between 1 and 20' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_row
  FROM auth.tenant_closure_peppers
  WHERE school_id = p_school_id AND pepper_version = p_pepper_version
  FOR SHARE;
  IF NOT FOUND
     OR v_row.disposition_operation_id IS DISTINCT FROM p_disposition_operation_id
     OR v_row.kms_key_arn IS DISTINCT FROM p_kms_key_arn THEN
    RAISE EXCEPTION 'Pending operation binding does not match authoritative disposition state'
      USING ERRCODE = '23514';
  END IF;
  IF NOT (
    (p_operation_type = 'SCHEDULE_KEY_DELETION'
      AND v_row.disposition_state = 'DISPOSITION_ELIGIBLE')
    OR (p_operation_type = 'CANCEL_KEY_DELETION'
      AND v_row.disposition_state = 'KMS_DELETION_SCHEDULED'
      AND v_row.legal_hold_cancellation_required = TRUE)
    OR (p_operation_type = 'CONFIRM_KEY_DESTROYED'
      AND v_row.disposition_state = 'KMS_DELETION_SCHEDULED'
      AND v_row.legal_hold_cancellation_required = FALSE)
    OR (p_operation_type = 'CANCEL_FAILED_KEY_DESTROYED'
      AND v_row.disposition_state = 'KMS_DELETION_SCHEDULED'
      AND v_row.legal_hold_cancellation_required = TRUE)
  ) THEN
    RAISE EXCEPTION 'Operation % is not valid for authoritative disposition_state %',
      p_operation_type, v_row.disposition_state USING ERRCODE = '23514';
  END IF;

  INSERT INTO internal_maintenance.kms_pending_operations (
    school_id, pepper_version, disposition_operation_id, request_id, operation_type,
    kms_key_arn, status, attempt_count, max_attempts, reconciliation_attempt_count,
    max_reconciliation_attempts, next_attempt_at, last_error_code, requested_at, created_at, updated_at
  ) VALUES (
    p_school_id, p_pepper_version, p_disposition_operation_id, p_request_id, p_operation_type,
    p_kms_key_arn, 'PENDING', 1, p_max_attempts, 0, p_max_reconciliation_attempts,
    NULL, NULL, NOW(), NOW(), NOW()
  )
  ON CONFLICT (school_id, pepper_version, disposition_operation_id) DO UPDATE
  SET request_id = EXCLUDED.request_id,
      operation_type = EXCLUDED.operation_type,
      kms_key_arn = EXCLUDED.kms_key_arn,
      status = 'PENDING',
      attempt_count = 1,
      max_attempts = EXCLUDED.max_attempts,
      reconciliation_attempt_count = 0,
      max_reconciliation_attempts = EXCLUDED.max_reconciliation_attempts,
      next_attempt_at = NULL,
      last_error_code = NULL,
      requested_at = NOW(),
      created_at = NOW(),
      updated_at = NOW()
  WHERE internal_maintenance.kms_pending_operations.status IN ('COMPLETED', 'DEAD_LETTERED');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active KMS pending operation already exists for disposition operation'
      USING ERRCODE = '23505';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION internal_maintenance.get_kms_pending_operation(
  p_request_id UUID
) RETURNS TABLE (
  request_id                   UUID,
  school_id                    UUID,
  pepper_version               SMALLINT,
  disposition_operation_id     UUID,
  operation_type               TEXT,
  kms_key_arn                  TEXT,
  status                       TEXT,
  attempt_count                INTEGER,
  max_attempts                 INTEGER,
  reconciliation_attempt_count INTEGER,
  max_reconciliation_attempts  INTEGER,
  next_attempt_at              TIMESTAMPTZ,
  last_error_code              TEXT,
  requested_at                 TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'get_kms_pending_operation requires request_id' USING ERRCODE = '23514';
  END IF;
  RETURN QUERY
  SELECT k.request_id, k.school_id, k.pepper_version, k.disposition_operation_id,
         k.operation_type, k.kms_key_arn, k.status, k.attempt_count, k.max_attempts,
         k.reconciliation_attempt_count, k.max_reconciliation_attempts,
         k.next_attempt_at, k.last_error_code, k.requested_at
  FROM internal_maintenance.kms_pending_operations k
  WHERE k.request_id = p_request_id AND k.status = 'PENDING';
END;
$$;

CREATE OR REPLACE FUNCTION internal_maintenance.record_kms_retryable_failure(
  p_request_id    UUID,
  p_error_code    TEXT,
  p_next_attempt_at TIMESTAMPTZ
) RETURNS TABLE (
  status          TEXT,
  attempt_count   INTEGER,
  max_attempts    INTEGER,
  next_attempt_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row internal_maintenance.kms_pending_operations%ROWTYPE;
BEGIN
  IF p_request_id IS NULL OR p_error_code IS NULL
     OR p_error_code NOT IN ('KMS_THROTTLED', 'KMS_UNAVAILABLE')
     OR p_next_attempt_at IS NULL THEN
    RAISE EXCEPTION 'Invalid retryable failure record arguments' USING ERRCODE = '23514';
  END IF;
  IF p_next_attempt_at <= NOW() THEN
    RAISE EXCEPTION 'Retry next_attempt_at must be in the future' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_row
  FROM internal_maintenance.kms_pending_operations
  WHERE request_id = p_request_id AND status = 'PENDING'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active pending operation for retryable failure' USING ERRCODE = '23514';
  END IF;

  IF v_row.attempt_count >= v_row.max_attempts THEN
    UPDATE internal_maintenance.kms_pending_operations
    SET status = 'DEAD_LETTERED',
        next_attempt_at = NULL,
        last_error_code = p_error_code,
        updated_at = NOW()
    WHERE request_id = p_request_id;
    RETURN QUERY SELECT 'DEAD_LETTERED'::text, v_row.attempt_count, v_row.max_attempts, NULL::timestamptz;
  ELSE
    UPDATE internal_maintenance.kms_pending_operations
    SET status = 'RETRY_SCHEDULED',
        next_attempt_at = p_next_attempt_at,
        last_error_code = p_error_code,
        updated_at = NOW()
    WHERE request_id = p_request_id;
    RETURN QUERY SELECT 'RETRY_SCHEDULED'::text, v_row.attempt_count, v_row.max_attempts, p_next_attempt_at;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION internal_maintenance.mark_kms_reconciliation_pending(
  p_request_id UUID,
  p_error_code TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF p_request_id IS NULL OR p_error_code IS NULL OR length(p_error_code) = 0 THEN
    RAISE EXCEPTION 'mark_kms_reconciliation_pending requires request_id and error_code'
      USING ERRCODE = '23514';
  END IF;
  UPDATE internal_maintenance.kms_pending_operations
  SET status = 'RECONCILIATION_PENDING',
      next_attempt_at = NULL,
      last_error_code = p_error_code,
      updated_at = NOW()
  WHERE request_id = p_request_id AND status = 'PENDING';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active pending operation for reconciliation' USING ERRCODE = '23514';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION internal_maintenance.complete_kms_pending_operation(
  p_request_id UUID,
  p_final_status TEXT,
  p_error_code TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF p_request_id IS NULL
     OR p_final_status IS NULL
     OR p_final_status NOT IN ('COMPLETED', 'DEAD_LETTERED') THEN
    RAISE EXCEPTION 'Invalid pending completion arguments' USING ERRCODE = '23514';
  END IF;
  UPDATE internal_maintenance.kms_pending_operations
  SET status = p_final_status,
      next_attempt_at = NULL,
      last_error_code = COALESCE(p_error_code, last_error_code),
      updated_at = NOW()
  WHERE request_id = p_request_id
    AND status IN ('PENDING', 'RETRY_SCHEDULED', 'RECONCILIATION_PENDING');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active pending operation to complete' USING ERRCODE = '23514';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION internal_maintenance.list_due_kms_pending_operations(
  p_now          TIMESTAMPTZ,
  p_stale_before TIMESTAMPTZ,
  p_limit        INTEGER
) RETURNS TABLE (
  request_id                   UUID,
  school_id                    UUID,
  pepper_version               SMALLINT,
  disposition_operation_id     UUID,
  operation_type               TEXT,
  kms_key_arn                  TEXT,
  status                       TEXT,
  attempt_count                INTEGER,
  max_attempts                 INTEGER,
  reconciliation_attempt_count INTEGER,
  max_reconciliation_attempts  INTEGER,
  next_attempt_at              TIMESTAMPTZ,
  last_error_code              TEXT,
  requested_at                 TIMESTAMPTZ,
  due_reason                   TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF p_now IS NULL OR p_stale_before IS NULL OR p_stale_before > p_now
     OR p_limit IS NULL OR p_limit < 1 OR p_limit > 100 THEN
    RAISE EXCEPTION 'Invalid due pending operation query arguments' USING ERRCODE = '23514';
  END IF;
  RETURN QUERY
  SELECT k.request_id, k.school_id, k.pepper_version, k.disposition_operation_id,
         k.operation_type, k.kms_key_arn, k.status, k.attempt_count, k.max_attempts,
         k.reconciliation_attempt_count, k.max_reconciliation_attempts,
         k.next_attempt_at, k.last_error_code, k.requested_at,
         CASE
           WHEN k.status = 'RETRY_SCHEDULED' THEN 'RETRY_DUE'::text
           WHEN k.status = 'RECONCILIATION_PENDING' THEN 'RECONCILIATION_PENDING'::text
           ELSE 'REQUEST_TIMEOUT'::text
         END
  FROM internal_maintenance.kms_pending_operations k
  WHERE (k.status = 'RETRY_SCHEDULED' AND k.next_attempt_at IS NOT NULL
         AND k.next_attempt_at <= p_now AND k.attempt_count < k.max_attempts)
     OR (k.status = 'RECONCILIATION_PENDING')
     OR (k.status = 'PENDING' AND k.requested_at <= p_stale_before)
  ORDER BY k.requested_at ASC, k.request_id ASC
  LIMIT p_limit;
END;
$$;

CREATE OR REPLACE FUNCTION internal_maintenance.claim_kms_pending_retry(
  p_request_id     UUID,
  p_new_request_id UUID
) RETURNS TABLE (
  request_id                   UUID,
  school_id                    UUID,
  pepper_version               SMALLINT,
  disposition_operation_id     UUID,
  operation_type               TEXT,
  kms_key_arn                  TEXT,
  status                       TEXT,
  attempt_count                INTEGER,
  max_attempts                 INTEGER,
  reconciliation_attempt_count INTEGER,
  max_reconciliation_attempts  INTEGER,
  next_attempt_at              TIMESTAMPTZ,
  last_error_code              TEXT,
  requested_at                 TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row internal_maintenance.kms_pending_operations%ROWTYPE;
BEGIN
  IF p_request_id IS NULL OR p_new_request_id IS NULL THEN
    RAISE EXCEPTION 'claim_kms_pending_retry requires old and new request_id' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO v_row
  FROM internal_maintenance.kms_pending_operations
  WHERE request_id = p_request_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF v_row.status <> 'RETRY_SCHEDULED'
     OR v_row.next_attempt_at IS NULL
     OR v_row.next_attempt_at > NOW()
     OR v_row.attempt_count >= v_row.max_attempts THEN
    RETURN;
  END IF;
  UPDATE internal_maintenance.kms_pending_operations
  SET request_id = p_new_request_id,
      status = 'PENDING',
      attempt_count = v_row.attempt_count + 1,
      next_attempt_at = NULL,
      requested_at = NOW(),
      updated_at = NOW()
  WHERE request_id = p_request_id;
  RETURN QUERY
  SELECT k.request_id, k.school_id, k.pepper_version, k.disposition_operation_id,
         k.operation_type, k.kms_key_arn, k.status, k.attempt_count, k.max_attempts,
         k.reconciliation_attempt_count, k.max_reconciliation_attempts,
         k.next_attempt_at, k.last_error_code, k.requested_at
  FROM internal_maintenance.kms_pending_operations k
  WHERE k.request_id = p_new_request_id;
END;
$$;

CREATE OR REPLACE FUNCTION internal_maintenance.claim_kms_pending_reconciliation(
  p_request_id     UUID,
  p_new_request_id UUID,
  p_operation_type TEXT,
  p_now            TIMESTAMPTZ,
  p_stale_before   TIMESTAMPTZ
) RETURNS TABLE (
  request_id                   UUID,
  school_id                    UUID,
  pepper_version               SMALLINT,
  disposition_operation_id     UUID,
  operation_type               TEXT,
  kms_key_arn                  TEXT,
  status                       TEXT,
  attempt_count                INTEGER,
  max_attempts                 INTEGER,
  reconciliation_attempt_count INTEGER,
  max_reconciliation_attempts  INTEGER,
  next_attempt_at              TIMESTAMPTZ,
  last_error_code              TEXT,
  requested_at                 TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_row internal_maintenance.kms_pending_operations%ROWTYPE;
BEGIN
  IF p_request_id IS NULL OR p_new_request_id IS NULL OR p_now IS NULL
     OR p_stale_before IS NULL OR p_stale_before > p_now THEN
    RAISE EXCEPTION 'Invalid reconciliation claim arguments' USING ERRCODE = '23514';
  END IF;
  IF p_operation_type IS NULL OR p_operation_type NOT IN (
    'SCHEDULE_KEY_DELETION', 'CANCEL_KEY_DELETION',
    'CONFIRM_KEY_DESTROYED', 'CANCEL_FAILED_KEY_DESTROYED'
  ) THEN
    RAISE EXCEPTION 'Invalid KMS operation_type for reconciliation claim' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_row
  FROM internal_maintenance.kms_pending_operations
  WHERE request_id = p_request_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF NOT (
    v_row.status = 'RECONCILIATION_PENDING'
    OR (v_row.status = 'PENDING' AND v_row.requested_at <= p_stale_before)
  ) THEN
    RETURN;
  END IF;
  IF v_row.reconciliation_attempt_count >= v_row.max_reconciliation_attempts THEN
    RETURN;
  END IF;

  UPDATE internal_maintenance.kms_pending_operations
  SET request_id = p_new_request_id,
      operation_type = p_operation_type,
      status = 'PENDING',
      reconciliation_attempt_count = v_row.reconciliation_attempt_count + 1,
      next_attempt_at = NULL,
      requested_at = p_now,
      updated_at = p_now
  WHERE request_id = p_request_id;
  RETURN QUERY
  SELECT k.request_id, k.school_id, k.pepper_version, k.disposition_operation_id,
         k.operation_type, k.kms_key_arn, k.status, k.attempt_count, k.max_attempts,
         k.reconciliation_attempt_count, k.max_reconciliation_attempts,
         k.next_attempt_at, k.last_error_code, k.requested_at
  FROM internal_maintenance.kms_pending_operations k
  WHERE k.request_id = p_new_request_id;
END;
$$;

CREATE OR REPLACE FUNCTION internal_maintenance.get_kms_disposition_state(
  p_school_id      UUID,
  p_pepper_version SMALLINT
) RETURNS TABLE (
  disposition_state                TEXT,
  legal_hold_cancellation_required BOOLEAN,
  kms_deletion_effective_at        TIMESTAMPTZ,
  disposition_operation_id         UUID,
  kms_key_arn                      TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF p_school_id IS NULL OR p_pepper_version IS NULL THEN
    RAISE EXCEPTION 'get_kms_disposition_state requires school_id and pepper_version'
      USING ERRCODE = '23514';
  END IF;
  RETURN QUERY
  SELECT p.disposition_state, p.legal_hold_cancellation_required,
         p.kms_deletion_effective_at, p.disposition_operation_id, p.kms_key_arn
  FROM auth.tenant_closure_peppers p
  WHERE p.school_id = p_school_id AND p.pepper_version = p_pepper_version;
END;
$$;

ALTER FUNCTION internal_maintenance.record_kms_pending_operation(UUID, SMALLINT, UUID, UUID, TEXT, TEXT, INTEGER, INTEGER) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.get_kms_pending_operation(UUID) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.record_kms_retryable_failure(UUID, TEXT, TIMESTAMPTZ) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.mark_kms_reconciliation_pending(UUID, TEXT) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.complete_kms_pending_operation(UUID, TEXT, TEXT) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.list_due_kms_pending_operations(TIMESTAMPTZ, TIMESTAMPTZ, INTEGER) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.claim_kms_pending_retry(UUID, UUID) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.claim_kms_pending_reconciliation(UUID, UUID, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) OWNER TO app_owner;
ALTER FUNCTION internal_maintenance.get_kms_disposition_state(UUID, SMALLINT) OWNER TO app_owner;

DO $$
DECLARE
  fn TEXT;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'internal_maintenance.record_kms_pending_operation(UUID, SMALLINT, UUID, UUID, TEXT, TEXT, INTEGER, INTEGER)',
    'internal_maintenance.get_kms_pending_operation(UUID)',
    'internal_maintenance.record_kms_retryable_failure(UUID, TEXT, TIMESTAMPTZ)',
    'internal_maintenance.mark_kms_reconciliation_pending(UUID, TEXT)',
    'internal_maintenance.complete_kms_pending_operation(UUID, TEXT, TEXT)',
    'internal_maintenance.list_due_kms_pending_operations(TIMESTAMPTZ, TIMESTAMPTZ, INTEGER)',
    'internal_maintenance.claim_kms_pending_retry(UUID, UUID)',
    'internal_maintenance.claim_kms_pending_reconciliation(UUID, UUID, TEXT, TIMESTAMPTZ, TIMESTAMPTZ)',
    'internal_maintenance.get_kms_disposition_state(UUID, SMALLINT)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO app_maintenance', fn);
  END LOOP;
END $$;

-- 4. Atomic audit row + contract assertions inside the same transaction.
DO $$
DECLARE
  v_fail TEXT;
  v_run_id UUID := uuidv7();
BEGIN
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
    RAISE EXCEPTION 'Stage B 009 assertion failed: pending table owner/RLS mismatch' USING ERRCODE = '23514';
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
    RAISE EXCEPTION 'Stage B 009 assertion failed: unexpected direct table ACL grants: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(role_name || ':' || priv, ', ') INTO v_fail
  FROM (VALUES
    ('app_maintenance'), ('app_runtime'), ('app_event_consumer'), ('app_platform_runtime'),
    ('app_outbox_relay'), ('app_controlled_writer'), ('sec_compliance_auditor'),
    ('kms_registry_provisioner'), ('svc_migrator_login'), ('svc_sec_anchor_login'),
    ('svc_compliance_auditor_login'), ('svc_api_login'), ('svc_worker_login'),
    ('svc_outbox_relay_login'), ('svc_platform_login'), ('svc_checkpoint_repl_login'),
    ('svc_kms_registry_login')
  ) AS roles(role_name)
  CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'),
    ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) AS privs(priv)
  WHERE pg_catalog.has_table_privilege(role_name, 'internal_maintenance.kms_pending_operations', priv);
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 009 assertion failed: unexpected effective table privileges: %', v_fail
      USING ERRCODE = '23514';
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
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fn.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.oid IS NULL
     OR NOT p.prosecdef
     OR r.rolname IS DISTINCT FROM 'app_owner'
     OR p.proconfig IS NULL
     OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp']);
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 009 assertion failed for maintenance state functions: %', v_fail
      USING ERRCODE = '23514';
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
      AND a.grantee = 0
      AND a.privilege_type = 'EXECUTE'
  );
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 009 assertion failed: PUBLIC execute grant on state functions: %', v_fail
      USING ERRCODE = '23514';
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
    RAISE EXCEPTION 'Stage B 009 assertion failed: unexpected state function ACL grants: %', v_fail
      USING ERRCODE = '23514';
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
    RAISE EXCEPTION 'Stage B 009 assertion failed: app_maintenance missing state execute grants: %', v_fail
      USING ERRCODE = '23514';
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
    ('kms_registry_provisioner'),('svc_migrator_login'),
    ('svc_sec_anchor_login'),('svc_compliance_auditor_login'),('svc_api_login'),
    ('svc_worker_login'),('svc_outbox_relay_login'),('svc_platform_login'),
    ('svc_checkpoint_repl_login'),('svc_kms_registry_login')
  ) AS roles(role_name)
  WHERE pg_catalog.has_function_privilege(role_name, fn.sig, 'EXECUTE') = TRUE;
  IF v_fail IS NOT NULL THEN
    RAISE EXCEPTION 'Stage B 009 assertion failed: unexpected state execute grants: %', v_fail
      USING ERRCODE = '23514';
  END IF;

  INSERT INTO internal_migrations.migration_audit_logs (
    migration_id, migration_version, migration_run_id, starting_schema_variant,
    synthetic_batch_headers_created, legacy_allocation_rows_assigned, metadata_jsonb, executed_at
  ) VALUES (
    'DB-CHG-007-KMS', '1.1.0', v_run_id, 'DB_CHG_007_KMS_V1_0_0',
    0, 0,
    jsonb_build_object(
      'post_fingerprint', 'FP_DB_CHG_007_KMS_V1_1_0',
      'pre_fingerprint', 'FP_DB_CHG_007_KMS_V1_0_0',
      'cr_refs', jsonb_build_array('CR-KMS-001','CR-KMS-002','PLAN-W0-KMS-S3-REMEDIATION-001/APR-SQL-04'),
      'note', 'Versioned durable KMS maintenance pending/retry state; frozen v1.4.8 and Stage A/B 007/008 untouched'
    ),
    NOW()
  );
END $$;

COMMIT;
