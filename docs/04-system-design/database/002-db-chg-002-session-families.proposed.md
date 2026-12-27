# 002 — DB-CHG-002 Session Families & Tenant Membership Resolver (Option B IoR Replacement Baseline)

> **STATUS: `PROPOSED — PENDING APPROVAL` (Phase 2 documentation/specification only; no `.sql` file, manifest digest change, migration execution, or runtime claim is authorized).**

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Baseline Slot:** Stage B manifest seq `2` — `db/migrations/stage-b-app/002_db_chg_002.sql`  
**Manifest Identity:** `DB-CHG-002` / `1.0.0`  
**Predecessor:** `ACT-3.2` / `1.4.0` (`FP_ACT_3_2_BASE`)  
**Fingerprints:** `FP_ACT_3_2_BASE` → `FP_DB_CHG_002`  
**Domain / Wave:** IAM/session foundation (Wave 0/1 shared)  
**Date:** 2026-12-26

---

## 1. Provenance and Lineage (Option B IoR Replacement Baseline)

- Option B **Implementation-of-Record (IoR) Replacement Baseline** specification under approved `MD-01`/`MD-02`.
- Reuses manifest slot `2`, file name `002_db_chg_002.sql`, identity `DB-CHG-002` / `1.0.0`, predecessor `ACT-3.2` / `1.4.0`, and fingerprints `FP_ACT_3_2_BASE` → `FP_DB_CHG_002`.
- Historical frozen bytes are unavailable (`manifest.json` entry 2 `sha256: null`, `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`). This document is **not** historical recovery and must never be represented as such.
- Approved resolution `MD-03` (C2): retire unbootstrapped `auth_lookup_owner`; align `auth.resolve_tenant_membership` ownership to `sec_trust_anchor_owner`.

### 1.1 Authoritative Sources

- `docs/04-system-design/database/physical-database-design-and-migration.md` v1.4.1 §12 (session-family design), §12.3 (membership resolution), §13/§13.1 (canonical `DB-CHG-002` DDL & migration sequence).
- `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` (frozen; independent of this baseline).
- `db/bootstrap/001_extensions_and_schemas.sql`, `db/bootstrap/002_roles_and_privileges.sql` (schemas/roles/schema owners; `auth` owned by `sec_trust_anchor_owner`; `app_owner` has `USAGE, CREATE` on `auth`; no `auth_lookup_owner`).
- `docs/05-implementation/database-bootstrap-and-migration-runbook.md` v1.10 §5.1–§5.3.
- `db/migrations/stage-b-app/manifest.json`, `db/runner/migrate-stage-b.mjs`.
- Phase 1 deliverables under `.agent/tasks/evidence/w0-kms-stage3-remediation/`.

---

## 2. Execution Contract (Specification — NOT EXECUTED)

When later materialized and authorized:

1. `BEGIN; SET LOCAL ROLE app_owner; SET LOCAL lock_timeout = '10s'; SET LOCAL statement_timeout = '5min';`
2. `SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));`
3. Assert `session_user = 'svc_migrator_login'`, `current_user = 'app_owner'`.
4. Post-lock revalidation:
   - `internal_migrations.migration_audit_logs` exists, owned by `app_owner`; latest committed audit row is exactly `ACT-3.2` / `1.4.0` with `metadata_jsonb->>'post_fingerprint' = 'FP_ACT_3_2_BASE'`.
   - `DB-CHG-002` / `1.0.0` is not already committed (duplicate guard).
   - Prerequisite base tables exist: `public.users`, `public.refresh_tokens`, `public.tenant_memberships`, `public.school_tenants`, `public.tenant_roles` (owned by `app_owner`), and `public.refresh_token_families` does not already exist.
   - `auth` schema exists and is owned by `sec_trust_anchor_owner`; bootstrap roles `app_runtime`, `sec_trust_anchor_owner`, `app_owner` exist with expected attributes.
   - `refresh_tokens.family_id` is absent (fresh chain) or present from an explicit pre-`002` legacy state handled by the backfill path below.
5. Apply DDL and backfill in dependency order, including the fail-closed preflight guard that no existing `family_id` spans multiple `user_id` values (zero rows on fresh install; must halt on conflict otherwise).
6. Insert exactly one atomic audit row (§5) and `COMMIT;`.

Failures roll back all changes and the audit row atomically.

---

## 3. `public.refresh_token_families`

Owner `app_owner`; global session-family table (no `school_id`, global user FK per design §12).

### 3.1 Columns / Constraints

| Column | Type / Default / Null | Notes |
|---|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT uuidv7()` | family ID |
| `user_id` | `UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE` | global user owner |
| `status` | `TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVOKED'))` | family state |
| `revoked_at` | `TIMESTAMPTZ` | required non-null iff `REVOKED` |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | UTC |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | UTC |

