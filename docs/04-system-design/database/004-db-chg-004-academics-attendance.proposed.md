# 004 — DB-CHG-004 Academics, Assessment & Attendance (Option B IoR Replacement Baseline)

> **STATUS: `PROPOSED — PENDING APPROVAL` (Phase 2 documentation/specification only; no `.sql` file, manifest digest change, migration execution, or runtime claim is authorized).**

> **S5 Conditional Revision Notice (2026-12-27):** Checkpoint 1 decision for Batch F (Report 27) conditionally approved the `004` schema direction, `R-02` as a **database-state approved amendment/reopen record validated under lock in the same transaction** (plain client-settable GUC authorization rejected), and `INT-04` as the **sixth controlled function** `app_writes.manage_academic_setup(...)` covering all five setup/exam tables. This remains a **proposed** specification: it is **not** Gate 2 approval, Runbook v1.11 approval, `AUTH-01`, `AUTH-02`, or Stage 3 acceptance. Required owner confirmations (`B-DOM-01`, `B-SEC-04`, `B-DB-02`) remain **PENDING / NOT OBTAINED**; Batch A owner-policy approval is a prerequisite.

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Baseline Slot:** Stage B manifest seq `4` — `db/migrations/stage-b-app/004_db_chg_004.sql`  
**Manifest Identity:** `DB-CHG-004` / `1.0.0`  
**Predecessor:** `DB-CHG-003` / `1.0.0` (`FP_DB_CHG_003`)  
**Fingerprints:** `FP_DB_CHG_003` → `FP_DB_CHG_004`  
**Domain / Wave:** Wave 2 — Academic Management (Module 3) & Attendance Management (Module 4)  
**Date:** 2026-12-26

---

## 1. Provenance and Lineage (Option B IoR Replacement Baseline)

- **Option B Implementation-of-Record (IoR) Replacement Baseline** under approved `MD-01`/`MD-02`/`MD-08`; **not** recovered historical frozen SQL bytes.
- Reuses manifest slot `4`, file name `004_db_chg_004.sql`, identity `DB-CHG-004` / `1.0.0`, predecessor `DB-CHG-003` / `1.0.0`, and fingerprints `FP_DB_CHG_003` → `FP_DB_CHG_004`.
- Historical frozen bytes are unavailable (`manifest.json` entry 4 `sha256: null`, `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`).
- **Approved conflict resolution honored (`MD-08`, Wave 2 domain split):** `004` owns Academics & Attendance (`section_subjects`, academic assignments, grading/assessments/marks, rosters, supplementary/external exams, timetable/periods, attendance sessions/records/audit). Collaboration/workflow/notifications/transport/facilities are deferred to `005`; Knowledge/AI/Reporting/storage to `006`.
- **Approved guardrails honored:** `FRESH_DB_CHG_003` still applies — `004` must not create any of the five forbidden closure/hold/signing objects listed in §8. No SQL file, manifest change, or migration execution occurs in Phase 2.
- **Authority gap stated explicitly:** No APPROVED — FROZEN `DB-CHG-004` schema or Part 3 API specification was located in `docs/` or `.agent/`. The approved sources fix table/entity names, composite FKs, attendance uniqueness, roster ownership, grading-chain invariants, and the existence of five `app_writes.*` controlled-write functions; all concrete column sets, status enums, trigger bodies, index names, and controlled-write signatures below are **proposed for Gate 2 approval**.

### 1.1 Authoritative Sources Consulted

- `docs/04-system-design/database/physical-database-design-and-migration.md` v1.4.1 — §6.4 exhaustive composite FK register (Academics/Attendance rows), §6.1–§6.2 nullable/MATCH SIMPLE rules, §7 attendance integrity/uniqueness, §4–§5 privilege/RLS conventions.
- `docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md` v1.3 — Module 3/4 entities, `BR-003`, `BR-005`, `BR-009`, `BR-010`, `BR-011`.
- `docs/02-domain-analysis/business-process-flows.md` v1.3 — `BP-002` attendance, `BP-004` versioned academic approval, `BP-005` semester roster lifecycle.
- `docs/05-implementation/phase-4-implementation-strategy.md` v1.1, `docs/06-testing/verification-and-test-harness-plan.md` v1.3, `docs/05-implementation/coding-standards-and-contract-generation.md` v1.4 — Wave 2 scope, five `app_writes.*` controlled-write functions, `+1` version invariant, Levels 1–9 lock order, direct-write bypass denial.
- `docs/lock-order-inventory.yaml` v1.0.0 — Levels 2–4 and 7–9 (canonical-table divergence noted in §9).
- `.agent/modules/academics.md`, `.agent/modules/attendance.md` — derived notes only (not authority); confirm `BR-009`/`BR-010`/`BR-011` and attendance invariants.
- Approved proposed replacement specs `001-activity-3-2-base.proposed.md`, `002-db-chg-002-session-families.proposed.md`, `003-db-chg-003-admissions-finance.proposed.md` for prerequisite table/key names.
- `db/bootstrap/001_extensions_and_schemas.sql`, `db/bootstrap/002_roles_and_privileges.sql`, `db/runner/migrate-stage-b.mjs`, `db/migrations/stage-b-app/manifest.json`.

---

## 2. Execution Contract (Specification — NOT EXECUTED)

When later materialized and authorized under separate `APR-W0D2-01`:

1. `BEGIN; SET LOCAL ROLE app_owner; SET LOCAL lock_timeout = '10s'; SET LOCAL statement_timeout = '5min';`
2. `SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));`
3. Assert `session_user = 'svc_migrator_login'` and `current_user = 'app_owner'`.
4. Post-lock revalidation (fail closed `42501`/`23514`/`42P01`):
   - `internal_migrations.migration_audit_logs` exists, owned by `app_owner`; latest committed row is exactly `DB-CHG-003` / `1.0.0` with `metadata_jsonb->>'post_fingerprint' = 'FP_DB_CHG_003'`; no `DB-CHG-004` row exists.
   - Stage B `001`–`003` prerequisite tables exist and are owned by `app_owner`: `school_tenants`, `academic_years`, `semesters`, `divisions`, `grade_levels`, `sections`, `subjects`, `staff_profiles`, `students`, `student_enrollments`, `tenant_memberships`, `outbox_events`, `background_jobs`; and `internal_migrations.migration_batch_progress`.
   - `auth` schema owner is `sec_trust_anchor_owner`; `004` makes no changes in `auth`.
   - No `DB-CHG-004` target objects pre-exist (`section_subjects`, `academic_assignments`, `periods`, `grading_scales`, `timetable_slots`, `assessment_components`, `assessments`, `student_marks`, `semester_rosters`, `supplementary_exams`, `external_exam_records`, `attendance_sessions`, `attendance_records`, `attendance_audit_logs`, proposed `app_writes.*` functions, or helpers in §5).
   - The five `FRESH_DB_CHG_003` forbidden objects remain absent (because frozen `007` has not run yet).
   - Audit-only role `sec_compliance_auditor` has schema `USAGE` on `internal_migrations`; no `app_migrator` role or grants exist (`MD-04`).
5. Apply DDL in dependency order (§§4–7): prerequisite base object checks → `periods`/`section_subjects`/`academic_assignments` → grading/assessment tables → roster/exam tables → timetable → attendance tables/audit → triggers/functions → ownership/grants/RLS.
6. Insert exactly one atomic audit row (§8) and `COMMIT;`.

Any failed assertion aborts the whole transaction with no partial DDL and no audit row. `004` is a fresh-install baseline path; it does not backfill non-empty legacy academic/attendance tables (those require separately approved staged migration procedures).

---

## 3. Global Table/Object Rules Applied by `004`

