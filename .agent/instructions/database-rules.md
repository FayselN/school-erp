# Database Rules

**Derived From:** [`docs/04-system-design/database/physical-database-design-and-migration.md`](../../docs/04-system-design/database/physical-database-design-and-migration.md), [`docs/05-implementation/database-bootstrap-and-migration-runbook.md`](../../docs/05-implementation/database-bootstrap-and-migration-runbook.md) (Doc 4.4 v1.8)  
**Last Updated:** 2026-12-23

---

## Schema & Data Conventions

- **Engine:** PostgreSQL 18 with `pgsodium`, `pgaudit` (`pgaudit.log_parameter = off`), `pgvector`, native `uuidv7()` PKs.
- **Timestamps:** `TIMESTAMPTZ` in UTC (`created_at`, `updated_at`, optional `deleted_at`).
- **Money:** `amount_minor BIGINT` + `currency_code CHAR(3)` (default `'ETB'`). `NUMERIC` is reserved for academic scores/weights.
- **Tenant Tables (`BR-001`):** Mandatory `school_id`, `UNIQUE (school_id, id)`, composite `(school_id, target_id)` FKs, `school_id` leading in B-tree indexes, `ENABLE`/`FORCE ROW LEVEL SECURITY`.
- **Keep `MATCH SIMPLE`:** Do not convert `fk_attendance_section_subject` or `fk_assignment_section_subject` to `MATCH FULL`.
- **Append-Only:** No `UPDATE`/`DELETE` by `app_runtime` on `financial_ledger_entries` or `security_audit_logs`; no `TRUNCATE` grant on any table for `app_runtime`.
- **Controlled Writes:** Academic and attendance mutations go through `app_writes.*` `SECURITY DEFINER` functions.

## Execution Principals (9 `LOGIN NOINHERIT` Roles — Doc 4.4 v1.8)

- **Direct PG 18 port `5432` only (NEVER PgBouncer):** `svc_sec_anchor_login`, `svc_migrator_login`, `svc_compliance_auditor_login`, `svc_maintenance_login`, `svc_outbox_relay_login`, `svc_checkpoint_repl_login`, `svc_platform_login`.
- **Via PgBouncer `6432` (transaction pooling, `SCRAM-SHA-256`):** `svc_api_login`, `svc_worker_login`.
- **No PostgreSQL login:** `svc_kms_worker`.

## Migration Governance (`4.6-02`, `4.6-04`, `Rec. D`)

- **Raw SQL Only:** Unescaped PostgreSQL 18 `.sql` validated with `psql -v ON_ERROR_STOP=1`.
- **Never Wrap in Outer Transaction:** Each `.sql` file owns its `BEGIN; SET LOCAL ROLE ...; ... COMMIT;`. Never pass `--single-transaction`.
- **Stage A (`svc_sec_anchor_login`, `sec_trust_anchor_owner`)** must commit **before** Stage B starts.
- **Stage B (`svc_migrator_login`, `app_owner`):** Pre-execution SHA-256 `manifest.json` verification → file transaction sets `lock_timeout = '10s'`, `statement_timeout = '5min'` → acquires `pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0))` → executes **all 7 post-lock revalidation checks (`P4-C02`, Doc 4.4 v1.8)** → DDL + `migration_audit_logs` commit atomically.
- **Immutability (`Rec. D`):** Never modify an already-merged migration file — even if updating its `manifest.json` digest. Always add a new versioned migration.
- **Lock-Order Inventory (`G2-04`):** Register every new explicit lock, trigger, or FK lock path in `docs/lock-order-inventory.yaml`.
