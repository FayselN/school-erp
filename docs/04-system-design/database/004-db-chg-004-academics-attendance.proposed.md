# 004 — DB-CHG-004 Academics, Assessment & Attendance (Option B IoR Replacement Baseline)

> **STATUS: `PROPOSED — PENDING APPROVAL` (Phase 2 documentation/specification only; no `.sql` file, manifest digest change, migration execution, or runtime claim is authorized).**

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
  Proposed policies: `pol_<table>_runtime_select FOR SELECT TO app_runtime USING (pred)`; `pol_<table>_owner_controlled FOR ALL TO app_owner USING (pred) WITH CHECK (pred)` (so `SECURITY DEFINER` functions owned by `app_owner` remain subject to tenant isolation); `pol_<table>_auditor_select FOR SELECT TO sec_compliance_auditor USING (pred)` only where listed. **Open Gate 2 item:** confirm the FORCE-RLS controlled-writer policy approach (alternatively ownership by `app_controlled_writer` or a separately approved policy role set).
- **Direct write posture:** `app_runtime` receives **no** direct `INSERT`, `UPDATE`, `DELETE`, or `TRUNCATE` on protected academic/attendance tables; all mutations go through the five `app_writes.*` functions (§6). Select-only grants follow each table. No `TRUNCATE` grants anywhere; no `DELETE` grants to runtime; no grants to retired `app_migrator` or nonexistent `auth_lookup_owner`.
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
| `public.grading_scales` *(entity in conceptual v1.3; no DDL in physical design — proposed)* | `id UUID PK`; `school_id`; `grade_level_id`; `name TEXT NOT NULL`; `scale_type TEXT NOT NULL CHECK (scale_type IN ('NUMERIC','DESCRIPTIVE'))`; `grade_bands_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `is_default BOOLEAN NOT NULL DEFAULT FALSE`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED'))`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, grade_level_id, name)`; partial unique `uq_grading_scales_default ON (school_id, grade_level_id) WHERE is_default AND status = 'ACTIVE'`; FK `fk_gs_grade_level (school_id, grade_level_id) → public.grade_levels(school_id, id)`. |
| `public.timetable_slots` *(entity in conceptual v1.3; no DDL/register row in physical design — proposed)* | `id UUID PK`; `school_id`; `academic_year_id`; `semester_id`; `section_id`; `subject_id UUID` *(nullable)*; `period_id UUID` *(nullable)*; `staff_id UUID` *(nullable)*; `day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7)`; `room_label TEXT` *(nullable)*; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_ts_semester (school_id, academic_year_id, semester_id) → public.semesters(school_id, academic_year_id, id)`; `fk_ts_section (school_id, academic_year_id, section_id) → public.sections(school_id, academic_year_id, id)`; `fk_ts_section_subject FOREIGN KEY (school_id, academic_year_id, section_id, subject_id) REFERENCES public.section_subjects(school_id, academic_year_id, section_id, subject_id) MATCH SIMPLE`; `fk_ts_subject (school_id, subject_id) → public.subjects(school_id, id)`; `fk_ts_period (school_id, academic_year_id, period_id) → public.periods(school_id, academic_year_id, id) MATCH SIMPLE`; `fk_ts_staff (school_id, staff_id) → public.staff_profiles(school_id, id) MATCH SIMPLE`. Proposed unique `CREATE UNIQUE INDEX uq_timetable_slot_section_day_period ON public.timetable_slots (school_id, academic_year_id, section_id, day_of_week, period_id) NULLS NOT DISTINCT`; index `(school_id, staff_id, day_of_week)`. |