Additional constraints/indexes (canonical, design §12):

- `CONSTRAINT chk_rtf_revoked_consistency CHECK ((status = 'ACTIVE' AND revoked_at IS NULL) OR (status = 'REVOKED' AND revoked_at IS NOT NULL))`.
- `CREATE INDEX idx_rtf_user_active ON public.refresh_token_families (user_id) WHERE status = 'ACTIVE';`
- Primary key index on `(id)`; supporting index `idx_rtf_user_created ON public.refresh_token_families (user_id, created_at DESC)` (proposed for session listing/revocation audit).

Privileges/RLS (global table; access controlled by grants/application):

- `ALTER TABLE public.refresh_token_families OWNER TO app_owner;`
- `REVOKE ALL ON TABLE public.refresh_token_families FROM PUBLIC, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer;`
- `GRANT SELECT, INSERT, UPDATE ON TABLE public.refresh_token_families TO app_runtime;` (`UPDATE` for revoke status/revoked_at/updated_at; no DELETE/TRUNCATE).
- `GRANT SELECT ON TABLE public.refresh_token_families TO sec_compliance_auditor;`
- No RLS on global session family table (matches global entity exception); runtime access is bounded by application auth checks and grants. (Open Gate 2 confirmation: whether to enable RLS for defense-in-depth on `user_id`; no tenant context applies.)

---

## 4. `public.refresh_tokens` Alterations, Backfill and FK

Base `public.refresh_tokens` is created by `001` without `family_id`. `002` applies the canonical online-expansion sequence in a single atomic Stage B transaction (fresh-install path has zero legacy rows, but DDL must remain correct for any authorized pre-existing state):

1. **Add nullable column:** `ALTER TABLE public.refresh_tokens ADD COLUMN IF NOT EXISTS family_id UUID;`
2. **Create/backfill families:** For existing `refresh_tokens` rows lacking `family_id`, group by `user_id` (each user’s legacy tokens form one family per design §13) and create family rows with:
   - `status = 'ACTIVE'` when `BOOL_AND(revoked_at IS NULL) AND BOOL_OR(replaced_by_id IS NULL AND expires_at > NOW())`, else `'REVOKED'` with `revoked_at = COALESCE(MIN(revoked_at), NOW())`;
   - `created_at = MIN(created_at)`, `updated_at = NOW()`;
   - deterministic mapping from legacy token to family; assign `family_id`.
   - **Fail-closed preflight:** abort (`23514`) if any existing `family_id` value maps to tokens with more than one distinct `user_id`, or if any token remains with `NULL family_id` after backfill.
3. **Orphan check:** verify zero `refresh_tokens.family_id` values lack a matching `refresh_token_families.id` and zero `family ↔ user` mismatches; abort otherwise.
4. **Add FK (NOT VALID → VALIDATE):**
   - `ALTER TABLE public.refresh_tokens ADD CONSTRAINT fk_refresh_tokens_family FOREIGN KEY (family_id) REFERENCES public.refresh_token_families(id) ON DELETE RESTRICT NOT VALID;`
   - `ALTER TABLE public.refresh_tokens VALIDATE CONSTRAINT fk_refresh_tokens_family;`
   - `ALTER TABLE public.refresh_tokens ALTER COLUMN family_id SET NOT NULL;`
5. **Index:** `CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family_id ON public.refresh_tokens (family_id);` (canonical index from design §13.1; within baseline transaction, no `CONCURRENTLY`; for production clone planning the staged runbook may pre-build concurrently under approved procedure, but the replacement baseline spec defines the canonical index name/definition).

`refresh_tokens` grants remain as in `001` (`SELECT, INSERT, UPDATE` to `app_runtime`; no DELETE/TRUNCATE).

---

## 5. `auth.resolve_tenant_membership` (Owner Resolution `MD-03`)

### 5.1 Approved Ownership Model

`MD-03` retires `auth_lookup_owner` (never created by bootstrap) and aligns the function owner to **`sec_trust_anchor_owner`**, the owner of schema `auth` (bootstrap `002`: `ALTER SCHEMA auth OWNER TO sec_trust_anchor_owner`; `app_owner` has `USAGE, CREATE` on `auth`).

### 5.2 Canonical Function Specification

- Signature: `auth.resolve_tenant_membership(p_user_id UUID, p_school_id UUID) RETURNS TABLE (membership_id UUID, membership_status TEXT, tenant_status TEXT)`
- Language: `LANGUAGE sql`
- Security: `SECURITY DEFINER`
- Fixed search path: `SET search_path = pg_catalog, pg_temp`
- Body (schema-qualified to avoid search-path dependence; preserves the canonical semantics from design §13.1):

