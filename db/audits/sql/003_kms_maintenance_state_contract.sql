-- CR-KMS-001/002/PLAN-W0-KMS-S3-REMEDIATION-001 (APR-SQL-04)
-- Stage B 009 durable maintenance pending/retry state contract assertions.
-- Returns 0 when compliant; >0 or SQL error fails closed.
WITH required_fns(sig) AS (VALUES
  ('internal_maintenance.record_kms_pending_operation(uuid,smallint,uuid,uuid,text,text,integer,integer)'),
  ('internal_maintenance.get_kms_pending_operation(uuid)'),
  ('internal_maintenance.record_kms_retryable_failure(uuid,text,timestamp with time zone)'),
  ('internal_maintenance.mark_kms_reconciliation_pending(uuid,text)'),
  ('internal_maintenance.complete_kms_pending_operation(uuid,text,text)'),
  ('internal_maintenance.list_due_kms_pending_operations(timestamp with time zone,timestamp with time zone,integer)'),
  ('internal_maintenance.claim_kms_pending_retry(uuid,uuid)'),
  ('internal_maintenance.claim_kms_pending_reconciliation(uuid,uuid,text,timestamp with time zone,timestamp with time zone)'),
  ('internal_maintenance.get_kms_disposition_state(uuid,smallint)')
), function_catalog_violations AS (
  SELECT rf.sig
  FROM required_fns rf
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(rf.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.oid IS NULL
     OR NOT p.prosecdef
     OR p.proconfig IS NULL
     OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'])
     OR r.rolname IS DISTINCT FROM 'app_owner'
), table_catalog_violations AS (
  SELECT 1
  WHERE NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
    WHERE n.nspname = 'internal_maintenance'
      AND c.relname = 'kms_pending_operations'
      AND c.relkind IN ('r', 'p')
      AND c.relrowsecurity = TRUE
      AND r.rolname = 'app_owner'
  )
), table_direct_acl_violations AS (
  SELECT 1
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) a
  WHERE n.nspname = 'internal_maintenance'
    AND c.relname = 'kms_pending_operations'
    AND a.grantee <> c.relowner
), table_effective_privilege_violations AS (
  SELECT 1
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
  WHERE pg_catalog.to_regclass('internal_maintenance.kms_pending_operations') IS NOT NULL
    AND pg_catalog.has_table_privilege(role_name, 'internal_maintenance.kms_pending_operations', priv)
), public_execute_violations AS (
  SELECT 1
  FROM required_fns rf
  JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(rf.sig)
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
  WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
), direct_execute_acl_violations AS (
  SELECT 1
  FROM required_fns rf
  JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(rf.sig)
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = a.grantee
  WHERE a.privilege_type = 'EXECUTE'
    AND a.grantee <> 0
    AND r.rolname IS DISTINCT FROM 'app_maintenance'
), missing_app_maintenance_grant_violations AS (
  SELECT 1
  FROM required_fns rf
  WHERE pg_catalog.to_regprocedure(rf.sig) IS NOT NULL
    AND NOT pg_catalog.has_function_privilege('app_maintenance', rf.sig, 'EXECUTE')
), unexpected_role_grant_violations AS (
  SELECT 1
  FROM required_fns rf
  CROSS JOIN (VALUES
    ('app_owner'),('app_runtime'),('app_event_consumer'),('app_platform_runtime'),
    ('app_outbox_relay'),('app_controlled_writer'),('sec_compliance_auditor'),
    ('kms_registry_provisioner'),('svc_migrator_login'),('svc_sec_anchor_login'),
    ('svc_compliance_auditor_login'),('svc_api_login'),('svc_worker_login'),
    ('svc_outbox_relay_login'),('svc_platform_login'),('svc_checkpoint_repl_login'),
    ('svc_kms_registry_login')
  ) AS roles(role_name)
  WHERE pg_catalog.to_regprocedure(rf.sig) IS NOT NULL
    AND pg_catalog.has_function_privilege(role_name, rf.sig, 'EXECUTE')
), audit_row_violations AS (
  SELECT 1
  WHERE NOT EXISTS (
    SELECT 1
    FROM internal_migrations.migration_audit_logs
    WHERE migration_id = 'DB-CHG-007-KMS'
      AND migration_version = '1.1.0'
      AND metadata_jsonb->>'post_fingerprint' = 'FP_DB_CHG_007_KMS_V1_1_0'
      AND metadata_jsonb->>'pre_fingerprint' = 'FP_DB_CHG_007_KMS_V1_0_0'
  )
)
SELECT (SELECT count(*) FROM function_catalog_violations)
     + (SELECT count(*) FROM table_catalog_violations)
     + (SELECT count(*) FROM table_direct_acl_violations)
     + (SELECT count(*) FROM table_effective_privilege_violations)
     + (SELECT count(*) FROM public_execute_violations)
     + (SELECT count(*) FROM direct_execute_acl_violations)
     + (SELECT count(*) FROM missing_app_maintenance_grant_violations)
     + (SELECT count(*) FROM unexpected_role_grant_violations)
     + (SELECT count(*) FROM audit_row_violations);
