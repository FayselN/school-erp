# Gate 2 — Independent Technical Review and Evidence Extraction

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Review Scope:** Proposed Stage B Option B IoR replacement specifications `001`–`006`, proposed runbook v1.11, and correction-cycle evidence `09`–`12`  
**Review Type:** Independent read-only PostgreSQL architecture, database security, and migration review (second-reviewer package)  
**Review Date:** 2026-12-27  
**Repository Mutation Scope:** Only this report file was created; zero project files, SQL migrations, manifests, frozen baselines, containers, or databases were modified.

---

## Section 1 — Executive Verdict

### Verdict: **`CHANGES REQUIRED`**

The Phase 2 correction cycle (`09`–`12`) substantially improved documentation rigor and legitimately closed several drafting defects (e.g., `005` append-only INSERT policy alignment, `006` `storage_object_versions` worker RLS policies, revocation lists, explicit nullable-column registers, `001` `outbox_events` owner policy, and documenting `D-01`/`D-02`/`B-01`). **However, independent inspection of the actual corrected documents against frozen SQL (`007`–`009`), bootstrap `001`–`004`, migration runners, and `apps/maintenance-worker/` uncovered critical and high-severity defects that the correction cycle did not catch or left unresolved.**

**Most serious newly discovered / still-open defects:**

1. **`NEW-01` (CRITICAL Security — Silent Legal-Hold Bypass under `FORCE RLS`):** `001` enables `FORCE ROW LEVEL SECURITY` on `public.financial_operation_idempotency` with **no `app_owner` `SELECT` policy** (`001` §7 L218, §9.3), and `apps/maintenance-worker/` contains **zero** references to `app.current_tenant_id`. Frozen Stage B `007` (`L812`, `L936`) and `008` (`L146`, `L277`) run `IF EXISTS (SELECT 1 FROM public.financial_operation_idempotency WHERE school_id = p_school_id AND legal_hold = TRUE)` as `app_owner` `SECURITY DEFINER`. Under PostgreSQL `FORCE RLS`, absent/unmatched policy yields **zero rows without error**, causing `EXISTS(...)` to return `FALSE` even when a legal hold is active — **silently defeating the KMS destruction legal-hold guard.**
2. **`D-01` & `D-02` (CRITICAL — Unexecutable `002` Resolver Ownership & Read Path):** Both remain unresolved (`002` §§5.3–5.4). Additionally, `D-02` option R1 understates a PostgreSQL RLS trap: a tenant-context `USING (school_id = current_setting('app.current_tenant_id'))` policy will return zero rows during login/auth lookup when `app.current_tenant_id` is not yet set; R1 must specify its exact `USING` predicate (`USING (true)` restricted strictly to `NOLOGIN` `sec_trust_anchor_owner` + column-scoped `SELECT`, or a transaction-local lookup GUC/controlled helper).
3. **`NEW-02` (HIGH — PostgreSQL Syntax Error in `004`):** `app_writes.transition_semester_roster(..., p_reason TEXT DEFAULT NULL, p_expected_version INTEGER)` (`004` §5.2 L134) places a non-default parameter after a `DEFAULT` parameter, which PostgreSQL rejects at DDL creation (`ERROR: input parameters after one with a default value must also have defaults`).
4. **`NEW-03` (HIGH — `006` `ai_interaction_logs` `CHECK` Contradicts Audit Requirement):** `CHECK chk_ail_tier4 CHECK (privacy_tier <> 4)` (`006` §4.2 L116) makes it impossible to insert a `status = 'BLOCKED'` Tier 4 attempt row, contradicting its own requirement (*"any Tier 4 attempt must be BLOCKED with no model call"*).
5. **`NEW-04` (HIGH — `006` `storage_object_versions` Legal-Hold Mutability):** Both `app_runtime` and `app_event_consumer` receive table-level `UPDATE` (`006` §6.1 L214–L215) while `legal_hold` authorization roles remain unapproved (`006` §5 L161). Without column-level separation or a compliance-only controlled function, either role can clear `legal_hold` and subsequently transition `lifecycle_status = 'DELETED'`.
6. **`B-01` (CRITICAL Execution Blocker — Missing `pgvector` in Image & Bootstrap):** Zero references to `pgvector`/`vector` exist in `infra/docker/postgres18-pgsodium.Dockerfile` or `db/bootstrap/001_extensions_and_schemas.sql`. `006` cannot execute until an approved Dockerfile + bootstrap change installs `pgvector`.
7. **`NEW-05` (HIGH — Cross-Migration `001`→`004` `FORCE RLS` Failure for `app_writes.*`):** `004`'s `SECURITY DEFINER` `app_writes.*` functions owned by `app_owner` read `001` tables (`tenant_memberships`, `school_settings`, `academic_years`, `sections`, `student_enrollments`, `staff_profiles`) that have **no** `app_owner` RLS policy in `001`.
8. **`NEW-06` (LOW/MEDIUM — Runbook v1.11 Runner Claim Drift):** `database-bootstrap-and-migration-runbook.v1.11.proposed.md` §4.2 L121 falsely claims `db/runner/migrate-stage-a.mjs` *"supports full `007`→`008` with the approved order"*, whereas `db/runner/migrate-stage-a.mjs` L71–L75 rejects bare execution with exit `2` requiring explicit `--phase stage-a-007 | stage-a-008` (or `--only 007 | 008`).

**Not authorized (unchanged):** SQL materialization (`APR-W0D2-01`), `manifest.json` changes, P1 blocker removal, migration execution, runtime verification (`APR-RUN-01`/`WP-06`), frozen baseline edits, commits/pushes, Stage 3 acceptance, and Wave 1 start.

---

## Section 2 — Deliverable Verification

### 2.1 Proposed Deliverables & Authoritative Physical Design