### 4.2 Grading Chain: `assessment_components` → `assessments` → `student_marks`

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.assessment_components` | `id UUID PK`; `school_id`; `grade_level_id`; `subject_id UUID` *(nullable per physical register)*; `grading_scale_id` *(proposed link to grading_scales)*; `code TEXT NOT NULL`; `name TEXT NOT NULL`; `component_type TEXT NOT NULL CHECK (component_type IN ('CA','MIDTERM','FINAL','DESCRIPTIVE','OTHER'))`; `weight_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (weight_percent >= 0 AND weight_percent <= 100)`; `max_score NUMERIC(8,2) NOT NULL CHECK (max_score > 0)`; `sort_order INTEGER NOT NULL DEFAULT 0`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED'))`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_ac_grade_level (school_id, grade_level_id) → public.grade_levels(school_id, id)`; `fk_ac_subject (school_id, subject_id) → public.subjects(school_id, id) MATCH SIMPLE`; `fk_ac_grading_scale (school_id, grading_scale_id) → public.grading_scales(school_id, id)`. Proposed unique `CREATE UNIQUE INDEX uq_ac_grade_subject_code ON public.assessment_components (school_id, grade_level_id, subject_id, code) NULLS NOT DISTINCT`; index `(school_id, grade_level_id, subject_id, status)`. |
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

---

## 5. Triggers, Functions, Constraints and Controlled-Write Security

### 5.1 Domain Triggers (Proposed Executable Names/Bodies)

All functions below `LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp`, owned by `app_owner`, fully schema-qualified, explicit `USING ERRCODE`.

1. **`public.enforce_weighted_component_sum() RETURNS TRIGGER`** — bound as `CREATE CONSTRAINT TRIGGER trg_ac_weight_sum_100 AFTER INSERT OR UPDATE OR DELETE ON public.assessment_components DEFERRABLE INITIALLY DEFERRED FOR EACH ROW`. Implements `BR-009`: for the affected `(school_id, grade_level_id, subject_id)` group, resolve `grade_levels.level_number` and active `grading_scales.scale_type`; when the grade is numeric Grades 1–12 (`level_number BETWEEN 1 AND 12`) and scale is `NUMERIC`, assert `COALESCE(SUM(weight_percent) FILTER (WHERE status = 'ACTIVE'), 0) = 100`; otherwise (KG/descriptive) do not enforce weight-sum. Violation raises `23514`. *(Grouping/exact KG level representation and whether the sum is per subject or per grade open Gate 2.)*
2. **`public.enforce_semester_roster_transition() RETURNS TRIGGER`** — `BEFORE UPDATE OF status ON public.semester_rosters FOR EACH ROW`. Allows only `OPEN → PENDING_APPROVAL`, `PENDING_APPROVAL → APPROVED`, `APPROVED → PUBLISHED`, `PUBLISHED → REOPENED`, `REOPENED → PENDING_APPROVAL` (same-state no-op policy open Gate 2; proposed reject as `23514` unless a separately approved idempotent no-op rule applies). For `PUBLISHED → REOPENED`, requires `NEW.reopen_reason` non-empty and `NEW.reopened_by_membership_id IS NOT NULL`, sets `reopened_at = NOW()` if null. `APPROVED`/`PUBLISHED` set `approved_at`/`published_at`. Enforce `NEW.version = OLD.version + 1` on every status transition (and let controlled function supply `OLD.version`). Any other edge raises `23514`. Only `app_writes.transition_semester_roster` is granted write access; Module 14 workflow emits events only (`BR-010`).
3. **`public.enforce_student_mark_rules() RETURNS TRIGGER`** — `BEFORE INSERT OR UPDATE ON public.student_marks FOR EACH ROW`. Validates: enrollment `academic_year_id`/`section_id` matches the assessment's `academic_year_id`/`section_id`; if `score IS NOT NULL`, asserts `NEW.score <= assessment.max_score`; if a `semester_rosters` row for `(school_id, academic_year_id, semester_id, section_id)` is not in `('OPEN','REOPENED')` (proposed lock set; `BP-005` locks pending/approved/published), reject mark changes with `23514` unless an approved post-publication amendment is in progress under `current_setting('app.roster_reopen_authorized', true) = 'true'` and actor is Director (application/function check). Raises `23514` on violation.
4. **`public.log_attendance_record_change() RETURNS TRIGGER`** — `AFTER UPDATE OF status ON public.attendance_records FOR EACH ROW`. Requires non-empty `current_setting('app.attendance_change_reason', true)` and a valid `current_setting('app.current_membership_id', true)::uuid`; inserts an immutable `public.attendance_audit_logs` row with `OLD.status`, `NEW.status`, session/enrollment IDs, actor and reason; if reason/actor missing raises `23514` (fail closed, no update allowed). Initial inserts are not audited; corrections always are. Post-window authorization (`BP-002`: after configurable window only Director/Admin) is enforced by `app_writes.record_attendance_session` using `school_settings.settings_jsonb` proposed key `attendance.edit_window_minutes` (exact key/authorization open Gate 2).
5. **`public.prevent_append_only_mutation()`** (from `001`) — bound to `public.attendance_audit_logs` as `trg_aal_no_update_delete BEFORE UPDATE OR DELETE FOR EACH ROW` and `trg_aal_no_truncate BEFORE TRUNCATE FOR EACH STATEMENT`. No direct DML grants on this table to runtime roles.
6. **Attendance VALIDATION trigger (proposed)** — `public.validate_attendance_record_context() RETURNS TRIGGER`, `BEFORE INSERT OR UPDATE ON public.attendance_records FOR EACH ROW`: asserts the referenced enrollment's `academic_year_id`/`section_id` matches its session's academic year/section; rejects unknown/inconsistent context with `23514`. (`BR-011` one-record-per-session/enrollment is enforced by the unique constraint in §4.4.)

### 5.2 Five `app_writes.*` Controlled-Write Functions (Names/Contracts Proposed — Gate 2 Open)

The approved Wave 2 materials require **all five** `app_writes.*` `SECURITY DEFINER` functions, `+1 version` invariant, and Levels 1–9 lock order, but no approved Part 3 specification was located to fix their exact names/signatures. The following five are proposed contracts; all are owned by `app_owner`, live in schema `app_writes` (owned by `app_owner`), `SECURITY DEFINER`, `SET search_path = pg_catalog, pg_temp`, `REVOKE ALL ... FROM PUBLIC, app_owner, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner; GRANT EXECUTE ... TO app_runtime;`. Each function verifies `app.current_tenant_id = p_school_id`, verifies `app.current_membership_id` is an ACTIVE `tenant_memberships` member of that tenant with appropriate role/assignment (application role check via `BR-003`), revalidates caller `session_user = 'svc_api_login'` boundary (or approved PgBouncer-authenticated service context), acquires row locks in canonical lock order (L2 school/tenant, L3 `academic_years`/`semesters`, L4 `users`/`students`/`student_enrollments`/`staff_profiles`, L7 `sections`/`assessments`/`semester_rosters`/marks, L8 `attendance_sessions`/`attendance_records`, L9 `outbox_events`; never financial L5/L6 tables), enforces `version = p_expected_version` with `If-Match` semantics or `p_expected_version IS NULL` with `If-None-Match: *` create semantics, increments `version` by exactly `+1` on update, appends required `security_audit_logs`/`outbox_events` rows where the operation demands them, and returns the committed row/version.

| Proposed function | Proposed responsibility / tables written | Gate 2 note |
|---|---|---|
| `app_writes.upsert_academic_assignment(p_school_id UUID, p_actor_membership_id UUID, p_assignment_id UUID, p_staff_id UUID, p_academic_year_id UUID, p_section_id UUID, p_subject_id UUID, p_assignment_type TEXT, p_expected_version INTEGER DEFAULT NULL)` | Creates/updates `academic_assignments` (HOMEROOM/SUBJECT, revocation, `+1 version`, lock checks, advisory collision check for active assignment uniqueness); validates staff/section/subject tenant parent and `MATCH SIMPLE` semantics. | Exact name/signature unconfirmed. |
| `app_writes.manage_assessment_plan(p_school_id UUID, p_actor_membership_id UUID, p_grading_scale_id UUID, p_component_id UUID, p_assessment_id UUID, p_payload JSONB, p_expected_version INTEGER DEFAULT NULL)` | Proposed aggregate write for `grading_scales`/`assessment_components`/`assessments` (weighted NUMERIC vs DESCRIPTIVE, weight-sum invariant deferred until commit, `DRAFT`/`PUBLISHED` assessment state, `+1 version`). May need splitting; exact five-function boundary unconfirmed. | Exact names/split unconfirmed. |
| `app_writes.record_student_marks(p_school_id UUID, p_actor_membership_id UUID, p_assessment_id UUID, p_marks JSONB, p_expected_version INTEGER DEFAULT NULL)` | Upserts `student_marks` for enrollments; validates roster not locked (`PENDING_APPROVAL`/`APPROVED`/`PUBLISHED`), assessment size/component, `EXAM_ABSENT`/`EXCUSED` flags, scores, override reason, `+1 version` per mark/assessment; locks L7/L8 order only (no L8 lock if not needed). | Exact names/body unconfirmed. |
| `app_writes.transition_semester_roster(p_school_id UUID, p_actor_membership_id UUID, p_roster_id UUID, p_target_status TEXT, p_reason TEXT DEFAULT NULL, p_expected_version INTEGER)` | Validates `BR-010` ownership, completeness (all active enrollments have marks or explicit absence/excused flags for required subjects), transitions `semester_rosters` only through §5.1 allowed edges, records reopen reason/actor, `+1 version`, emits approval/publish outbox where approved. | Exact names/body unconfirmed. |
| `app_writes.record_attendance_session(p_school_id UUID, p_actor_membership_id UUID, p_session_id UUID, p_session_payload JSONB, p_records JSONB, p_expected_version INTEGER DEFAULT NULL, p_reason TEXT DEFAULT NULL)` | Creates/updates `attendance_sessions` + `attendance_records` atomically under DAILY/SUBJECT uniqueness; enforces `If-None-Match: *` create vs `If-Match` update, explicit `UNMARKED` rejection (`23514`/`22023`, never persisted), post-window Director/Admin rule + mandatory `p_reason` for corrections (sets `app.attendance_change_reason`/`app.current_membership_id` for audit trigger), `+1 version`, no outbox dependency on Telegram. | Exact names/body unconfirmed. |

**Coverage gap to resolve at Gate 2:** setup tables `section_subjects`, `periods`, `timetable_slots`, `supplementary_exams`, and `external_exam_records` require a controlled-write path (either folded into one of the five approved functions or granted an approved controlled function) before materialization; direct `app_runtime` DML remains revoked.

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
  public.supplementary_exams, public.external_exam_records,
  public.attendance_sessions, public.attendance_records,
  public.attendance_audit_logs
  OWNER TO app_owner;

REVOKE ALL ON TABLE public.section_subjects, public.academic_assignments, public.periods,
  public.grading_scales, public.timetable_slots, public.assessment_components,
  public.assessments, public.student_marks, public.semester_rosters,
  public.supplementary_exams, public.external_exam_records,
  public.attendance_sessions, public.attendance_records,
  public.attendance_audit_logs
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime,
       app_outbox_relay, app_maintenance, app_controlled_writer;

-- Read-only runtime access to protected domain tables; no direct DML/TRUNCATE
GRANT SELECT ON TABLE public.section_subjects, public.academic_assignments, public.periods,
  public.grading_scales, public.timetable_slots, public.assessment_components,
  public.assessments, public.student_marks, public.semester_rosters,
  public.supplementary_exams, public.external_exam_records,
  public.attendance_sessions, public.attendance_records,
  public.attendance_audit_logs
  TO app_runtime;

GRANT SELECT ON TABLE public.section_subjects, public.academic_assignments, public.periods,
  public.grading_scales, public.timetable_slots, public.assessment_components,
  public.assessments, public.student_marks, public.semester_rosters,
  public.supplementary_exams, public.external_exam_records,
  public.attendance_sessions, public.attendance_records,
  public.attendance_audit_logs
  TO sec_compliance_auditor;

-- Controlled-write functions (exact five names/signatures per §5.2)
REVOKE ALL ON FUNCTION app_writes.upsert_academic_assignment(UUID, UUID, UUID, UUID, UUID, UUID, UUID, TEXT, INTEGER)
  FROM PUBLIC, app_owner, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor;
-- ...same exact revoke pattern for the other four app_writes.* functions...
GRANT EXECUTE ON FUNCTION app_writes.upsert_academic_assignment(UUID, UUID, UUID, UUID, UUID, UUID, UUID, TEXT, INTEGER) TO app_runtime;
-- ...same execute grant for the other four app_writes.* functions...
```