```text
SELECT tm.id, tm.status, st.status
FROM public.tenant_memberships tm
INNER JOIN public.school_tenants st ON st.id = tm.school_id
WHERE tm.user_id = p_user_id AND tm.school_id = p_school_id
LIMIT 1
```

- `ALTER FUNCTION auth.resolve_tenant_membership(UUID, UUID) OWNER TO sec_trust_anchor_owner;`
- `REVOKE ALL ON FUNCTION auth.resolve_tenant_membership(UUID, UUID) FROM PUBLIC, app_owner, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner;`
- `GRANT EXECUTE ON FUNCTION auth.resolve_tenant_membership(UUID, UUID) TO app_runtime;`

### 5.3 Execution Prerequisite / Open Gate 2 Risk #1 (`MD-03` ownership-handoff mechanics)

PostgreSQL requires the executing role (`app_owner`, via `svc_migrator_login`) to be able to `SET ROLE` to the new owning role to execute `ALTER FUNCTION ... OWNER TO sec_trust_anchor_owner`; bootstrap `002` creates both roles `NOLOGIN NOINHERIT` and does **not** grant `sec_trust_anchor_owner` membership to `app_owner`/`svc_migrator_login`. Therefore, before materialization, Gate 2 must approve exactly one executable mechanism:

- **Option A (recommended for review):** add an approved, narrowly scoped role-membership grant (`GRANT sec_trust_anchor_owner TO app_owner` with `INHERIT FALSE`, `SET TRUE` only within a versioned bootstrap change) used solely for ownership handoff; or
- **Option B:** move `auth.resolve_tenant_membership` creation/handoff to a future security-owned Stage A migration executed as `sec_trust_anchor_owner`; or
- **Option C:** change ownership to `app_owner` (rejected unless security boundary is re-approved — contradicts `MD-03`).

No bootstrap or `002` role grant is changed in Phase 2. The function body above is fixed; only the ownership handoff mechanism is open. The implemented `002` SQL must include a catalog assertion that final `pg_proc.proowner` is `sec_trust_anchor_owner` and `prosecdef = true`, `proconfig` includes `search_path=pg_catalog, pg_temp`, and ACLs match exactly.

### 5.4 Resolver Owner Read-Path Defect and Preflight (Blocking Gate 2 Decision)

**Confirmed defect (evidence-derived):** `auth.resolve_tenant_membership` is specified as `SECURITY DEFINER` owned by `sec_trust_anchor_owner`. At execution, the function's SQL reads `public.tenant_memberships` and `public.school_tenants` with the privileges and RLS context of the function owner (`sec_trust_anchor_owner`), not the caller. Current bootstrap `002` grants `sec_trust_anchor_owner` only schema `USAGE, CREATE` on `auth` and defines all group roles `NOLOGIN NOINHERIT`; it grants **no table `SELECT` privilege** and no RLS policy on those two `public` tables. Proposed `001` assigns those tables to `app_owner`, revokes runtime grants from `PUBLIC`/non-owner roles, and applies `ENABLE` + `FORCE ROW LEVEL SECURITY` with tenant-predicate policies only for runtime-style roles. Consequences without an approved correction: the resolver fails with `42501` permission denied (missing table `SELECT`) or, if only ACL were added, returns zero rows because no RLS policy exists for `sec_trust_anchor_owner`; either outcome breaks session/tenant membership validation and login/authentication paths. `app_owner` is also not the resolver owner, and `FORCE RLS` means ownership of the tables does not create an implicit bypass.

**Minimum Gate 2 decisions required (no change is applied in Phase 2):**

