# Deliverable 13 — Targeted Correction Report (`W0-KMS-S3-REMEDIATION-001`)

**Task / Scope:** `W0-KMS-S3-REMEDIATION-001` — targeted Gate 2 correction cycle for proposed Stage B replacement specifications `001`–`006` and proposed Runbook v1.11 only.  
**Date:** 2026-12-27  
**Authority:** Explicit user instruction to apply the minimum correction plan in `GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md` §10 to the permitted proposed documents and evidence only; approved `MD-01`–`MD-08`, `DEC-01`–`DEC-07`; frozen `DB-CHG-007 v1.4.8`; frozen Stage A/B `007`–`009` SQL; bootstrap `001`–`004`.  
**Status:** **DOCUMENTATION CORRECTIONS APPLIED — ALL PROPOSED DOCUMENTS REMAIN `PROPOSED — PENDING APPROVAL`; GATE 2 NOT APPROVED; STAGE 3 BLOCKER REMAINS ACTIVE.**

---

## 1. Scope and Guardrails Actually Honored

Permitted and used:
- `docs/04-system-design/database/001-activity-3-2-base.proposed.md` through `006-db-chg-006-knowledge-ai-reporting-storage.proposed.md`
- `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md`
- Evidence deliverables under `.agent/tasks/evidence/w0-kms-stage3-remediation/` (`09` updated; `13`–`17` created)

Not performed (prohibited / unauthorized):
- No `.sql` file created or edited; in particular no `001`–`006` SQL materialization.
- No `db/migrations/stage-b-app/manifest.json` digest/status change; no P1 blocker removal.
- No migration runner, container, database, psql, audit, or runtime test execution.
- No change to frozen `DB-CHG-007 v1.4.8`, frozen Stage A/B `007`–`009` SQL, frozen runbook v1.10, `infra/redis/users.acl.template`, bootstrap SQL, Dockerfile/infra, `pgvector` installation, approved architecture/requirements, or derived `.agent` notes.
- No `APR-W0D2-01`, `APR-RUN-01`, `WP-06`, Wave 1, Gate 2 approval/closure, Stage 3 acceptance, commit, push, or publication.
- Synthetic/evidence-only content; no real student/guardian/staff/FAN data or secrets introduced.

Baselines/evidence consulted:
- `GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md` (§3–§11, especially §10 minimum correction plan and §11 final recommendation)
- `09-correction-traceability-matrix.md`, `10-unresolved-decision-register.md`, `11-cross-migration-integration-review.md`
- Frozen `DB-CHG-007 v1.4.8`, Stage A `007`/`008` and Stage B `007`/`008`/`009` SQL (read-only)
- `db/migrations/stage-b-app/manifest.json` (read-only)
- `db/runner/migrate-stage-a.mjs`, `db/runner/migrate-stage-b.mjs` (read-only flag/order inspection)
- Bootstrap `001`–`004` and `infra/docker/postgres18-pgsodium.Dockerfile` (read-only prerequisite evidence)
- `scripts/verify-kms-stage3-static.mjs` (executed only in its static verification mode)

---

## 2. Classification Key

| Classification | Meaning in this report |
|---|---|
| **CORRECTED — DOCUMENTATION** | Confirmed defect or gap fixed by targeted proposed-document edits; no SQL materialized. |
| **DOCUMENTED — OPEN GATE 2 DECISION** | Defect/ambiguity is now explicit, fail-closed, and assigned to an owner decision; cannot be resolved by drafting inference. |
| **DEFECT NOT PRESENT / RETAINED** | Evidence confirms the text matches the frozen source; retained unchanged and documented. |
| **PROTECTED CHANGE REQUIRED** | Resolution requires a separately approved versioned change to a protected artifact (bootstrap, Dockerfile, frozen SQL, manifest, or outside-scope docs). |
| **NOT RUN / BLOCKED** | Runtime/materialization verification not authorized or blocked by prerequisites; no pass claimed. |

---

## 3. Correction Matrix — All Review Findings

Exact review finding IDs from `GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md` §3–§10 are preserved below.