| Artifact | Exists | Size / Lines | SHA-256 (verified 2026-12-27) | Version / Status | Placeholders / Contradictions | Supports Correction Report? |
|---|---|---:|---|---|---|---|
| `docs/04-system-design/database/001-activity-3-2-base.proposed.md` | YES | 56,732 B / 388 L | `37bd6c073876187d6378f11fb40d7fd80d61594bfec8ce3ecc2710a5678ae03a` | `PROPOSED — PENDING APPROVAL` | Yes: `tenant_role_permissions` L170 `CASCADE` vs `RESTRICT`; garbled L363; missing `app_owner` policy on `financial_operation_idempotency` & prerequisite tables; duplicate `app_runtime` grant in `staff_profiles`/`guardian_profiles`; ~15 tables grant `sec_compliance_auditor` `SELECT` without explicit policy. | **Partially** — `COR-03`/`COR-04`/`COR-11` applied on outbox/audit/bgjobs/consent, but missed `financial_operation_idempotency` & `004` prerequisite owner policies. |
| `docs/04-system-design/database/002-db-chg-002-session-families.proposed.md` | YES | 18,389 B / 213 L | `b5aabd85990d8f08218307888b415bdd2da7676082857baea418af78abdc8ae8` | `PROPOSED — PENDING APPROVAL` | Open blocking `D-01`/`D-02` options (no executable path yet). | **Yes** — accurately documents `D-01`/`D-02` defects; R1 policy predicate nuance noted in §3. |
| `docs/04-system-design/database/003-db-chg-003-admissions-finance.proposed.md` | YES | 44,717 B / 395 L | `3f0d3385662c27eaa9d05ee27110bee88f4087c5692431cf636d2ca1e45ba516` | `PROPOSED — PENDING APPROVAL` | `mig_003_*` prose-only; `prevent_verified_payment_principal_mutation` incomplete; `007` trigger wording slightly imprecise (`L232`); 7 open Gate 2 items. | **Mostly** — `COR-05`/`COR-06` applied; `amount_minor` canonicalization verified against `007`. |
| `docs/04-system-design/database/004-db-chg-004-academics-attendance.proposed.md` | YES | 44,680 B / 277 L | `84731b2abe4071290d997bf0887a1a4d25c030eb7175f315bfd6706dfc351eaf` | `PROPOSED — PENDING APPROVAL` | PG syntax error in `transition_semester_roster` (`L134`); 5 tables lack write path; `fk_ac_grading_scale` omits `grade_level_id`; GUC trust flag; missing `app_owner` on `001` tables. | **Partially** — nullability/preflight fixed (`COR-07`), but syntax/integrity/cross-RLS bugs remain. |
| `docs/04-system-design/database/005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md` | YES | 51,883 B / 337 L | `6189b694be34deb6524983436215744754600acbbf280881fdd26855251a7f2e` | `PROPOSED — PENDING APPROVAL` | `fk_sta_pickup_stop`/`dropoff_stop` omit `route_id`; undefined `next_thread_sequence(UUID)`; redundant `FOR ALL` policy on mutable tables; `approval_history` double-insert risk. | **Mostly** — append-only INSERT policy, `REVOKE ALL`, nullable register, and `app_event_consumer` SELECT policies genuinely fixed (`COR-08`). |
| `docs/04-system-design/database/006-db-chg-006-knowledge-ai-reporting-storage.proposed.md` | YES | 54,016 B / 336 L | `45a97233b5a253d4c473513a4d86ac418abd2584d245f0b8e948a4d76e235506` | `PROPOSED — PENDING APPROVAL` | `chk_ail_tier4` blocks `BLOCKED` Tier 4 audit log; `legal_hold` mutable by `app_runtime`/`app_event_consumer`; `chk_oij_completed_text` inverted/awkward; `B-01` `pgvector` missing. | **Partially** — nullable register, `REVOKE ALL`, `pol_sov_worker_*`, and `pgvector` fail-closed preflight genuinely fixed (`COR-09`), but `chk_ail_tier4` & `legal_hold` bugs remain. |
| `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md` | YES | 55,291 B / 376 L | `782d824dd41ebf74267638d9060960822d387e1b1566da83a0e03cc21afeb93e` | `PROPOSED — PENDING APPROVAL` | §4.2 L121 falsely states `migrate-stage-a.mjs` runs full `007`→`008`; §4.2 code block uses direct `psql` while prose recommends runner `--only`. | **Mostly** — `C4`, `C5`, v1.10 preservation, IoR wording, `D-01`/`D-02`/`B-01` preflight all verified accurate. |
| `docs/04-system-design/database/physical-database-design-and-migration.md` | YES | 20,641 B / 594 L | (frozen reference) | v1.4.1 `APPROVED — FROZEN` | Contains historical `auth_lookup_owner` (§12.3, §13.1 — superseded by `MD-03`), `search_path = pg_catalog, public` (§13.1 — hardened to `pg_catalog, pg_temp` in `002`), and `date` column name (§7.1 — `004` proposes `session_date`). | Reference baseline verified. |

### 2.2 Correction Evidence Documents (`.agent/tasks/evidence/w0-kms-stage3-remediation/`)

| File | Exists | Size / Lines | Assessment |
|---|---|---:|---|
| `09-correction-traceability-matrix.md` | YES | 20,617 B / 98 L | Complete traceability of `COR-01`–`COR-12`; protected hashes verified identical to disk. **Overstates closure** only insofar as `COR-03`/`COR-07`/`COR-09` missed `NEW-01`–`NEW-06`. |
| `10-unresolved-decision-register.md` | YES | 26,096 B / 130 L | Accurate, disciplined inventory of `D-01`–`D-17`, `B-01`, `AUTH-01`–`AUTH-03`. Does not capture `NEW-01`–`NEW-06`. |
| `11-cross-migration-integration-review.md` | YES | 19,594 B / 94 L | Good integration framing, **but missed** the fatal `001` `financial_operation_idempotency` / `008` legal-hold `FORCE RLS` silent bypass (`NEW-01`) and `001`→`004` `app_owner` policy gap (`NEW-05`). |
| `12-correction-cycle-completion-report.md` | YES | 15,331 B / 134 L | Accurately reports NOT RUN/BLOCKED/PROPOSED boundaries and exact SHA-256 hashes (all verified matching disk). Note: `verify-kms-stage3-static.mjs` was NOT re-run in this read-only review; its claimed `31/31 PASSED` is accepted only as a prior report claim, not re-verified here. |

### 2.3 Protected Baseline Checksums (Independently Verified Unchanged)

- `docs/05-implementation/database-bootstrap-and-migration-runbook.md` (v1.10): `654a615699f56612ae8e2ca1fb5bbb8887c152f2d871491512e22be252e43e3d` (MATCH)
- `infra/redis/users.acl.template`: `2f8d091086b8ceb24a13e40ab806122ee3a86713ba038ac53cbabf1ae4e350bb` (MATCH)
- `db/migrations/stage-a-security/007_db_chg_007_stage_a.sql`: `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5` (MATCH)
- `db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql`: `c6fd2a41b14a0686e6421f74bc81cc54c6f84d2ed0c56871b5969f989d422aa1` (MATCH)
- `db/migrations/stage-b-app/007_db_chg_007_stage_b.sql`: `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d` (MATCH)
- `db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql`: `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0` (MATCH)
- `db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql`: `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b` (MATCH)
- `db/migrations/stage-b-app/manifest.json`: `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48` (MATCH; entries `001`–`006` remain `sha256: null`, `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`)

---

## Section 3 — Security Review (Roles, Ownership, Grants, RLS, `FORCE RLS`, `SECURITY DEFINER`, Auditors, Tenant Isolation)

