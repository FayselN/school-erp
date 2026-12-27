# Database Rules

**Derived From:** [`docs/04-system-design/database/physical-database-design-and-migration.md`](../../docs/04-system-design/database/physical-database-design-and-migration.md), [`docs/05-implementation/database-bootstrap-and-migration-runbook.md`](../../docs/05-implementation/database-bootstrap-and-migration-runbook.md) (Doc 4.4 v1.10 corrective revision approved/frozen under `APR-FRZ-01`; Stage 3 implementation **NOT ACCEPTED**), [`docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md`](../../docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md) (v1.4.10 corrective revision under `APR-FRZ-02`)  
**Last Updated:** 2026-12-26

---

## Schema & Data Conventions

- **Engine:** PostgreSQL 18 with `pgsodium`, `pgaudit` (`pgaudit.log_parameter = off`), `pgvector`, native `uuidv7()` PKs.
- **Timestamps:** `TIMESTAMPTZ` in UTC (`created_at`, `updated_at`, optional `deleted_at`).
- **Money:** `amount_minor BIGINT` + `currency_code CHAR(3)` (default `'ETB'`). `NUMERIC` is reserved for academic scores/weights.
- **Tenant Tables (`BR-001`):** Mandatory `school_id`, `UNIQUE (school_id, id)`, composite `(school_id, target_id)` FKs, `school_id` leading in B-tree indexes, `ENABLE`/`FORCE ROW LEVEL SECURITY`.
- **Keep `MATCH SIMPLE`:** Do not convert `fk_attendance_section_subject` or `fk_assignment_section_subject` to `MATCH FULL`.
- **Append-Only:** No `UPDATE`/`DELETE` by `app_runtime` on `financial_ledger_entries` or `security_audit_logs`; no `TRUNCATE` grant on any table for `app_runtime`.
- **Controlled Writes:** Academic and attendance mutations go through `app_writes.*` `SECURITY DEFINER` functions.

## Execution Principals (10 `LOGIN NOINHERIT` Roles — Doc 4.4 v1.10)

- **Direct PG 18 port `5432` only (NEVER PgBouncer):** `svc_sec_anchor_login`, `svc_migrator_login`, `svc_compliance_auditor_login`, `svc_kms_registry_login` (E1b; member only of `kms_registry_provisioner`, `INHERIT FALSE`), `svc_maintenance_login`, `svc_outbox_relay_login`, `svc_checkpoint_repl_login`, `svc_platform_login`.
- **Via PgBouncer `6432` (transaction pooling, `SCRAM-SHA-256`):** `svc_api_login`, `svc_worker_login`.
- **No PostgreSQL login:** `svc_kms_worker`.
- **E1b provisioning role (`kms_registry_provisioner`, `NOLOGIN`):** owns no tables; `USAGE` only on schema `auth`; execute-only on the three `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` functions (`auth.register_kms_evidence_verification_key`, `retire_kms_evidence_verification_key`, `revoke_kms_evidence_verification_key`); zero runtime/worker table privileges; public key material only, never private keys. Bootstrap `db/bootstrap/003_kms_registry_provisioner.sql` and idempotent `004_kms_registry_provisioner_login.sh` (hidden generated password; never print/argv); existing clusters use the audited versioned bootstrap maintenance path.

## Migration Governance (`4.6-02`, `4.6-04`, `Rec. D`)

- **Raw SQL Only:** Unescaped PostgreSQL 18 `.sql` validated with `psql -v ON_ERROR_STOP=1`.
- **Never Wrap in Outer Transaction:** Each `.sql` file owns its `BEGIN; SET LOCAL ROLE ...; ... COMMIT;`. Never pass `--single-transaction`.
- **Phase-aware order (`DEC-01` Option 1, approved 2026-12-26):** **Stage A `007` → Stage B `001`–`007` → Stage A `008` → Stage B `008` → Stage B `009`**; never edit frozen `007` files. **Stage A (`svc_sec_anchor_login`, `sec_trust_anchor_owner`)** phases: frozen `007_db_chg_007_stage_a.sql` (untouched `DB-CHG-007 v1.4.8`), later versioned `008_db_chg_007_stage_a_kms_provisioning.sql` (`DB-CHG-007-KMS` `1.0.0`, corrective SHA-256 `c6fd2a41...422aa1`; E1b provisioning functions + `requestId`/`responseStatus='SUCCEEDED'` verifier signatures, strict preflight/hex/timestamp). No insecure verifier fallback; old overloads dropped.
- **Stage B (`svc_migrator_login`, `app_owner`):** Pre-execution SHA-256 `manifest.json` verification → file transaction sets `lock_timeout = '10s'`, `statement_timeout = '5min'` → acquires `pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0))` → executes **all 7 post-lock revalidation checks (`P4-C02`, Doc 4.4 v1.10)** → DDL + `migration_audit_logs` commit atomically. Manifest chain is contiguous `001`–`009`; `008_db_chg_007_stage_b_kms_contract.sql` installs 6-argument `p_request_id` transition functions with `CR-KMS-002` effective-time guards preserving `ALREADY_CANCELLED` (corrective SHA-256 `82d99989...78daf0`); `009_db_chg_007_stage_b_maintenance_state.sql` (`DB-CHG-007-KMS` `1.1.0`, `APR-SQL-04`, SHA-256 `f36cf725...31ba5b`) adds `internal_maintenance.kms_pending_operations` with RLS and nine `app_owner`-owned hardened `SECURITY DEFINER` functions (`search_path = pg_catalog, pg_temp`), execute-only to `app_maintenance` for disposition/retry/pending state, zero direct table DML/SELECT grants to `app_maintenance`/`app_runtime`/runtime roles.
- **Current P1 blocker:** baseline `001`–`006` are `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; `db/runner/migrate-stage-b.mjs` fails closed exit 2; never fabricate/reconstruct SQL; `APR-W0D2-01` deferred/not authorized; Stage B `008`/`009` runtime verification, audits `002`/`003`, and transition/state SQL tests remain `NOT RUN/BLOCKED` until separately authorized runtime verification and W0-D2 materialization of approved frozen baselines verbatim.
- **KMS evidence/policy rules:** PostgreSQL verifier requires canonical lowercase UUIDv7 `requestId` match and `responseStatus='SUCCEEDED'` (failure envelopes are worker-facing only, never PostgreSQL evidence); replay TTL floors `305s`/`905s` (defaults `600s`/`1200s`) with fail-closed Redis; worker startup requires `SHOW pgaudit.log_parameter` = `'off'`; deletion schedule server-authoritative UTC (`DEC-02`, client `scheduledAt` rejected `400`, configured delay default `604800`); uniform `403` denial/malformed URI `400`/loopback default bind `127.0.0.1` with Compose `0.0.0.0` override (`DEC-03`); `KMS_ENV=local-dev-only` fail-closed, staging/production use banned, `P4-C06` open. Stage 3 implementation + corrective work remain **NOT ACCEPTED** (static checks only; independent re-review required).
- **Immutability (`Rec. D`):** Never modify an already-merged migration file or frozen baseline — even if updating its `manifest.json` digest. Always add a new versioned migration.
- **Lock-Order Inventory (`G2-04`):** Register every new explicit lock, trigger, or FK lock path in `docs/lock-order-inventory.yaml`.
