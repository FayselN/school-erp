# 001 — Activity 3.2 Base Physical Schema (Option B IoR Replacement Baseline)

> **STATUS: `PROPOSED — PENDING APPROVAL` (Phase 2 documentation/specification only; no `.sql` file, manifest digest change, migration execution, or runtime claim is authorized).**

> **S5 Conditional Revision Notice (2026-12-27):** Checkpoint 1 decisions for Batches A/B/D (Report 27) conditionally approved the design directions recorded below. This remains a **proposed** specification: it is **not** Gate 2 approval, Runbook v1.11 approval, `AUTH-01`, `AUTH-02`, or Stage 3 acceptance. Required owner confirmations (`B-SEC-01`, `B-SEC-03`, `B-COMP-01`, `B-SEC-02`, `B-DB-02`, and domain/security confirmations) remain **PENDING / NOT OBTAINED**.

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Baseline Slot:** Stage B manifest seq `1` — `db/migrations/stage-b-app/001_activity_3_2_base.sql`  
**Manifest Identity:** `ACT-3.2` / `1.4.0`  
**Predecessor:** `EMPTY_BOOTSTRAPPED`  
**Fingerprints:** `null` → `FP_ACT_3_2_BASE`  
**Domain / Wave:** Foundation base schema (Wave 0/1 shared foundation)  
**Date:** 2026-12-26  
**Authority:** Option B approved scope `MD-01`–`MD-08` (Phase 2); frozen/baseline documents remain authoritative where consistent.

---

## 1. Provenance and Lineage (Option B Implementation-of-Record Replacement Baseline)

This document is an **Option B Implementation-of-Record (IoR) Replacement Baseline specification** prepared under approved `MD-01` and `MD-02`. It is **not**, and must never be represented as, recovered historical frozen SQL bytes.

- The historical frozen `001_activity_3_2_base.sql` bytes are unavailable in the repository (manifest entry `sha256: null`, `digest_status: BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`).
- This specification reuses manifest slot `1`, file name `001_activity_3_2_base.sql`, identity `ACT-3.2` / `1.4.0`, predecessor `EMPTY_BOOTSTRAPPED`, and fingerprints `null` → `FP_ACT_3_2_BASE` so that existing Stage B lineage (`007`/`008`/`009`) remains intact.
- If approved and later materialized under separate `APR-W0D2-01` authorization, the materialized file must carry new **IoR provenance metadata** in the in-transaction audit row and in the change/manifest record (see §10) — never a claim of historical bytes.
- **No `.sql` file, manifest update, or digest value is created or changed in Phase 2.**

### 1.1 Authoritative Sources Consulted

- `docs/04-system-design/database/physical-database-design-and-migration.md` (Activity 3.2 v1.4.1, `DB-CHG-002`, §3 conventions, §4 privileges, §5 RLS, §6 composite FK register, §7–§12 domain rules).
- `docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md` v1.3.2 (§3.1 table ownership register, §3.2 fragments, §3.3 column matrix, §3.4 rollout).
- `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` (frozen v1.4.8) and frozen `db/migrations/stage-b-app/007_db_chg_007_stage_b.sql` (required prerequisite relations/columns/constraints).
- `db/bootstrap/001_extensions_and_schemas.sql`, `db/bootstrap/002_roles_and_privileges.sql`, `db/bootstrap/003_kms_registry_provisioner.sql`, `db/bootstrap/004_kms_registry_provisioner_login.sh`.
- `docs/05-implementation/database-bootstrap-and-migration-runbook.md` v1.10 §5.1, §5.2, §5.3 (frozen baseline; targeted corrections proposed separately by `MD-05`/`MD-06`).
- `db/runner/migrate-stage-b.mjs` (phase flags, `EMPTY_BOOTSTRAPPED`, `liveFingerprint`), `db/migrations/stage-b-app/manifest.json`.
- Phase 1 deliverables `01`–`07` under `.agent/tasks/evidence/w0-kms-stage3-remediation/`.

### 1.2 Facts vs. Authoring Choices

- **Approved scope fact:** `001` owns `internal_migrations.migration_audit_logs`, `internal_migrations.migration_batch_progress`, and the Activity 3.2 base tables required by `002`, `003`, and `007` (`MD-07`).
- **Approved resolution facts:** `MD-03` retires `auth_lookup_owner`; `MD-04` retires undefined `app_migrator`; `MD-08` assigns later domains to `004`/`005`/`006`; `FRESH_DB_CHG_003` guard prohibits creating the five closure/hold/signing objects in `001`–`006`.
- **Authoring choices (requiring Gate 2 confirmation):** complete base column lists, constraint/index names, grant matrices, RLS policy names, and enum value sets not fully fixed by an approved source are proposed in this document with traceability notes. They do not change approved security, tenant-isolation, or financial invariants.

---

## 2. Execution Contract (Specification — NOT EXECUTED)

When later materialized and authorized, the file must follow the shared Stage B contract:

1. `BEGIN;`
2. `SET LOCAL ROLE app_owner;` (executed by `svc_migrator_login` over direct `5432`; never superuser)
3. `SET LOCAL lock_timeout = '10s'; SET LOCAL statement_timeout = '5min';`
4. `SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));`
5. Assert `session_user = 'svc_migrator_login'` and `current_user = 'app_owner'`.
6. Post-lock revalidation:
   - Bootstrap schemas `auth`, `internal_migrations`, `internal_maintenance`, `app_writes` exist with expected owners (`auth` → `sec_trust_anchor_owner`; others → `app_owner`).
   - Required extensions/function availability: `pgsodium`, `pgaudit`, `uuidv7()`; `auth.kms_evidence_verification_keys` exists (Stage A `007` committed in the approved `DEC-01` order) and old verifier signatures exist as required by frozen `007`.
   - `EMPTY_BOOTSTRAPPED`: `internal_migrations.migration_audit_logs` is absent, `internal_migrations.migration_batch_progress` is absent, and **zero** application tables exist in `public`, `app_writes`, `internal_maintenance` (runner rule).
   - No unauthorized pre-existing base objects.
7. Apply the DDL in this specification in dependency order (all statements owned by `app_owner`; explicit `ALTER ... OWNER TO app_owner` where required).
8. Insert exactly one atomic audit row for `ACT-3.2` / `1.4.0` (§10).
9. `COMMIT;`

Any failed precondition aborts the entire transaction (`23514`/`42501`/`42P01`) with no partial DDL and no audit row.

---

## 3. Global Conventions Applied to Every Table

- **Identifiers:** `id UUID PRIMARY KEY DEFAULT uuidv7()` for entity tables; join/counter tables may use composite PKs as specified.
- **Timestamps:** `TIMESTAMPTZ` UTC (`NOW()` defaults); `updated_at` defaults to `NOW()` and must be maintained in application transactions or approved triggers.
- **Money:** `amount_minor BIGINT` + `currency_code CHAR(3) NOT NULL DEFAULT 'ETB'`; ETB-only CHECKs are added by `003` where documented. No `NUMERIC` for money; `NUMERIC` reserved for academic scores/weights.
- **Tenant-scoped tables:** every table carries `school_id UUID NOT NULL REFERENCES public.school_tenants(id) ON DELETE RESTRICT`; every table defines `UNIQUE (school_id, id)` unless the table is tenant-root or keyed otherwise as noted; tenant-leading B-tree indexes are required for tenant queries and composite FKs.
- **Global FK exception:** references to global entities (`users.id`, `permissions.id`, `platform_roles.id`, `school_tenants.id`) use single-column FKs; all tenant-to-tenant relationships use composite `(school_id, ...)` FKs.
- **RLS posture:** all tenant-scoped tables have `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` (proposed hardening; explicit in `MD-07`) with the standard policy:
  - `USING (school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)`
  - `WITH CHECK (school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)`
  - Missing/blank tenant setting fails closed (`NULL` comparison → no rows / rejected writes).
  - Shorthand used below: `<tenant_uuid>` = `NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`; `<pred>` = `school_id = <tenant_uuid>`. `<pred>` is always a complete boolean predicate, never a scalar tenant UUID.
  - **Grant-aligned owner/auditor policies (proposed correction to `NEW-01`/`NEW-05`):** tenant-scoped tables accessed by `app_owner` `SECURITY DEFINER`/migration paths receive an explicit `pol_<table>_owner_controlled FOR ALL TO app_owner USING (<pred>) WITH CHECK (<pred>)` policy, and tenant-scoped tables granting `SELECT` to `sec_compliance_auditor` receive an explicit `pol_<table>_auditor_select FOR SELECT TO sec_compliance_auditor USING (<pred>)` policy. The exact contract and the frozen-SQL exceptions (`financial_operation_idempotency`, `outbox_events`) are listed in §9.3. These are proposed Gate 2 contracts, not approved or materialized SQL.