- **Schema/owner:** all `public.*` tables and `app_writes.*` functions/helpers owned by `app_owner`; no object created/changed in `auth` or `internal_migrations`.
- **Identifiers/timestamps/money:** entity PKs `UUID PRIMARY KEY DEFAULT uuidv7()`; `TIMESTAMPTZ` UTC; no monetary columns in this domain; `NUMERIC` is used only for scores/weights.
- **Tenant isolation:** every table carries `school_id UUID NOT NULL REFERENCES public.school_tenants(id) ON DELETE RESTRICT`; every table defines `UNIQUE (school_id, id)`; tenant-to-tenant relationships use composite `(school_id, target_id)` FKs; only global entities (`users.id`, `school_tenants.id`) use single-column FKs.
- **RLS:** `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY` on every tenant table, with fail-closed tenant predicate:
  `school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`.
  Policies: `pol_<table>_runtime_select FOR SELECT TO app_runtime USING (pred)`; `pol_<table>_owner_controlled FOR ALL TO app_owner USING (pred) WITH CHECK (pred)` (so `SECURITY DEFINER` functions owned by `app_owner` remain subject to tenant isolation; **Batch A conditionally approved owner-policy direction, Report 27, prerequisite to `004` materialization; subject to `B-SEC-01`/`B-SEC-04`/`B-DB-02`**); `pol_<table>_auditor_select FOR SELECT TO sec_compliance_auditor USING (pred)` only where listed. No `BYPASSRLS` and no `USING (true)` policy is proposed for `004` tables; exact owner-policy/optional-writer design remains subject to `B-SEC-04`/`B-DB-02`; an `app_controlled_writer` ownership/policy alternative would require a new versioned decision, not a silent fallback.
- **Direct write posture (Batch F conditionally approved):** `app_runtime` receives **no** direct `INSERT`, `UPDATE`, `DELETE`, or `TRUNCATE` on protected academic/attendance tables; mutations go through the `app_writes.*` controlled-write functions (§5.2): the five domain functions plus the approved **sixth** function `app_writes.manage_academic_setup(p_school_id UUID, p_actor_membership_id UUID, p_setup_type TEXT, p_record_id UUID, p_payload JSONB, p_expected_version INTEGER DEFAULT NULL)` covering the five setup/exam tables (`section_subjects`, `periods`, `timetable_slots`, `supplementary_exams`, `external_exam_records`). No optional direct-DML alternative is approved; direct runtime `INSERT`/`UPDATE` remains revoked on those five tables. Select-only grants follow each table. No `TRUNCATE` grants anywhere; no `DELETE` grants to runtime; no grants to retired `app_migrator` or nonexistent `auth_lookup_owner`.
- **Composite FK `MATCH SIMPLE`:** `fk_assignment_section_subject`, `fk_attendance_section_subject`, `fk_timetable_slot_section_subject`, and other nullable-subject FKs explicitly use `MATCH SIMPLE`; never `MATCH FULL`.
- **Append-only helpers:** `public.prevent_append_only_mutation()` is inherited from `001` and reused unchanged where stated.

---

## 4. New Tables — Concrete Proposed DDL Contracts

All package columns below are **NOT NULL by default**; every column that is optional/conditionally present is explicitly marked `*(nullable)*` in its table definition. SQL authoring must follow these markers exactly (especially lifecycle timestamps, review fields, override/reason fields, and optional foreign-key references) and must not treat the absence of a marker as permission to invent a different nullability; conversely, any column marked nullable must be nullable in DDL. Every table includes `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` and, where mutable, `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` (not repeated per row for brevity). `version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1)` is included where listed and is the optimistic-concurrency/ETag source (`+1` invariant).