| Finding | Classification | Affected document / section | Correction applied, or reason unchanged | Evidence / remaining status |
|---|---|---|---|---|
| `NEW-01` (CRITICAL) — `001` `financial_operation_idempotency` under `FORCE RLS` has no `app_owner` policy, so frozen `007`/`008` legal-hold `EXISTS(...)` runs as `app_owner` and silently returns zero rows | **CORRECTED — DOCUMENTATION; OPEN GATE 2 CONFIRMATION** | `001` §5.3 table row, §3 RLS summary, §9.3, §12.2 | Added `pol_foi_owner_controlled FOR ALL TO app_owner USING (true) WITH CHECK (true)` for strictly NOLOGIN `app_owner`, plus `pol_foi_auditor_select FOR SELECT TO sec_compliance_auditor USING (<tenant predicate>)`. Documented why frozen `007` L812/L936 and `008` L146/L277 need this exception (no `app.current_tenant_id` in worker) | Review §3/§5.1/`NEW-01`; frozen `007`/`008` untouched; Gate 2 must explicitly approve the `USING (true)` exception; still open until approved |
| `NEW-02` (HIGH) — `004` `app_writes.transition_semester_roster(..., p_reason TEXT DEFAULT NULL, p_expected_version INTEGER)` is invalid PostgreSQL syntax | **CORRECTED — DOCUMENTATION** | `004` §5.2 function table | Reordered to `(..., p_expected_version INTEGER, p_reason TEXT DEFAULT NULL)`; marked `NEW-02` in text; valid PostgreSQL ordering | Review §4/§10; function body/signature still requires `D-14` Gate 2 confirmation |
| `NEW-03` (HIGH) — `006` `chk_ail_tier4 CHECK (privacy_tier <> 4)` blocks recording any `BLOCKED` Tier 4 attempt | **CORRECTED — DOCUMENTATION** | `006` §4.2 `ai_interaction_logs` | Changed to `CHECK (privacy_tier <> 4 OR (status = 'BLOCKED' AND input_tokens = 0 AND output_tokens = 0 AND cost_micros = 0 AND model_provider IS NULL AND model_id IS NULL))`; documented that this permits the blocked audit row only with zero model/token/cost and no provider/model | Review §4/§10; runtime non-invocation remains an application/worker control under `APR-RUN-01`/`WP-06` (`NOT RUN/BLOCKED`) |
| `NEW-04` (HIGH) — `006` `storage_object_versions` gives `app_runtime`/`app_event_consumer` table-level `UPDATE`, allowing `legal_hold` clearing | **CORRECTED — DOCUMENTATION; OPEN GATE 2 CONTRACT** | `006` §5 item 6, §6.1 grants, §6.2 RLS note | Removed table-level `UPDATE`; grants are `SELECT, INSERT` plus column-scoped `UPDATE (lifecycle_status, verified_at, archived_at, deleted_at, version, updated_at)` only. `legal_hold`, `retention_until`, and `object_lock_mode` are excluded. Proposed compliance-only `SECURITY DEFINER` function contract (not created/granted) and trigger guard reject non-owner changes/clearing; worker/runtime policies explicitly described | Review §4/§10; Gate 2 must approve compliance function/role/authorization contract; worker write path remains gated; no runtime verification claimed |
| `NEW-05` (HIGH) — `001` lacks `app_owner` policies on `tenant_memberships`, `school_settings`, `academic_years`, `sections`, `student_enrollments`, `staff_profiles` read by `004` `SECURITY DEFINER` `app_writes.*` under `FORCE RLS` | **CORRECTED — DOCUMENTATION; OPEN GATE 2 STANDARD** | `001` §3, §9.3; referenced by `004` §5.2/§7 | Added explicit owner-policy standard `pol_<table>_owner_controlled FOR ALL TO app_owner USING (<pred>) WITH CHECK (<pred>)` for tenant-scoped `001` tables, naming all `004` prerequisite tables and related base tables; documented owner exceptions | Review §5.1/`NEW-05`; Gate 2 must approve the unified owner-policy standard (or alternative approved tenant-context design); no bootstrap change made |
| `NEW-06` (LOW/MEDIUM) — Runbook v1.11 §4.2 L121 falsely claims `migrate-stage-a.mjs` supports full `007`→`008` in one invocation; code block used direct `psql -f` for Stage A | **CORRECTED — DOCUMENTATION** | Runbook v1.11 header/gate notice, revision summary, §4.2 prose and code block | Rewrote prose to require `--phase stage-a-007` / `--phase stage-a-008`, legacy `--only` only as alias, one phase per invocation, fail-closed exit `2` for bare/invalid/conflicting; changed code block to runner commands; removed false full-sequence claim and direct `psql -f` Stage A fallback | Review §7/§10; runbook remains `PROPOSED — PENDING APPROVAL`; frozen v1.10 untouched |
| `D-01` — `002` resolver ownership handoff (`ALTER FUNCTION ... OWNER TO sec_trust_anchor_owner`) lacks approved membership/`SET` path | **DOCUMENTED — OPEN GATE 2 DECISION; PROTECTED CHANGE REQUIRED** | `002` §5.3, §6, §9.1 item 1 | Recorded exact Option A grant contract `GRANT sec_trust_anchor_owner TO app_owner WITH INHERIT FALSE, SET TRUE` (syntax to verify at materialization), Option B Stage A security-owned handoff, Option C ownership change requiring `MD-03` reapproval; explicitly marked `D-01` unresolved | Review §8/§10; requires Gate 2 selection and separate versioned bootstrap/Stage A change; no membership grant applied |
| `D-02` — `002` resolver read path under `FORCE RLS` lacks `SELECT`/RLS on `tenant_memberships`/`school_tenants`; R1 predicate was underspecified | **DOCUMENTED — OPEN GATE 2 DECISION; PROTECTED CHANGE REQUIRED** | `002` §5.4, §6, §9.1 item 2; cross-refs `001` §3/§12.2, runbook §3 item 3 | Recorded exact R1 contract: column-scoped `SELECT` on `tenant_memberships (id, user_id, school_id, status)` and `school_tenants (id, status)` plus explicit `FOR SELECT` policies scoped only to NOLOGIN NOINHERIT `sec_trust_anchor_owner`, `USING (true)` on those exact tables/columns; explained a tenant-predicated policy returns zero rows at login; documented R2 approved controlled helper contract; preflight rejects broader `USING (true)` or `BYPASSRLS` | Review §3/`D-02`; **still OPEN** — Gate 2 must choose R1/R2/R3 and approve separate versioned bootstrap/`001` change; no SQL edit |
| `INT-01` — `001` `tenant_role_permissions` FK contradicted `CASCADE` vs `RESTRICT` in the same sentence | **CORRECTED — DOCUMENTATION** | `001` §5.3 `tenant_role_permissions` | Selected `ON DELETE RESTRICT` (tenant-scoped role lifecycle); removed contradictory `CASCADE` wording; marked Gate 2 confirmation | Review §4/§10 |
| `INT-02` — `003` `prevent_verified_payment_principal_mutation()` protected only `id`, `school_id`, `verified_amount_minor`, `currency_code`, leaving `submission_id`, `payer_guardian_id`, `verified_at`, `verified_by_membership_id` mutable by `app_runtime` | **CORRECTED — DOCUMENTATION** | `003` §6.1 item 4 | Expanded the trigger condition to reject changes to all principal/provenance columns: original four plus `submission_id`, `payer_guardian_id`, `verified_at`, `verified_by_membership_id`; kept operational status/allocation updates governed by §4.2 | Review §4/§10; exact trigger body still materialization-stage |
| `INT-03` — `004` `fk_ac_grading_scale (school_id, grading_scale_id)` omitted `grade_level_id`, allowing cross-grade scale binding | **CORRECTED — DOCUMENTATION** | `004` §4.2 `grading_scales`, `assessment_components` | Added `UNIQUE (school_id, grade_level_id, id)` on `grading_scales`; changed FK to `(school_id, grade_level_id, grading_scale_id) → public.grading_scales(school_id, grade_level_id, id) MATCH SIMPLE ON DELETE RESTRICT` | Review §4/§10 |
| `INT-04` — `004` five setup/exam tables (`section_subjects`, `periods`, `timetable_slots`, `supplementary_exams`, `external_exam_records`) had runtime DML revoked and no write function | **CORRECTED — DOCUMENTATION; OPEN GATE 2 BOUNDARY** | `004` §3, §5.2 coverage-gap paragraph, §6.1 function revokes | Specified proposed sixth controlled function `app_writes.manage_academic_setup(p_school_id UUID, p_actor_membership_id UUID, p_setup_type TEXT, p_record_id UUID, p_payload JSONB, p_expected_version INTEGER DEFAULT NULL)` covering only those five setup/exam tables with owner/`SECURITY DEFINER`/tenant-context/role/version/outbox/lock-order contract; documented alternative folding into existing functions or explicit least-privilege direct DML under Gate 2; **no auto-grant** and direct runtime DML remains revoked | Review §4/§10; `D-14` Gate 2 must approve exact boundary; tables remain unwritable until approved |
| `INT-05` — `005` route-stop FKs omitted `route_id`, allowing pickup/dropoff stop from a different route | **CORRECTED — DOCUMENTATION** | `005` §4.4 `route_stops`, `student_transport_assignments` | Added `UNIQUE (school_id, route_id, id)` on `route_stops`; changed `fk_sta_pickup_stop`/`fk_sta_dropoff_stop` to include `route_id` and reference `(school_id, route_id, id) MATCH SIMPLE` | Review §4/§10 |
| `INT-06` — `005` `enforce_message_sequence()` referenced undefined `public.next_thread_sequence(UUID)` | **CORRECTED — DOCUMENTATION** | `005` §5 item 2; §9.2 table | Removed dangling helper reference; mandated parent `conversation_threads` row lock (`SELECT ... FOR UPDATE`) plus `COALESCE(MAX(thread_sequence),0)+1` computation in same transaction before insert; function may verify max+1 under the lock; unique constraint rejects duplicates | Review §4/§10 |
| `INT-07` — `005` `approval_history` had both trigger insert and direct runtime `INSERT` grant (double-insert/forge risk) | **CORRECTED — DOCUMENTATION; OPEN GATE 2 MECHANICS** | `005` §3 write posture, §4.2 `approval_requests`, §5 item 3, §6.1 grants, §6.2 policies | Chose single authoritative writer: `public.record_approval_history()` (`SECURITY DEFINER`, owner `app_owner`, fixed `SET search_path = pg_catalog, pg_temp`, `AFTER UPDATE OF status` trigger) inserts immutable history in same transaction when status changes; `app_runtime` gets `SELECT` only on `approval_history` (no INSERT/UPDATE/DELETE grant or policy). Documented exact actor/version derivation and fail-closed invalid-GUC behavior | Review §4/§10; exact trigger/`FOR SHARE` version-lock mechanics remain Gate 2 confirmation (`D-15`) |
| `INT-08` — `005` `chk_ar_approved_only` allowed `approved_version_id` retention on non-`APPROVED` statuses | **CORRECTED — DOCUMENTATION** | `005` §4.2 `approval_requests` | Replaced with `chk_ar_approved_only CHECK ((status = 'APPROVED' AND approved_version_id IS NOT NULL) OR (status <> 'APPROVED' AND approved_version_id IS NULL))`; noted historical retention outside `APPROVED` is not proposed and would require versioned approval | Review §4/§10; confirm at Gate 2 if retention is ever intended |
| `INT-09` — `006` `chk_oij_completed_text` boolean was inverted/unclear | **CORRECTED — DOCUMENTATION** | `006` §4.1 `ocr_ingestion_jobs` | Rewrote to `CHECK ((status IN ('QUEUED','PROCESSING','FAILED') AND extracted_text IS NULL AND review_status = 'PENDING') OR (status = 'COMPLETED' AND (review_status = 'PENDING' OR extracted_text IS NOT NULL)))`; documented only completed jobs may hold text, non-completed/failed remain `PENDING`/NULL, review requires completed job with non-null text | Review §4/§10 |
| `INT-10` — `002` `BOOL_AND(revoked_at IS NULL)` marks family `REVOKED` when false | **DEFECT NOT PRESENT — RETAINED** | `002` §4 | Confirmed verbatim match to frozen physical design §13.1; not a defect in `002`; added classification note in `002` §4 | Review §4; Gate 2 confirmation only; unchanged behavior |
| `INT-11` — `003` `mig_003_*` helpers remain prose-only, not exact PL/pgSQL bodies | **DOCUMENTED — OPEN MATERIALIZATION REVIEW** | `003` §5.5, §9/§11 | Added explicit note that exact PL/pgSQL bodies (locking, `pg_temp`, counter upsert/idempotency) remain materialization-stage deliverables requiring review before SQL authoring (`D-12`/`INT-11` unresolved) | Review §4/§10; `NOT MATERIALIZED` |
| `INT-12` — `001` §11 garbled list item wording | **CORRECTED — DOCUMENTATION** | `001` §11 | Reworded to separate `DB-CHG-003` objects from `internal_migrations.migration_batch_progress` ownership (`001` creates it; `003` consumes/verifies only per `MD-07`) | Review §4/§10 |
| `INT-13` — duplicate `app_runtime` in `staff_profiles`/`guardian_profiles` SELECT grant lists | **CORRECTED — DOCUMENTATION** | `001` §5.2/§6.2 table rows | Removed duplicate `app_runtime` entries; each role listed once | Review §4/§10 |
| `INT-14` — `003` §6.2 wording inaccurate about `007` trigger drop/recreate | **CORRECTED — DOCUMENTATION** | `003` §6.2 | Reworded to state `007` drops legacy `trg_pa_immutable_batch_identity`, creates `trg_pa_immutable_batch_and_amount` and `trg_pa_enforce_same_tx_batch`, and drops/recreates `trg_pa_block_delete`/`trg_pa_block_truncate`; `trg_pa_require_payable_invoice` remains | Review §4/§10; compatibility verified |
| Missing explicit `sec_compliance_auditor` RLS policy pattern on ~15 `001` tenant tables | **CORRECTED — DOCUMENTATION; OPEN GATE 2** | `001` §3, §9.3 | Added auditor policy standard `pol_<table>_auditor_select FOR SELECT TO sec_compliance_auditor USING (<pred>)` and enumerated the granted tables; clarified tenant context/global auditor limits | Review §6/§10; `D-05` confirmation remains open |
| `001` `school_tenants` provisioning and `support_access_grants` platform/tenant policy gaps | **DOCUMENTED — OPEN GATE 2** | `001` §5.2 `support_access_grants`, §9.3 `school_tenants`, §12.2 item 3 | Documented root/provisioning policy predicate and that new-tenant insert requires approved provisioning context; documented `support_access_grants` platform-runtime tenant context vs separate policy open; no silent grant | Review §3/§6/§10; `D-03` open |
| `001` `backup_verification_logs` auditor `INSERT` anomaly | **DOCUMENTED — OPEN GATE 2** | `001` §9.3 | Noted grant matrix lists `SELECT, INSERT` for `sec_compliance_auditor`; confirmation needed whether `INSERT` is intended or should be `SELECT`-only (least privilege) | Review §3/§6/§10; not changed |
| `005` redundant `pol_<T>_runtime_write FOR ALL` runtime policy | **CORRECTED — DOCUMENTATION** | `005` §3, §6.2 | Replaced with explicit `pol_<T>_runtime_select`, `pol_<T>_runtime_insert`, `pol_<T>_runtime_update`; no blanket runtime `FOR ALL`; DELETE remains ungranted/no delete policy | Review §3/§10 |
| `005` guardian `notification_delivery_logs.recipient_id → tenant_memberships` assumption excludes guardians without membership | **DOCUMENTED — OPEN GATE 2** | `005` §4.3 `notification_delivery_logs`; §9.2 | Explicitly states proposal does not assume every guardian has a `tenant_memberships` row; FK is valid only if Gate 2 confirms membership-only recipient model; external/guardian recipients need separately approved recipient model/table or nullable polymorphic contract | Review §3/§4; `D-15` open |
| `004` §6.1 `REVOKE ALL` missing defensive roles; `003`/`004`/`005`/`006` function/table defensive revokes | **CORRECTED — DOCUMENTATION** | `001` §3; `003` §7.1; `004` §6.1; `005` §6.1; `006` §6.1 | Added `sec_compliance_auditor` and `kms_registry_provisioner` to `REVOKE ALL` lists where missing; function revokes updated consistently; no `TRUNCATE` anywhere | Review §3/§10; partial / full per diff evidence |
| `D-17` / `DOC-01` stale derived/frozen-neighborhood docs (`.agent/modules/communication.md`, `phase-4-implementation-strategy.md`, `.agent/modules/iam.md`, `academics.md`, `lock-order-inventory.yaml`, frozen `DB-CHG-003`/API wording, manifest `"verbatim"`) | **PROTECTED/VERSIONED DOCUMENTATION CHANGE REQUIRED — NOT EDITED** | Outside permitted edit scope; referenced in proposed specs §9/§11 | Left unchanged because prohibited by this cycle's scope; recorded for future approved versioned correction | Review §7/§8; `D-17`/`DOC-01` open, not a blocker to the targeted doc corrections but must be resolved for downstream consistency |
| `B-01` (CRITICAL EXECUTION BLOCKER) — `pgvector` absent from `postgres18-pgsodium.Dockerfile` and `bootstrap/001_extensions_and_schemas.sql` | **OPEN — PROTECTED CHANGE REQUIRED; DOCUMENTED FAIL-CLOSED** | `006` §2/§4.2/§9.2; Runbook v1.11 §2/§3/§5.1; `001`/bootstrap read-only evidence | Retained and strengthened `006` preflight: assert `to_regtype('vector')`/installed extension before any DDL/audit row; documented separate approved Dockerfile/bootstrap install, dimension approval (`vector(1536)` placeholder), and `ADR-002` HNSW/IVFFlat benchmark evidence; fail closed `42704`/`23514` if missing | Review §3/§5.1/§8; **Dockerfile/bootstrap untouched**; `006` remains blocked until separate approved change; no execution |