- **Documented RLS exceptions (must not be read as standard tenant policy):** global identity/session tables listed in §5.2/§6 carry no tenant RLS; `internal_migrations` objects are ACL-only (§4, §9.3); `public.outbox_events` grants a deliberate cross-tenant relay policy to `app_outbox_relay` (§8.1); `public.background_jobs` platform rows (`school_id IS NULL`) are denied to runtime roles unless a separately approved platform policy exists (§8.2); nullable global audit rows in `public.security_audit_logs`/`public.backup_verification_logs` are denied to runtime/tenant policies (§5.2, §9.3). Under `FORCE ROW LEVEL SECURITY`, `app_owner` is also subject to RLS; later owner/`SECURITY DEFINER` operations require an explicit approved owner policy (uniform proposed standard in §9.3) before materialization.
- **Privileges:** `REVOKE ALL ... FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor, sec_trust_anchor_owner, kms_registry_provisioner` on every new table; grant only minimum DML per role as stated per table; **no `TRUNCATE` grants anywhere**; append-only/audit tables grant `SELECT`/`INSERT` only where explicitly required. The only `sec_trust_anchor_owner` table privileges granted by `001` are the narrow column-scoped `SELECT` grants on `public.tenant_memberships (id, user_id, school_id, status)` and `public.school_tenants (id, status)` required by the conditionally approved Batch B `D-02=R1` resolver read path in §9.3; no DML or `BYPASSRLS` is granted to that role. No role receives `BYPASSRLS`; role attributes are verified fail-closed at materialization (`NOLOGIN NOINHERIT` for all group roles; no `SUPERUSER`/`CREATEDB`/`CREATEROLE`/`BYPASSRLS`).
- **Ownership:** all objects in `public`, `internal_migrations`, `internal_maintenance`, `app_writes` owned by `app_owner`; `auth` schema owned by `sec_trust_anchor_owner` and not modified by `001`.
- **Composite parent unique keys needed by later FKs:** include `sections (school_id, academic_year_id, id)`, `student_enrollments (school_id, academic_year_id, id)`, `tenant_memberships (school_id, id)`, `staff_profiles (school_id, id)`, `guardian_profiles (school_id, id)`, `academic_years (school_id, id)`, `semesters (school_id, academic_year_id, id)`, `grade_levels (school_id, id)`, `departments (school_id, id)`, `subjects (school_id, id)`, `students (school_id, id)`, `tenant_roles (school_id, id)`, `student_invoices (school_id, id)`, `verified_payments (school_id, id)`.

---

## 4. `internal_migrations` Objects Owned by `001`

### 4.1 `internal_migrations.migration_audit_logs`

Owner `app_owner`. Columns exactly compatible with frozen `007`'s `CREATE TABLE IF NOT EXISTS` and runbook §5.1:

| Column | Type / Default / Null | Notes |
|---|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT uuidv7()` | audit row identifier |
| `migration_id` | `TEXT NOT NULL` | e.g. `ACT-3.2`, `DB-CHG-002`, `DB-CHG-007` |
| `migration_version` | `TEXT NOT NULL` | e.g. `1.4.0` |
| `migration_run_id` | `UUID NOT NULL DEFAULT uuidv7()` | per-execution run ID |
| `starting_schema_variant` | `TEXT NOT NULL DEFAULT 'UNKNOWN'` | e.g. `EMPTY_BOOTSTRAPPED`; `007` adds if absent |
| `synthetic_batch_headers_created` | `BIGINT NOT NULL DEFAULT 0 CHECK (>= 0)` | `0` for `001` |
| `legacy_allocation_rows_assigned` | `BIGINT NOT NULL DEFAULT 0 CHECK (>= 0)` | `0` for `001` |
| `metadata_jsonb` | `JSONB NOT NULL DEFAULT '{}'::jsonb` | must carry `post_fingerprint` (and `pre_fingerprint` for non-first) |
| `executed_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | UTC commit timestamp |

Required constraints/indexes (runbook §5.1; frozen `007` only adds the table `IF NOT EXISTS`, so `001` must create them):

- `CONSTRAINT uq_mal_migration_identity UNIQUE (migration_id, migration_version)`.
- Partial unique index `uq_mal_legacy_adoption_single ON internal_migrations.migration_audit_logs ((migration_id)) WHERE migration_id = 'LEGACY_BASELINE_ADOPTION'` (single-row legacy adoption guard).
- Primary key `(id)`.
- Index `idx_mal_executed_at ON internal_migrations.migration_audit_logs (executed_at DESC, id DESC)` for latest-row lineage checks.

Privileges/RLS:

- `REVOKE ALL ON TABLE internal_migrations.migration_audit_logs FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;`
- `GRANT SELECT ON TABLE internal_migrations.migration_audit_logs TO sec_compliance_auditor;` (schema USAGE already granted by bootstrap `002`).
- Append-only triggers (proposed explicit binding): `trg_mal_no_update_delete` BEFORE UPDATE OR DELETE FOR EACH ROW and `trg_mal_no_truncate` BEFORE TRUNCATE FOR EACH STATEMENT executing `public.prevent_append_only_mutation()`; `001` creates the canonical function with `SECURITY INVOKER SET search_path = pg_catalog, pg_temp` (identical signature/body to frozen `007`'s later `CREATE OR REPLACE`, so `007` can replace it without conflict).
- **Proposed RLS decision (Gate 2 confirmation):** no RLS is enabled on `internal_migrations.migration_audit_logs`; this is an internal, non-tenant, owner/admin schema whose access is restricted by schema `USAGE` and table ACLs (`app_owner` owner; `sec_compliance_auditor` `SELECT` only; runtime/worker roles zero privileges). This preserves auditor reads without a tenant predicate. If Gate 2 instead requires RLS on this table, an explicit auditor `SELECT` policy and owner policy must be approved first; this specification does not claim a policy exists. `internal_migrations.migration_batch_progress` follows the same ACL-only posture.

### 4.2 `internal_migrations.migration_batch_progress`

Owner `app_owner` (per `MD-07`; `003` consumes/verifies, must not recreate).

| Column | Type / Default / Null | Notes |
|---|---|---|
| `migration_id` | `TEXT NOT NULL` | e.g. `DB-CHG-003` |
| `task_name` | `TEXT NOT NULL` | batch task identifier |
| `cursor_key_1` | `TEXT` | resumable cursor |
| `cursor_key_2` | `TEXT` | resumable cursor |
| `pass_number` | `INTEGER NOT NULL DEFAULT 1` | retry/repass counter |
| `drift_count` | `BIGINT` | remaining drift |
| `batches_completed` | `BIGINT NOT NULL DEFAULT 0` | checkpoint |
| `rows_processed` | `BIGINT NOT NULL DEFAULT 0` | checkpoint |
| `status` | `TEXT NOT NULL CHECK (status IN ('IN_PROGRESS','COMPLETED','FAILED'))` | task state |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | last checkpoint |

- `PRIMARY KEY (migration_id, task_name)`.
- `REVOKE ALL` from PUBLIC/runtime/worker roles; `app_owner` owns; **no grant to `app_migrator`** (`MD-04` retirement). Migration/backfill actors use `svc_migrator_login → app_owner`; no direct grant is issued to any login role.
- No RLS (internal migration schema, not tenant application data; ACL-only).

---

## 5. `public` Tenancy, Identity and Governance Base Tables

Every tenant-scoped table in this section: `OWNER TO app_owner`; `ENABLE/FORCE ROW LEVEL SECURITY`; standard tenant policy; `REVOKE ALL` from non-owner roles; minimum grants stated. Global tables are noted.

### 5.1 Tenancy (Module 17)

| Table | Key columns / constraints / indexes | Grants |
|---|---|---|
| `public.school_tenants` | `id UUID PK DEFAULT uuidv7()`, `code TEXT NOT NULL UNIQUE`, `name TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'PROVISIONING' CHECK (status IN ('PROVISIONING','PROVISIONING_FAILED','ACTIVE','SUSPENDED','OFFBOARDING','CLOSED'))`, `version INTEGER NOT NULL DEFAULT 1`, `created_at`, `updated_at`, `deleted_at`; index `idx_school_tenants_status (status)`. Tenant root (no `school_id`). | `SELECT, INSERT, UPDATE` to `app_runtime` (update constrained by policy), `SELECT` to `app_platform_runtime`, `app_event_consumer`, `sec_compliance_auditor`; no runtime DELETE/TRUNCATE. |
| `public.school_settings` | `school_id UUID PK REFERENCES school_tenants(id) ON DELETE RESTRICT`, `settings_jsonb JSONB NOT NULL DEFAULT '{}'`, `version INTEGER NOT NULL DEFAULT 1`, `updated_at`, `created_at`; FK composite self not needed. | **Conditionally approved direction (Batch D, Report 27):** direct `SELECT, INSERT, UPDATE` to `app_runtime` under the tenant RLS policy; `SELECT` to `app_platform_runtime`, `app_event_consumer`; no `DELETE`/`TRUNCATE`. Direct-write table list remains subject to `B-DB-02`/security confirmation and exact catalog assertions. |
| `public.tenant_subscriptions` | `id UUID PK`, `school_id UUID NOT NULL`, `plan_code TEXT NOT NULL`, `status TEXT NOT NULL CHECK IN ('TRIAL','ACTIVE','PAST_DUE','CANCELLED')`, `starts_at`, `ends_at`, `created_at`, `updated_at`; `UNIQUE (school_id, id)`; `UNIQUE (school_id, plan_code)` where single subscription per plan (proposed); index `(school_id, status)`. | `SELECT` `app_runtime`, `app_platform_runtime`; write only by platform role path (proposed `app_platform_runtime` SELECT; mutation functions out of scope). |
| `public.backup_verification_logs` | `id UUID PK`, `school_id UUID` *(nullable; `NULL` means platform-global)*, `backup_ref TEXT NOT NULL`, `status TEXT NOT NULL CHECK IN ('VERIFIED','FAILED','PENDING')`, `verified_at TIMESTAMPTZ` *(nullable)*, `details_jsonb JSONB NOT NULL DEFAULT '{}'`, `created_at`; index `(school_id, created_at DESC)`. | **Conditionally approved direction (Batch A, Report 27):** append-only `SELECT, INSERT` to `app_platform_runtime`; **`SELECT`-only to `sec_compliance_auditor`** (auditor `INSERT` removed); no UPDATE/DELETE/TRUNCATE. Tenant rows (`school_id IS NOT NULL`) require tenant context under the standard fail-closed predicate; `school_id IS NULL` global rows are denied to runtime/auditor roles until a separate platform/auditor global-row policy is approved. Subject to `B-COMP-01`/`B-SEC-01`. |

### 5.2 Global Identity and Permissions (Module 16)

| Table | Key columns / constraints / indexes | Grants / rules |
|---|---|---|
| `public.users` | `id UUID PK DEFAULT uuidv7()`, `email TEXT NOT NULL`, `password_hash TEXT`, `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK IN ('ACTIVE','LOCKED','DISABLED','PENDING_VERIFICATION')`, `token_version INTEGER NOT NULL DEFAULT 0`, `created_at`, `updated_at`, `deleted_at`; unique **case-normalized** email index `uq_users_email_lower ON public.users (lower(email))` (no extension dependency); index `(status)`. Global table (no `school_id`). | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `app_platform_runtime`, `sec_compliance_auditor`; no runtime DELETE/TRUNCATE. RLS not tenant-scoped; direct runtime access is controlled by application guards and column grants; proposed no RLS on global identity table (consistent with global entities exception). |
| `public.permissions` | `id UUID PK`, `code TEXT NOT NULL UNIQUE`, `description TEXT`, `created_at`. Global lookup. | `SELECT` to `app_runtime`, `app_platform_runtime`, `sec_compliance_auditor`; write via migrations only. |
| `public.platform_roles` | `id UUID PK`, `code TEXT NOT NULL UNIQUE`, `name TEXT NOT NULL`, `created_at`. Global. | `SELECT` to `app_runtime`, `app_platform_runtime`; write via migrations only. |
| `public.platform_role_assignments` | `id UUID PK`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT`, `platform_role_id UUID NOT NULL REFERENCES platform_roles(id) ON DELETE RESTRICT`, `assigned_by_user_id UUID REFERENCES users(id)`, `created_at`; `UNIQUE (user_id, platform_role_id)`. | **Conditionally approved direction (Batch D, Report 27):** `SELECT` to `app_runtime`, `app_platform_runtime`; **no direct runtime or platform `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE` granted**. Mutation requires a separately approved controlled/owner path (exact contract and grants pending approval; not invented here). Subject to `B-DB-02` and security/domain confirmations. |
| `public.refresh_tokens` | `id UUID PK`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `token_hash TEXT NOT NULL UNIQUE`, `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `replaced_by_id UUID REFERENCES refresh_tokens(id) ON DELETE SET NULL`, `created_at`, `updated_at`; index `(user_id, expires_at)`, index `(revoked_at)`; **no `family_id` in `001`** (`002` adds and backfills it). Global table. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `sec_compliance_auditor`; no DELETE/TRUNCATE (logout revokes via UPDATE). |
| `public.refresh_operations` | `id UUID PK`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `operation_type TEXT NOT NULL`, `idempotency_key UUID NOT NULL`, `request_hash BYTEA NOT NULL`, `response_status SMALLINT`, `response_json JSONB`, `created_at`; `UNIQUE (user_id, operation_type, idempotency_key)`. Global. | `SELECT, INSERT, UPDATE` to `app_runtime`; no DELETE/TRUNCATE. |
| `public.security_audit_logs` | `id UUID PK`, `school_id UUID REFERENCES school_tenants(id) ON DELETE RESTRICT` *(nullable only for approved global ops; `NULL` denied to runtime policies)*, `actor_user_id UUID REFERENCES users(id)`, `action TEXT NOT NULL`, `resource_type TEXT`, `resource_id UUID`, `metadata_jsonb JSONB NOT NULL DEFAULT '{}'`, `created_at`; indexes `(school_id, created_at DESC)`, `(actor_user_id, created_at DESC)`. Append-only. | `SELECT, INSERT` to `app_runtime`; `SELECT` to `sec_compliance_auditor`; append-only triggers (UPDATE/DELETE/TRUNCATE rejected). Proposed fail-closed policies: `pol_security_audit_logs_runtime_select FOR SELECT TO app_runtime USING (school_id IS NOT NULL AND school_id = <tenant_uuid>)`, `pol_security_audit_logs_runtime_insert FOR INSERT TO app_runtime WITH CHECK (school_id IS NOT NULL AND school_id = <tenant_uuid>)`, `pol_security_audit_logs_auditor_select FOR SELECT TO sec_compliance_auditor USING (school_id IS NOT NULL AND school_id = <tenant_uuid>)`, and `pol_security_audit_logs_owner_global FOR ALL TO app_owner USING (school_id IS NULL OR school_id = <tenant_uuid>) WITH CHECK (school_id IS NULL OR school_id = <tenant_uuid>)` for controlled global writes. Global audit rows are not readable/writable by runtime roles and auditor global reads require a separate approved policy. **Open Gate 2 item.** |
| `public.support_access_grants` | `id UUID PK`, `school_id UUID NOT NULL REFERENCES school_tenants(id) ON DELETE RESTRICT`, `operator_user_id UUID NOT NULL REFERENCES users(id)`, `reason TEXT NOT NULL`, `granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `created_at`; CHECK `expires_at > granted_at`; index `(school_id, operator_user_id, expires_at)`. | `SELECT, INSERT, UPDATE` to `app_platform_runtime` (tenant policy on `school_id`); `SELECT` to `sec_compliance_auditor`, `app_runtime` (tenant-scoped); no DELETE/TRUNCATE. Explicit auditor policy per §9.3; whether `app_platform_runtime` must supply tenant context or receives a separate platform policy remains **open Gate 2** (`D-03`, §12.2 item 3). |

### 5.3 Tenant-Scoped IAM (Module 16)

| Table | Key columns / constraints / indexes | Grants |
|---|---|---|
| `public.tenant_memberships` | `id UUID PK`, `school_id UUID NOT NULL REFERENCES school_tenants(id) ON DELETE RESTRICT`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT`, `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK IN ('ACTIVE','SUSPENDED','REVOKED')`, `permission_version INTEGER NOT NULL DEFAULT 1`, `created_at`, `updated_at`, `deleted_at`; `UNIQUE (school_id, id)`, `UNIQUE (school_id, user_id)`; indexes `(school_id, status)`, `(user_id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`, `SELECT` to `app_event_consumer`, `app_platform_runtime`, `sec_compliance_auditor`. |
| `public.tenant_roles` | `id UUID PK`, `school_id UUID NOT NULL REFERENCES school_tenants(id)`, `code TEXT NOT NULL`, `name TEXT NOT NULL`, `created_at`, `updated_at`; `UNIQUE (school_id, id)`, `UNIQUE (school_id, code)`. | `SELECT, INSERT, UPDATE` to `app_runtime`, `SELECT` to `app_platform_runtime`, `sec_compliance_auditor`. |
| `public.tenant_role_permissions` | `school_id UUID NOT NULL`, `tenant_role_id UUID NOT NULL`, `permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE RESTRICT`, `created_at`; PK `(school_id, tenant_role_id, permission_id)`; FK `(school_id, tenant_role_id) REFERENCES tenant_roles(school_id, id) ON DELETE RESTRICT` (tenant-scoped role lifecycle; `ON DELETE RESTRICT` selected for Gate 2 confirmation); index `(school_id, permission_id)`. | `SELECT, INSERT, DELETE` to `app_runtime` (mapping maintenance only; no TRUNCATE), `SELECT` to `sec_compliance_auditor`. |
| `public.user_role_assignments` | `id UUID PK`, `school_id UUID NOT NULL`, `membership_id UUID NOT NULL`, `tenant_role_id UUID NOT NULL`, `assigned_by_membership_id UUID`, `created_at`; `UNIQUE (school_id, membership_id, tenant_role_id)`; FKs `(school_id, membership_id) → tenant_memberships(school_id, id)`, `(school_id, tenant_role_id) → tenant_roles(school_id, id)`, `(school_id, assigned_by_membership_id) → tenant_memberships(school_id, id)`; indexes `(school_id, membership_id)`, `(school_id, tenant_role_id)`. | `SELECT, INSERT, UPDATE, DELETE` to `app_runtime` (role assignment lifecycle; guarded by app logic and RLS), `SELECT` to `sec_compliance_auditor`. |

---

## 6. `public` Academic Hierarchy, Staff, Student, Guardian Base Tables

All tables below are tenant-scoped (`school_id`, `UNIQUE (school_id, id)`, `ENABLE/FORCE RLS`, standard tenant policy, owner `app_owner`) unless noted. Base columns here are **pre-`003`**; `003` adds the additive columns listed in its specification.

### 6.1 Academic Hierarchy (Modules 3 base, 4 prerequisite)

| Table | Key columns / constraints / indexes | Grants |
|---|---|---|
| `public.divisions` | `id UUID PK`, `school_id`, `code TEXT NOT NULL`, `name TEXT NOT NULL`, `sort_order INTEGER NOT NULL DEFAULT 0`, `created_at`, `updated_at`; `UNIQUE (school_id, code)`, `UNIQUE (school_id, id)`; index `(school_id, sort_order)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `app_platform_runtime`, `sec_compliance_auditor`; no DELETE/TRUNCATE. Proposed direct-DML posture matches sibling base hierarchy tables (`academic_years`, `grade_levels`, `sections`, `subjects`, `departments`); if later Wave 2 controlled-write functions must cover base hierarchy setup, `004` must explicitly extend coverage before materialization (Gate 2 open). |
| `public.academic_years` | `id UUID PK`, `school_id`, `name TEXT NOT NULL`, `start_date DATE NOT NULL`, `end_date DATE NOT NULL`, `is_current BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`; `CHECK (end_date > start_date)`; `UNIQUE (school_id, name)`, `UNIQUE (school_id, id)`; unique partial index `uq_academic_years_current ON (school_id) WHERE is_current`; **no `status` column in `001`** (`003` adds `status TEXT`). | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `app_platform_runtime`, `sec_compliance_auditor`. |
| `public.semesters` | `id UUID PK`, `school_id`, `academic_year_id UUID NOT NULL`, `name TEXT NOT NULL`, `sequence INTEGER NOT NULL CHECK (sequence >= 1)`, `start_date DATE NOT NULL`, `end_date DATE NOT NULL`, `created_at`, `updated_at`; `UNIQUE (school_id, academic_year_id, id)`, `UNIQUE (school_id, academic_year_id, sequence)`, `CHECK (end_date >= start_date)`; FK `(school_id, academic_year_id) → academic_years(school_id, id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `app_platform_runtime`. |
| `public.grade_levels` | `id UUID PK`, `school_id`, `division_id UUID NOT NULL`, `name TEXT NOT NULL`, `level_number INTEGER NOT NULL`, `created_at`, `updated_at`; `UNIQUE (school_id, level_number)`, `UNIQUE (school_id, id)`; FK `(school_id, division_id) → divisions(school_id, id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`. |
| `public.sections` | `id UUID PK`, `school_id`, `academic_year_id UUID NOT NULL`, `grade_level_id UUID NOT NULL`, `name TEXT NOT NULL`, `homeroom_staff_id UUID`, `created_at`, `updated_at`; `UNIQUE (school_id, academic_year_id, name)`, `UNIQUE (school_id, academic_year_id, id)`, `UNIQUE (school_id, id)`; FKs `(school_id, academic_year_id) → academic_years(school_id, id)`, `(school_id, grade_level_id) → grade_levels(school_id, id)`; index `(school_id, grade_level_id)`. `homeroom_staff_id` FK to `staff_profiles` is added after `staff_profiles` exists (same transaction, `ALTER TABLE`). | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `sec_compliance_auditor`. |
| `public.subjects` | `id UUID PK`, `school_id`, `code TEXT NOT NULL`, `name TEXT NOT NULL`, `is_elective BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`; `UNIQUE (school_id, code)`, `UNIQUE (school_id, id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`. |
| `public.departments` | `id UUID PK`, `school_id`, `code TEXT NOT NULL`, `name TEXT NOT NULL`, `created_at`, `updated_at`; `UNIQUE (school_id, code)`, `UNIQUE (school_id, id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`. |
| `public.staff_profiles` | `id UUID PK`, `school_id`, `membership_id UUID` (nullable), `department_id UUID` (nullable), `employee_no TEXT NOT NULL`, `first_name TEXT NOT NULL`, `last_name TEXT NOT NULL`, `created_at`, `updated_at`; `UNIQUE (school_id, employee_no)`, `UNIQUE (school_id, id)`; FKs `(school_id, membership_id) → tenant_memberships(school_id, id)`, `(school_id, department_id) → departments(school_id, id)`; indexes `(school_id, department_id)`, `(school_id, membership_id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`. |

### 6.2 Students, Admissions and Guardians (Modules 1 & 5 base)

| Table | Key columns / constraints / indexes | Grants |
|---|---|---|
| `public.students` | `id UUID PK`, `school_id`, `student_code TEXT NOT NULL`, `first_name TEXT NOT NULL`, `last_name TEXT NOT NULL`, `date_of_birth DATE`, `gender TEXT`, `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK IN ('ACTIVE','TRANSFERRED_OUT','GRADUATED','INACTIVE')`, `created_at`, `updated_at`, `deleted_at`; `UNIQUE (school_id, student_code)`, `UNIQUE (school_id, id)`; index `(school_id, status)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `sec_compliance_auditor`. No runtime DELETE/TRUNCATE (retention). |
| `public.student_enrollments` | `id UUID PK`, `school_id`, `student_id UUID NOT NULL`, `academic_year_id UUID NOT NULL`, `grade_level_id UUID NOT NULL`, `section_id UUID NOT NULL`, `roll_number INTEGER`, `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK IN ('ACTIVE','TRANSFERRED','COMPLETED','WITHDRAWN')`, `created_at`, `updated_at`; `UNIQUE (school_id, id)`, `UNIQUE (school_id, academic_year_id, id)`, `UNIQUE (school_id, academic_year_id, student_id)`; FKs `(school_id, student_id) → students(school_id, id)`, `(school_id, academic_year_id) → academic_years(school_id, id)`, `(school_id, grade_level_id) → grade_levels(school_id, id)`, `(school_id, academic_year_id, section_id) → sections(school_id, academic_year_id, id)`; indexes `(school_id, section_id)`, `(school_id, student_id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `sec_compliance_auditor`. |
| `public.student_external_ids` | `id UUID PK`, `school_id`, `student_id UUID NOT NULL`, `identifier_type TEXT NOT NULL`, `identifier_value_encrypted BYTEA NOT NULL`, `encryption_iv BYTEA NOT NULL CHECK (octet_length(encryption_iv) = 12)`, `kms_key_id TEXT NOT NULL`, `identifier_hash BYTEA NOT NULL`, `hmac_key_version INTEGER NOT NULL CHECK (hmac_key_version >= 1)`, `last_four TEXT`, `verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK IN ('PENDING','VERIFIED','REJECTED')`, `issuing_authority TEXT`, `created_at`; `UNIQUE (school_id, id)`, `UNIQUE (kms_key_id, encryption_iv)`, `UNIQUE (school_id, identifier_type, hmac_key_version, identifier_hash)`; FK `(school_id, student_id) → students(school_id, id)`; index `(school_id, student_id, identifier_type)`; **no `is_active`/`superseded_*` in `001`** (`003` adds them and active partial indexes). | `SELECT, INSERT` to `app_runtime`; `003` adds approved column-level rotation grant on `is_active, superseded_at, superseded_by_id` only (see `003` §4.1/§7.1). **No UPDATE/DELETE/TRUNCATE** on encrypted identifier fields; rotation through approved controlled path only; `SELECT` to `sec_compliance_auditor`. |
| `public.admission_applications` | `id UUID PK`, `school_id`, `applicant_first_name TEXT NOT NULL`, `applicant_last_name TEXT NOT NULL`, `target_academic_year_id UUID NOT NULL`, `target_grade_level_id UUID NOT NULL`, `student_id UUID`, `status TEXT NOT NULL DEFAULT 'DRAFT' CHECK IN ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','ENROLLED','CANCELLED','REJECTED')`, `created_at`, `updated_at`; `UNIQUE (school_id, id)`; FKs `(school_id, student_id) → students(school_id, id)`, `(school_id, target_academic_year_id) → academic_years(school_id, id)`, `(school_id, target_grade_level_id) → grade_levels(school_id, id)`; indexes `(school_id, status)`, `(school_id, target_academic_year_id)`. `student_id` nullable per FK exception; **no `version`/review columns in `001`** (`003` adds). | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `sec_compliance_auditor`. |
| `public.guardian_profiles` | `id UUID PK`, `school_id`, `membership_id UUID` (nullable), `full_name TEXT NOT NULL`, `phone TEXT`, `email TEXT`, `created_at`, `updated_at`; `UNIQUE (school_id, id)`; FK `(school_id, membership_id) → tenant_memberships(school_id, id)`; index `(school_id, membership_id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`. |
| `public.student_guardian_links` | `id UUID PK`, `school_id`, `student_id UUID NOT NULL`, `guardian_id UUID NOT NULL`, `is_legal_guardian BOOLEAN NOT NULL DEFAULT FALSE`, `can_pickup BOOLEAN NOT NULL DEFAULT FALSE`, `receive_alerts BOOLEAN NOT NULL DEFAULT FALSE`, `portal_access BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`; `UNIQUE (school_id, student_id, guardian_id)`, `UNIQUE (school_id, id)`; FKs `(school_id, student_id) → students(school_id, id)`, `(school_id, guardian_id) → guardian_profiles(school_id, id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `sec_compliance_auditor`. |
| `public.guardian_consent_records` | `id UUID PK`, `school_id`, `student_id UUID NOT NULL`, `guardian_id UUID NOT NULL`, `consent_type TEXT NOT NULL`, `granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `revoked_at TIMESTAMPTZ` *(nullable)*, `evidence_jsonb JSONB NOT NULL DEFAULT '{}'`, `created_at`; `UNIQUE (school_id, id)`; FKs `(school_id, student_id) → students(school_id, id)`, `(school_id, guardian_id) → guardian_profiles(school_id, id)`; index `(school_id, student_id, consent_type)`; CHECK `chk_gcr_revoked_after_granted CHECK (revoked_at IS NULL OR revoked_at >= granted_at)`. | **Conditionally approved exact revocation contract (Batch D, Report 27):** `SELECT, INSERT` plus column-level `UPDATE (revoked_at)` only to `app_runtime`; no UPDATE of any other column; no DELETE/TRUNCATE; `SELECT` to `sec_compliance_auditor`. `INSERT` must have `revoked_at IS NULL` (or be rejected). `BEFORE INSERT OR UPDATE` trigger `public.enforce_guardian_consent_revocation()` (owner `app_owner`, `SECURITY INVOKER`, fixed `search_path`) rejects any `INSERT` with non-null `revoked_at`, permits only a single `NULL → non-null` revocation of `revoked_at` on update, and raises `23514` on any repeated revocation, attempt to change/clear `revoked_at`, or change to `granted_at`, `student_id`, `guardian_id`, `consent_type`, `evidence_jsonb`, `school_id`, `id`, or `created_at`. Subject to `B-DB-02`/security confirmation. |

---

## 7. `public` Finance Base Tables (Pre-`003` Shape; Modules 6 & 8 prerequisite)

These base tables are required by `003` alterations and frozen `007`. **`001` must not pre-create DB-CHG-003 objects** (`payment_reversals`, `payment_allocation_reversals`, `file_attachments`, counters, admission idempotency) or frozen `007` objects (`payment_allocation_batches`, `allocation_batch_id`).

| Table | Key columns / constraints / indexes | Grants |
|---|---|---|
| `public.fee_structures` | `id UUID PK`, `school_id`, `academic_year_id UUID NOT NULL`, `grade_level_id UUID NOT NULL`, `name TEXT NOT NULL`, `currency_code CHAR(3) NOT NULL DEFAULT 'ETB'`, `total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor > 0)`, `due_date DATE`, `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK IN ('DRAFT','ACTIVE','ARCHIVED')`, `created_at`, `updated_at`; `UNIQUE (school_id, id)`; FKs `(school_id, academic_year_id) → academic_years`, `(school_id, grade_level_id) → grade_levels`; index `(school_id, academic_year_id, grade_level_id)`. | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `sec_compliance_auditor`. ETB CHECK added by `003`. |
| `public.student_invoices` | `id UUID PK`, `school_id`, `student_enrollment_id UUID NOT NULL`, `invoice_number TEXT NOT NULL`, `currency_code CHAR(3) NOT NULL DEFAULT 'ETB'`, `total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor > 0)`, `status TEXT NOT NULL DEFAULT 'DRAFT' CHECK IN ('DRAFT','UNPAID','PARTIALLY_PAID','PAID','OVERDUE','VOID','CANCELLED')`, `issued_at TIMESTAMPTZ`, `due_date DATE`, `created_at`, `updated_at`; `UNIQUE (school_id, id)`, `UNIQUE (school_id, invoice_number)`; FK `(school_id, student_enrollment_id) → student_enrollments(school_id, id)`; indexes `(school_id, student_enrollment_id)`, `(school_id, status)`, `(school_id, due_date)`. **No `paid_amount_minor` in `001`** (`003` adds default 0 + constraints). | `SELECT, INSERT, UPDATE` to `app_runtime` (no DELETE/TRUNCATE); `SELECT` to `app_event_consumer`, `sec_compliance_auditor`. |
| `public.payment_submissions` | `id UUID PK`, `school_id`, `student_enrollment_id UUID NOT NULL`, `submitted_by_guardian_id UUID`, `provider_code TEXT NOT NULL`, `transaction_ref TEXT NOT NULL`, `amount_minor BIGINT NOT NULL CHECK (amount_minor > 0)`, `currency_code CHAR(3) NOT NULL DEFAULT 'ETB'`, `status TEXT NOT NULL DEFAULT 'PENDING' CHECK IN ('PENDING','VERIFIED','MISMATCH','MANUAL_REVIEW_REQUIRED','REJECTED','DISPUTED','REVERSED')`, `created_at`, `updated_at`; `UNIQUE (school_id, id)`; FKs `(school_id, student_enrollment_id) → student_enrollments`, `(school_id, submitted_by_guardian_id) → guardian_profiles`, optional submitted by guardian or staff/path (open item); index `(school_id, status)`. **No `receipt_attachment_id` / `transaction_ref_raw` / `transaction_ref_normalized` / active reference uniqueness in `001`** (`003` adds the receipt/ref columns; active-reference uniqueness is **explicitly deferred fail-closed under `D-11`** — no `uq_payment_submission_active_ref` on the unapproved deterministic fallback; approved API spec allows re-submission after `REJECTED`). | `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `app_event_consumer`, `sec_compliance_auditor`. |
| `public.verified_payments` | `id UUID PK`, `school_id`, `submission_id UUID` (nullable), `payer_guardian_id UUID` (nullable), `verified_amount_minor BIGINT NOT NULL CHECK (verified_amount_minor > 0)`, `currency_code CHAR(3) NOT NULL DEFAULT 'ETB'`, `verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `verified_by_membership_id UUID`, `created_at`, `updated_at`; `UNIQUE (school_id, id)`, partial unique `uq_verified_payments_submission ON (school_id, submission_id) WHERE submission_id IS NOT NULL`; FKs `(school_id, submission_id) → payment_submissions(school_id, id)`, `(school_id, payer_guardian_id) → guardian_profiles(school_id, id)`, `(school_id, verified_by_membership_id) → tenant_memberships(school_id, id)`; index `(school_id)`; **no `allocated_amount_minor`/`status`/`payment_method`/`receipt_ref`/`received_at` in `001`** (`003` adds). | `SELECT, INSERT` to `app_runtime` (no UPDATE/DELETE/TRUNCATE except approved status transitions via `003`/controlled path); `SELECT` to `app_event_consumer`, `sec_compliance_auditor`. |
| `public.payment_allocations` | `id UUID PK`, `school_id`, `verified_payment_id UUID NOT NULL`, `invoice_id UUID NOT NULL`, `currency_code CHAR(3) NOT NULL DEFAULT 'ETB'`, **`amount_minor BIGINT NOT NULL CHECK (amount_minor > 0)`**, `created_by_membership_id UUID NOT NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; `UNIQUE (school_id, id)`; FKs `(school_id, verified_payment_id) → verified_payments(school_id, id)`, `(school_id, invoice_id) → student_invoices(school_id, id)`, `(school_id, created_by_membership_id) → tenant_memberships(school_id, id)`; indexes `(school_id, verified_payment_id)`, `(school_id, invoice_id)`. **No `batch_id`, no `allocation_batch_id`, no `allocated_amount_minor` in `001`**; frozen `007` adds `allocation_batch_id` and asserts `batch_id` absent. | `SELECT, INSERT` to `app_runtime`; `GRANT UPDATE (id)` only (row-lock-only per `003`; `003` adds policy); `SELECT` to `app_event_consumer`, `sec_compliance_auditor`; no DELETE/TRUNCATE. |
| `public.financial_ledger_entries` | `id UUID PK`, `school_id`, `student_id UUID NOT NULL`, `entry_type TEXT NOT NULL`, `amount_minor BIGINT NOT NULL CHECK (amount_minor > 0)`, `currency_code CHAR(3) NOT NULL DEFAULT 'ETB'`, `source_operation TEXT NOT NULL`, **`source_operation_id UUID NOT NULL`** (**Batch E conditionally approved direction, Report 27; `003` asserts present/NOT NULL and does not drop it**), `created_by_membership_id UUID NOT NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; `UNIQUE (school_id, id)`; FKs `(school_id, student_id) → students(school_id, id)`, `(school_id, created_by_membership_id) → tenant_memberships(school_id, id)`; indexes `(school_id, student_id, created_at)`, `(school_id, entry_type)`, `(school_id, source_operation, source_operation_id)`. **No `ledger_sequence`/`direction`/`reference_id` in `001`** (`003` adds `ledger_sequence`, `direction`, and nullable `reference_id`; append-only triggers attached by `003`). | `SELECT, INSERT` to `app_runtime`; `SELECT` to `app_event_consumer`, `sec_compliance_auditor`; no UPDATE/DELETE/TRUNCATE. |
| `public.financial_operation_idempotency` | `school_id UUID NOT NULL`, `principal_membership_id UUID NOT NULL`, `operation_type TEXT NOT NULL`, `idempotency_key UUID NOT NULL`, `request_hash BYTEA NOT NULL`, `response_status SMALLINT`, `response_json JSONB`, `legal_hold BOOLEAN NOT NULL DEFAULT FALSE` (**required by frozen `007`/`008` legal-hold guards**), `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; PK `(school_id, principal_membership_id, operation_type, idempotency_key)`; FKs `(school_id) → school_tenants(id)`, `(school_id, principal_membership_id) → tenant_memberships(school_id, id)`; index `(school_id, legal_hold) WHERE legal_hold = TRUE`; no `currency_code` (matches `DB-CHG-003` register). | `SELECT, INSERT, UPDATE` to `app_runtime`; no `SELECT` grant to `app_maintenance` (frozen `008` functions run as `app_owner` `SECURITY DEFINER`, so no runtime table grant is required for those functions); `SELECT` to `sec_compliance_auditor`; no DELETE/TRUNCATE. **Conditionally approved Batch A FORCE-RLS direction (Report 27, subject to `B-SEC-01`/`B-DB-02` and frozen-SQL compatibility verification):** `pol_foi_owner_controlled FOR ALL TO app_owner USING (true) WITH CHECK (true)` (restricted to the `NOLOGIN` `app_owner` role; required because frozen Stage B `007` L812/L936 and `008` L146/L277 legal-hold checks execute as `app_owner` without `app.current_tenant_id`), and `pol_foi_auditor_select FOR SELECT TO sec_compliance_auditor USING (school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)`. The `USING (true)` exception is limited to this table and `outbox_events`; editing frozen `007`/`008` is not authorized. |

---

## 8. `public` Outbox Table (Required by Stage B `008` and Business Rules)

### 8.1 `public.outbox_events`

Owner `app_owner`; tenant-scoped (`school_id` FK → `school_tenants(id) ON DELETE RESTRICT`); `UNIQUE (school_id, id)`; `ENABLE/FORCE ROW LEVEL SECURITY`. Columns proposed to satisfy physical design §9 and frozen `008` insert `(school_id, aggregate_type, aggregate_id, event_type, payload_json)`:

| Column | Type / Default / Null | Notes |
|---|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT uuidv7()` | event ID |
| `school_id` | `UUID NOT NULL` | tenant |
| `aggregate_type` | `TEXT NOT NULL` | e.g. `TENANT_CLOSURE_PEPPER` |
| `aggregate_id` | `UUID NOT NULL` | aggregate identifier |
| `event_type` | `TEXT NOT NULL` | versioned event name |
| `payload_json` | `JSONB NOT NULL DEFAULT '{}'::jsonb` | validated by publisher; frozen `008` inserts `payload_json` |
| `status` | `TEXT NOT NULL DEFAULT 'PENDING' CHECK IN ('PENDING','PROCESSING','PUBLISHED','FAILED','DEAD_LETTERED')` | outbox lifecycle |
| `claim_token` | `UUID` | atomic claim token |
| `claimed_by` | `TEXT` | worker/instance identity |
| `claimed_at` | `TIMESTAMPTZ` | lease start |
| `lease_expires_at` | `TIMESTAMPTZ` | 5-minute lease per design §9 |
| `attempt_count` | `INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0)` | retries |
| `available_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | scheduling |
| `published_at` | `TIMESTAMPTZ` | publication time |
| `last_error` | `TEXT` | worker error summary |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | |

Constraints/indexes:

- `UNIQUE (school_id, id)`.
- `CHECK ((status = 'PROCESSING') = (claim_token IS NOT NULL AND claimed_at IS NOT NULL AND lease_expires_at IS NOT NULL))` (proposed; ensures claim fields only in processing).
- Indexes: `idx_outbox_pending ON public.outbox_events (available_at, id) WHERE status IN ('PENDING','FAILED')`; `idx_outbox_processing_lease ON public.outbox_events (lease_expires_at) WHERE status = 'PROCESSING'`; `idx_outbox_school_created ON public.outbox_events (school_id, created_at DESC)`.

RLS and grants (proposed, sensitive to cross-tenant relay):
- Policies:
  - `pol_outbox_runtime_select` FOR SELECT TO `app_runtime`, `app_event_consumer` USING tenant predicate (`school_id = <tenant_uuid> AND school_id IS NOT NULL`).
  - `pol_outbox_runtime_insert` FOR INSERT TO `app_runtime` WITH CHECK tenant predicate AND `status = 'PENDING'` AND `claim_token IS NULL`.
  - **Documented cross-tenant relay exception:** `pol_outbox_relay_claim` FOR SELECT TO `app_outbox_relay` USING (`status IN ('PENDING','FAILED','PROCESSING')`); `pol_outbox_relay_update` FOR UPDATE TO `app_outbox_relay` USING (`status IN ('PENDING','FAILED','PROCESSING')`) WITH CHECK (`status IN ('PROCESSING','PUBLISHED','FAILED','DEAD_LETTERED')`). These two policies deliberately omit the tenant predicate because the approved design (§9) has one relay worker draining all tenants; the relay role therefore runs outside tenant RLS context and must never be granted to runtime roles. RLS remains enabled/forced, so the relay can only touch rows matching its policies and its `SELECT, UPDATE` grants; it cannot DELETE/TRUNCATE.
  - `pol_outbox_owner_controlled` FOR ALL TO `app_owner` USING (true) WITH CHECK (true) is conditionally approved in direction by Batch A (Report 27) for controlled owner operations/migration tooling; the `USING (true)` exception is limited to this table and `financial_operation_idempotency`, subject to `B-SEC-01`/`B-SEC-03`/`B-DB-02` and frozen-`008` compatibility verification.
  - `pol_outbox_consumer_none` — no direct consumer update/delete/insert policy beyond runtime select; `app_event_consumer` has `SELECT` only.
- Grants: `SELECT, INSERT` on `outbox_events` to `app_runtime`; `SELECT` to `app_event_consumer`; `SELECT, UPDATE` to `app_outbox_relay`; `SELECT` to `sec_compliance_auditor`; no DELETE/TRUNCATE to any runtime/relay role. Claiming uses `FOR UPDATE SKIP LOCKED` with batch size 100, claim token, 5-minute lease, commit-before-publish, and conditional `PUBLISHED` transition (design §9); implementing worker contract is outside Phase 2. **Conditionally approved Batch A direction:** the documented cross-tenant relay policy scope (designated `NOLOGIN NOINHERIT` `app_outbox_relay` only, never granted to runtime roles), `claimed_by` capture/lease semantics, and owner `USING (true)` exception are approved in direction subject to `B-SEC-01`/`B-SEC-03`/`B-DB-02` owner confirmations and exact catalog/role-attribute assertions before materialization.

### 8.2 Shared Background Jobs Table (Proposed — Required by Approved API Specs)

The approved `api-and-integration-specifications.md` (tenant provisioning) and `admissions-and-finance-api-spec.md` (payment verification) require a `public.background_jobs` table (`QUEUED` rows with lease/fencing fields), but no approved database baseline defines it. **Conditionally approved Batch A direction (Report 27):** `001` owns `background_jobs` as shared foundation (preserve this ownership; `003` verifies only); platform-row (`school_id IS NULL`) and maintenance-worker policy details remain subject to `B-SEC-03`/`B-DB-02` and Gate 2 before any worker grants.

| Column | Type / Default / Null | Notes |
|---|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT uuidv7()` | job ID |
| `school_id` | `UUID` *(nullable for platform-level provisioning jobs; FK to `school_tenants(id) ON DELETE RESTRICT` when non-null)* | NULL platform rows are denied to runtime roles by fail-closed policy |
| `job_type` | `TEXT NOT NULL` | e.g. `TENANT_PROVISION`, `PAYMENT_VERIFICATION` |
| `payload_json` | `JSONB NOT NULL DEFAULT '{}'::jsonb` | reference data only (no secrets) |
| `status` | `TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','CLAIMED','COMPLETED','FAILED','DEAD_LETTERED'))` | job state |
| `idempotency_key` | `TEXT` *(nullable)* | optional dedupe key |
| `attempt_count` | `INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0)` | retries |
| `max_attempts` | `INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts >= 1)` | NFR-002 retry contract |
| `claim_token` | `UUID` *(nullable)* | fencing lease token |
| `claimed_by` | `TEXT` *(nullable)* | worker identity |
| `lease_expires_at` | `TIMESTAMPTZ` *(nullable)* | lease expiry |
| `available_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | scheduling |
| `last_error` | `TEXT` *(nullable)* | failure summary |
| `created_at` / `updated_at` / `completed_at` | `TIMESTAMPTZ` (`created_at`/`updated_at` NOT NULL DEFAULT NOW(); `completed_at` nullable) | timestamps |

Constraints/indexes: `UNIQUE (school_id, job_type, idempotency_key) WHERE idempotency_key IS NOT NULL`; proposed `NULLS NOT DISTINCT` variant if platform rows (`school_id IS NULL`) must dedupe by key; `idx_bgjobs_queued ON public.background_jobs (available_at, id) WHERE status = 'QUEUED'`; `idx_bgjobs_lease ON public.background_jobs (lease_expires_at) WHERE status = 'CLAIMED'`.

RLS and grants (conditionally approved Batch A direction; platform-worker details remain pending `B-SEC-03`/`B-DB-02`):
- `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.
- Tenant rows: `pol_bgjobs_runtime_tenant FOR ALL TO app_runtime USING (school_id IS NOT NULL AND school_id = <tenant_uuid>) WITH CHECK (school_id IS NOT NULL AND school_id = <tenant_uuid>)`; grant `SELECT, INSERT, UPDATE` to `app_runtime` (no DELETE/TRUNCATE). `school_id IS NULL` platform rows remain denied to `app_runtime` under this fail-closed predicate.
- Worker/owner: `pol_bgjobs_owner_global FOR ALL TO app_owner USING (school_id IS NULL OR school_id = <tenant_uuid>) WITH CHECK (school_id IS NULL OR school_id = <tenant_uuid>)` is preserved for controlled platform provisioning writes; a cross-tenant maintenance worker policy/grants (`app_maintenance` or a dedicated worker path) is **not granted here** and must be explicitly specified/approved before materialization. No direct DML grants to `app_maintenance`, `app_event_consumer`, `app_platform_runtime`, `app_outbox_relay`, or `app_controlled_writer` until that approval. This is the same pending platform-worker policy recorded in §12.2 and `003` §9.

---

## 9. Triggers, Functions, RLS and Grant Summary

### 9.1 Functions Created by `001`

1. `public.prevent_append_only_mutation() RETURNS TRIGGER` — `LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp`; raises `42501` on any call; owner `app_owner`. (Frozen `007` later `CREATE OR REPLACE`s the same signature with identical contract; no semantic drift.)
2. `public.enforce_guardian_consent_revocation() RETURNS TRIGGER` — `LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp`, owner `app_owner`; bound `BEFORE INSERT OR UPDATE ON public.guardian_consent_records FOR EACH ROW`; rejects `INSERT` with non-null `revoked_at`; on `UPDATE` permits only a single `NULL → non-null` `revoked_at` change and rejects clearing, repeated change, or mutation of any other column (`23514`). The CHECK constraint `chk_gcr_revoked_after_granted` enforces `revoked_at >= granted_at`.
3. No other domain trigger functions are created by `001`; `003` adds financial immutability/payability/terminal triggers and `004`–`006` add their own.

### 9.2 Append-Only Bindings and Other Trigger Bindings in `001`

- `internal_migrations.migration_audit_logs`: `trg_mal_no_update_delete` (BEFORE UPDATE OR DELETE FOR EACH ROW), `trg_mal_no_truncate` (BEFORE TRUNCATE FOR EACH STATEMENT) → `prevent_append_only_mutation()`.
- `public.security_audit_logs`, `public.backup_verification_logs`: same pattern (BEFORE UPDATE OR DELETE row; BEFORE TRUNCATE statement).
- `public.guardian_consent_records`: `trg_gcr_enforce_revocation BEFORE INSERT OR UPDATE FOR EACH ROW` → `enforce_guardian_consent_revocation()`.
- `public.financial_ledger_entries`: append-only triggers are explicitly attached by `003` (not duplicated here; `001` grants only SELECT/INSERT so no mutation path exists before `003`).

### 9.3 RLS Summary

- All tenant-scoped tables in §§5–8 have `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` with explicit policies using the fail-closed predicate `<pred>` (`<pred>` = `school_id = <tenant_uuid>`, where `<tenant_uuid>` = `NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`; missing/blank setting yields no rows / rejected writes). Policies are created only for the roles granted access in each table row; no blanket runtime policy is implied where no grant exists.
- **Owner policy standard (Batch A conditionally approved direction, Report 27; subject to `B-SEC-01`/`B-DB-02`):** every tenant-scoped table in §§5–8 receives `CREATE POLICY pol_<table>_owner_controlled ON public.<table> FOR ALL TO app_owner USING (<pred>) WITH CHECK (<pred>)` unless an explicit exception below applies. This includes the `001` prerequisite tables read by `004` `SECURITY DEFINER` `app_writes.*` functions (`tenant_memberships`, `school_settings`, `academic_years`, `sections`, `student_enrollments`, `staff_profiles`, plus `tenant_roles`, `students`, `grade_levels`, `semesters`, `subjects`, `departments` and other tenant-scoped tables where granted). `app_owner` is `NOLOGIN NOINHERIT`; this is not a runtime grant; no role receives `BYPASSRLS`.
- **Explicit frozen-SQL / global owner exceptions (conditionally approved Batch A direction; subject to `B-SEC-01`/`B-SEC-03`/`B-DB-02` and exact catalog verification):**
  - `public.financial_operation_idempotency`: `pol_foi_owner_controlled FOR ALL TO app_owner USING (true) WITH CHECK (true)` only, because frozen `007`/`008` legal-hold checks run as `app_owner` without tenant context; the tenant-predicated standard would silently return zero rows and defeat legal-hold protection (`NEW-01`). Column/table grants remain `app_runtime` `SELECT, INSERT, UPDATE`, `sec_compliance_auditor` `SELECT`; no runtime `DELETE`/`TRUNCATE`.
  - `public.outbox_events`: retain `pol_outbox_owner_controlled FOR ALL TO app_owner USING (true) WITH CHECK (true)` (required by frozen `008` L359 insert); relay policy remains the documented cross-tenant exception in §8.1 (`pol_outbox_relay_claim`, `pol_outbox_relay_update` scoped to `app_outbox_relay` only). **The two owner policies above are the only `USING (true)`/`WITH CHECK (true)` owner policies in `001`** (plus the separately proposed Batch B `sec_trust_anchor_owner` `FOR SELECT` policies below).
  - `public.background_jobs`: retain `pol_bgjobs_owner_global FOR ALL TO app_owner USING (school_id IS NULL OR school_id = <tenant_uuid>) WITH CHECK (school_id IS NULL OR school_id = <tenant_uuid>)`; platform rows (`school_id IS NULL`) stay denied to runtime roles and no maintenance-worker policy/grants are approved yet (`D-03`/`D-13`, pending `B-SEC-03`/`B-DB-02`).
  - `public.security_audit_logs` / `public.backup_verification_logs`: retain the named owner-global policies documented in §5.1–§5.2 with `USING (school_id IS NULL OR school_id = <tenant_uuid>) WITH CHECK (school_id IS NULL OR school_id = <tenant_uuid>)` while runtime/auditor tenant policies exclude `school_id IS NULL`; global auditor/platform reads require separate approval.
- **Batch B resolver read path (conditionally approved `D-02=R1` direction, Report 27; **separate protected versioned bootstrap/`001` change required**, subject to `B-SEC-02` and Gate 2):**
  - Column-scoped grants only: `GRANT SELECT (id, user_id, school_id, status) ON public.tenant_memberships TO sec_trust_anchor_owner;` and `GRANT SELECT (id, status) ON public.school_tenants TO sec_trust_anchor_owner;`.
  - Explicit `FOR SELECT` policies scoped only to `sec_trust_anchor_owner`: `CREATE POLICY pol_tenant_memberships_trust_anchor_select ON public.tenant_memberships FOR SELECT TO sec_trust_anchor_owner USING (true);` and `CREATE POLICY pol_school_tenants_trust_anchor_select ON public.school_tenants FOR SELECT TO sec_trust_anchor_owner USING (true);`.
  - `sec_trust_anchor_owner` remains `NOLOGIN NOINHERIT`; no broader table `SELECT` or DML privilege, no other policy, and no `BYPASSRLS`. These are the only other `USING (true)` policies permitted and are not part of the `app_owner` standard; the protected change proposal must record exact grants/policies and rollback/catalog assertions separately before materialization.
- **Auditor policy standard (Batch A conditionally approved direction; subject to `B-COMP-01`/`B-SEC-01`):** for each tenant-scoped `001` table whose grant matrix lists `SELECT` for `sec_compliance_auditor`, define `pol_<table>_auditor_select FOR SELECT TO sec_compliance_auditor USING (<pred>)` (including `support_access_grants`, `tenant_memberships`, `tenant_roles`, `tenant_role_permissions`, `user_role_assignments`, `divisions`, `academic_years`, `sections`, `students`, `student_enrollments`, `student_external_ids`, `admission_applications`, `student_guardian_links`, `guardian_consent_records`, `fee_structures`, `student_invoices`, `payment_submissions`, `verified_payments`, `payment_allocations`, `financial_ledger_entries`, `financial_operation_idempotency`, `outbox_events`; `security_audit_logs` uses its named fail-closed policy in §5.2). Auditor reads require `app.current_tenant_id`; missing/blank context returns zero rows. On `backup_verification_logs` the auditor has `SELECT`-only (no `INSERT`). Global identity tables (`users`, `permissions`, `refresh_tokens`, etc.) have no tenant RLS, so ACL grants apply as specified; `internal_migrations` remains ACL-only (no RLS) with `sec_compliance_auditor` `SELECT` on `migration_audit_logs`. Global/cross-tenant auditor reads are not granted here and require a separate approved policy.
- `public.school_tenants` is the tenant root: policy uses `id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid` for tenant reads; owner/auditor tenant policies follow that predicate, plus the narrowly scoped Batch B `sec_trust_anchor_owner` `FOR SELECT` policy above. Runtime/platform `INSERT` of a brand-new tenant cannot succeed under this predicate without an approved provisioning context/policy (`D-03`, pending exact policy); platform reads/writes require explicit tenant context or a separate approved policy.
- `public.security_audit_logs` and `public.backup_verification_logs` use fail-closed policies that exclude `school_id IS NULL` global rows from runtime/auditor roles; global platform/auditor policy is separately required (not silently granted). `app_platform_runtime` retains `SELECT, INSERT` on backup logs; `sec_compliance_auditor` is `SELECT`-only on backup logs (Batch A approval direction).
- Documented exceptions: `public.outbox_events` has the explicit cross-tenant relay policies for `app_outbox_relay` (§8.1); `public.background_jobs` denies `school_id IS NULL` platform rows to runtime roles and leaves platform/maintenance worker policy pending exact approval (§8.2).
- `internal_migrations` objects are ACL-only (no RLS; §4.1/§4.2). Global identity/session tables (`users`, `permissions`, `platform_roles`, `platform_role_assignments`, `refresh_tokens`, `refresh_operations`, `refresh_token_families` in `002`) are not tenant-scoped; access is by role grants and application authorization per the global-entity exception.
- Under `FORCE ROW LEVEL SECURITY`, `app_owner` is also subject to RLS on tenant tables. Owner/`SECURITY DEFINER` work requires the approved tenant-predicated owner policy standard above or an explicitly listed exception; a blanket bypass is not proposed or granted.

### 9.4 Fail-Closed Catalog Assertions Required at Materialization

Before any DDL commit/audit row (or as the final pre-commit assertion block), materialized `001` must verify and abort (`42501`/`23514`) on any mismatch:

1. **Role attributes:** all bootstrap group roles (`sec_trust_anchor_owner`, `app_owner`, `app_runtime`, `app_event_consumer`, `app_platform_runtime`, `app_outbox_relay`, `app_maintenance`, `app_controlled_writer`, `sec_compliance_auditor`) are `NOLOGIN` and `NOINHERIT`; none has `SUPERUSER`, `CREATEDB`, `CREATEROLE`, or `BYPASSRLS`; no `app_migrator` or `auth_lookup_owner` role exists/granted.
2. **Grants:** exact grant matrix matches §4–§8; zero `TRUNCATE` privilege to any non-owner role; no runtime `DELETE` where prohibited; `sec_compliance_auditor` has `SELECT`-only on `backup_verification_logs` and `migration_audit_logs`; `sec_trust_anchor_owner` has only the two Batch B column-scoped `SELECT` grants (no table-wide `SELECT`, no DML); `internal_migrations` runtime/worker roles have zero table privileges.
3. **Policies:** exact policy set from §9.3 exists in `pg_policies`; `USING (true)`/`WITH CHECK (true)` appears only on `pol_foi_owner_controlled` and `pol_outbox_owner_controlled` for `app_owner`, plus the two Batch B `sec_trust_anchor_owner` `FOR SELECT` policies when that separate protected change is approved; no unapproved permissive policy, `BYPASSRLS`, or owner bypass exists; every tenant table has `ENABLE`+`FORCE ROW LEVEL SECURITY` and the required owner/auditor policy from the exact list.
4. **Frozen `007`/`008` compatibility:** all six frozen-`007` prerequisite relations/columns exist (`school_tenants`, `verified_payments`, `tenant_memberships`, `payment_allocations` with `amount_minor` and no `batch_id`/`allocation_batch_id`, `financial_operation_idempotency` including `legal_hold`, `outbox_events` with frozen-`008` insert columns); the five `FRESH_DB_CHG_003` forbidden objects are absent; `007`/`008` SQL objects are not modified; `financial_operation_idempotency`/`outbox_events` owner `USING (true)` policies present for frozen legal-hold/outbox paths.
5. **Downstream `003`/`004` compatibility:** required base tables/columns/unique keys for `003` additive columns and `004` prerequisite reads exist; required owner policies on `004` prerequisite tables (`tenant_memberships`, `school_settings`, `academic_years`, `sections`, `student_enrollments`, `staff_profiles`, and other listed tenant tables) exist with tenant predicate; `app_owner` policy standard matches §9.3; no `003`/`004`/`006` objects are pre-created by `001`.

---

## 10. Audit Row and Fingerprint Contract

`001` inserts one row atomically inside its transaction:

- `migration_id = 'ACT-3.2'`
- `migration_version = '1.4.0'`
- `migration_run_id = uuidv7()`
- `starting_schema_variant = 'EMPTY_BOOTSTRAPPED'`
- `synthetic_batch_headers_created = 0`
- `legacy_allocation_rows_assigned = 0`
- `metadata_jsonb` must include:

```json
{
  "pre_fingerprint": null,
  "post_fingerprint": "FP_ACT_3_2_BASE",
  "implementation_of_record": "Option B IoR Replacement Baseline",
  "provenance": {
    "slot": 1,
    "file": "001_activity_3_2_base.sql",
    "identity": "ACT-3.2/1.4.0",
    "historical_frozen_bytes_claimed": false
  },
  "cr_refs": ["MD-01", "MD-02", "MD-07"]
}
```

The runner's `liveFingerprint()` reads latest audit row `metadata_jsonb.post_fingerprint`; it must equal `FP_ACT_3_2_BASE` after `001`. `pre_fingerprint` is `null` for `001` only.

---

## 11. FRESH_DB_CHG_003 Guard and Explicit Non-Goals

To preserve the exact catalog state expected by frozen `007` (`R2` detection `FRESH_DB_CHG_003`), **`001` must NOT create, alter, or pre-seed**:

1. `public.payment_allocation_batches`
2. `auth.tenant_closure_peppers`
3. `auth.tenant_closure_disposition_events`
4. `auth.financial_idempotency_legal_holds`
5. `auth.kms_evidence_signing_keys`

Also prohibited in `001`:

- No `payment_allocations.batch_id` and no `payment_allocations.allocation_batch_id` (frozen `007` adds `allocation_batch_id` and rejects pre-existing `batch_id`).
- No `auth` schema objects/functions (Stage A `007` owns `auth` security objects; `002` adds resolver as separately specified).
- No `internal_maintenance.kms_pending_operations` (Stage B `009` owns it).
- No DB-CHG-003 objects (`payment_reversals`, `payment_allocation_reversals`, `file_attachments`, `student_ledger_counters`, `school_student_code_counters`, `admission_operation_idempotency`); `internal_migrations.migration_batch_progress` is owned/created by `001` per `MD-07`, and `003` only consumes/verifies it (does not recreate it).
- No `refresh_token_families` or `resolve_tenant_membership` (`002` owns).
- No `outbox_events` rows/seed data; no business seed data.
- No grants to undefined `app_migrator` (`MD-04`) or nonexistent `auth_lookup_owner` (`MD-03`).

---

## 12. Traceability, Risks, and Open Gate 2 Items

### 12.1 Requirements / Entities Covered

- `FR-ERP-001` (tenant root/isolation), `FR-ERP-002` (global users/memberships/roles), `FR-ERP-003` (academic hierarchy base), `FR-ERP-006` (students/admissions/guardians base), `FR-ERP-008` (finance base), `FR-WF-*` (outbox base), `NFR-002`/`NFR-005`/`NFR-006` (outbox/idempotency, least privilege/audit, tenant isolation).
- Stage B frozen dependencies: all six `007` prerequisite relations present (`school_tenants`, `verified_payments`, `tenant_memberships`, `payment_allocations`, `financial_operation_idempotency`, `outbox_events`); `008` expects `outbox_events`; `009` FK to `auth.tenant_closure_peppers` is created by `007`.

### 12.2 Conditionally Approved Directions, Pending Owner Confirmations, and Open Items

**Authority boundary:** Checkpoint 1 / Report 27 conditionally approved the design directions below; these are **not** Gate 2 approval, Runbook v1.11 approval, `AUTH-01`, `AUTH-02`, or Stage 3 acceptance. Every owner confirmation listed below remains **PENDING / NOT OBTAINED**, and this document remains `PROPOSED — PENDING APPROVAL`.

1. **`payment_allocations.amount_minor` (settled by frozen `007`):** canonical column is `amount_minor`; `003` adopts it explicitly and frozen `DB-CHG-003`/API wording correction is separately authorized Batch I documentation reconciliation (`D-09` evidence-settled, not reopened).
2. **Base schema direction (Batch D, conditionally approved):** `001` base tables/columns/enums/check contracts are approved in direction subject to technical verification and exact proposed-document review; `B-DB-02` and relevant security/domain confirmations remain pending. Exact names (`status` sets, `support_access_grants`, `backup_verification_logs`) are preserved as specified.
3. **Global/platform-row RLS policies (Batch A/D, conditionally approved where stated):** runtime/worker roles remain fail-closed denied global/platform rows (`school_id IS NULL`); `background_jobs` ownership split preserved with platform/maintenance-worker policy/grants still pending exact approval (`D-03`/`D-13`). `school_tenants` runtime/platform provisioning/read path (including new-tenant insert context), `support_access_grants` `app_platform_runtime` tenant-context vs separate platform policy, `security_audit_logs`/`backup_verification_logs` global-row platform/auditor reads, and `background_jobs` platform-worker path remain **pending exact Gate 2/owner-approved policy contracts** (`B-SEC-01`, `B-SEC-03`, `B-COMP-01`, `B-DB-02`); no global access is silently granted.
4. **`outbox_events` cross-tenant relay (Batch A, conditionally approved direction):** explicit relay policies scoped to `NOLOGIN NOINHERIT app_outbox_relay` only, `claimed_by` capture/lease semantics, and owner `USING (true)` exception retained per §8.1/§9.3; subject to `B-SEC-01`/`B-SEC-03`/`B-DB-02` and frozen-`008` compatibility verification.
5. **ACL-only `internal_migrations` and auditor access (Batch A, conditionally approved direction):** `migration_audit_logs`/`migration_batch_progress` remain ACL-only (no RLS) with `sec_compliance_auditor` `SELECT` on `migration_audit_logs`; `backup_verification_logs` auditor is `SELECT`-only; auditor tenant-context fail-closed policies apply on tenant tables; global/cross-tenant auditor reads remain unapproved. Subject to `B-COMP-01`/`B-SEC-01`.
6. **`guardian_consent_records` revocation (Batch D, conditionally approved direction):** column-level `UPDATE (revoked_at)` only; single `NULL → non-null` revocation, repeated change/clearing rejected, other columns immutable, `INSERT` revoked_at null-only, trigger/CHECK as specified in §6.2/§9.1; subject to `B-DB-02`/security-domain confirmation.
7. **Write posture (Batch D, conditionally approved direction):** `school_settings` direct `SELECT, INSERT, UPDATE` under RLS; `platform_role_assignments` has no direct runtime/platform DML pending a separately approved controlled/owner mutation path; base hierarchy direct `SELECT, INSERT, UPDATE` under RLS retained for `divisions` and siblings (`academic_years`, `grade_levels`, `sections`, `subjects`, `departments`, `staff_profiles`) unless a later approved `004` controlled path is required; no DELETE/TRUNCATE. Import/export paths remain pending exact approval; subject to `B-DB-02` and security/domain confirmations.
8. **Batch B resolver proposal (`D-01=A`, `D-02=R1`, conditionally approved direction):** exact membership/column grants and policies are recorded in §9.3 and `002` §5.3–§5.4. A **separate protected versioned bootstrap/`001` change** must be proposed/approved/implemented with rollback and fail-closed catalog assertions before materialization; `B-SEC-02` remains pending and no SQL/role grant is applied here.
9. **Residual owner confirmations:** `B-SEC-01`, `B-SEC-03`, `B-COMP-01`, `B-SEC-02`, `B-DB-02`, and relevant domain/security confirmations remain pending; materialized `001` must fail closed via the §9.4 catalog assertions until they are recorded and Gate 2 approves the proposed text.
10. **Prohibitions:** no SQL file, no manifest digest, no `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` removal, and no migration/runtime execution are authorized or performed in S5; no protected/frozen artifact was modified.
