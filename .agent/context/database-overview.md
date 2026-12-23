# Context: Database Overview

**SSOT:** [`docs/04-system-design/database/physical-database-design-and-migration.md`](../../docs/04-system-design/database/physical-database-design-and-migration.md), [`docs/05-implementation/database-bootstrap-and-migration-runbook.md`](../../docs/05-implementation/database-bootstrap-and-migration-runbook.md)  
**Last Updated:** 2026-12-23

- **Engine & Extensions:** PostgreSQL 18, `pgsodium`, `pgaudit` (`log_parameter = off`), `pgvector`, native `uuidv7()`.
- **Three-Tier Scoping:** Global (no `school_id`), Tenant (mandatory `school_id`), Tenant Relationship (mandatory `school_id`, may FK to Global).
- **Isolation:** `FORCE RLS` + `NOBYPASSRLS` + composite `(school_id, id)` FKs + `MATCH SIMPLE` on nullable `subject_id` FKs.
- **Controlled Writes & Append-Only:** `app_writes.*` functions for protected academic/attendance tables; no `UPDATE`/`DELETE` on `financial_ledger_entries` or `security_audit_logs`; no `TRUNCATE` for `app_runtime`.
- **Migration Lineage:** `DB-CHG-002` (session families) → `DB-CHG-003` (base admissions/finance DDL) → `DB-CHG-004`–`006` (academics/comms/exports) → **`DB-CHG-007 v1.4.8`** (Stage A security bootstrap + Stage B app migration with 6 starting fingerprints & allocation batches).
- **9 Login Principals (Doc 4.4 v1.8):** `svc_sec_anchor_login`, `svc_migrator_login`, `svc_compliance_auditor_login`, `svc_api_login`, `svc_worker_login`, `svc_maintenance_login`, `svc_outbox_relay_login`, `svc_platform_login`, `svc_checkpoint_repl_login` (+ DB-less `svc_kms_worker`).
