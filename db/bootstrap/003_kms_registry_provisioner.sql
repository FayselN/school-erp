-- ============================================================================
-- Wave 0 cluster bootstrap 003 — E1b KMS registry provisioner role (CR-KMS-003)
-- Principal: cluster superuser (bootstrap only)
-- kms_registry_provisioner is NOLOGIN, owns no tables/functions, holds only
-- USAGE on schema auth so it can resolve sec_trust_anchor_owner functions via
-- explicit EXECUTE grants. Zero runtime/worker memberships.
-- Requirements: CR-KMS-003 Option E1b; PLAN-W0-KMS-S3-001 §2.1
-- ============================================================================
\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'kms_registry_provisioner') THEN
    CREATE ROLE kms_registry_provisioner NOLOGIN NOINHERIT;
  END IF;
END $$;

DO $$
DECLARE
  r RECORD;
BEGIN
  SELECT * INTO r FROM pg_catalog.pg_roles WHERE rolname = 'kms_registry_provisioner';
  IF r.rolcanlogin OR r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls OR r.rolinherit THEN
    RAISE EXCEPTION 'Bootstrap abort: kms_registry_provisioner has unexpected role attributes' USING ERRCODE = '23514';
  END IF;

  -- The provisioner role must not be a member of any runtime/owner role and
  -- must not inherit table ownership.
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_auth_members m
    INNER JOIN pg_catalog.pg_roles member ON member.oid = m.member
    WHERE member.rolname = 'kms_registry_provisioner'
  ) THEN
    RAISE EXCEPTION 'Bootstrap abort: kms_registry_provisioner must not hold role memberships' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    INNER JOIN pg_catalog.pg_roles owner ON owner.oid = c.relowner
    WHERE owner.rolname = 'kms_registry_provisioner'
  ) THEN
    RAISE EXCEPTION 'Bootstrap abort: kms_registry_provisioner must not own tables' USING ERRCODE = '23514';
  END IF;
END $$;

REVOKE ALL ON SCHEMA auth FROM kms_registry_provisioner;
GRANT USAGE ON SCHEMA auth TO kms_registry_provisioner;

COMMENT ON ROLE kms_registry_provisioner IS
  'CR-KMS-003 E1b KMS verification-key provisioning role; execute-only on three security-owner functions; no table privileges.';