### 4.1 Academic Structure, Assignment, Periods, Scales & Timetable

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.section_subjects` *(DOM-CHG-001 registered)* | `id UUID PK DEFAULT uuidv7()`; `school_id`; `academic_year_id`; `section_id`; `subject_id`; `version INTEGER`; `created_at`/`updated_at`. `UNIQUE (school_id, id)`; `UNIQUE (school_id, academic_year_id, section_id, subject_id)` (required as parent key for assignment/assessment/attendance FKs); index `(school_id, academic_year_id, section_id)`, `(school_id, subject_id)`. FKs: `fk_ss_section (school_id, academic_year_id, section_id) → public.sections(school_id, academic_year_id, id) ON DELETE RESTRICT`; `fk_ss_subject (school_id, subject_id) → public.subjects(school_id, id) ON DELETE RESTRICT`. |
| `public.academic_assignments` | `id UUID PK`; `school_id`; `staff_id`; `academic_year_id`; `section_id`; `subject_id UUID` *(nullable)*; `assignment_type TEXT NOT NULL CHECK (assignment_type IN ('HOMEROOM','SUBJECT'))`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVOKED'))`; `revoked_at TIMESTAMPTZ` *(nullable)*; `version`; `created_by_membership_id`; `created_at`/`updated_at`. `UNIQUE (school_id, id)`. FKs: `fk_aa_staff (school_id, staff_id) → public.staff_profiles(school_id, id)`; `fk_aa_section (school_id, academic_year_id, section_id) → public.sections(school_id, academic_year_id, id)`; `fk_assignment_section_subject FOREIGN KEY (school_id, academic_year_id, section_id, subject_id) REFERENCES public.section_subjects(school_id, academic_year_id, section_id, subject_id) MATCH SIMPLE`; `fk_aa_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. CHECK `chk_aa_type_subject`: `(assignment_type = 'HOMEROOM' AND subject_id IS NULL) OR (assignment_type = 'SUBJECT' AND subject_id IS NOT NULL)`; CHECK `chk_aa_revoked_consistent`: `(status = 'ACTIVE' AND revoked_at IS NULL) OR (status = 'REVOKED' AND revoked_at IS NOT NULL)`. Proposed uniqueness: `uq_aa_active_homeroom UNIQUE (school_id, academic_year_id, section_id) WHERE assignment_type = 'HOMEROOM' AND status = 'ACTIVE'`; `uq_aa_active_subject UNIQUE (school_id, academic_year_id, section_id, subject_id) WHERE assignment_type = 'SUBJECT' AND status = 'ACTIVE'`; indexes `(school_id, staff_id)`, `(school_id, academic_year_id, section_id)`. |
| `public.periods` *(proposed new table; required by §7 `period_id`; not in §6.4 register — Gate 2 open)* | `id UUID PK`; `school_id`; `academic_year_id`; `name TEXT NOT NULL`; `sequence INTEGER NOT NULL CHECK (sequence >= 1)`; `start_time TIME NOT NULL`; `end_time TIME NOT NULL`; `is_active BOOLEAN NOT NULL DEFAULT TRUE`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, academic_year_id, id)`, `UNIQUE (school_id, academic_year_id, sequence)`. FK `fk_periods_year (school_id, academic_year_id) → public.academic_years(school_id, id)`; CHECK `chk_periods_time CHECK (end_time > start_time)`. Index `(school_id, academic_year_id, sequence)`. |
| `public.grading_scales` *(entity in conceptual v1.3; no DDL in physical design — proposed)* | `id UUID PK`; `school_id`; `grade_level_id`; `name TEXT NOT NULL`; `scale_type TEXT NOT NULL CHECK (scale_type IN ('NUMERIC','DESCRIPTIVE'))`; `grade_bands_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `is_default BOOLEAN NOT NULL DEFAULT FALSE`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED'))`; `version`; timestamps. `UNIQUE (school_id, id)`, **`UNIQUE (school_id, grade_level_id, id)`** (parent key for grade-level-bound component FK), `UNIQUE (school_id, grade_level_id, name)`; partial unique `uq_grading_scales_default ON (school_id, grade_level_id) WHERE is_default AND status = 'ACTIVE'`; FK `fk_gs_grade_level (school_id, grade_level_id) → public.grade_levels(school_id, id)`. |
| `public.timetable_slots` *(entity in conceptual v1.3; no DDL/register row in physical design — proposed)* | `id UUID PK`; `school_id`; `academic_year_id`; `semester_id`; `section_id`; `subject_id UUID` *(nullable)*; `period_id UUID` *(nullable)*; `staff_id UUID` *(nullable)*; `day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7)`; `room_label TEXT` *(nullable)*; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_ts_semester (school_id, academic_year_id, semester_id) → public.semesters(school_id, academic_year_id, id)`; `fk_ts_section (school_id, academic_year_id, section_id) → public.sections(school_id, academic_year_id, id)`; `fk_ts_section_subject FOREIGN KEY (school_id, academic_year_id, section_id, subject_id) REFERENCES public.section_subjects(school_id, academic_year_id, section_id, subject_id) MATCH SIMPLE`; `fk_ts_subject (school_id, subject_id) → public.subjects(school_id, id)`; `fk_ts_period (school_id, academic_year_id, period_id) → public.periods(school_id, academic_year_id, id) MATCH SIMPLE`; `fk_ts_staff (school_id, staff_id) → public.staff_profiles(school_id, id) MATCH SIMPLE`. Proposed unique `CREATE UNIQUE INDEX uq_timetable_slot_section_day_period ON public.timetable_slots (school_id, academic_year_id, section_id, day_of_week, period_id) NULLS NOT DISTINCT`; index `(school_id, staff_id, day_of_week)`. |

### 4.2 Grading Chain: `assessment_components` → `assessments` → `student_marks`

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.assessment_components` | `id UUID PK`; `school_id`; `grade_level_id`; `subject_id UUID` *(nullable per physical register)*; `grading_scale_id` *(proposed link to grading_scales)*; `code TEXT NOT NULL`; `name TEXT NOT NULL`; `component_type TEXT NOT NULL CHECK (component_type IN ('CA','MIDTERM','FINAL','DESCRIPTIVE','OTHER'))`; `weight_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (weight_percent >= 0 AND weight_percent <= 100)`; `max_score NUMERIC(8,2) NOT NULL CHECK (max_score > 0)`; `sort_order INTEGER NOT NULL DEFAULT 0`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED'))`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_ac_grade_level (school_id, grade_level_id) → public.grade_levels(school_id, id)`; `fk_ac_subject (school_id, subject_id) → public.subjects(school_id, id) MATCH SIMPLE`; **`fk_ac_grading_scale (school_id, grade_level_id, grading_scale_id) → public.grading_scales(school_id, grade_level_id, id) MATCH SIMPLE ON DELETE RESTRICT`** (binds grading scale to the same grade level, preventing cross-grade scale assignment; nullable `grading_scale_id` uses `MATCH SIMPLE`). Proposed unique `CREATE UNIQUE INDEX uq_ac_grade_subject_code ON public.assessment_components (school_id, grade_level_id, subject_id, code) NULLS NOT DISTINCT`; index `(school_id, grade_level_id, subject_id, status)`. |
| `public.assessments` | `id UUID PK`; `school_id`; `academic_year_id`; `semester_id`; `section_id`; `subject_id`; `component_id`; `title TEXT NOT NULL`; `assessment_date DATE` *(nullable)*; `max_score NUMERIC(8,2) NOT NULL CHECK (max_score > 0)`; `status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','LOCKED'))`; `version`; `created_by_membership_id`; timestamps. `UNIQUE (school_id, id)`; `UNIQUE (school_id, academic_year_id, id)` (parent key required by `student_marks` FK). FKs: `fk_as_semester (school_id, academic_year_id, semester_id) → public.semesters(school_id, academic_year_id, id)`; `fk_as_section_subject (school_id, academic_year_id, section_id, subject_id) → public.section_subjects(school_id, academic_year_id, section_id, subject_id)`; `fk_as_component (school_id, component_id) → public.assessment_components(school_id, id)`; `fk_as_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. Index `(school_id, semester_id, section_id, subject_id)`, `(school_id, component_id)`. |
| `public.student_marks` | `id UUID PK`; `school_id`; `academic_year_id`; `assessment_id`; `student_enrollment_id`; `score NUMERIC(8,2)` *(nullable)*; `descriptive_value TEXT` *(nullable; KG/descriptive rubric)*; `mark_status TEXT NOT NULL DEFAULT 'SCORED' CHECK (mark_status IN ('SCORED','EXAM_ABSENT','EXCUSED'))`; `is_override BOOLEAN NOT NULL DEFAULT FALSE`; `override_reason TEXT` *(nullable; required only when is_override true)*; `version`; `entered_by_membership_id`; `created_at`/`updated_at`. `UNIQUE (school_id, id)`; `UNIQUE (school_id, assessment_id, student_enrollment_id)` (one mark per enrollment/assessment). FKs: `fk_sm_assessment (school_id, academic_year_id, assessment_id) → public.assessments(school_id, academic_year_id, id)`; `fk_sm_enrollment (school_id, academic_year_id, student_enrollment_id) → public.student_enrollments(school_id, academic_year_id, id)`; `fk_sm_entered_by (school_id, entered_by_membership_id) → public.tenant_memberships(school_id, id)`. CHECK `chk_sm_score_nonnegative CHECK (score IS NULL OR score >= 0)`; CHECK `chk_sm_status_value CHECK ((mark_status = 'SCORED' AND (score IS NOT NULL OR descriptive_value IS NOT NULL)) OR (mark_status IN ('EXAM_ABSENT','EXCUSED') AND score IS NULL AND descriptive_value IS NULL))`; CHECK `chk_sm_override_reason CHECK (is_override = FALSE OR (override_reason IS NOT NULL AND btrim(override_reason) <> ''))`. Index `(school_id, student_enrollment_id)`, `(school_id, assessment_id)`. |

### 4.3 Semester Rosters & External/Supplementary Exams

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.semester_rosters` | `id UUID PK`; `school_id`; `academic_year_id`; `semester_id`; `section_id`; `status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PENDING_APPROVAL','APPROVED','PUBLISHED','REOPENED'))`; `version`; `approved_at TIMESTAMPTZ` *(nullable)*; `published_at TIMESTAMPTZ` *(nullable)*; `reopened_at TIMESTAMPTZ` *(nullable)*; `reopened_by_membership_id UUID` *(nullable)*; `reopen_reason TEXT` *(nullable)*; timestamps. `UNIQUE (school_id, id)`; `UNIQUE (school_id, academic_year_id, semester_id, section_id)` (one roster per semester/section). FKs: `fk_sr_semester (school_id, academic_year_id, semester_id) → public.semesters(school_id, academic_year_id, id)`; `fk_sr_section (school_id, academic_year_id, section_id) → public.sections(school_id, academic_year_id, id)`; `fk_sr_reopened_by (school_id, reopened_by_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`. Index `(school_id, status)`, `(school_id, academic_year_id, section_id)`. |
| `public.supplementary_exams` | `id UUID PK`; `school_id`; `student_enrollment_id`; `subject_id` *(proposed; new composite FK not in §6.4 register)*; `exam_date DATE`; `max_score NUMERIC(8,2) NOT NULL CHECK (max_score > 0)`; `score NUMERIC(8,2)` *(nullable)*; `result_status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (result_status IN ('SCHEDULED','COMPLETED','ABSENT','CANCELLED'))`; `result_recorded_at TIMESTAMPTZ` *(nullable)*; `version`; timestamps. `UNIQUE (school_id, id)`; proposed `UNIQUE (school_id, student_enrollment_id, subject_id)` (confirm retake policy at Gate 2). FKs: `fk_se_enrollment (school_id, student_enrollment_id) → public.student_enrollments(school_id, id)`; `fk_se_subject (school_id, subject_id) → public.subjects(school_id, id)`. CHECK `chk_se_score_bounds CHECK (score IS NULL OR (score >= 0 AND score <= max_score))`. Separate from `student_marks`; never overwrites internal semester marks. |
| `public.external_exam_records` | `id UUID PK`; `school_id`; `student_enrollment_id`; `exam_type TEXT NOT NULL CHECK (btrim(exam_type) <> '')` *(e.g. Grade 6/8/12 national; exact enum open Gate 2)*; `exam_year INTEGER NOT NULL CHECK (exam_year >= 1900)`; `registration_number TEXT` *(nullable)*; `result_score NUMERIC(8,2)` *(nullable)*; `grade_label TEXT` *(nullable)*; `result_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; `version`; timestamps. `UNIQUE (school_id, id)`; `UNIQUE (school_id, student_enrollment_id, exam_type, exam_year)`. FK `fk_eer_enrollment (school_id, student_enrollment_id) → public.student_enrollments(school_id, id)`. CHECK `chk_eer_score_nonnegative CHECK (result_score IS NULL OR result_score >= 0)`. Separate from and must not overwrite internal `student_marks`. |

### 4.4 Attendance Tables

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.attendance_sessions` | `id UUID PK`; `school_id`; `academic_year_id`; `section_id`; `session_type TEXT NOT NULL CHECK (session_type IN ('DAILY','SUBJECT'))`; `session_date DATE NOT NULL` *(physical design calls this column `date`; exact name open Gate 2)*; `subject_id UUID` *(nullable)*; `period_id UUID` *(nullable)*; `session_sequence INTEGER NOT NULL DEFAULT 1 CHECK (session_sequence > 0)`; `recorded_by_membership_id`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_att_section (school_id, academic_year_id, section_id) → public.sections(school_id, academic_year_id, id)`; `fk_attendance_section_subject FOREIGN KEY (school_id, academic_year_id, section_id, subject_id) REFERENCES public.section_subjects(school_id, academic_year_id, section_id, subject_id) MATCH SIMPLE`; `fk_att_period (school_id, academic_year_id, period_id) → public.periods(school_id, academic_year_id, id) MATCH SIMPLE` *(proposed FK)*; `fk_att_recorder (school_id, recorded_by_membership_id) → public.tenant_memberships(school_id, id)`. CHECK `chk_att_session_type_shape`: `(session_type = 'DAILY' AND subject_id IS NULL AND period_id IS NULL AND session_sequence = 1) OR (session_type = 'SUBJECT' AND subject_id IS NOT NULL)`. **Uniqueness per physical §7/BR-011:** daily partial unique `CREATE UNIQUE INDEX uq_attendance_session_daily ON public.attendance_sessions (school_id, academic_year_id, section_id, session_date) WHERE session_type = 'DAILY'`; subject partial unique `CREATE UNIQUE INDEX uq_attendance_session_subject ON public.attendance_sessions (school_id, academic_year_id, section_id, session_date, subject_id, period_id, session_sequence) NULLS NOT DISTINCT WHERE session_type = 'SUBJECT'`. Index `(school_id, academic_year_id, section_id, session_date)`. |
| `public.attendance_records` | `id UUID PK`; `school_id`; `session_id`; `student_enrollment_id`; `status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT','LATE','EXCUSED'))` *(persisted enum proposed; `UNMARKED` is rejected, never persisted)*; `note TEXT` *(nullable)*; `recorded_by_membership_id`; `version`; `marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; timestamps. `UNIQUE (school_id, id)`; `UNIQUE (school_id, session_id, student_enrollment_id)` (one record per enrollment/session). FKs: `fk_ar_session (school_id, session_id) → public.attendance_sessions(school_id, id)`; `fk_ar_enrollment (school_id, student_enrollment_id) → public.student_enrollments(school_id, id)`; `fk_ar_recorder (school_id, recorded_by_membership_id) → public.tenant_memberships(school_id, id)`. Index `(school_id, student_enrollment_id)`, `(school_id, session_id)`. |
| `public.attendance_audit_logs` *(append-only)* | `id UUID PK`; `school_id`; `session_id`; `attendance_record_id`; `student_enrollment_id`; `old_status TEXT`; `new_status TEXT NOT NULL`; `changed_by_membership_id`; `change_reason TEXT NOT NULL CHECK (btrim(change_reason) <> '')`; `changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; `created_at`. No `updated_at`/`deleted_at`. `UNIQUE (school_id, id)`. FKs: `fk_aal_session (school_id, session_id) → public.attendance_sessions(school_id, id)`; `fk_aal_record (school_id, attendance_record_id) → public.attendance_records(school_id, id)`; `fk_aal_enrollment (school_id, student_enrollment_id) → public.student_enrollments(school_id, id)`; `fk_aal_actor (school_id, changed_by_membership_id) → public.tenant_memberships(school_id, id)`. Append-only bindings in §5; index `(school_id, session_id, changed_at DESC)`, `(school_id, attendance_record_id, changed_at DESC)`. |

### 4.5 Roster Amendment / Reopen State Record (`R-02`, Proposed Exact Contract)

**Batch F conditionally approved direction (Report 27):** replace client-settable authorization GUCs with a database-state approved amendment/reopen record validated and locked in the same transaction as the controlled write. The following exact schema/lifecycle is proposed for Gate 2/owner confirmation (`B-DOM-01`, `B-SEC-04`, `B-DB-02`):

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.semester_roster_amendments` *(new; proposed)* | `id UUID PK DEFAULT uuidv7()`; `school_id`; `academic_year_id`; `semester_id`; `section_id`; `roster_id`; `status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','APPROVED','REJECTED','EXPIRED','REVOKED','CONSUMED'))`; `reason TEXT NOT NULL CHECK (btrim(reason) <> '')`; `requested_by_membership_id`; `requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; `decided_at TIMESTAMPTZ` *(nullable)*; `approved_by_membership_id` *(nullable)*; `approved_at TIMESTAMPTZ` *(nullable)*; `expires_at TIMESTAMPTZ` *(nullable)*; `revoked_at TIMESTAMPTZ` *(nullable)*; `revoked_by_membership_id` *(nullable)*; `consumed_at TIMESTAMPTZ` *(nullable)*; `consumed_by_membership_id` *(nullable)*; `version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1)`; timestamps. `UNIQUE (school_id, id)`; partial unique `CREATE UNIQUE INDEX uq_rra_one_open_per_roster ON public.semester_roster_amendments (school_id, roster_id) WHERE status IN ('REQUESTED','APPROVED')`. FKs: `fk_rra_roster (school_id, roster_id) → public.semester_rosters(school_id, id) ON DELETE RESTRICT`; `fk_rra_semester (school_id, academic_year_id, semester_id) → public.semesters(school_id, academic_year_id, id)`; `fk_rra_section (school_id, academic_year_id, section_id) → public.sections(school_id, academic_year_id, id)`; `fk_rra_requester (school_id, requested_by_membership_id) → public.tenant_memberships(school_id, id)`; `fk_rra_approver (school_id, approved_by_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`; `fk_rra_revoker (school_id, revoked_by_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`; `fk_rra_consumer (school_id, consumed_by_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`. CHECK `chk_rra_status_shape`: `(status = 'REQUESTED' AND decided_at IS NULL AND approved_by_membership_id IS NULL AND approved_at IS NULL AND expires_at IS NULL AND revoked_at IS NULL AND revoked_by_membership_id IS NULL AND consumed_at IS NULL AND consumed_by_membership_id IS NULL) OR (status = 'APPROVED' AND decided_at IS NOT NULL AND approved_by_membership_id IS NOT NULL AND approved_at IS NOT NULL AND expires_at IS NOT NULL AND expires_at > approved_at AND revoked_at IS NULL AND consumed_at IS NULL) OR (status = 'REJECTED' AND decided_at IS NOT NULL AND approved_by_membership_id IS NULL AND approved_at IS NULL AND expires_at IS NULL AND revoked_at IS NULL AND consumed_at IS NULL) OR (status = 'EXPIRED' AND decided_at IS NOT NULL AND approved_by_membership_id IS NOT NULL AND approved_at IS NOT NULL AND expires_at IS NOT NULL AND expires_at <= NOW() AND consumed_at IS NULL) OR (status = 'REVOKED' AND decided_at IS NOT NULL AND approved_by_membership_id IS NOT NULL AND approved_at IS NOT NULL AND expires_at IS NOT NULL AND revoked_at IS NOT NULL AND revoked_by_membership_id IS NOT NULL AND consumed_at IS NULL) OR (status = 'CONSUMED' AND decided_at IS NOT NULL AND approved_by_membership_id IS NOT NULL AND approved_at IS NOT NULL AND expires_at IS NOT NULL AND consumed_at IS NOT NULL AND consumed_by_membership_id IS NOT NULL)`. Index `(school_id, roster_id, status, expires_at)`. |

**Lifecycle and validation contract (fail-closed; exact trigger/function bodies finalized at authorized SQL authoring):**
- Transitions only: `REQUESTED → APPROVED | REJECTED | EXPIRED`; `APPROVED → REVOKED | EXPIRED | CONSUMED`; `REJECTED`/`EXPIRED`/`REVOKED`/`CONSUMED` terminal (no reopen of a record; a new request is required). Expiry is evaluated as `status = 'APPROVED' AND expires_at <= NOW()`; expired/revoked/consumed records never authorize writes. Trigger/function must reject invalid transitions with `23514` and enforce `version = OLD.version + 1`.
- Approver/actor validation: only an active `tenant_memberships` row (`status = 'ACTIVE'`) in the same `school_id` with an approved Director/Admin role/assignment (exact role codes/assignment mapping subject to `B-DOM-01`) may approve/reject/revoke; `requested_by_membership_id` and `approved_by_membership_id` must be validated members of the same tenant; no cross-tenant actor/roster. `approved_by_membership_id`, `approved_at`, `expires_at` are set at approval; `expires_at` is bounded (exact maximum duration policy pending `B-DOM-01`; default proposal: approval requires a finite future `expires_at`).
- Authorization check for locked-roster writes: `student_marks` insert/update when the roster `status` is not `'OPEN'` (i.e., `PENDING_APPROVAL`, `APPROVED`, `PUBLISHED`; `REOPENED` is authorized by its validated reopen state/record) requires an `APPROVED` record matching the exact `(school_id, academic_year_id, semester_id, section_id, roster_id)`, `expires_at > NOW()`, `revoked_at IS NULL`, `consumed_at IS NULL`, with `approved_by_membership_id` an active authorized Director/Admin membership; the writing controlled function must `SELECT ... FOR UPDATE`/`FOR SHARE` the record row in the same transaction in canonical lock order (after academic year/semester locks, before/with roster/mark locks) and never relies on a GUC. The trigger revalidates the record row under lock; absent/expired/revoked/wrong-roster record raises `23514`. Plain client-settable GUCs (`app.roster_reopen_authorized` or any alternative session/transaction setting) are **removed and never trusted**; a client setting can neither authorize nor bypass.
- On `PUBLISHED → REOPENED` via `app_writes.transition_semester_roster`, require a valid `APPROVED` record for that roster, lock it, set roster `reopen_reason`/`reopened_by_membership_id`/`reopened_at`, and mark the record `CONSUMED` with `consumed_at`/`consumed_by_membership_id` in the same transaction (so a reopen cannot occur without an approved database state record and cannot be reused).
- No direct runtime DML on this table; `SELECT` only to `app_runtime` and `sec_compliance_auditor` under tenant RLS; all mutations via approved `app_writes.*` controlled functions owned by `app_owner`; fail-closed policy/owner standard per §3/§6.

---

## 5. Triggers, Functions, Constraints and Controlled-Write Security

### 5.1 Domain Triggers (Proposed Executable Names/Bodies)

All functions below `LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp`, owned by `app_owner`, fully schema-qualified, explicit `USING ERRCODE`.

1. **`public.enforce_weighted_component_sum() RETURNS TRIGGER`** — bound as `CREATE CONSTRAINT TRIGGER trg_ac_weight_sum_100 AFTER INSERT OR UPDATE OR DELETE ON public.assessment_components DEFERRABLE INITIALLY DEFERRED FOR EACH ROW`. Implements `BR-009`: for the affected `(school_id, grade_level_id, subject_id)` group, resolve `grade_levels.level_number` and active `grading_scales.scale_type`; when the grade is numeric Grades 1–12 (`level_number BETWEEN 1 AND 12`) and scale is `NUMERIC`, assert `COALESCE(SUM(weight_percent) FILTER (WHERE status = 'ACTIVE'), 0) = 100`; otherwise (KG/descriptive) do not enforce weight-sum. Violation raises `23514`. *(Grouping/exact KG level representation and whether the sum is per subject or per grade open Gate 2.)*
2. **`public.enforce_semester_roster_transition() RETURNS TRIGGER`** — `BEFORE UPDATE OF status ON public.semester_rosters FOR EACH ROW`. Allows only `OPEN → PENDING_APPROVAL`, `PENDING_APPROVAL → APPROVED`, `APPROVED → PUBLISHED`, `PUBLISHED → REOPENED`, `REOPENED → PENDING_APPROVAL` (same-state no-op policy open Gate 2; proposed reject as `23514` unless a separately approved idempotent no-op rule applies). For `PUBLISHED → REOPENED`, requires a locked-validated `APPROVED` `semester_roster_amendments` record for the same roster/tenant/year/semester/section with `expires_at > NOW()`, `revoked_at IS NULL`, `consumed_at IS NULL`, `NEW.reopen_reason` non-empty and `NEW.reopened_by_membership_id IS NOT NULL`; sets `reopened_at = NOW()` if null and marks the record `CONSUMED` (`consumed_at = NOW()`, `consumed_by_membership_id = NEW.reopened_by_membership_id`, `+1 version`) in the same transaction. `APPROVED`/`PUBLISHED` set `approved_at`/`published_at`. Enforce `NEW.version = OLD.version + 1` on every status transition (and let controlled function supply `OLD.version`). Any other edge raises `23514`. Only `app_writes.transition_semester_roster` writes the roster/amendment record; Module 14 workflow emits events only (`BR-010`). No GUC-based authorization is accepted.
3. **`public.enforce_student_mark_rules() RETURNS TRIGGER`** — `BEFORE INSERT OR UPDATE ON public.student_marks FOR EACH ROW`. Validates: enrollment `academic_year_id`/`section_id` matches the assessment's `academic_year_id`/`section_id`; if `score IS NOT NULL`, asserts `NEW.score <= assessment.max_score`; if a `semester_rosters` row for `(school_id, academic_year_id, semester_id, section_id)` is not `'OPEN'` (proposed lock set `PENDING_APPROVAL`/`APPROVED`/`PUBLISHED`, plus `REOPENED` permitted only via its validated reopen state/record; `BP-005` locks pending/approved/published), reject mark changes with `23514` **unless** an `APPROVED` `public.semester_roster_amendments` row exists for the exact `(school_id, academic_year_id, semester_id, section_id, roster_id)` with `expires_at > NOW()`, `revoked_at IS NULL`, `consumed_at IS NULL`, approved by an active Director/Admin tenant membership in the same tenant, and the row has been locked/validated in the same transaction by the controlled write. **`R-02` database-state authorization (Batch F conditionally approved, Report 27):** plain client-settable GUCs — including the prior proposed `app.roster_reopen_authorized` — are **rejected/removed and never trusted**; the trigger treats any GUC/session setting as irrelevant and relies solely on the locked database-state amendment record plus active authorized actor/membership/roster validation. The trigger re-reads the record `FOR KEY SHARE` under the controlled function's lock and rejects absent/expired/revoked/wrong-roster/unapproved records with `23514`; because `app_runtime` has no direct DML grant on `student_marks` or `semester_roster_amendments`, a client cannot self-authorize. Raises `23514` on violation. Exact row-lock/trigger body and role mapping pending `B-DOM-01`/`B-SEC-04`/`B-DB-02` and Gate 2.
4. **`public.log_attendance_record_change() RETURNS TRIGGER`** — `AFTER UPDATE OF status ON public.attendance_records FOR EACH ROW`. Requires non-empty `current_setting('app.attendance_change_reason', true)` and a valid `current_setting('app.current_membership_id', true)::uuid`; inserts an immutable `public.attendance_audit_logs` row with `OLD.status`, `NEW.status`, session/enrollment IDs, actor and reason; if reason/actor missing raises `23514` (fail closed, no update allowed). Initial inserts are not audited; corrections always are. Post-window authorization (`BP-002`: after configurable window only Director/Admin) is enforced by `app_writes.record_attendance_session` using `school_settings.settings_jsonb` proposed key `attendance.edit_window_minutes` (exact key/authorization open Gate 2).
5. **`public.prevent_append_only_mutation()`** (from `001`) — bound to `public.attendance_audit_logs` as `trg_aal_no_update_delete BEFORE UPDATE OR DELETE FOR EACH ROW` and `trg_aal_no_truncate BEFORE TRUNCATE FOR EACH STATEMENT`. No direct DML grants on this table to runtime roles.
6. **Attendance VALIDATION trigger (proposed)** — `public.validate_attendance_record_context() RETURNS TRIGGER`, `BEFORE INSERT OR UPDATE ON public.attendance_records FOR EACH ROW`: asserts the referenced enrollment's `academic_year_id`/`section_id` matches its session's academic year/section; rejects unknown/inconsistent context with `23514`. (`BR-011` one-record-per-session/enrollment is enforced by the unique constraint in §4.4.)

### 5.2 Six `app_writes.*` Controlled-Write Functions (Batch F Conditionally Approved Direction — Gate 2 Open)

The approved Wave 2 materials require **all five** domain `app_writes.*` `SECURITY DEFINER` functions, `+1 version` invariant, and Levels 1–9 lock order. Batch F Checkpoint 1 (Report 27) conditionally approved **`INT-04` = the sixth controlled function** `app_writes.manage_academic_setup(...)` covering all five setup/exam tables. The following contracts remain proposed specifications subject to `B-DOM-01`/`B-SEC-04`/`B-DB-02` owner confirmations and Gate 2 approval; all are owned by `app_owner`, live in schema `app_writes` (owned by `app_owner`), `SECURITY DEFINER`, `SET search_path = pg_catalog, pg_temp`, `REVOKE ALL ... FROM PUBLIC, app_owner, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner; GRANT EXECUTE ... TO app_runtime;`. Each function verifies `app.current_tenant_id = p_school_id`, verifies `app.current_membership_id` is an ACTIVE `tenant_memberships` member of that tenant with appropriate role/assignment (application role check via `BR-003`), revalidates caller `session_user = 'svc_api_login'` boundary (or approved PgBouncer-authenticated service context), acquires row locks in canonical lock order (L2 school/tenant, L3 `academic_years`/`semesters`, L4 `users`/`students`/`student_enrollments`/`staff_profiles`, L7 `sections`/`assessments`/`semester_rosters`/`semester_roster_amendments`/marks, L8 `attendance_sessions`/`attendance_records`, L9 `outbox_events`; never financial L5/L6 tables), enforces `version = p_expected_version` with `If-Match` semantics or `p_expected_version IS NULL` with `If-None-Match: *` create semantics, increments `version` by exactly `+1` on update, appends required `security_audit_logs`/`outbox_events` rows where the operation demands them, and returns the committed row/version. **`R-02` rule:** no function sets or trusts a client-settable GUC for authorization; reopening/amendment uses the locked database-state `semester_roster_amendments` record.

| Function | Responsibility / tables written | Status / note |
|---|---|---|
| `app_writes.upsert_academic_assignment(p_school_id UUID, p_actor_membership_id UUID, p_assignment_id UUID, p_staff_id UUID, p_academic_year_id UUID, p_section_id UUID, p_subject_id UUID, p_assignment_type TEXT, p_expected_version INTEGER DEFAULT NULL)` | Creates/updates `academic_assignments` (HOMEROOM/SUBJECT, revocation, `+1 version`, lock checks, advisory collision check for active assignment uniqueness); validates staff/section/subject tenant parent and `MATCH SIMPLE` semantics. | Proposed contract; Gate 2 open. |
| `app_writes.manage_assessment_plan(p_school_id UUID, p_actor_membership_id UUID, p_grading_scale_id UUID, p_component_id UUID, p_assessment_id UUID, p_payload JSONB, p_expected_version INTEGER DEFAULT NULL)` | Aggregate write for `grading_scales`/`assessment_components`/`assessments` (weighted NUMERIC vs DESCRIPTIVE, weight-sum invariant deferred until commit, `DRAFT`/`PUBLISHED` assessment state, `+1 version`). | Proposed contract; exact splitting/boundary remains Gate 2. |
| `app_writes.record_student_marks(p_school_id UUID, p_actor_membership_id UUID, p_assessment_id UUID, p_marks JSONB, p_expected_version INTEGER DEFAULT NULL, p_amendment_id UUID DEFAULT NULL)` | Upserts `student_marks` for enrollments; validates roster not locked (`OPEN`) unless a valid `APPROVED` unexpired `semester_roster_amendments` record is supplied/locked/validated (`p_amendment_id` matched by tenant/year/semester/section/roster; reject expired/revoked/consumed/wrong-roster with `23514`), assessment size/component, `EXAM_ABSENT`/`EXCUSED` flags, scores, override reason, `+1 version` per mark/assessment; lock order L3 academic year/semester → L7 amendment record/roster/assessment/marks (no GUC authorization, no L8 lock if not needed). | Proposed contract; `p_amendment_id` added for `R-02`; Gate 2/`B-DOM-01`/`B-SEC-04`. |
| `app_writes.transition_semester_roster(p_school_id UUID, p_actor_membership_id UUID, p_roster_id UUID, p_target_status TEXT, p_expected_version INTEGER, p_reason TEXT DEFAULT NULL, p_amendment_id UUID DEFAULT NULL)` | Validates `BR-010` ownership, completeness (all active enrollments have marks or explicit absence/excused flags for required subjects), transitions `semester_rosters` only through §5.1 allowed edges, validates/consumes the locked `APPROVED` `semester_roster_amendments` record on `PUBLISHED → REOPENED`, records reopen reason/actor, `+1 version`, emits approval/publish outbox where approved. **Parameter order (`NEW-02`):** non-defaulted `p_expected_version INTEGER` precedes defaulted `p_reason`/`p_amendment_id` (valid PostgreSQL signature). | Proposed contract; `p_amendment_id` added for `R-02`; Gate 2/`B-DOM-01`/`B-SEC-04`. |
| `app_writes.record_attendance_session(p_school_id UUID, p_actor_membership_id UUID, p_session_id UUID, p_session_payload JSONB, p_records JSONB, p_expected_version INTEGER DEFAULT NULL, p_reason TEXT DEFAULT NULL)` | Creates/updates `attendance_sessions` + `attendance_records` atomically under DAILY/SUBJECT uniqueness; enforces `If-None-Match: *` create vs `If-Match` update, explicit `UNMARKED` rejection (`23514`/`22023`, never persisted), post-window Director/Admin rule + mandatory `p_reason` for corrections (sets validated actor/reason context for audit trigger; no client authorization GUC), `+1 version`, no outbox dependency on Telegram. | Proposed contract; Gate 2 open. |
| **`app_writes.manage_academic_setup(p_school_id UUID, p_actor_membership_id UUID, p_setup_type TEXT, p_record_id UUID, p_payload JSONB, p_expected_version INTEGER DEFAULT NULL)`** | **Approved sixth function (`INT-04`, Batch F direction):** controlled create/update for exactly the five setup/exam tables: `section_subjects` (`SECTION_SUBJECT`), `periods` (`PERIOD`), `timetable_slots` (`TIMETABLE_SLOT`), `supplementary_exams` (`SUPPLEMENTARY_EXAM`), `external_exam_records` (`EXTERNAL_EXAM_RECORD`). `p_setup_type` limited to exact enumerated discriminants (reject any other/unknown with `22023`); validates allowed columns/FKs/unique constraints/tenant parents/`MATCH SIMPLE`, canonical lock order (L3 academic year/semester, L4 student_enrollments/staff, L7 section_subjects/periods/timetable_slots/assessments, supplementary/external exam rows as applicable, L9 outbox where required), `+1 version` on update, no overwrite of `student_marks`, exact ACL/revoke/grant per §6.1; subject to `B-DOM-01`/`B-SEC-04`/`B-DB-02` and Gate 2 exact body/enum review. | **Conditionally approved direction (`INT-04`); direct-DML alternative rejected; exact contract/body at Gate 2.** |

**Coverage and fail-closed rule (`INT-04`):** all five setup/exam tables (`section_subjects`, `periods`, `timetable_slots`, `supplementary_exams`, `external_exam_records`) are covered exclusively by `app_writes.manage_academic_setup(...)`. The previously listed optional direct-runtime-DML alternative is **not approved** and is removed; `app_runtime` retains `SELECT` only (no direct `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE`). If the exact sixth-function contract/enum/body is not approved before materialization, those five tables remain unwritable and `004` materialization fails closed.

### 5.3 Uniqueness / `MATCH SIMPLE` Assertions to Verify in Materialization

- Daily sessions unique on `(school_id, academic_year_id, section_id, session_date)` where `session_type = 'DAILY'`.
- Subject sessions unique with `NULLS NOT DISTINCT` on `(school_id, academic_year_id, section_id, session_date, subject_id, period_id, session_sequence)` where `session_type = 'SUBJECT'`.
- `fk_assignment_section_subject` and `fk_attendance_section_subject` remain `MATCH SIMPLE`; `DAILY`/`HOMEROOM` rows with `subject_id IS NULL` bypass the composite subject FK while CHECK constraints require non-null `subject_id` for `SUBJECT` operations.
- One `attendance_records` row per `(school_id, session_id, student_enrollment_id)` and one `student_marks` row per `(school_id, assessment_id, student_enrollment_id)`.

---

## 6. Ownership, Grants, and RLS Matrix

### 6.1 Ownership & Table/Function Grants (Proposed Executable Contracts)

```sql
-- Ownership (all tables/functions created by 004)
ALTER TABLE public.section_subjects, public.academic_assignments, public.periods,
  public.grading_scales, public.timetable_slots, public.assessment_components,
  public.assessments, public.student_marks, public.semester_rosters,
  public.semester_roster_amendments,
  public.supplementary_exams, public.external_exam_records,
  public.attendance_sessions, public.attendance_records,
  public.attendance_audit_logs
  OWNER TO app_owner;

REVOKE ALL ON TABLE public.section_subjects, public.academic_assignments, public.periods,
  public.grading_scales, public.timetable_slots, public.assessment_components,
  public.assessments, public.student_marks, public.semester_rosters,
  public.semester_roster_amendments,
  public.supplementary_exams, public.external_exam_records,
  public.attendance_sessions, public.attendance_records,
  public.attendance_audit_logs
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime,
       app_outbox_relay, app_maintenance, app_controlled_writer,
       sec_compliance_auditor, kms_registry_provisioner;

-- Read-only runtime access to protected domain tables; no direct DML/TRUNCATE
GRANT SELECT ON TABLE public.section_subjects, public.academic_assignments, public.periods,
  public.grading_scales, public.timetable_slots, public.assessment_components,
  public.assessments, public.student_marks, public.semester_rosters,
  public.semester_roster_amendments,
  public.supplementary_exams, public.external_exam_records,
  public.attendance_sessions, public.attendance_records,
  public.attendance_audit_logs
  TO app_runtime;

GRANT SELECT ON TABLE public.section_subjects, public.academic_assignments, public.periods,
  public.grading_scales, public.timetable_slots, public.assessment_components,
  public.assessments, public.student_marks, public.semester_rosters,
  public.semester_roster_amendments,
  public.supplementary_exams, public.external_exam_records,
  public.attendance_sessions, public.attendance_records,
  public.attendance_audit_logs
  TO sec_compliance_auditor;

-- Controlled-write functions (all five domain contracts per §5.2 plus INT-04 approved sixth function; exact signatures/body at Gate 2)
REVOKE ALL ON FUNCTION app_writes.upsert_academic_assignment(UUID, UUID, UUID, UUID, UUID, UUID, UUID, TEXT, INTEGER)
  FROM PUBLIC, app_owner, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner;
-- ...same exact revoke pattern for manage_assessment_plan, record_student_marks(UUID, UUID, UUID, JSONB, INTEGER, UUID), transition_semester_roster(UUID, UUID, UUID, TEXT, INTEGER, TEXT, UUID), and record_attendance_session...
REVOKE ALL ON FUNCTION app_writes.manage_academic_setup(UUID, UUID, TEXT, UUID, JSONB, INTEGER)
  FROM PUBLIC, app_owner, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner;
GRANT EXECUTE ON FUNCTION app_writes.upsert_academic_assignment(UUID, UUID, UUID, UUID, UUID, UUID, UUID, TEXT, INTEGER) TO app_runtime;
-- ...same execute grant for the other four domain functions and the INT-04 sixth function below...
GRANT EXECUTE ON FUNCTION app_writes.manage_academic_setup(UUID, UUID, TEXT, UUID, JSONB, INTEGER) TO app_runtime;
```

No `DELETE`/`TRUNCATE` grants to runtime/workers; append-only `attendance_audit_logs` grants no UPDATE/DELETE/TRUNCATE; no direct runtime DML on any table including the five setup/exam tables and `semester_roster_amendments`; no `app_migrator` grants. `app_event_consumer` has no direct domain-table grants in this proposal (outbox payload consumption only); confirm at Gate 2 if any read-model consumer needs SELECT. `app_owner` owns all tables/functions and the `app_writes` schema; exact owner policy is the Batch A conditionally approved tenant-predicated standard.

### 6.2 RLS Policies (Proposed Exact Pattern for Every Table in §4)

For each table `T` in §4, apply:

```sql
ALTER TABLE public.<T> ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.<T> FORCE ROW LEVEL SECURITY;
CREATE POLICY pol_<T>_runtime_select ON public.<T> FOR SELECT TO app_runtime USING (<pred>);
CREATE POLICY pol_<T>_owner_controlled ON public.<T> FOR ALL TO app_owner USING (<pred>) WITH CHECK (<pred>);
CREATE POLICY pol_<T>_auditor_select ON public.<T> FOR SELECT TO sec_compliance_auditor USING (<pred>);
```

where `<pred>` is `school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`. Missing/blank tenant context fails closed. The `app_owner` tenant-predicated policy (Batch A conditionally approved standard; subject to `B-SEC-01`/`B-SEC-04`/`B-DB-02`) exists so `SECURITY DEFINER` `app_writes.*` functions can mutate under FORCE RLS while still enforcing the same tenant predicate; functions additionally validate the caller's tenant/membership and never allow a caller-supplied tenant to differ from session context. No `USING (true)`, no `BYPASSRLS`, and no `app_controlled_writer` alternative is approved; an alternative would require a new versioned decision.

For `attendance_audit_logs`, append-only triggers reject UPDATE/DELETE/TRUNCATE for all non-owner roles; app_runtime still has only `SELECT`; inserts occur only inside `app_writes.record_attendance_session`/audit trigger executed under `app_owner`. `semester_roster_amendments` follows the same per-table pattern (runtime/auditor `SELECT` only, owner-controlled mutations by `app_writes.transition_semester_roster`/`record_student_marks`; no runtime write policy/grant).

---

## 7. `FRESH_DB_CHG_003` Guard and Compatibility Requirements

`004` (like `001`–`003`) must leave all five frozen-`007` detection objects absent: `public.payment_allocation_batches`, `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, `auth.financial_idempotency_legal_holds`, `auth.kms_evidence_signing_keys`. Also absent until frozen `007`: `payment_allocations.batch_id`/`allocation_batch_id`, `internal_maintenance.kms_pending_operations`, and any `DB-CHG-007` object/trigger.

`004` must not alter or create: `auth.*` objects, `internal_migrations.*` tables (only uses audit log row), `public.outbox_events` structure (only inserts via application/functions), `public.background_jobs` structure, or any `DB-CHG-003` financial objects beyond read-only FK references where explicitly listed. `004` must not create `005`/`006` domain tables.

`004` must remain compatible with frozen `007` prerequisites: `public.school_tenants`, `tenant_memberships`, `payment_allocations`, `verified_payments`, `financial_operation_idempotency`, `outbox_events` remain untouched; `004` adds no `payment_allocations.batch_id`.

---

## 8. Audit Row / Fingerprint Contract

Atomic audit row inserted before `COMMIT`:

- `migration_id = 'DB-CHG-004'`
- `migration_version = '1.0.0'`
- `migration_run_id = uuidv7()`
- `starting_schema_variant = 'AT_DB_CHG_003'`
- `synthetic_batch_headers_created = 0`
- `legacy_allocation_rows_assigned = 0`
- `metadata_jsonb`:

```json
{
  "pre_fingerprint": "FP_DB_CHG_003",
  "post_fingerprint": "FP_DB_CHG_004",
  "implementation_of_record": "Option B IoR Replacement Baseline",
  "provenance": {
    "slot": 4,
    "file": "004_db_chg_004.sql",
    "identity": "DB-CHG-004/1.0.0",
    "historical_frozen_bytes_claimed": false
  },
  "cr_refs": ["MD-01", "MD-02", "MD-07", "MD-08"]
}
```

The manifest/runner expects `FP_DB_CHG_004` as the post-fingerprint; no SQL/digest is updated in Phase 2.

---

## 9. Traceability, Divergences, and Open Gate 2 Items

### 9.1 Requirements / Invariants Covered

- `FR-ERP-003` (academic hierarchy extension), `FR-ERP-005` (teacher assignments), `FR-ERP-007` (assessments/marks/attendance), `BR-003`/`BR-005`/`BR-009`/`BR-010`/`BR-011`, `NFR-001` (tenant isolation), `NFR-005` (least privilege/audit).
- Physical §6.4 composite FK rows for `section_subjects`, `academic_assignments`, `assessment_components`, `assessments`, `student_marks`, `semester_rosters`, `supplementary_exams`/`external_exam_records`, `attendance_sessions`, `attendance_records`; §7 DAILY/SUBJECT uniqueness and `NULLS NOT DISTINCT`; BP-002/004/005; lock-order Levels 3/4/7/8/9.

### 9.2 Divergences / Unapproved-Source Gaps to Resolve

| Gap / Divergence | Evidence | Treatment in this spec | Status |
|---|---|---|---|
| No APPROVED — FROZEN `DB-CHG-004` schema or Part 3 API spec located | `docs/` only has physical design entities/keys; `.agent/modules` notes are derived, not authority | Batch F conditionally approved the proposed `004` schema direction subject to technical verification; all columns/enums/checks/triggers in §§4–5 remain proposed and require Gate 2 approval before SQL materialization | **Conditionally approved direction (Batch F); pending `B-DOM-01`/`B-SEC-04`/`B-DB-02` + Gate 2** |
| Five `app_writes.*` function names/signatures absent | Phase 4 strategy/verification plan require exactly five; no names in docs/.agent | Proposed five domain contracts recorded in §5.2 plus the approved **sixth function** `app_writes.manage_academic_setup(...)` (`INT-04`) covering `section_subjects`, `periods`, `timetable_slots`, `supplementary_exams`, `external_exam_records`; direct-DML alternative rejected; exact bodies/enums at Gate 2 | **`INT-04` conditionally approved direction; exact contract pending Gate 2** |
| `periods` table and `timetable_slots`/`grading_scales`/`supplementary_exams` composite FKs absent from §6.4 register | Conceptual v1.3 names entities; physical §6.4 omits them | Proposed tables/FKs flagged new; register/domain change approval needed before materialization (Batch I docs reconciliation separate) | **Conditionally approved schema direction (Batch F); pending `B-DOM-01`/`B-DB-02` + Gate 2** |
| `lock-order-inventory.yaml` uses `schools`/`academic_terms`/`enrollments`/`invoice`/`payments`/`grade_entries` names vs canonical tables | `docs/lock-order-inventory.yaml` vs 001/003/004 canonical names | 004 uses canonical names; future versioned doc correction under separately authorized Batch I reconciliation (not changed in S5) | **Conditionally approved direction; Batch I docs correction separate** |
| Exact attendance status enum / `UNMARKED` semantics / `session_date` vs physical `date` | Module note says explicit `UNMARKED` rejection; physical §7 calls column list `date` | Proposed persisted status set excludes `UNMARKED`; use `session_date`; confirm names/enum in SQL authoring | **Conditionally approved schema direction; pending `B-DOM-01` + Gate 2** |
| Weight-sum DB trigger scope/KG encoding | `BR-009` requires DB/domain enforcement; grade level has only `level_number` in 001 | Proposed `NUMERIC` Grades 1–12 sum=100, descriptive/KG excluded; confirm `level_number` mapping | **Conditionally approved direction; pending `B-DOM-01`/`B-DB-02` + Gate 2** |
| Roster edit lock status set / reopening authorization / same-state no-op policy | `BP-005` says locked pending approval; reopened → pending approval | **`R-02` conditionally approved (Batch F):** database-state `semester_roster_amendments` record with exact schema/lifecycle in §4.5; validated/locked in same transaction; actor/role/status/expiry/tenant/roster validated; plain GUC authorization (including `app.roster_reopen_authorized`) rejected/removed; `record_student_marks`/`transition_semester_roster` updated; same-state no-op reject `23514`; exact lock set/role mapping pending `B-DOM-01`/`B-SEC-04`/`B-DB-02` + Gate 2 | **Conditionally approved design direction (`R-02`); owner confirmation + Gate 2 pending** |
| FORCE RLS controlled-writer policy approach | 001/003 propose FORCE RLS; SECURITY DEFINER functions need write path | Batch A conditionally approved tenant-predicated `pol_<table>_owner_controlled FOR ALL TO app_owner USING (pred) WITH CHECK (pred)`; `USING (true)` not granted; `app_controlled_writer` alternative not approved | **Conditionally approved direction (Batch A/F prerequisite); pending `B-SEC-01`/`B-SEC-04`/`B-DB-02` + Gate 2** |
| Attendance edit-window config key / auditor tenant context | Not defined in approved sources | Proposed `school_settings` key; Batch A conditionally approved auditor tenant-predicate `pol_<table>_auditor_select` requiring tenant context; exact key/names pending | **Conditionally approved direction; pending `B-DOM-01`/`B-COMP-01`/`B-SEC-01` + Gate 2** |
| No SQL file, manifest digest change, P1 blocker removal, migration, or runtime execution in Phase 2 | Governance `APR-W0D2-01`, `APR-RUN-01` | Remain **NOT AUTHORIZED/NOT RUN** | Verified |