No `DELETE`/`TRUNCATE` grants to runtime/workers; append-only `attendance_audit_logs` grants no UPDATE/DELETE/TRUNCATE; no `app_migrator` grants. `app_event_consumer` has no direct domain-table grants in this proposal (outbox payload consumption only); confirm at Gate 2 if any read-model consumer needs SELECT.

### 6.2 RLS Policies (Proposed Exact Pattern for Every Table in §4)

For each table `T` in §4, apply:

```sql
ALTER TABLE public.<T> ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.<T> FORCE ROW LEVEL SECURITY;
CREATE POLICY pol_<T>_runtime_select ON public.<T> FOR SELECT TO app_runtime USING (<pred>);
CREATE POLICY pol_<T>_owner_controlled ON public.<T> FOR ALL TO app_owner USING (<pred>) WITH CHECK (<pred>);
CREATE POLICY pol_<T>_auditor_select ON public.<T> FOR SELECT TO sec_compliance_auditor USING (<pred>);
```

where `<pred>` is `school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`. Missing/blank tenant context fails closed. The `app_owner` policy exists solely so `SECURITY DEFINER` `app_writes.*` functions can mutate under FORCE RLS while still enforcing the same tenant predicate; functions additionally validate the caller's tenant/membership and never allow a caller-supplied tenant to differ from session context. (Open Gate 2 item: confirm this or an alternative `app_controlled_writer` ownership/policy design.)

