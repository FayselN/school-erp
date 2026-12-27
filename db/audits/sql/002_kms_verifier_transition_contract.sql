-- CR-KMS-001/002 verifier + transition contract assertions (0 = pass)
WITH required_fns(sig) AS (VALUES
  ('auth._verify_kms_evidence_core(text,uuid,smallint,uuid,uuid,text,text,text,boolean)'),
  ('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)'),
  ('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)'),
  ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
  ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
  ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
  ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
), transition_fns(sig) AS (VALUES
  ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
  ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
  ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
  ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
), missing_or_bad AS (
  SELECT rf.sig
  FROM required_fns rf
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(rf.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.oid IS NULL OR NOT p.prosecdef
     OR p.proconfig IS NULL OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'])
     OR (rf.sig LIKE 'auth.%' AND r.rolname IS DISTINCT FROM 'sec_trust_anchor_owner')
     OR (rf.sig LIKE 'internal_maintenance.%' AND r.rolname IS DISTINCT FROM 'app_owner')
), old_overloads(sig) AS (VALUES
  ('auth._verify_kms_evidence_core(text,uuid,smallint,uuid,text,text,boolean)'),
  ('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,text,text)'),
  ('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,text,text)'),
  ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,text,text)'),
  ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,text,text)'),
  ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,text,text)'),
  ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,text,text)')
), old_present AS (
  SELECT o.sig FROM old_overloads o WHERE pg_catalog.to_regprocedure(o.sig) IS NOT NULL
), public_grant_violations AS (
  SELECT p.oid::regprocedure::text AS sig
  FROM pg_catalog.pg_proc p
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
  WHERE p.oid IN (
    SELECT pg_catalog.to_regprocedure(sig)
    FROM (VALUES
      ('auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)'),
      ('auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)'),
      ('auth._verify_kms_evidence_core(text,uuid,smallint,uuid,uuid,text,text,text,boolean)'),
      ('internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)'),
      ('internal_maintenance.cancel_kms_deletion_for_legal_hold(uuid,smallint,uuid,uuid,text,text)'),
      ('internal_maintenance.confirm_kms_key_destroyed(uuid,smallint,uuid,uuid,text,text)'),
      ('internal_maintenance.record_kms_cancellation_failed_key_destroyed(uuid,smallint,uuid,uuid,text,text)')
    ) AS guarded(sig)
  )
    AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
), direct_acl_violations AS (
  SELECT tf.sig, COALESCE(r.rolname, 'PUBLIC') AS unexpected_grantee
  FROM transition_fns tf
  JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(tf.sig)
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = a.grantee
  WHERE a.privilege_type = 'EXECUTE'
    AND a.grantee <> 0
    AND r.rolname IS DISTINCT FROM 'app_maintenance'
), grant_violations AS (
  SELECT 1
  WHERE NOT pg_catalog.has_function_privilege('app_owner','auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)','EXECUTE')
     OR pg_catalog.has_function_privilege('app_maintenance','auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)','EXECUTE')
     OR NOT pg_catalog.has_function_privilege('sec_compliance_auditor','auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)','EXECUTE')
     OR pg_catalog.has_function_privilege('app_owner','auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,uuid,text,text,text)','EXECUTE')
     OR pg_catalog.has_function_privilege('app_owner','auth._verify_kms_evidence_core(text,uuid,smallint,uuid,uuid,text,text,text,boolean)','EXECUTE')
  UNION ALL
  SELECT 1
  FROM transition_fns tf
  WHERE NOT pg_catalog.has_function_privilege('app_maintenance', tf.sig, 'EXECUTE')
  UNION ALL
  SELECT 1
  FROM transition_fns tf
  CROSS JOIN (VALUES
    ('app_owner'),('app_runtime'),('app_event_consumer'),('app_platform_runtime'),
    ('app_outbox_relay'),('app_controlled_writer'),('sec_compliance_auditor'),
    ('kms_registry_provisioner'),('svc_migrator_login'),
    ('svc_sec_anchor_login'),('svc_compliance_auditor_login'),('svc_api_login'),
    ('svc_worker_login'),('svc_outbox_relay_login'),('svc_platform_login'),
    ('svc_checkpoint_repl_login'),('svc_kms_registry_login')
  ) AS roles(role_name)
  WHERE pg_catalog.has_function_privilege(roles.role_name, tf.sig, 'EXECUTE')
), audit_owner_violations AS (
  SELECT 1
  WHERE EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'internal_migrations' AND c.relname = 'migration_audit_logs'
  )
    AND NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_roles r ON r.oid = c.relowner
    WHERE n.nspname = 'internal_migrations' AND c.relname = 'migration_audit_logs'
      AND c.relkind IN ('r', 'p') AND r.rolname = 'app_owner'
  )
), audit_violations AS (
  SELECT 1
  WHERE EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
                WHERE n.nspname='internal_migrations' AND c.relname='migration_audit_logs')
    AND NOT EXISTS (SELECT 1 FROM internal_migrations.migration_audit_logs
                    WHERE migration_id='DB-CHG-007-KMS' AND migration_version='1.0.0'
                      AND metadata_jsonb->>'post_fingerprint' = 'FP_DB_CHG_007_KMS_V1_0_0')
)
SELECT (SELECT count(*) FROM missing_or_bad) + (SELECT count(*) FROM old_present)
     + (SELECT count(*) FROM public_grant_violations) + (SELECT count(*) FROM direct_acl_violations)
     + (SELECT count(*) FROM grant_violations) + (SELECT count(*) FROM audit_owner_violations)
     + (SELECT count(*) FROM audit_violations);