---

## 4. Issues Verified as Evidence-Resolvable vs Not Drafting-Resolvable

**Resolved by targeted proposed-document correction (no policy inference):**
- `NEW-01`, `NEW-02`, `NEW-03`, `NEW-04`, `NEW-05`, `NEW-06`; `INT-01`–`INT-09` (except `INT-10` retained as confirmed non-defect), `INT-12`–`INT-14`, auditor-policy documentation, `school_tenants`/`support_access_grants` documentation, `backup_verification_logs` note, `005` `FOR ALL` policy, guardian recipient open note, defensive revokes, runbook runner flags/code block.

**Evidence-resolvable wording/clarity items only (not policy approval):**
- `INT-10` retained matching frozen physical design; `INT-11` exact PL/pgSQL bodies deferred to materialization review; `NEW-04`/`INT-04`/`INT-07`/`INT-08` exact contracts need Gate 2 confirmation of the proposed option.

**Not resolvable by drafting alone (owner/Gate 2 or separate protected approvals required):**
- `D-01`/`D-02` resolver ownership handoff and read path (separate versioned bootstrap/`001` change; exact R1 predicate proposed but not authorized).
- `D-03`–`D-16` schema/security/business policy confirmations and open contracts.
- `B-01` `pgvector` image/bootstrap change, embedding dimension, and index benchmark.
- `D-17`/`DOC-01` versioned documentation corrections outside edit scope.
- `AUTH-01` (`APR-W0D2-01`) SQL materialization/manifest updates; `AUTH-02` (`APR-RUN-01`/`WP-06`) runtime verification; `AUTH-03` Gate 2 spec/runbook approval/freeze.

