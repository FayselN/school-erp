# Prompt `W0-D2`: Database Foundation & Stage A/B Migration Chain

**Prerequisites:** `W0-D1` accepted (`PASSED`).  
**Required Reading:** [`docs/05-implementation/database-bootstrap-and-migration-runbook.md`](../../../docs/05-implementation/database-bootstrap-and-migration-runbook.md), [`docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md`](../../../docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md), [`docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md`](../../../docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md), [`../../instructions/database-rules.md`](../../instructions/database-rules.md)  
**Last Updated:** 2026-12-23

## Task

1. Connect **directly to PostgreSQL 18 port `5432`** (never PgBouncer `6432`) with `psql -v ON_ERROR_STOP=1`.
2. Implement and execute cluster bootstrap creating all **9 `LOGIN NOINHERIT` roles** (incl. `svc_compliance_auditor_login`) and their narrowly scoped `NOLOGIN` roles.
3. Implement `db/migrations/stage-a-security/` (file-owned `BEGIN; SET LOCAL ROLE sec_trust_anchor_owner; ... COMMIT;` as `svc_sec_anchor_login`). Confirm Stage A commits **before** Stage B starts.
4. Implement `db/migrations/stage-b-app/` with `manifest.json` SHA-256 verification and file-owned `BEGIN; SET LOCAL ROLE app_owner; ... COMMIT;` transactions as `svc_migrator_login`, acquiring `pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0))` and executing **all 7 post-lock revalidation checks (`P4-C02`)**.
5. Run clean fresh-install (`EMPTY_BOOTSTRAPPED` → `001` → `007`) and verify **zero** `psql` syntax/cast errors across all 6 starting fingerprints.

## Required Output

Report using [`../../templates/verification-report-template.md`](../../templates/verification-report-template.md), including PG 18 version/extension inventory, starting fingerprints, Stage A & Stage B raw logs, and acceptance status.