- **Resolver read-path option R1 (narrow bootstrap/RLS grant):** approve a versioned bootstrap/`001` change granting `sec_trust_anchor_owner` column-scoped `SELECT` only on `public.tenant_memberships (id, user_id, school_id, status)` and `public.school_tenants (id, status)` plus explicit `SELECT` RLS policies on those exact columns/tables for `sec_trust_anchor_owner` (the function's `WHERE tm.user_id = p_user_id AND tm.school_id = p_school_id` / join predicate remains the row filter; `sec_trust_anchor_owner` is `NOLOGIN`, no tenant table DML). The exact policy predicate/security review must be approved; no permissive bypass (`BYPASSRLS`) is proposed.
- **Resolver read-path option R2 (controlled helper/owner path):** keep direct table privileges revoked from `sec_trust_anchor_owner` and route the lookup through a separately approved, non-user-callable controlled helper/security-boundary contract that enforces the same `(p_user_id, p_school_id)` predicate; requires an explicit approved design/grants and a versioned change to `001`/bootstrap.
- **Resolver read-path option R3 (change function owner):** change ownership to `app_owner` (or another role with an approved read path) — rejected unless `MD-03` security-boundary ownership is explicitly reapproved.

**Fail-closed preflight for materialized `002`:** before committing `002`, assert (catalog `pg_proc`/`pg_class`/`pg_policies`/`has_table_privilege` checks) that (a) the final resolver owner is `sec_trust_anchor_owner`, `prosecdef = true`, fixed `search_path`, and ACLs match §5.2; (b) that owner has the approved effective read path (required column/table `SELECT` and matching RLS policy/helper) on both `public.tenant_memberships` and `public.school_tenants`; and (c) no forbidden table DML or `BYPASSRLS` was granted. If any check fails, `002` must abort (`42501`/`23514`) before inserting its audit row; it must never silently leave a nonfunctional resolver or silently reassign ownership. This preflight depends on the Gate 2 decisions in §5.3 and §5.4; no bootstrap/`001` SQL is altered in Phase 2.

---

## 6. RLS, Grants, Triggers and Other Objects

- No new triggers/functions other than `auth.resolve_tenant_membership`; no triggers on `refresh_token_families` required by approved design (optional `updated_at` maintenance remains application responsibility).
- No `school_id` on `refresh_token_families` (global by design); no tenant RLS on session family table.
- `002` does not itself modify bootstrap privileges or `001` table grants/RLS policies; if Gate 2 approves §5.4 resolver read-path R1, the corresponding narrow bootstrap/`001` change is a separate versioned authorization. Until then the resolver read-path defect remains blocking (see §5.4 preflight).
- No changes to `auth.kms_evidence_verification_keys`, `auth.verify_kms_evidence_*`, or any Stage A object.
- No `internal_migrations.migration_batch_progress` creation here (owned by `001`).

---

## 7. FRESH_DB_CHG_003 Guard and Non-Goals

`002` must **not** create, alter, or seed: `public.payment_allocation_batches`, `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, `auth.financial_idempotency_legal_holds`, `auth.kms_evidence_signing_keys`. It must not create `auth_lookup_owner`, must not grant anything to `app_migrator`, and must not create DB-CHG-003 or later domain tables.

---

## 8. Audit Row / Fingerprint Contract

Atomic audit row inserted before `COMMIT`:

- `migration_id = 'DB-CHG-002'`
- `migration_version = '1.0.0'`
- `migration_run_id = uuidv7()`
- `starting_schema_variant = 'ACT_3_2_BASE'`
- `synthetic_batch_headers_created = 0`
- `legacy_allocation_rows_assigned = 0`
- `metadata_jsonb`:

```json
{
  "pre_fingerprint": "FP_ACT_3_2_BASE",
  "post_fingerprint": "FP_DB_CHG_002",
  "implementation_of_record": "Option B IoR Replacement Baseline",
  "provenance": {
    "slot": 2,
    "file": "002_db_chg_002.sql",
    "identity": "DB-CHG-002/1.0.0",
    "historical_frozen_bytes_claimed": false
  },
  "cr_refs": ["MD-02", "MD-03", "MD-07"]
}
```

Runner `liveFingerprint()` must observe `FP_DB_CHG_002` after `002` commits.

---

## 9. Traceability and Open Gate 2 Items

- Requirements: `FR-ERP-001` (membership resolution boundary), `FR-ERP-002` (global identity/session families), `NFR-005`/`NFR-007` (security/audit posture), `NFR-001` (soundness of tenant boundary).
- `auth_lookup_owner` references in derived notes (`.agent/modules/iam.md`) are stale after `MD-03`; they are not design authority and must be reconciled by a future documentation change, not by this baseline.
- **Open items requiring explicit Gate 2/user approval before materialization:**
  1. **Ownership handoff (§5.3):** choose Option A (narrow bootstrap role-membership grant), Option B (Stage A security-owned migration/handoff), or Option C (ownership change; requires reapproval of `MD-03`). No grant/SQL is applied in Phase 2.
  2. **Resolver owner read path (§5.4):** approve R1 (column-scoped bootstrap/`001` SELECT + explicit RLS policy for `sec_trust_anchor_owner`), R2 (approved controlled helper/owner path), or R3 (ownership change); current bootstrap `002` + proposed `001` FORCE RLS leaves the `SECURITY DEFINER` resolver unable to read `public.tenant_memberships`/`public.school_tenants` (`42501` or zero rows). Minimum input needed: chosen option, exact granted columns/policy predicate or helper contract, and owning bootstrap/`001` versioned change.
  3. Whether to add RLS on global `refresh_token_families` (currently no RLS, grant/application-controlled; open confirmation).
  4. Exact `update` semantics/trigger for `updated_at` (currently application responsibility).
  5. Production `CREATE INDEX CONCURRENTLY` staging guidance remains under future materialization/runbook authority.
- Materialized `002` must fail closed on any absent approval/preflight check above (`42501`/`23514`) before writing the audit row; it must not fabricate the read path or owner handoff.
- No SQL file, manifest digest, P1 blocker change, or runtime execution in Phase 2.