---

## 5. Files Modified / Unmodified

**Modified (uncommitted working-tree documentation only):**
- `docs/04-system-design/database/001-activity-3-2-base.proposed.md`
- `docs/04-system-design/database/002-db-chg-002-session-families.proposed.md`
- `docs/04-system-design/database/003-db-chg-003-admissions-finance.proposed.md`
- `docs/04-system-design/database/004-db-chg-004-academics-attendance.proposed.md`
- `docs/04-system-design/database/005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md`
- `docs/04-system-design/database/006-db-chg-006-knowledge-ai-reporting-storage.proposed.md`
- `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md`

**Evidence updated/created:**
- `09-correction-traceability-matrix.md` (current hashes/verification + §6 review correction mapping)
- `13-targeted-correction-report.md` (this file)
- `14-cross-migration-security-review.md`
- `15-open-decisions-and-protected-changes.md`
- `16-independent-migration-readiness-report.md`
- `17-correction-cycle-completion-report.md`

**Unmodified (verified hashes/working tree):**
- `db/migrations/stage-b-app/manifest.json` — `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48`
- Frozen `DB-CHG-007 v1.4.8` — `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb`
- Stage B `007` / `008` / `009` SQL and Stage A `007` / `008` SQL — all hashes verified unchanged (see `17`)
- Frozen runbook v1.10 — `654a615699f56612ae8e2ca1fb5bbb8887c152f2d871491512e22be252e43e3d`
- `infra/redis/users.acl.template` — `2f8d091086b8ceb24a13e40ab806122ee3a86713ba038ac53cbabf1ae4e350bb`
- Bootstrap SQL, Dockerfile/infra, `scripts/verify-kms-stage3-static.mjs`, `.agent` review file, approved baselines

---

## 6. Verification Performed (Summary)

Actual commands and outputs are recorded in `17-correction-cycle-completion-report.md`:

- `node scripts/verify-kms-stage3-static.mjs` — **PASSED** (30 `PASS` lines + final success line; exit `0`).
- Unresolved drafting marker scan — **0 matches** (grep exit `1` = no matches).
- Migration dependency/reference static checks — **17/17 PASS**, exit `0`.
- Documented-command vs runner-flag static checks — **11/11 PASS**, exit `0`.
- Protected artifact SHA-256 checks — **9/9 MATCH**, exit `0`, plus no working-tree diff on protected paths.
- Manifest `001`–`006` `sha256: null` + `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` — **6/6 PASS**, exit `0`.
- Proposed status markers + zero SQL `001`–`006` files — **8/8 PASS**, exit `0`.

**NOT RUN / BLOCKED:** SQL materialization, migration execution, database/container startup, runtime security tests, audits, Gate 2 approval, Stage 3 acceptance, commit/push.
