-- ============================================================================
-- Wave 0 cluster bootstrap 002 — baseline NOLOGIN roles and LOGIN principals
-- Principal: cluster superuser (bootstrap only)
-- Idempotent: creates missing roles, then fails closed if any role has
-- unexpected login/inherit/superuser attributes.
-- Requirements: Doc 4.4 v1.8 §2–§3; PLAN-W0-KMS-S3-001 §2.1
-- ============================================================================
\set ON_ERROR_STOP on

DO $$
DECLARE
  v_group_role TEXT;
  v_login_role TEXT;
  v_member_role TEXT;
BEGIN
  FOREACH v_group_role IN ARRAY ARRAY[
    'sec_trust_anchor_owner', 'app_owner', 'app_runtime', 'app_event_consumer',
    'app_platform_runtime', 'app_outbox_relay', 'app_maintenance',
    'app_controlled_writer', 'sec_compliance_auditor'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = v_group_role) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN NOINHERIT', v_group_role);
    END IF;
  END LOOP;

  FOR v_login_role, v_member_role IN
    SELECT * FROM (VALUES
      ('svc_sec_anchor_login',          'sec_trust_anchor_owner'),
      ('svc_migrator_login',            'app_owner'),
      ('svc_compliance_auditor_login',  'sec_compliance_auditor'),
      ('svc_api_login',                 'app_runtime'),
      ('svc_worker_login',              'app_event_consumer'),
      ('svc_maintenance_login',         'app_maintenance'),
      ('svc_outbox_relay_login',        'app_outbox_relay'),
      ('svc_platform_login',            'app_platform_runtime'),
      ('svc_checkpoint_repl_login',     'app_controlled_writer')
    ) AS t(login_role, member_role)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = v_login_role) THEN
      EXECUTE format('CREATE ROLE %I LOGIN NOINHERIT', v_login_role);
    END IF;
    EXECUTE format('GRANT %I TO %I', v_member_role, v_login_role);
  END LOOP;

  -- Fail closed on any misconfigured existing role (never auto-demote).
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles r
    WHERE r.rolname = ANY(ARRAY[
      'sec_trust_anchor_owner', 'app_owner', 'app_runtime', 'app_event_consumer',
      'app_platform_runtime', 'app_outbox_relay', 'app_maintenance',
      'app_controlled_writer', 'sec_compliance_auditor'
    ])
      AND (r.rolcanlogin OR r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls OR r.rolinherit)
  ) THEN
    RAISE EXCEPTION 'Bootstrap abort: group role has unexpected attributes' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles r
    WHERE r.rolname = ANY(ARRAY[
      'svc_sec_anchor_login', 'svc_migrator_login', 'svc_compliance_auditor_login',
      'svc_api_login', 'svc_worker_login', 'svc_maintenance_login',
      'svc_outbox_relay_login', 'svc_platform_login', 'svc_checkpoint_repl_login'
    ])
      AND (NOT r.rolcanlogin OR r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls OR r.rolinherit)
  ) THEN
    RAISE EXCEPTION 'Bootstrap abort: service login role has unexpected attributes' USING ERRCODE = '23514';
  END IF;
END $$;

-- Schema ownership/privileges per Doc 4.4 §3.
ALTER SCHEMA auth OWNER TO sec_trust_anchor_owner;
ALTER SCHEMA internal_migrations OWNER TO app_owner;
ALTER SCHEMA internal_maintenance OWNER TO app_owner;
ALTER SCHEMA app_writes OWNER TO app_owner;
ALTER SCHEMA public OWNER TO app_owner;

REVOKE ALL ON SCHEMA auth FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime,
  app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor;
GRANT USAGE, CREATE ON SCHEMA auth TO sec_trust_anchor_owner;
GRANT USAGE, CREATE ON SCHEMA auth TO app_owner;

REVOKE ALL ON SCHEMA public FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime,
  app_outbox_relay, app_maintenance, app_controlled_writer;
GRANT USAGE ON SCHEMA public TO PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO app_owner;

REVOKE ALL ON SCHEMA internal_migrations, internal_maintenance, app_writes FROM PUBLIC,
  app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay,
  app_maintenance, app_controlled_writer;
GRANT USAGE, CREATE ON SCHEMA internal_migrations TO app_owner;
GRANT USAGE, CREATE ON SCHEMA internal_maintenance TO app_owner;
GRANT USAGE, CREATE ON SCHEMA app_writes TO app_owner;
GRANT USAGE ON SCHEMA internal_migrations TO sec_compliance_auditor;

-- Superuser lock-away verification (no service login may hold elevated attributes).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname LIKE 'svc_%'
      AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls OR rolinherit OR NOT rolcanlogin)
  ) THEN
    RAISE EXCEPTION 'Bootstrap abort: service principal violates least-privilege attributes' USING ERRCODE = '23514';
  END IF;
END $$;
