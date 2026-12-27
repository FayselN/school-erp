-- ============================================================================
-- Wave 0 cluster bootstrap 001 — extensions, schemas & public hardening
-- Principal: cluster superuser (bootstrap only)
-- Requirements: Doc 4.4 v1.8 §3; PLAN-W0-KMS-S3-001 §2.1
-- ============================================================================
\set ON_ERROR_STOP on

CREATE EXTENSION IF NOT EXISTS pgsodium;
CREATE EXTENSION IF NOT EXISTS pgaudit;

DO $$
BEGIN
  IF pg_catalog.to_regprocedure('pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea)') IS NULL THEN
    RAISE EXCEPTION 'Bootstrap abort: pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea) is required'
      USING ERRCODE = '23514';
  END IF;
  IF pg_catalog.to_regprocedure('uuidv7()') IS NULL THEN
    RAISE EXCEPTION 'Bootstrap abort: native uuidv7() is required on PostgreSQL 18'
      USING ERRCODE = '23514';
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS internal_migrations;
CREATE SCHEMA IF NOT EXISTS internal_maintenance;
CREATE SCHEMA IF NOT EXISTS app_writes;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO PUBLIC;

COMMENT ON SCHEMA auth IS 'Security trust-anchor and KMS evidence authority (owned by sec_trust_anchor_owner/app_owner per object).';
COMMENT ON SCHEMA internal_migrations IS 'Migration manifest audit authority (owned by app_owner).';
COMMENT ON SCHEMA internal_maintenance IS 'Maintenance/KMS transition functions (owned by app_owner).';
COMMENT ON SCHEMA app_writes IS 'Controlled write functions (owned by app_owner).';
