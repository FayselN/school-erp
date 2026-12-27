-- E1b provisioning role/function/ACL/owner assertions (0 = pass)
WITH fns(sig) AS (VALUES
  ('auth.register_kms_evidence_verification_key(text,bytea)'),
  ('auth.retire_kms_evidence_verification_key(text)'),
  ('auth.revoke_kms_evidence_verification_key(text,text)')
), fn_violations AS (
  SELECT fn.sig
  FROM fns fn
  LEFT JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(fn.sig)
  LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.oid IS NULL OR NOT p.prosecdef OR r.rolname IS DISTINCT FROM 'sec_trust_anchor_owner'
     OR p.proconfig IS NULL OR NOT (p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'])
     OR NOT pg_catalog.has_function_privilege('kms_registry_provisioner', p.oid, 'EXECUTE')
     OR EXISTS (
       SELECT 1 FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
       WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
     )
     OR pg_catalog.has_function_privilege('app_owner', p.oid, 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_runtime', p.oid, 'EXECUTE')
     OR pg_catalog.has_function_privilege('app_maintenance', p.oid, 'EXECUTE')
), role_violations AS (
  SELECT r.rolname
  FROM pg_catalog.pg_roles r
  WHERE r.rolname IN ('kms_registry_provisioner','svc_kms_registry_login')
    AND (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls OR r.rolinherit
         OR (r.rolname = 'kms_registry_provisioner' AND r.rolcanlogin)
         OR (r.rolname = 'svc_kms_registry_login' AND NOT r.rolcanlogin))
), membership_violations AS (
  SELECT m.roleid
  FROM pg_catalog.pg_auth_members m
  JOIN pg_catalog.pg_roles member ON member.oid = m.member
  JOIN pg_catalog.pg_roles granted ON granted.oid = m.roleid
  WHERE member.rolname = 'kms_registry_provisioner'
     OR (member.rolname = 'svc_kms_registry_login' AND granted.rolname <> 'kms_registry_provisioner')
), table_priv_violations AS (
  SELECT 1
  FROM (VALUES
    ('app_owner'),('app_runtime'),('app_event_consumer'),('app_platform_runtime'),
    ('app_outbox_relay'),('app_maintenance'),('app_controlled_writer'),('sec_compliance_auditor'),
    ('kms_registry_provisioner'),('svc_kms_registry_login')
  ) roles(r)
  CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) p(priv)
  WHERE pg_catalog.to_regclass('auth.kms_evidence_verification_keys') IS NOT NULL
    AND pg_catalog.has_table_privilege(r, 'auth.kms_evidence_verification_keys', priv)
), schema_violations AS (
  SELECT 1
  WHERE NOT pg_catalog.has_schema_privilege('kms_registry_provisioner','auth','USAGE')
     OR pg_catalog.has_schema_privilege('kms_registry_provisioner','auth','CREATE')
)
SELECT (SELECT count(*) FROM fn_violations) + (SELECT count(*) FROM role_violations)
     + (SELECT count(*) FROM membership_violations) + (SELECT count(*) FROM table_priv_violations)
     + (SELECT count(*) FROM schema_violations);