### `NEW-01` — CRITICAL: Silent Bypass of KMS Legal-Hold Guards under `FORCE RLS`
- **Locations:** `001-activity-3-2-base.proposed.md` §7 (`L218`), §9.3; frozen `007_db_chg_007_stage_b.sql` (`L812`, `L936`); frozen `008_db_chg_007_stage_b_kms_contract.sql` (`L146`, `L277`); `apps/maintenance-worker/` (zero references to `current_tenant_id`).
- **Evidence excerpt (`008` L146–L148, `SECURITY DEFINER`, owner `app_owner`):**
  ```sql
  IF EXISTS (SELECT 1 FROM public.financial_operation_idempotency WHERE school_id = p_school_id AND legal_hold = TRUE) THEN
    RAISE EXCEPTION 'Cannot schedule KMS deletion while legal_hold is active' USING ERRCODE = '23514';
  END IF;
  ```
- **PostgreSQL rule:** Under `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`, even the table owner (`app_owner`, without `BYPASSRLS`) is filtered by RLS policies. A `SELECT` with no matching policy for `app_owner` returns **0 rows and raises NO error**.
- **Contrast verified in frozen `009`:** `009_db_chg_007_stage_b_maintenance_state.sql` L116 uses `ENABLE ROW LEVEL SECURITY` **without** `FORCE` on `internal_maintenance.kms_pending_operations`, so `app_owner` bypasses RLS there. By contrast, `001` applies `FORCE RLS` to `public.financial_operation_idempotency` without defining `pol_foi_owner_*` (while adding `pol_outbox_owner_controlled USING (true)` on `outbox_events` at L259).
- **Consequence:** Both `record_kms_deletion_scheduled` (`008` L146) and `confirm_kms_key_destroyed` (`008` L277) — invoked by `app_maintenance`, which does **not** set `app.current_tenant_id` — will see `EXISTS(...) = FALSE` even when a tenant has `legal_hold = TRUE`, silently permitting KMS key destruction under an active legal hold.
- **Required fix:** Add an explicit owner policy on `public.financial_operation_idempotency` (e.g., `pol_foi_owner_controlled FOR ALL TO app_owner USING (true) WITH CHECK (true)` scoped strictly to `NOLOGIN app_owner`, OR mandate `SET LOCAL app.current_tenant_id` inside a versioned Stage B update + worker contract — noting frozen `007`/`008` are already frozen and do NOT set `app.current_tenant_id`!). Also verify `001` `pol_outbox_owner_controlled USING (true) WITH CHECK (true)` (L259) is retained so frozen `008` L359 `INSERT INTO public.outbox_events` succeeds.

### `NEW-05` — HIGH: `001` Omits `app_owner` RLS Policies Required by `004` `app_writes.*` Functions
- **Locations:** `001-activity-3-2-base.proposed.md` §3, §5–§7, §9.3; `004-db-chg-004-academics-attendance.proposed.md` §5.2 (`L127`).
- **Rule & defect:** `004` adds `pol_<T>_owner_controlled FOR ALL TO app_owner USING (<pred>) WITH CHECK (<pred>)` on its own tables (`004` §6.2), assuming `SECURITY DEFINER` `app_writes.*` functions owned by `app_owner` can also read `001` prerequisite tables (`tenant_memberships`, `school_settings`, `academic_years`, `sections`, `student_enrollments`, `staff_profiles`). `001` enables `FORCE RLS` on those tables without `app_owner` policies (it only adds `app_owner` policies on `security_audit_logs`, `outbox_events`, and `background_jobs`).
- **Consequence:** Every `004` `app_writes.*` call fails membership/hierarchy checks or returns zero rows under `FORCE RLS`.
- **Required fix:** Define a consistent, explicit `FORCE RLS` `app_owner` policy standard across `001`–`006` (tenant-predicated `USING (<pred>)` for tenant-scoped caller functions, `USING (true)` only where cross-tenant/no-tenant-GUC frozen `007`/`008` functions require it).

### `D-01` & `D-02` — CRITICAL: `002` Resolver Ownership Handoff & Read Path (Plus R1 Predicate Trap)
- **Locations:** `002` §§5.2–5.4 (`L127`–`L151`); `db/bootstrap/002_roles_and_privileges.sql` (`L16`–`L105`).
- **Verified facts:**
  - All 9 baseline group roles are `NOLOGIN NOINHERIT` (`bootstrap/002` L23); `app_owner` has **no** membership in `sec_trust_anchor_owner`, so `ALTER FUNCTION auth.resolve_tenant_membership(UUID, UUID) OWNER TO sec_trust_anchor_owner` fails with `42501`.
  - `sec_trust_anchor_owner` holds `USAGE, CREATE` on `auth` only (`bootstrap/002` L79) and zero privileges or RLS policies on `public.tenant_memberships` / `public.school_tenants`.
  - **Added independent finding on R1:** `002` §5.4 (`L147`) describes R1 as *"explicit `SELECT` RLS policies ... for `sec_trust_anchor_owner`"* without specifying the `USING` clause. Because `auth.resolve_tenant_membership` resolves tenant membership **at login/request authentication** (often before `app.current_tenant_id` is set!), a `USING (school_id = current_setting('app.current_tenant_id'))` policy will return zero rows. R1 must explicitly choose either `USING (true)` (bounded strictly to `NOLOGIN sec_trust_anchor_owner` + column-scoped `SELECT` + `WHERE tm.user_id = p_user_id AND tm.school_id = p_school_id`) or setting a transaction-local GUC inside a `SECURITY DEFINER` wrapper / `R2`.
- **Fail-closed preflight note:** `002` §5.4 preflight prevents silent breakage, which is good, **but does not make the design executable** until `D-01` and `D-02` are decided and implemented via a versioned bootstrap/`001` change.

### `NEW-04` — HIGH: `006` `storage_object_versions` `legal_hold` Mutable by Runtime & Worker
- **Locations:** `006` §4.3 (`L124`), §5 #6 (`L160`–`L161`), §6.1 (`L214`–`L215`).
- **Defect:** `GRANT SELECT, INSERT, UPDATE ON TABLE public.storage_object_versions TO app_runtime` and `TO app_event_consumer` grant table-level `UPDATE` on **every** column, including `legal_hold` and `retention_until`, while `legal_hold` authorization roles are left "open Gate 2" (`L161`).
- **Consequence:** Unless `legal_hold` is removed from general `UPDATE` grants (or protected in the trigger via a compliance-only role/function), either `app_runtime` or `app_event_consumer` can execute `SET legal_hold = FALSE` and then transition `lifecycle_status = 'DELETED'`, defeating statutory retention/legal hold.
- **Required fix:** Use column-level `UPDATE` grants excluding `legal_hold` (and `retention_until` once set), moving `legal_hold` set/release exclusively to a compliance-authorized `SECURITY DEFINER` function or dedicated role.