For `attendance_audit_logs`, append-only triggers reject UPDATE/DELETE/TRUNCATE for all non-owner roles; app_runtime still has only `SELECT`; inserts occur only inside `app_writes.record_attendance_session`/audit trigger executed under `app_owner`.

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

| Gap / Divergence | Evidence | Proposed treatment | Status |
|---|---|---|---|
| No APPROVED — FROZEN `DB-CHG-004` schema or Part 3 API spec located | `docs/` only has physical design entities/keys; `.agent/modules` notes are derived, not authority | All columns/enums/checks/triggers in §§4–5 proposed; must be approved before SQL materialization | **Open Gate 2** |
| Five `app_writes.*` function names/signatures absent | Phase 4 strategy/verification plan require exactly five; no names in docs/.agent | Proposed names/contracts in §5.2; mapping/coverage of setup/exam/timetable tables open | **Open Gate 2** |
| `periods` table and `timetable_slots`/`grading_scales`/`supplementary_exams` composite FKs absent from §6.4 register | Conceptual v1.3 names entities; physical §6.4 omits them | Proposed tables/FKs flagged new; register/domain change approval needed before materialization | **Open Gate 2** |
| `lock-order-inventory.yaml` uses `schools`/`academic_terms`/`enrollments`/`invoice`/`payments`/`grade_entries` names vs canonical tables | `docs/lock-order-inventory.yaml` vs 001/003/004 canonical names | 004 uses canonical names; future versioned doc correction required (not changed in Phase 2) | **Open Gate 2 (docs correction)** |
| Exact attendance status enum / `UNMARKED` semantics / `session_date` vs physical `date` | Module note says explicit `UNMARKED` rejection; physical §7 calls column list `date` | Proposed persisted status set excludes `UNMARKED`; use `session_date`; confirm names/enum in SQL authoring | **Open Gate 2** |
| Weight-sum DB trigger scope/KG encoding | `BR-009` requires DB/domain enforcement; grade level has only `level_number` in 001 | Proposed `NUMERIC` Grades 1–12 sum=100, descriptive/KG excluded; confirm `level_number` mapping | **Open Gate 2** |
| Roster edit lock status set / reopening authorization / same-state no-op policy | `BP-005` says locked pending approval; reopened → pending approval | Proposed lock outside `OPEN`/`REOPENED`, reject same-state no-ops as `23514` unless separately approved; confirm exact lock set, Director check context, and no-op rule | **Open Gate 2** |
| FORCE RLS controlled-writer policy approach | 001/003 propose FORCE RLS; SECURITY DEFINER functions need write path | Proposed `TO app_owner` tenant-predicate policy or `app_controlled_writer` ownership alternative | **Open Gate 2** |
| Attendance edit-window config key / auditor tenant context | Not defined in approved sources | Proposed `school_settings` key; auditor reads require tenant context under `pred`; confirm | **Open Gate 2** |
| No SQL file, manifest digest change, P1 blocker removal, migration, or runtime execution in Phase 2 | Governance `APR-W0D2-01`, `APR-RUN-01` | Remain **NOT AUTHORIZED/NOT RUN** | Verified |