### Additional Security Findings
- **`D-03`/`D-04`/`D-05` (HIGH — `001` Global/Platform, `support_access_grants`, Auditor Policies):**
  - `school_tenants` (`L146`, §9.3): `INSERT` of a brand-new tenant fails under `id = current_setting('app.current_tenant_id')` unless provisioning sets the new UUID beforehand or uses an approved policy.
  - `support_access_grants` (`001` §5.2): grants `app_platform_runtime` DML under `FORCE RLS` without defining whether platform operators supply tenant context.
  - `security_audit_logs` (`L161`), `backup_verification_logs` (`L149`), `background_jobs` (`001` §8.2 L289): `school_id IS NULL` rows are denied to runtime/auditor roles until explicit platform/auditor policies are approved.
  - `sec_compliance_auditor` receives `SELECT` grants across ~15 `001` tenant tables, but explicit `pol_<table>_auditor_select` policies are not listed in `001` §5–§7 (only mentioned generally in §9.3 and explicitly on `security_audit_logs`).
  - `internal_migrations.migration_audit_logs` and `migration_batch_progress` (`001` §4.1–§4.2 L113): ACL-only (no RLS) is clean and preserves `sec_compliance_auditor` reads without tenant context — recommend approving as-is.
- **`004` Session-Settable GUC (`004` §5.1 L120):** `enforce_student_mark_rules()` trusts `current_setting('app.roster_reopen_authorized', true) = 'true'`. Because PostgreSQL permits `app_runtime` to run `SET app.roster_reopen_authorized = 'true'`, security relies entirely on `app_runtime` having zero direct DML on `student_marks`. Mandate `SET LOCAL` + reset inside `app_writes.record_student_marks` (or replace with a DB-state check).
- **`004` §6.1 `REVOKE ALL ON TABLE`:** Omits `sec_compliance_auditor` and `kms_registry_provisioner` (unlike §5.2 function `REVOKE ALL` which includes both). Minor defensive hardening gap.
- **`005` §6.2 Redundant `FOR ALL` Policy:** `pol_<T>_runtime_write FOR ALL TO app_runtime` (`005` L250) overlaps `pol_<T>_runtime_select` and permits `DELETE` at policy layer (mitigated only by missing `DELETE` grant). Prefer `006`'s explicit `runtime_select` / `runtime_insert` / `runtime_update` pattern.
- **Verified Clean:** No `TRUNCATE` grants to non-owner roles across `001`–`006`; no `app_migrator` or `auth_lookup_owner` grants; `005` append-only tables (`submission_versions`, `approval_history`) have aligned `SELECT, INSERT` grants + `pol_<table>_runtime_insert` policies; `006` `storage_object_versions` has explicit `pol_sov_worker_select/insert/update` matching its grant; `002` hardens `SET search_path = pg_catalog, pg_temp` (safer than frozen `physical-database-design-and-migration.md` §13.1 `pg_catalog, public`).

---

## Section 4 — Database Integrity Review (Constraints, FKs, Triggers, Immutability, State Transitions)

| ID | Artifact / Location | Finding | Consequence | Fix |
|---|---|---|---|---|
| `NEW-02` | `004` §5.2 L134 | `app_writes.transition_semester_roster(..., p_reason TEXT DEFAULT NULL, p_expected_version INTEGER)` puts non-default parameter after `DEFAULT` parameter. | **Hard PostgreSQL syntax error** at `CREATE FUNCTION`. | Place `p_expected_version INTEGER` before `p_reason TEXT DEFAULT NULL` (or default both). |
| `NEW-03` | `006` §4.2 L116 | `public.ai_interaction_logs` defines `CHECK chk_ail_tier4 CHECK (privacy_tier <> 4)` alongside `status IN ('SUCCEEDED','FAILED','BLOCKED')`. | Cannot record a `BLOCKED` Tier 4 attempt in `ai_interaction_logs` (contradicts doc comment). | Change to `CHECK (privacy_tier <> 4 OR (status = 'BLOCKED' AND input_tokens = 0 AND output_tokens = 0 AND cost_micros = 0 AND model_provider IS NULL AND model_id IS NULL))` or route Tier 4 blocks strictly to `security_audit_logs`. |
| `INT-01` | `001` §5.3 L170 | `tenant_role_permissions` states `ON DELETE CASCADE (tenant-scoped delete restricted by role lifecycle; proposed ON DELETE RESTRICT)`. | Contradictory FK action in same sentence. | Select one (`ON DELETE RESTRICT` or `ON DELETE CASCADE`). |
| `INT-02` | `003` §6.1 L219–L220 | `prevent_verified_payment_principal_mutation()` protects only `id`, `school_id`, `verified_amount_minor`, `currency_code`. | `app_runtime` (which has table-level `UPDATE`) can alter `submission_id`, `payer_guardian_id`, `verified_at`, `verified_by_membership_id`. | Add those 4 provenance columns to the immutability check (or use column-level `UPDATE` grant). |
| `INT-03` | `004` §4.2 | `fk_ac_grading_scale (school_id, grading_scale_id) → grading_scales(school_id, id)` omits `grade_level_id`. | An assessment component for Grade 1 can bind to a Grade 12 grading scale. | Add `UNIQUE (school_id, grade_level_id, id)` on `grading_scales` and include `grade_level_id` in FK. |
| `INT-04` | `004` §4.1–§4.3, §5.2 | `section_subjects`, `periods`, `timetable_slots`, `supplementary_exams`, `external_exam_records` have direct runtime DML revoked and no `app_writes.*` function covers them. | 5 tables are completely unwritable at runtime. | Extend `app_writes.*` coverage or approve explicit least-privilege DML/policies. |
| `INT-05` | `005` §4.4 L144 | `fk_sta_pickup_stop` and `fk_sta_dropoff_stop` reference `route_stops(school_id, id)` without `route_id`. | A student can be assigned pickup/dropoff stops from a different bus route. | Add `UNIQUE (school_id, route_id, id)` on `route_stops` and include `route_id` in both FKs. |
| `INT-06` | `005` §5 #2 L166 | `enforce_message_sequence()` references optional `public.next_thread_sequence(UUID)` which is never defined in `001`–`005`. | Dangling reference / unimplemented sequence helper. | Either define `public.next_thread_sequence(UUID)` or remove reference and mandate thread row lock + `MAX+1`. |
| `INT-07` | `005` §5 #3 L170 & §6.1 | Proposes `AFTER UPDATE` trigger inserting `approval_history` while `app_runtime` also holds direct `INSERT` on `approval_history`. | Risk of duplicate or forged approval-history rows if both execute. | Pick one authoritative writer (trigger/controlled path OR explicit runtime insert with uniqueness/check). |
| `INT-08` | `005` §4.2 L124 | `chk_ar_approved_only` allows `approved_version_id` to remain populated on `REVISION_REQUESTED`/`REJECTED`/`CANCELLED`. | Ambiguous semantics after rejection/revision. | Clarify whether historical `approved_version_id` retention is intended or should be `NULL` outside `APPROVED`. |
| `INT-09` | `006` §4.1 | `ocr_ingestion_jobs.chk_oij_completed_text`: `CHECK (review_status = 'APPROVED' OR extracted_text IS NULL OR status <> 'FAILED')`. | Inverted/unclear boolean: only rejects `FAILED` rows with unapproved `extracted_text`. | Rewrite explicitly to match intended OCR review invariant. |
| `INT-10` | `002` §4 | Backfill marks family `REVOKED` when `BOOL_AND(revoked_at IS NULL)` is false (matches frozen `physical-database-design-and-migration.md` §13.1 verbatim). | Faithful to frozen baseline, though any single rotated/revoked legacy token revokes the entire user family. | Confirm intended behavior during Gate 2 sign-off (not a defect in `002`). |
| `INT-11` | `003` §5.5 | `mig_003_backfill_student_ledger_batch` / `mig_003_reconcile_ledger_under_freeze` are prose contracts, not PL/pgSQL DDL specs. | Cannot validate exact SQL behavior prior to materialization. | Supply exact PL/pgSQL contracts during materialization review. |
| `INT-12` | `001` §11 L363 | Garbled list item: `admission_operation_idempotency, migration_batch_progress is 001 per MD-07 and 003 only consumes it)`. | Minor editorial ambiguity. | Clean up phrasing. |
| `INT-13` | `001` §6.1–§6.2 L190, L200 | Duplicate `app_runtime` in `SELECT` grant list for `staff_profiles` and `guardian_profiles`. | Minor typo. | Deduplicate. |
| `INT-14` | `003` §6.2 L232 | States `007` *"drops/recreates `trg_pa_immutable_batch_identity`"*; actually `007` L214–L215 drops `trg_pa_immutable_batch_identity` and replaces it with `trg_pa_immutable_batch_and_amount` (only drops/recreates `trg_pa_block_delete` and `trg_pa_block_truncate`). | Minor wording imprecision (actual trigger compatibility is **verified OK**). | Reword accurately. |

---

## Section 5 — Migration Integration Review

### 5.1 Cross-Migration Dependency Matrix

| Dependency | Introduced By | Consumed By | Required Privilege / Policy | Status |
|---|---|---|---|---|
| Group/login roles (`NOLOGIN NOINHERIT`), schemas `auth`, `internal_migrations`, `internal_maintenance`, `app_writes` | Bootstrap `001`–`004` | Stage A `007`–`008`, Stage B `001`–`009` | `sec_trust_anchor_owner` owns `auth`; `app_owner` owns others; `kms_registry_provisioner` execute-only on 3 fns | **VERIFIED** (bootstrap SQL intact; `pgvector` absent). |
| `pgsodium`, `pgaudit`, `uuidv7()` | Bootstrap `001` | Stage A `007`–`008`, Stage B `001`–`009` | Superuser-installed extensions | **VERIFIED** in `bootstrap/001`. |
| `pgvector` (`vector` type, `vector(1536)`, HNSW) | **MISSING** (`B-01`) | `006` (`document_chunk_indexes`) | Superuser extension install + `ADR-002` benchmark | **BLOCKED** — absent from Dockerfile & `bootstrap/001`. |
| `auth.kms_evidence_verification_keys` & old verifier signatures | Stage A `007` | Stage B `001` preflight, `007` | `app_owner` `EXECUTE` on `verify_kms_evidence_live` | **VERIFIED** (`DEC-01` order). |
| `internal_migrations.migration_audit_logs` & `migration_batch_progress` | `001` (`MD-07`) | `002`–`009`, `003` helpers, `sec_compliance_auditor` | ACL-only; `app_owner` owner; `sec_compliance_auditor` `SELECT` | **OK** (awaiting `D-05` confirmation). |
| `public.prevent_append_only_mutation()` | `001` | `001`, `003`–`006`, frozen `007` (`CREATE OR REPLACE`) | `app_owner`, `SECURITY INVOKER`, `pg_catalog, pg_temp` | **VERIFIED** compatible with `007` L77. |
| `public.tenant_memberships`, `public.school_tenants` | `001` | `002` resolver, `003`–`006` FKs, `004` `app_writes.*`, `007` | `sec_trust_anchor_owner` needs `SELECT`+RLS (`D-02`); `app_owner` needs RLS (`NEW-05`) | **BLOCKED** (`D-01`, `D-02`, `NEW-05`). |
| `app_owner` membership/`SET` in `sec_trust_anchor_owner` | **MISSING** (`D-01`) | `002` (`ALTER FUNCTION ... OWNER TO`) | Approved Option A (bootstrap) or Option B (Stage A) | **BLOCKED** (`D-01`). |
| `public.financial_operation_idempotency` (`legal_hold`) | `001` | Frozen `007` L812/L936, Frozen `008` L146/L277 | **`app_owner` `SELECT` RLS policy under `FORCE RLS`** | **CRITICAL DEFECT (`NEW-01`)** — missing `app_owner` policy silently defeats legal-hold block! |
| `public.outbox_events` (`payload_json`) | `001` | `003`–`006`, Frozen `008` L359, `app_outbox_relay` | `pol_outbox_owner_controlled USING (true)` (`001` L259) + relay exception (`D-04`) | **OK for `008`** if `USING (true)` approved; `D-04` open for relay. |
| `public.background_jobs` | `001` (proposed) | `003` (verify only), API specs | `pol_bgjobs_owner_global`; platform/worker policy open (`D-03`/`D-13`) | **OPEN** (`D-03`/`D-13`). |
| `public.payment_allocations.amount_minor` (no `batch_id`/`allocation_batch_id`) | `001`, `003` | Frozen `007` (adds `allocation_batch_id`) | `trg_pa_immutable_batch_identity` dropped by `007` L214 | **VERIFIED** compatible with `007`! (`DOC-01` wording drift in `DB-CHG-003`/API). |
| `public.verified_payments` unique `(school_id, id, verified_amount_minor)` & `(school_id, id, currency_code)` | `001`, `003` | `003` reversals/allocations, `007` | `app_owner`, immutability trigger (`INT-02`) | **OK** (`INT-02` hardening needed). |
| `public.file_attachments` | `003` | `003` (`payment_submissions`), `005`, `006` (`document_versions`) | `app_runtime` `SELECT, INSERT, UPDATE`; linkage to `storage_object_versions` open (`D-16`) | **OK** (`D-16` linkage open). |
| `001` prerequisite tables (`academic_years`, `sections`, `student_enrollments`, `staff_profiles`, `school_settings`) | `001` | `004` `app_writes.*` (`app_owner` `SECURITY DEFINER`) | **`app_owner` RLS policy under `FORCE RLS`** | **DEFECT (`NEW-05`)**. |
| `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, `payment_allocation_batches` | Frozen `007` | Frozen `008`, Frozen `009` | Must be **absent** after `001`–`006` (`FRESH_DB_CHG_003`) | **VERIFIED** guarded in all 6 specs. |
| `internal_maintenance.kms_pending_operations` & 9 functions | Frozen `009` | `apps/maintenance-worker/src/db-transitions.ts` | `ENABLE RLS` (NOT `FORCE` — `009` L116); execute-only `app_maintenance` | **VERIFIED** consistent with `v1.11` & audit `003`. |

### 5.2 Do `001`–`006` Collectively Satisfy Frozen `007`–`009`?

- **Schema / Object Inventory:** **YES** — all 6 prerequisite tables checked by `007` L41 (`school_tenants`, `verified_payments`, `tenant_memberships`, `payment_allocations`, `financial_operation_idempotency`, `outbox_events`), canonical `amount_minor`, absence of `batch_id`/`allocation_batch_id` and all 5 `FRESH_DB_CHG_003` forbidden objects, and `prevent_append_only_mutation()` + `migration_audit_logs` are all present and compatible. `007` L214 explicitly drops `003`'s `trg_pa_immutable_batch_identity`.
- **Security / RLS Compatibility:** **NO — FAILS on `NEW-01`!** Missing `app_owner` `SELECT` policy on `public.financial_operation_idempotency` under `FORCE RLS` causes frozen `007` (`L812`, `L936`) and `008` (`L146`, `L277`) legal-hold checks to silently return `FALSE`!

---

## Section 6 — Individual Migration Verdicts

| Migration | Verdict | Correct | Defects | Unresolved Decisions | Key Dependencies | Ready for Approval? |
|---|---|---|---|---|---|---|
| **`001`** | **`CHANGES REQUIRED`** | IoR provenance, `EMPTY_BOOTSTRAPPED` contract, `migration_audit_logs`/`progress` ACL-only, canonical `amount_minor`, `outbox_events` owner policy `USING (true)`, `FRESH_DB_CHG_003` guard. | `NEW-01` (CRITICAL: missing `app_owner` policy on `financial_operation_idempotency`), `NEW-05` (missing `app_owner` policies on `004` prerequisite tables), `INT-01`, `INT-12`, `INT-13`, missing explicit `sec_compliance_auditor` policies, `school_tenants`/`support_access_grants` policy gaps. | `D-03`–`D-08`, `D-13` | Bootstrap `001`–`004`, Stage A `007` | **NO** |
| **`002`** | **`CHANGES REQUIRED`** | IoR lineage, `refresh_token_families` schema, hardened `search_path = pg_catalog, pg_temp`, `MD-03` alignment, fail-closed preflight. | `D-01` (unexecutable `OWNER TO`), `D-02` (no `SELECT`/RLS on `tenant_memberships`/`school_tenants`; R1 `USING` predicate unspecified). | `D-01`, `D-02`, `INT-10` (`BOOL_AND` confirmation) | `001`, Bootstrap `002` change | **NO** |
| **`003`** | **`CHANGES REQUIRED`** | Canonical `amount_minor` (no `batch_id`/`allocation_batch_id`), `007` trigger drop compatibility verified, ETB-only CHECKs, reversal FKs, explicit `student_external_ids` column grant. | `INT-02` (`verified_payments` trigger leaves 4 provenance columns mutable), `INT-11` (`mig_003_*` prose-only), `INT-14` (`007` wording), `app_owner` FORCE-RLS helper path open. | `D-09`–`D-13` | `001`, `002` | **NO** |
| **`004`** | **`CHANGES REQUIRED`** | Nullability rule, `MATCH SIMPLE` FKs, `NULLS NOT DISTINCT`, `attendance_audit_logs`, `FRESH_DB_CHG_003` guard. | `NEW-02` (PG syntax error `transition_semester_roster`), `INT-03` (`fk_ac_grading_scale`), `INT-04` (5 unwritable tables), `NEW-05` (depends on `001` owner policies), session-GUC trust flag, `REVOKE ALL` missing 2 roles. | `D-14` | `001`–`003` | **NO** |
| **`005`** | **`CHANGES REQUIRED`** | Append-only INSERT policy alignment fixed, `REVOKE ALL` complete, nullable register, `app_event_consumer` SELECT policies, `MD-08` split honored, `FRESH_DB_CHG_003` guard. | `INT-05` (stop FKs omit `route_id`), `INT-06` (undefined `next_thread_sequence`), `INT-07` (`approval_history` double-insert risk), `INT-08` (`approved_version_id` retention), redundant `FOR ALL` policy. | `D-15`, `D-17`/`DOC-01` | `001`, `003`, `004` | **NO** |
| **`006`** | **`CHANGES REQUIRED`** | Nullable register, `REVOKE ALL` complete, `pol_sov_worker_*` aligned, `pgvector` fail-closed preflight, `document_acls` exactly-one-of, `FRESH_DB_CHG_003` guard. | `B-01` (`pgvector` absent from Dockerfile/bootstrap), `NEW-03` (`chk_ail_tier4` blocks `BLOCKED` log), `NEW-04` (`legal_hold` mutable by runtime/worker), `INT-09` (`chk_oij_completed_text` clarity). | `B-01`, `D-16` | `001`, `003`, `005`, Bootstrap change | **NO** |

---

## Section 7 — Runbook Review (`database-bootstrap-and-migration-runbook.v1.11.proposed.md`)

### Verdict: **`CHANGES REQUIRED` (1 small factual fix before approval)**

**Verified accurate against live repository:**
- Frozen v1.10 (`654a615699f56612ae8e2ca1fb5bbb8887c152f2d871491512e22be252e43e3d`) preserved untouched.
- `db/runner/migrate-stage-b.mjs` defines `--phase stage-b-baseline` (`endSeq: 7`) and `--phase stage-b-008` (`endSeq: 9`); bare invocation or `--only` fails closed with exit `2`.
- All 9 Stage B `009` function names match `db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql` and `db/audits/sql/003_kms_maintenance_state_contract.sql` (`record_kms_pending_operation`, `get_kms_pending_operation`, `record_kms_retryable_failure`, `mark_kms_reconciliation_pending`, `complete_kms_pending_operation`, `list_due_kms_pending_operations`, `claim_kms_pending_retry`, `claim_kms_pending_reconciliation`, `get_kms_disposition_state`).
- Bootstrap `004` reads `KMS_REGISTRY_DB_PASSWORD` or `KMS_REGISTRY_DB_PASSWORD_FILE` (fails closed if both set).
- `scripts/provision-local-kms-verification-keys.mjs` emits `DEC-04` warning `"Stored public-key equality was NOT verified"`.
- `db/audits/sql/002_kms_verifier_transition_contract.sql` verifies all 4 transition functions, owner, `PUBLIC`, and `MAINTAIN`.
- Option B IoR wording replaces stale `"verbatim"`, and `D-01`/`D-02`/`B-01` preflights are accurately captured.

**Incorrect / inconsistent command documentation (must fix):**
- **`NEW-06` (§4.2 L121):** States *"`db/runner/migrate-stage-a.mjs` supports full `007`→`008` with the approved order or `--only` phase execution"*. **FALSE:** `db/runner/migrate-stage-a.mjs` L71–L75 exits `2` unless explicit `--phase stage-a-007 | stage-a-008` (or legacy `--only 007 | 008`) is passed; it does **not** run `007`→`008` in one call.
- **Minor consistency note (§4.2 code block):** Uses direct `psql -f` for Stage A `007`/`008` while prose immediately above says to use `node db/runner/migrate-stage-a.mjs --only 007` / `--only 008`. Align to `--phase stage-a-007` / `--phase stage-a-008`.
- **External `manifest.json` wording drift (`DOC-01`):** `manifest.json` `prerequisite_blocker` still says *"must be materialized verbatim from approved frozen baselines (W0-D2)"* — leave untouched until `APR-W0D2-01`.

---

## Section 8 — Previous Findings Reassessment

| Finding | Current Classification | Evidence / Notes |
|---|---|---|
| `D-01` Resolver ownership handoff | **UNRESOLVED** | Documented in `002` §5.3 with Options A/B/C; still no approved mechanism or bootstrap change. |
| `D-02` Resolver read path under `FORCE RLS` | **UNRESOLVED** | Documented in `002` §5.4 with R1/R2/R3; R1 `USING` predicate must also be specified (see §3). |
| `B-01` `pgvector` bootstrap dependency | **UNRESOLVED** | Fail-closed preflight added in `006` §2, but Dockerfile & `bootstrap/001` still have zero `pgvector` references. |
| `D-03` Global/platform-row RLS | **PARTIALLY RESOLVED** | `001` added `pol_security_audit_logs_owner_global` & `pol_bgjobs_owner_global`; `school_tenants` provisioning, `support_access_grants`, `platform_role_assignments`, and global auditor reads remain open. |
| `D-04` `outbox_events` relay/owner policy | **PARTIALLY RESOLVED** | `001` L259 added `pol_outbox_owner_controlled USING (true) WITH CHECK (true)` (fixes frozen `008` L359!); relay cross-tenant approval & `claimed_by` remain open. |
| `D-05` `internal_migrations` ACL-only / auditor context | **PARTIALLY RESOLVED** | Cleanly documented as ACL-only in `001` §4.1–§4.2; `001` still lacks explicit `pol_<table>_auditor_select` listing on ~15 tenant tables. |
| `D-06` `guardian_consent_records` revocation | **PARTIALLY RESOLVED** | Explicit `UPDATE (revoked_at)` grant written in `001` §6.2; trigger/clear-prevention rule still open. |
| `D-07` Base write posture (`divisions` etc.) | **PARTIALLY RESOLVED** | Contradiction in `001` L182 resolved to direct `SELECT, INSERT, UPDATE`; Gate 2 confirmation vs `004` functions open. |
| `D-08` `001` proposed columns/enums | **UNRESOLVED** | Open Gate 2 confirmation (`001` §12.2 item 2). |
| `D-09` Canonical `amount_minor` / no `batch_id` | **PARTIALLY RESOLVED** | `001`/`003` aligned and verified against `007`; `DB-CHG-003`/API wording still needs versioned correction (`DOC-01`). |
| `D-10` `student_external_ids` rotation grant | **PARTIALLY RESOLVED** | Column-level grant added in `003` §7.1; rotation trigger/Gate 2 approval open. |
| `D-11` `normalize_payment_ref` | **UNRESOLVED** | Fallback defined in `003` §4.4; Module 15 parity approval pending. |
| `D-12` `reference_id`, `academic_years.status`, `mig_003_*` | **UNRESOLVED** | Prose-only helper bodies (`INT-11`) & owner FORCE-RLS helper path remain open. |
| `D-13` `background_jobs` ownership | **PARTIALLY RESOLVED** | `001` owns, `003` verifies only; platform/maintenance worker policies open (`D-03`). |
| `D-14` `004` schema/functions | **UNRESOLVED** | Nullability/preflight fixed, **but** `NEW-02`, `INT-03`, `INT-04`, `NEW-05`, and GUC note remain. |
| `D-15` `005` schema/security | **PARTIALLY RESOLVED** | Append-only INSERT policy, `REVOKE ALL`, nullable register, and `app_event_consumer` SELECT fixed; `INT-05`–`INT-08` and domain decisions remain. |
| `D-16` `006` schema/security | **PARTIALLY RESOLVED** | Nullable register, `REVOKE ALL`, and `pol_sov_worker_*` fixed; `NEW-03`, `NEW-04`, `INT-09`, and domain decisions remain. |
| `D-17`/`DOC-01` Documentation consistency | **UNRESOLVED** | Verified stale refs still exist in `phase-4-implementation-strategy.md` L55 (`DB-CHG-006`/comms), `.agent/modules/communication.md` L4, `.agent/modules/iam.md` L24 (`auth_lookup_owner`), `docs/lock-order-inventory.yaml`, `DB-CHG-003` (`allocated_amount_minor`, `app_migrator`), and `manifest.json` (`"verbatim"`). |
| `NEW-01` `financial_operation_idempotency` silent legal-hold bypass | **NEW FINDING (CRITICAL)** | Missing `app_owner` `SELECT` policy under `FORCE RLS` defeats frozen `007`/`008` legal-hold checks. |
| `NEW-02` `004` `transition_semester_roster` PG syntax error | **NEW FINDING (HIGH)** | `DEFAULT NULL` before non-default `p_expected_version`. |
| `NEW-03` `006` `chk_ail_tier4` blocks `BLOCKED` log | **NEW FINDING (HIGH)** | `CHECK (privacy_tier <> 4)` contradicts Tier 4 audit logging. |
| `NEW-04` `006` `storage_object_versions` `legal_hold` mutability | **NEW FINDING (HIGH)** | Table-level `UPDATE` allows runtime/worker to clear `legal_hold`. |
| `NEW-05` `001`→`004` missing `app_owner` policies | **NEW FINDING (HIGH)** | `004` `SECURITY DEFINER` fns fail reading `001` prerequisite tables under `FORCE RLS`. |
| `NEW-06` Runbook v1.11 §4.2 L121 Stage A runner claim | **NEW FINDING (LOW/MEDIUM)** | `migrate-stage-a.mjs` requires `--phase` / `--only`; does not run full `007`→`008`. |

---

## Section 9 — Blocking and Non-Blocking Issues

- **Approval Blockers (make spec architecturally, security-wise, or functionally incorrect):**
  - `NEW-01` (`001` `financial_operation_idempotency` missing `app_owner` policy → legal-hold bypass in frozen `007`/`008`).
  - `NEW-02` (`004` `transition_semester_roster` invalid PG parameter order).
  - `NEW-03` (`006` `ai_interaction_logs` `CHECK (privacy_tier <> 4)` contradiction).
  - `NEW-04` (`006` `storage_object_versions` mutable `legal_hold`).
  - `NEW-05` (`001` missing `app_owner` RLS policies on tables read by `004` `app_writes.*`).
  - `D-01` + `D-02` (`002` unexecutable resolver ownership handoff & read-path RLS, including R1 `USING` predicate).
  - `INT-01` (`001` `tenant_role_permissions` `CASCADE` vs `RESTRICT`), `INT-04` (`004` 5 unwritable tables), `INT-05` (`005` route-stop FK omits `route_id`), `INT-06` (`005` undefined `next_thread_sequence`), `NEW-06` (`v1.11` L121 factual inaccuracy).
- **Materialization Blockers (prevent safe SQL authoring until decided):**
  - `D-03`–`D-08`, `D-09`–`D-13`, `D-14`–`D-16` open schema/function/policy decisions; `INT-02` (`verified_payments` provenance columns), `INT-03` (`fk_ac_grading_scale`), `INT-07` (`approval_history` single writer), `INT-08` (`approved_version_id` retention), `INT-11` (`mig_003_*` PL/pgSQL bodies).
- **Execution Blockers (infrastructure/deployment prerequisites):**
  - `B-01` (`pgvector` absent from `postgres18-pgsodium.Dockerfile` and `bootstrap/001`), plus `ADR-002` benchmark/dimension approval.
  - `AUTH-01` (`APR-W0D2-01` SQL materialization + `manifest.json` P1 resolution) and `AUTH-02` (`APR-RUN-01`/`WP-06` runtime verification).
- **Non-Blocking Risks (safe to handle during materialization/doc sync):**
  - `D-17`/`DOC-01` versioned documentation drift in derived/frozen neighborhood docs.
  - `INT-09` (`chk_oij_completed_text` clarity), `INT-10` (`BOOL_AND` confirmation), `INT-12` (garbled phrase `001` L363), `INT-13` (duplicate `app_runtime`), `INT-14` (`003` L232 wording), `005` redundant `FOR ALL` policy, `004` §6.1 `REVOKE ALL` defensive roles.

---

## Section 10 — Minimum Correction Plan

1. **Patch proposed specs (smallest targeted edits, no rewrites):**
   - `001`: add explicit `app_owner` policies for `financial_operation_idempotency` (`USING (true)` to match frozen `007`/`008` without tenant GUC) and for `004` prerequisite tables; resolve `INT-01`/`INT-12`/`INT-13`; add explicit `sec_compliance_auditor` policy pattern for granted tables.
   - `002`: once owner chooses `D-01` + `D-02`, record exact R1 `USING` predicate (`USING (true)` restricted to `NOLOGIN sec_trust_anchor_owner` + column-scoped `SELECT`, or `R2` helper).
   - `003`: expand `prevent_verified_payment_principal_mutation()` to cover `submission_id`, `payer_guardian_id`, `verified_at`, `verified_by_membership_id` (`INT-02`); fix `L232` wording (`INT-14`).
   - `004`: reorder `transition_semester_roster` parameters (`NEW-02`), add `grade_level_id` to `fk_ac_grading_scale` (`INT-03`), specify write paths for the 5 unwritable tables (`INT-04`), mandate `SET LOCAL` + reset for `app.roster_reopen_authorized`.
   - `005`: add `route_id` to `fk_sta_pickup_stop`/`dropoff_stop` (`INT-05`), resolve `next_thread_sequence` (`INT-06`), pick single `approval_history` writer (`INT-07`), clarify `approved_version_id` retention (`INT-08`).
   - `006`: fix `chk_ail_tier4` (`NEW-03`), isolate `legal_hold` from general `UPDATE` grants (`NEW-04`), clarify `chk_oij_completed_text` (`INT-09`).
   - `v1.11.proposed.md`: fix L121 `migrate-stage-a.mjs` claim (`NEW-06`) and align §4.2 code block to `--phase stage-a-007` / `--phase stage-a-008`.
2. **Project owner decisions required (cannot be inferred):**
   - `D-01` (Option A vs B) and `D-02` (R1 predicate vs R2) + separate versioned bootstrap/`001` change.
   - `B-01` (`pgvector` Dockerfile/bootstrap change + `ADR-002` dimension/index).
   - Unified `FORCE RLS` owner-policy standard (`app_owner` `USING (true)` vs tenant-predicated vs `app_controlled_writer`), `sec_compliance_auditor` tenant context, `D-03`–`D-16` open items.
3. **Separate later authorizations (do not conflate with Gate 2 spec approval):**
   - `APR-W0D2-01` (`AUTH-01`) for SQL materialization and `manifest.json` updates.
   - `APR-RUN-01`/`WP-06` (`AUTH-02`) for disposable PG 18 runtime verification (including legal-hold under `FORCE RLS` negative test!).
   - `DOC-01` (`D-17`) versioned updates to stale neighborhood docs.

---

## Section 11 — Final Recommendation

- **Should Gate 2 be approved?** **NO — `CHANGES REQUIRED`.**
- **Individually approvable specs right now:** **None** without applying the targeted fixes above (`v1.11.proposed.md` is closest — only `NEW-06` L121 needs fixing before it can be approved independently as a runbook revision).
- **Specifications requiring correction:** `001`, `002`, `003`, `004`, `005`, `006`, and `v1.11.proposed.md` (1-line fix).
- **Decisions required from project owner:** `D-01`, `D-02`, `B-01`, `D-03`–`D-16` (with `NEW-01` requiring confirmation of owner policy `USING (true)` on `financial_operation_idempotency` because frozen `007`/`008` cannot be edited).
- **What remains unauthorized:** SQL materialization, `manifest.json` edits, P1 removal, migration execution, runtime tests, frozen baseline edits, Stage 3 acceptance, Gate 2 closure, Wave 1 start, commits, and pushes.

---

*Read-only confirmation: Only `.agent/tasks/evidence/w0-kms-stage3-remediation/GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md` was created. Zero existing files, SQL migrations, manifests, frozen artifacts, Docker containers, databases, or Git state were modified. Static test `node scripts/verify-kms-stage3-static.mjs` was NOT re-run (read-only evidence cited from `12-correction-cycle-completion-report.md` only).*
