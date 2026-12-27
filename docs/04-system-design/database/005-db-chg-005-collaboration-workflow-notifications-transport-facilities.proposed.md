# 005 — DB-CHG-005 Collaboration, Workflow & Approvals, Notifications, Transport & Facilities (Option B IoR Replacement Baseline)

> **STATUS: `PROPOSED — PENDING APPROVAL` (Phase 2 documentation/specification only; no `.sql` file, manifest digest change, migration execution, or runtime claim is authorized).**

> **S5 Conditional Revision Notice (2026-12-27):** Checkpoint 1 decision for Batch G (Report 27) conditionally approved the proposed `005` schema direction subject to recipient/history decisions, **deferred `G2` recipient identity pending `B-DOM-03`** (do not finalize membership-only FK), and approved **`G3`** as an `AFTER INSERT OR UPDATE` single authoritative history-writer direction with guaranteed initial `SUBMITTED` row, validated actor attribution, append-only history, and runtime `approval_history` `SELECT`-only/no direct write. This remains a **proposed** specification: it is **not** Gate 2 approval, Runbook v1.11 approval, `AUTH-01`, `AUTH-02`, or Stage 3 acceptance. Required owner confirmations (`B-DOM-03`, `B-SEC-04`, `B-DB-02`) remain **PENDING / NOT OBTAINED**.

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Baseline Slot:** Stage B manifest seq `5` — `db/migrations/stage-b-app/005_db_chg_005.sql`  
**Manifest Identity:** `DB-CHG-005` / `1.0.0`  
**Predecessor:** `DB-CHG-004` / `1.0.0` (`FP_DB_CHG_004`)  
**Fingerprints:** `FP_DB_CHG_004` → `FP_DB_CHG_005`  
**Domain / Wave:** Wave 2 per approved `MD-08` split — Collaboration (Module 7), Workflow/Approvals (Module 14), Notifications/Integration (Module 15), Transport (Module 9), Facilities (Module 10, v1.0 EMIS subset)  
**Date:** 2026-12-26

---

## 1. Provenance and Lineage (Option B IoR Replacement Baseline)

- **Option B Implementation-of-Record (IoR) Replacement Baseline** under approved `MD-01`/`MD-02`/`MD-08`; **not** recovered historical frozen SQL bytes.
- Reuses manifest slot `5`, file name `005_db_chg_005.sql`, identity `DB-CHG-005` / `1.0.0`, predecessor `DB-CHG-004` / `1.0.0`, and fingerprints `FP_DB_CHG_004` → `FP_DB_CHG_005`.
- Historical frozen bytes are unavailable (`manifest.json` entry 5 `sha256: null`, `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`).
- **Approved conflict resolution honored (`MD-08`):** `005` owns Collaboration, Workflow/Approvals, Notifications/Integration, Transport, and Facilities (v1.0 EMIS counts). `006` owns Knowledge/AI/Reporting/storage. This intentionally differs from derived `.agent/modules/communication.md`, which places Module 7 in Wave 3/`DB-CHG-006`; the user-approved `MD-08` split governs. `communication.md` is a derived note and must be corrected in a future versioned documentation change, not silently edited here.
- **Approved guardrail honored:** `FRESH_DB_CHG_003` still applies — `005` must not create any of the five forbidden closure/hold/signing objects listed in §8. No SQL file, manifest change, or migration execution occurs in Phase 2.
- **Authority gap stated explicitly:** No APPROVED — FROZEN `DB-CHG-005` specification or Part 4 endpoint contract for these domains was located in `docs/` or `.agent/`. Approved sources fix entity names, a small set of composite FKs, notification delivery idempotency `(notification_id, recipient_id, channel)`, workflow ownership separation (`BR-010`, `BR-013`, `BR-016`), transport/facilities scope and v1.1 deferrals. Concrete column sets, enums, check constraints, trigger bodies, index names, and write paths below are **proposed for Gate 2 approval**.

### 1.1 Authoritative Sources Consulted

- `docs/04-system-design/database/physical-database-design-and-migration.md` v1.4.1 — §6.3 deferred facilities scope, §6.4 composite FK register (Collab, Transport, Workflow/Notifications rows), §9 transactional outbox, §4–§5 privilege/RLS conventions.
- `docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md` v1.3 — Modules 7, 9, 10, 14, 15 entities; `BR-010`, `BR-011`, `BR-013`, `BR-014`, `BR-016`.
- `docs/02-domain-analysis/business-process-flows.md` v1.3 — `BP-002` notification idempotency, `BP-003`, `BP-004`, `BP-005` workflow/approval separation.
- `docs/03-system-architecture/phase-3-architecture-baseline.md` v1.2 — §4 module ownership, §7.1 outbox, §7.2 real-time persistence authority, §7.3 external isolation.
- `docs/04-system-design/backend/api-and-integration-specifications.md` v1.4.7 — §7 external adapters, §10 integration adapters, §12 real-time messaging.
- `docs/04-system-design/infrastructure/external-integrations-and-operations.md` v1.0 — Telegram 10-minute link token, async outbound delivery, provider outage isolation.
- `docs/04-system-design/frontend/client-and-realtime-integration-design.md` v1.0 — PostgreSQL persists threads/messages/unread state; reconnect cursor `after=<lastMessageId>`.
- `docs/05-implementation/phase-4-implementation-strategy.md` v1.1, `docs/06-testing/verification-and-test-harness-plan.md` v1.3 — Wave 2/3 boundaries referenced by `MD-08`.
- `.agent/modules/communication.md` — derived note only; records persistence-first/announcement/staff-isolation invariants and the conflicting Wave 3/`DB-CHG-006` mapping (resolved by `MD-08`).
- Proposed replacement specs `001-activity-3-2-base.proposed.md`, `003-db-chg-003-admissions-finance.proposed.md`, `004-db-chg-004-academics-attendance.proposed.md` for prerequisite table/key names.
- `db/bootstrap/001_extensions_and_schemas.sql`, `db/bootstrap/002_roles_and_privileges.sql`, `db/runner/migrate-stage-b.mjs`, `db/migrations/stage-b-app/manifest.json`.

---

## 2. Execution Contract (Specification — NOT EXECUTED)

When later materialized and authorized under separate `APR-W0D2-01`:

1. `BEGIN; SET LOCAL ROLE app_owner; SET LOCAL lock_timeout = '10s'; SET LOCAL statement_timeout = '5min';`
2. `SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));`
3. Assert `session_user = 'svc_migrator_login'` and `current_user = 'app_owner'`.
4. Post-lock revalidation (fail closed `42501`/`23514`/`42P01`):
   - `internal_migrations.migration_audit_logs` exists, owned by `app_owner`; latest committed row is exactly `DB-CHG-004` / `1.0.0` with `metadata_jsonb->>'post_fingerprint' = 'FP_DB_CHG_004'`; no `DB-CHG-005` row exists.
   - Stage B `001`–`004` prerequisite tables exist and are owned by `app_owner`: `school_tenants`, `users`, `tenant_memberships`, `tenant_roles`, `departments`, `staff_profiles`, `student_enrollments`, `subjects`, `grade_levels`, `sections`, `divisions`, `file_attachments`, `outbox_events`, `background_jobs`, and `internal_migrations.migration_batch_progress`.
   - `auth` schema owner is `sec_trust_anchor_owner`; `005` makes no changes in `auth`.
   - No `DB-CHG-005` target objects pre-exist (all tables/functions/triggers in §§4–7).
   - The five `FRESH_DB_CHG_003` forbidden objects remain absent (frozen `007` has not run yet).
   - No `app_migrator` role or `auth_lookup_owner` grants exist (`MD-03`, `MD-04`).
5. Apply DDL in dependency order (§§4–7): collaboration tables → workflow/approval tables → post-create circular FK for `approval_requests.approved_version_id` → notifications/adapters → transport → facilities → triggers/functions → ownership/grants/RLS.
6. Insert exactly one atomic audit row (§8) and `COMMIT;`.

Any failed assertion aborts the whole transaction with no partial DDL and no audit row. `005` is a fresh-install baseline path; it does not backfill non-empty legacy collaboration/transport tables (those require separately approved staged migration procedures).

**Gate 2 materialization preflight (blocking):** `005` must not be materialized while any contract in §9 remains unapproved. Specifically, before any DDL or audit row, the materialized SQL must verify all `001`–`004` prerequisite tables/keys it references exist and are owned by `app_owner`; fail closed (`42501`/`23514`/`42P01`) if the circular FK preconditions (`submission_versions`/`approval_requests`, `messages`/`conversation_participants`), notification recipient identity, direct-write vs controlled-function posture, or nullable-column register differ from the approved version. No SQL file, manifest change, or execution occurs in Phase 2.

---

## 3. Global Table/Object Rules Applied by `005`

- **Schema/owner:** all `public.*` tables/functions/triggers owned by `app_owner`; no object created/changed in `auth` or `internal_migrations`.
- **Identifiers/timestamps:** entity PKs `UUID PRIMARY KEY DEFAULT uuidv7()`; `TIMESTAMPTZ` UTC. No monetary columns in this domain (AI cost quota is in `006`).
- **Tenant isolation:** every tenant table carries `school_id UUID NOT NULL REFERENCES public.school_tenants(id) ON DELETE RESTRICT` and defines `UNIQUE (school_id, id)` unless a composite PK is explicitly stated. Tenant-to-tenant relationships use composite `(school_id, target_id)` FKs; global `users.id` and tenant root `school_tenants.id` are the only single-column exceptions.
- **RLS:** `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY` on every tenant table with fail-closed predicate:
  `school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`.
  Proposed policies: `pol_<table>_runtime_select FOR SELECT TO app_runtime USING (pred)`; explicit runtime write policies `pol_<table>_runtime_insert FOR INSERT` and `pol_<table>_runtime_update FOR UPDATE` only on tables receiving direct DML (no blanket `FOR ALL` runtime policy; `DELETE` remains ungranted/no delete policy); `pol_<table>_owner_controlled FOR ALL TO app_owner USING (pred) WITH CHECK (pred)` for owner/SECURITY DEFINER operations; `pol_<table>_auditor_select FOR SELECT TO sec_compliance_auditor USING (pred)` only on audit-relevant/append-only tables. **Open Gate 2 item:** confirm direct-WRITE-vs-controlled-function posture and FORCE-RLS owner policy.
- **Write posture (proposed; Batch G conditionally approved schema direction subject to exact contracts):** since no approved `app_writes.*` function names exist for this domain, mutable collaboration/notification/transport/facility tables propose `SELECT, INSERT, UPDATE` to `app_runtime` subject to RLS, with `DELETE` and `TRUNCATE` revoked. Append-only `submission_versions` receives `SELECT, INSERT` only to `app_runtime`, with append-only triggers rejecting UPDATE/DELETE/TRUNCATE and an explicit `INSERT` RLS policy (no runtime UPDATE/DELETE policy). **`approval_history` has a single authoritative writer (`INT-07`, `G3` conditionally approved direction):** the `app_owner`-owned `SECURITY DEFINER` trigger function `public.record_approval_history()` fires on **`AFTER INSERT OR UPDATE OF status`** on `approval_requests`, guaranteeing an initial `SUBMITTED` history row on request insert and a history row for every status transition in the same transaction; actor attribution uses a trusted validated actor/membership context (not a plain client-settable GUC alone; exact validated actor mechanism requires `B-SEC-04`), and `approval_history` remains append-only. `app_runtime` receives only `SELECT` on `approval_history` (no direct INSERT/UPDATE/DELETE grant or insert policy), preventing duplicate or forged history writes. Notification recipient identity (`G2`) is **unresolved/deferred pending `B-DOM-03`**; membership-only FK is not finalized and no recipient model is approved here. `communication_book_entries` is proposed mutable (correction via guarded `UPDATE` only if Gate 2 approves; otherwise treat as append-only and revoke runtime UPDATE). Workflow status transitions are guarded by triggers; outbox writes are emitted only through inheritance of `001`'s outbox contract. If Gate 2 instead requires owner/trigger-only inserts for append-only tables or controlled-write functions for any mutation, revoke the direct runtime grant/remove the corresponding policy before materialization. **Open Gate 2 items:** recipient model decision (`B-DOM-03`), exact history-writer/actor contract (`B-SEC-04`), and whether any other mutations must move behind controlled-write functions before materialization.
- **Outbox:** `005` never alters `public.outbox_events`; domain mutations that need async delivery use the `001` outbox contract in the same transaction (no external I/O in transaction; `BR-016`).
- **Append-only helper:** `public.prevent_append_only_mutation()` inherited from `001` is reused unchanged.

---

## 4. New Tables — Concrete Proposed DDL Contracts

All package columns below are **NOT NULL by default**. For brevity, table-row shorthand omits per-column nullable markers in several rows; the **authoritative nullable-column register below** lists every column that is nullable in the concrete DDL contract. SQL authoring must follow this register exactly and fail closed (do not guess) if a column is neither listed nullable nor `NOT NULL`. Every table includes `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` and, where mutable, `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`. `version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1)` is included where listed.

**Nullable-column register (proposed exact contract; any addition/removal is a Gate 2 decision):**

| Table | Nullable columns (all other columns NOT NULL) |
|---|---|
| `public.communication_book_entries` | none |
| `public.conversation_threads` | `subject` |
| `public.conversation_participants` | `last_read_message_id`, `last_read_at`, `left_at` |
| `public.messages` | `body`, `attachment_id`, `client_message_id`, `edited_at`, `deleted_at` |
| `public.announcements` | `target_division_id`, `target_grade_level_id`, `target_section_id`, `published_at` |
| `public.staff_channels` | `description`, `department_id` |
| `public.shared_teaching_resources` | `description`, `subject_id`, `grade_level_id`, `file_attachment_id` |
| `public.workflow_rules` | none |
| `public.approval_requests` | `workflow_rule_id`, `approved_version_id`, `assigned_to_membership_id`, `due_at` |
| `public.submission_versions` | `file_attachment_id`, `change_note` |
| `public.approval_history` | `submission_version_id`, `from_status`, `comment` |
| `public.notifications` | `source_module`, `source_entity_type`, `source_entity_id`, `dedupe_key` |
| `public.notification_delivery_logs` | `provider_message_id`, `last_error_code`, `next_retry_at`, `delivered_at` |
| `public.telegram_account_links` | `telegram_chat_id`, `link_token_hash`, `link_token_expires_at`, `linked_at`, `revoked_at` |
| `public.integration_adapter_configs` | none |
| `public.vehicles` | `label` |
| `public.bus_routes` | `vehicle_id` |
| `public.route_stops` | `pickup_time`, `dropoff_time`, `latitude`, `longitude` |
| `public.student_transport_assignments` | `pickup_stop_id`, `dropoff_stop_id`, `effective_to` |
| `public.transport_attendance` | `note` |
| `public.facilities` | `gender_separated`, `notes` |

### 4.1 Collaboration (Module 7)

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.communication_book_entries` | `id UUID PK`; `school_id`; `student_enrollment_id`; `teacher_id` (references `staff_profiles.id`); `entry_date DATE NOT NULL`; `entry_type TEXT NOT NULL CHECK (entry_type IN ('REMARK','BEHAVIOR','HOMEWORK','ACHIEVEMENT'))`; `content TEXT NOT NULL CHECK (btrim(content) <> '')`; `visibility TEXT NOT NULL DEFAULT 'GUARDIAN_VISIBLE' CHECK (visibility IN ('GUARDIAN_VISIBLE','STAFF_ONLY'))`; `created_by_membership_id`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_cbe_enrollment (school_id, student_enrollment_id) → public.student_enrollments(school_id, id) ON DELETE RESTRICT`; `fk_cbe_teacher (school_id, teacher_id) → public.staff_profiles(school_id, id) ON DELETE RESTRICT`; `fk_cbe_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id) ON DELETE RESTRICT`. Indexes `(school_id, student_enrollment_id, entry_date DESC)`, `(school_id, teacher_id, entry_date DESC)`. |
| `public.conversation_threads` | `id UUID PK`; `school_id`; `thread_type TEXT NOT NULL CHECK (thread_type IN ('DIRECT','GROUP','STAFF_CHANNEL'))`; `subject TEXT`; `created_by_membership_id`; `status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ARCHIVED'))`; `version`; timestamps. `UNIQUE (school_id, id)`. FK `fk_ct_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. Index `(school_id, status)`, `(school_id, updated_at DESC)`. Direct 1-to-1 thread dedupe enforced by controlled application path/proposed partial unique on participant pair (`004`-style open Gate 2 item); DB stores thread state only. |
| `public.conversation_participants` | `id UUID PK`; `school_id`; `thread_id`; `membership_id`; `participant_role TEXT NOT NULL DEFAULT 'MEMBER' CHECK (participant_role IN ('MEMBER','OWNER'))`; `last_read_message_id UUID` *(nullable; unread/reconnect cursor)*; `last_read_at TIMESTAMPTZ`; `joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; `left_at TIMESTAMPTZ`; timestamps. `UNIQUE (school_id, id)`; `UNIQUE (school_id, thread_id, membership_id)`. FKs: `fk_cp_thread (school_id, thread_id) → public.conversation_threads(school_id, id) ON DELETE RESTRICT`; `fk_cp_membership (school_id, membership_id) → public.tenant_memberships(school_id, id) ON DELETE RESTRICT`. Index `(school_id, membership_id)`. `last_read_message_id` either gains the proposed composite FK `(school_id, last_read_message_id) → messages(school_id, id)` added after `messages` exists, or remains unconstrained; the circular-insert-order/FK contract remains open Gate 2. |
| `public.messages` | `id UUID PK DEFAULT uuidv7()`; `school_id`; `thread_id`; `sender_membership_id`; `thread_sequence BIGINT NOT NULL CHECK (thread_sequence >= 1)`; `message_type TEXT NOT NULL DEFAULT 'TEXT' CHECK (message_type IN ('TEXT','SYSTEM','ATTACHMENT'))`; `body TEXT`; `attachment_id UUID` *(nullable; references `public.file_attachments`)*; `client_message_id UUID` *(nullable; idempotent client retry)*; `created_at`; `edited_at TIMESTAMPTZ`; `deleted_at TIMESTAMPTZ`. `UNIQUE (school_id, id)`; `UNIQUE (school_id, thread_id, thread_sequence)`; proposed `CREATE UNIQUE INDEX uq_messages_client_message ON public.messages (school_id, thread_id, sender_membership_id, client_message_id) WHERE client_message_id IS NOT NULL`. FKs: `fk_msg_thread (school_id, thread_id) → public.conversation_threads(school_id, id)`; `fk_msg_sender (school_id, sender_membership_id) → public.tenant_memberships(school_id, id)`; `fk_msg_attachment (school_id, attachment_id) → public.file_attachments(school_id, id) MATCH SIMPLE` *(nullable; MATCH SIMPLE)*. CHECK `chk_msg_content CHECK (deleted_at IS NOT NULL OR btrim(COALESCE(body,'')) <> '' OR attachment_id IS NOT NULL)`. Index `(school_id, thread_id, thread_sequence)`, `(school_id, created_at DESC)`. Persisted sequence supports `after=<lastMessageId>` reconnect; Socket.IO delivery is non-authoritative. |
| `public.announcements` | `id UUID PK`; `school_id`; `title TEXT NOT NULL CHECK (btrim(title) <> '')`; `body TEXT NOT NULL CHECK (btrim(body) <> '')`; `audience_scope TEXT NOT NULL CHECK (audience_scope IN ('SCHOOL','DIVISION','GRADE_LEVEL','SECTION'))`; `target_division_id UUID`; `target_grade_level_id UUID`; `target_section_id UUID`; `status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PENDING_APPROVAL','PUBLISHED','ARCHIVED'))`; `published_at TIMESTAMPTZ`; `created_by_membership_id`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_ann_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`; `fk_ann_division (school_id, target_division_id) → public.divisions(school_id, id) MATCH SIMPLE`; `fk_ann_grade (school_id, target_grade_level_id) → public.grade_levels(school_id, id) MATCH SIMPLE`; `fk_ann_section (school_id, target_section_id) → public.sections(school_id, id) MATCH SIMPLE`. CHECK `chk_ann_audience_shape`: `(audience_scope = 'SCHOOL' AND target_division_id IS NULL AND target_grade_level_id IS NULL AND target_section_id IS NULL) OR (audience_scope = 'DIVISION' AND target_division_id IS NOT NULL AND target_grade_level_id IS NULL AND target_section_id IS NULL) OR (audience_scope = 'GRADE_LEVEL' AND target_grade_level_id IS NOT NULL AND target_division_id IS NULL AND target_section_id IS NULL) OR (audience_scope = 'SECTION' AND target_section_id IS NOT NULL AND target_division_id IS NULL AND target_grade_level_id IS NULL)`; CHECK `chk_ann_published_at CHECK ((status = 'PUBLISHED') = (published_at IS NOT NULL) OR status = 'ARCHIVED')` *(exact rule refined by trigger; archived preserves published_at)*. Indexes `(school_id, status, published_at DESC)`, `(school_id, audience_scope)`. |
| `public.staff_channels` | `id UUID PK`; `school_id`; `name TEXT NOT NULL`; `description TEXT`; `department_id UUID` *(nullable)*; `is_archived BOOLEAN NOT NULL DEFAULT FALSE`; `created_by_membership_id`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, name)`. FKs: `fk_sc_department (school_id, department_id) → public.departments(school_id, id) MATCH SIMPLE`; `fk_sc_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. Staff-only isolation enforced by RLS/application permission checks; parents/students are never participants of `STAFF_CHANNEL` threads (open Gate 2 policy detail). |
| `public.shared_teaching_resources` | `id UUID PK`; `school_id`; `title TEXT NOT NULL`; `description TEXT`; `resource_type TEXT NOT NULL CHECK (resource_type IN ('LESSON_PLAN','WORKSHEET','EXAM_TEMPLATE','SYLLABUS','OTHER'))`; `subject_id UUID`; `grade_level_id UUID`; `file_attachment_id UUID`; `visibility TEXT NOT NULL DEFAULT 'SCHOOL' CHECK (visibility IN ('SCHOOL','DEPARTMENT','STAFF_ONLY','PRIVATE'))`; `uploaded_by_membership_id`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED'))`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_str_subject (school_id, subject_id) → public.subjects(school_id, id) MATCH SIMPLE`; `fk_str_grade (school_id, grade_level_id) → public.grade_levels(school_id, id) MATCH SIMPLE`; `fk_str_attachment (school_id, file_attachment_id) → public.file_attachments(school_id, id)`; `fk_str_uploader (school_id, uploaded_by_membership_id) → public.tenant_memberships(school_id, id)`. Index `(school_id, resource_type, status)`. |

### 4.2 Workflow & Approvals (Module 14)

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.workflow_rules` | `id UUID PK`; `school_id`; `rule_code TEXT NOT NULL`; `name TEXT NOT NULL`; `trigger_event TEXT NOT NULL`; `conditions_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `actions_jsonb JSONB NOT NULL DEFAULT '[]'::jsonb`; `is_active BOOLEAN NOT NULL DEFAULT TRUE`; `created_by_membership_id`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, rule_code)`. FK `fk_wr_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. Deterministic rule evaluation only; actions are declarative/outbox-driven and never embed raw SQL (`BR-016`). |
| `public.approval_requests` | `id UUID PK`; `school_id`; `workflow_rule_id UUID` *(nullable)*; `subject_type TEXT NOT NULL` *(e.g. `LESSON_PLAN`, `EXAM_PAPER`, `SEMESTER_ROSTER`, `ANNOUNCEMENT`; exact enum open Gate 2)*; `subject_id UUID`; `title TEXT NOT NULL`; `status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REVISION_REQUESTED','REJECTED','CANCELLED'))`; `current_version_number INTEGER NOT NULL DEFAULT 1 CHECK (current_version_number >= 1)`; `approved_version_id UUID` *(nullable; exact locked version)*; `requested_by_membership_id`; `assigned_to_membership_id UUID` *(nullable)*; `due_at TIMESTAMPTZ`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_ar_rule (school_id, workflow_rule_id) → public.workflow_rules(school_id, id) MATCH SIMPLE`; `fk_ar_requester (school_id, requested_by_membership_id) → public.tenant_memberships(school_id, id)`; `fk_ar_assignee (school_id, assigned_to_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`; circular FK `fk_ar_approved_version (school_id, approved_version_id) → public.submission_versions(school_id, id) MATCH SIMPLE` added after `submission_versions` creation. CHECK `chk_ar_approved_version CHECK (status <> 'APPROVED' OR approved_version_id IS NOT NULL)`; **CHECK `chk_ar_approved_only CHECK ((status = 'APPROVED' AND approved_version_id IS NOT NULL) OR (status <> 'APPROVED' AND approved_version_id IS NULL))`** (`INT-08` resolved: `approved_version_id` is populated iff status `APPROVED`; it must be NULL in `PENDING`, `REVISION_REQUESTED`, `REJECTED`, `CANCELLED`; historical retention outside `APPROVED` is not proposed and would require versioned approval). Indexes `(school_id, status, assigned_to_membership_id)`, `(school_id, subject_type, subject_id)`. Module 14 emits events only; it never directly mutates other modules' authoritative tables (`BR-010`). |
| `public.submission_versions` *(append-only)* | `id UUID PK`; `school_id`; `request_id`; `version_number INTEGER NOT NULL CHECK (version_number >= 1)`; `content_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `file_attachment_id UUID` *(nullable)*; `submitted_by_membership_id`; `change_note TEXT`; `created_at`. No `updated_at`/`deleted_at`. `UNIQUE (school_id, id)`; `UNIQUE (school_id, request_id, version_number)` (`BR-013` every revision creates new row). FKs: `fk_sv_request (school_id, request_id) → public.approval_requests(school_id, id)`; `fk_sv_attachment (school_id, file_attachment_id) → public.file_attachments(school_id, id) MATCH SIMPLE`; `fk_sv_submitter (school_id, submitted_by_membership_id) → public.tenant_memberships(school_id, id)`. Append-only bindings in §5; index `(school_id, request_id, version_number)`. |
| `public.approval_history` *(append-only)* | `id UUID PK`; `school_id`; `request_id`; `submission_version_id UUID` *(nullable; exact version decision applies to)*; `action TEXT NOT NULL CHECK (action IN ('SUBMITTED','APPROVED','REVISION_REQUESTED','REJECTED','CANCELLED'))`; `actor_membership_id`; `from_status TEXT`; `to_status TEXT NOT NULL`; `comment TEXT`; `created_at`. No `updated_at`. `UNIQUE (school_id, id)`. FKs: `fk_ah_request (school_id, request_id) → public.approval_requests(school_id, id)`; `fk_ah_version (school_id, submission_version_id) → public.submission_versions(school_id, id) MATCH SIMPLE`; `fk_ah_actor (school_id, actor_membership_id) → public.tenant_memberships(school_id, id)`. CHECK `chk_ah_revision_comment CHECK (action <> 'REVISION_REQUESTED' OR btrim(COALESCE(comment,'')) <> '')`. Index `(school_id, request_id, created_at DESC)`. Append-only bindings in §5. |

### 4.3 Notifications & Integration (Module 15)

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.notifications` | `id UUID PK`; `school_id`; `notification_type TEXT NOT NULL`; `title TEXT NOT NULL`; `body TEXT NOT NULL`; `payload_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `source_module TEXT`; `source_entity_type TEXT`; `source_entity_id UUID`; `dedupe_key TEXT`; `created_at`; `updated_at`. `UNIQUE (school_id, id)`; proposed `CREATE UNIQUE INDEX uq_notifications_dedupe ON public.notifications (school_id, dedupe_key) WHERE dedupe_key IS NOT NULL`. Index `(school_id, created_at DESC)`. |
| `public.notification_delivery_logs` | `id UUID PK`; `school_id`; `notification_id`; `recipient_id UUID NOT NULL` *(**`G2` DEFERRED pending `B-DOM-03` — not finalized as membership-only**; proposed placeholder meaning and FK/uniqueness are conditional on the approved recipient model alternatives below)*; `channel TEXT NOT NULL CHECK (channel IN ('IN_APP','TELEGRAM'))`; `status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENT','FAILED','DEAD_LETTERED'))`; `attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0)`; `provider_message_id TEXT`; `last_error_code TEXT`; `next_retry_at TIMESTAMPTZ`; `delivered_at TIMESTAMPTZ`; `version`; timestamps. `UNIQUE (school_id, id)`; provisional **`UNIQUE (school_id, notification_id, recipient_id, channel)`** implementing `BR-011` delivery idempotency per `(notification_id, recipient_id, channel)` — exact uniqueness columns await the approved recipient key. FKs: `fk_ndl_notification (school_id, notification_id) → public.notifications(school_id, id) ON DELETE RESTRICT`; proposed `fk_ndl_recipient (school_id, recipient_id) → public.tenant_memberships(school_id, id) ON DELETE RESTRICT` is **NOT approved/finalized** and is valid only under Alternative A if `B-DOM-03` confirms membership-only recipients; otherwise replace with the approved recipient contract. Indexes `(school_id, status, next_retry_at)`, `(school_id, recipient_id, channel)`. Provider calls happen only in workers outside DB transactions (`BR-016`). |

**Notification recipient model alternatives (`G2` deferred pending `B-DOM-03` — no option selected):**

- **Alternative A — membership-only recipient:** `recipient_id` FK to `public.tenant_memberships(school_id, id)` with the provisional unique `(school_id, notification_id, recipient_id, channel)`. Valid only if `B-DOM-03` confirms external guardians/parents without a `tenant_memberships` row are out of scope for v1 notification delivery. If selected, fail closed on attempts to address a non-member external guardian.
- **Alternative B — polymorphic/discriminated recipient reference:** add an explicit recipient-type discriminant (e.g., `recipient_type TEXT NOT NULL CHECK (recipient_type IN ('MEMBERSHIP','GUARDIAN','USER','EXTERNAL'))`) with nullable typed references (`membership_id`, `guardian_id`, `user_id`, external contact reference) plus a CHECK enforcing exactly-one matching type/reference shape; `recipient_id`/uniqueness is then derived from the typed key (or a surrogate canonical recipient id) and no single membership-only FK can exist. Prefer a canonical recipient key if polymorphic FKs are used; exact columns/FK/unique contract must be approved before materialization.
- **Alternative C — separate recipient table:** e.g., `public.notification_recipients` (tenant-scoped, canonical recipient identity with type/status/links to membership/guardian/user/external contact) referenced by `notification_delivery_logs.recipient_id` with composite FK and idempotency uniqueness on `(school_id, notification_id, recipient_id, channel)`. This adds a table/ownership/RLS/grants contract to `005` and requires `B-DOM-03` confirmation plus Gate 2 approval.

**Fail-closed rule for `G2`:** `005` must not materialize the membership-only FK or any other recipient model until `B-DOM-03` confirmation and Gate 2 approve one exact model; the `notification_delivery_logs` materialization preflight must abort (`42501`/`23514`) if the recipient contract is unresolved or does not match the approved schema. No external/guardian recipient data is invented or assumed.
| `public.telegram_account_links` | `id UUID PK`; `school_id`; `user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT` *(global entity exception)*; `telegram_chat_id TEXT` *(nullable until linked)*; `link_token_hash TEXT` *(nullable; only hashed token, never plaintext)*; `link_token_expires_at TIMESTAMPTZ`; `status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','REVOKED'))`; `linked_at TIMESTAMPTZ`; `revoked_at TIMESTAMPTZ`; `version`; timestamps. `UNIQUE (school_id, id)`; proposed `UNIQUE (school_id, user_id)` (one link per user per school); `CREATE UNIQUE INDEX uq_telegram_active_chat ON public.telegram_account_links (school_id, telegram_chat_id) WHERE status = 'ACTIVE' AND telegram_chat_id IS NOT NULL`; `CREATE UNIQUE INDEX uq_telegram_link_token_hash ON public.telegram_account_links (link_token_hash) WHERE link_token_hash IS NOT NULL`. CHECK `chk_tal_status_shape CHECK ((status = 'PENDING' AND linked_at IS NULL AND revoked_at IS NULL) OR (status = 'ACTIVE' AND telegram_chat_id IS NOT NULL AND linked_at IS NOT NULL AND revoked_at IS NULL) OR (status = 'REVOKED' AND revoked_at IS NOT NULL))`; CHECK `chk_tal_token_expiry CHECK (link_token_expires_at IS NULL OR link_token_expires_at > created_at)` *(10-minute lifetime enforced by app, proposed)*. |
| `public.integration_adapter_configs` | `id UUID PK`; `school_id`; `adapter_type TEXT NOT NULL CHECK (adapter_type IN ('TELEGRAM','TRANSACTION_VERIFY','AI','OCR','OBJECT_STORAGE'))`; `provider_code TEXT NOT NULL`; `config_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb` *(non-secret provider settings; secrets referenced via approved secret store only, never stored in plaintext)*; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DISABLED'))`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, adapter_type, provider_code)`. No `DELETE` grant to runtime. |

### 4.4 Transport Management (Module 9)

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.vehicles` | `id UUID PK`; `school_id`; `plate_number TEXT NOT NULL`; `label TEXT`; `capacity INTEGER NOT NULL CHECK (capacity > 0)`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','MAINTENANCE','RETIRED'))`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, plate_number)`. |
| `public.bus_routes` | `id UUID PK`; `school_id`; `name TEXT NOT NULL`; `vehicle_id UUID` *(nullable)*; `direction TEXT NOT NULL DEFAULT 'BOTH' CHECK (direction IN ('MORNING','AFTERNOON','BOTH'))`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE'))`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, name)`. FK `fk_br_vehicle (school_id, vehicle_id) → public.vehicles(school_id, id) MATCH SIMPLE`. |
| `public.route_stops` | `id UUID PK`; `school_id`; `route_id`; `stop_name TEXT NOT NULL`; `sequence INTEGER NOT NULL CHECK (sequence >= 1)`; `pickup_time TIME`; `dropoff_time TIME`; `latitude NUMERIC(9,6)`; `longitude NUMERIC(9,6)`; `version`; timestamps. `UNIQUE (school_id, id)`; **`UNIQUE (school_id, route_id, id)`** (route-bound parent key for assignment FKs); `UNIQUE (school_id, route_id, sequence)`. FK `fk_rs_route (school_id, route_id) → public.bus_routes(school_id, id) ON DELETE RESTRICT`. Index `(school_id, route_id, sequence)`. |
| `public.student_transport_assignments` | `id UUID PK`; `school_id`; `student_enrollment_id`; `route_id`; `pickup_stop_id UUID` *(nullable)*; `dropoff_stop_id UUID` *(nullable)*; `effective_from DATE NOT NULL DEFAULT CURRENT_DATE`; `effective_to DATE`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','CANCELLED'))`; `created_by_membership_id`; `version`; timestamps. `UNIQUE (school_id, id)`; proposed `CREATE UNIQUE INDEX uq_sta_active_enrollment ON public.student_transport_assignments (school_id, student_enrollment_id) WHERE status = 'ACTIVE'`. FKs: `fk_sta_enrollment (school_id, student_enrollment_id) → public.student_enrollments(school_id, id) ON DELETE RESTRICT`; `fk_sta_route (school_id, route_id) → public.bus_routes(school_id, id) ON DELETE RESTRICT`; **`fk_sta_pickup_stop (school_id, route_id, pickup_stop_id) → public.route_stops(school_id, route_id, id) MATCH SIMPLE`**; **`fk_sta_dropoff_stop (school_id, route_id, dropoff_stop_id) → public.route_stops(school_id, route_id, id) MATCH SIMPLE`** (both include `route_id` per `INT-05`, so pickup/dropoff stop must belong to the assigned route); `fk_sta_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. CHECK `chk_sta_dates CHECK (effective_to IS NULL OR effective_to >= effective_from)`. Pickup authorization reads `student_guardian_links.can_pickup` through Module 5 façade; no direct cross-module FK is proposed. |
| `public.transport_attendance` | `id UUID PK`; `school_id`; `student_transport_assignment_id`; `attendance_date DATE NOT NULL`; `trip_direction TEXT NOT NULL CHECK (trip_direction IN ('PICKUP','DROPOFF'))`; `status TEXT NOT NULL CHECK (status IN ('BOARDED','ABSENT','DROPPED_OFF','MISSED'))`; `recorded_by_membership_id`; `recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`; `note TEXT`; `version`; timestamps. `UNIQUE (school_id, id)`; `UNIQUE (school_id, student_transport_assignment_id, attendance_date, trip_direction)` (one status per assignment/date/direction). FKs: `fk_ta_assignment (school_id, student_transport_assignment_id) → public.student_transport_assignments(school_id, id) ON DELETE RESTRICT`; `fk_ta_recorder (school_id, recorded_by_membership_id) → public.tenant_memberships(school_id, id)`. Index `(school_id, attendance_date, trip_direction)`. |

### 4.5 Facilities & Resources — v1.0 EMIS Scope (Module 10)

Per physical design §6.3, `equipment_assets` and `maintenance_requests` are **deferred to v1.1** and are intentionally not created by `005`.

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.facilities` | `id UUID PK`; `school_id`; `facility_code TEXT NOT NULL`; `name TEXT NOT NULL`; `category TEXT NOT NULL CHECK (category IN ('INSTRUCTIONAL','WASH','SANITATION','ADMINISTRATIVE','OTHER'))`; `total_count INTEGER NOT NULL DEFAULT 0 CHECK (total_count >= 0)`; `functional_count INTEGER NOT NULL DEFAULT 0 CHECK (functional_count >= 0 AND functional_count <= total_count)`; `is_water_source BOOLEAN NOT NULL DEFAULT FALSE`; `is_handwashing_station BOOLEAN NOT NULL DEFAULT FALSE`; `is_toilet BOOLEAN NOT NULL DEFAULT FALSE`; `gender_separated BOOLEAN`; `condition_status TEXT NOT NULL DEFAULT 'FUNCTIONAL' CHECK (condition_status IN ('FUNCTIONAL','PARTIAL','NON_FUNCTIONAL'))`; `emis_reportable BOOLEAN NOT NULL DEFAULT TRUE`; `notes TEXT`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, facility_code)`. Index `(school_id, category, emis_reportable)`. Proposed WASH/EMIS counts modeled as per-school rows with non-negative bounded counts and boolean WASH indicators; exact EMIS indicator taxonomy/columns require Gate 2 confirmation. No `DELETE` grant to runtime. |

---

## 5. Triggers, Functions, and Proposed Domain Invariants

All trigger functions below `LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp`, owned by `app_owner`, fully schema-qualified, explicit `USING ERRCODE`, **except** `public.record_approval_history()` in item 3 which is explicitly `SECURITY DEFINER` owned by `app_owner` with fixed `SET search_path = pg_catalog, pg_temp` (so it is the sole writer of append-only `approval_history` under the `app_owner` FORCE-RLS policy).

1. **`public.enforce_announcement_publish_state() RETURNS TRIGGER`** — `BEFORE INSERT OR UPDATE ON public.announcements FOR EACH ROW`:
   - `PUBLISHED` requires non-empty `title`/`body`, valid audience target shape, and sets `published_at = COALESCE(NEW.published_at, NOW())`.
   - Transition guard: `DRAFT → PENDING_APPROVAL → PUBLISHED → ARCHIVED` (also allow `DRAFT → PUBLISHED` only if school policy allows; proposed require `PENDING_APPROVAL` for staff roles or open Gate 2), `PUBLISHED → ARCHIVED`; no un-publish without a new draft; reject invalid/backward transitions with `23514`.
   - `ARCHIVED` requires prior published state (`OLD.status = 'PUBLISHED'` or `OLD.status = 'ARCHIVED'`) and preserves `published_at`.
   - Enforce `NEW.version = OLD.version + 1` on update.
2. **`public.enforce_message_sequence() RETURNS TRIGGER`** — `BEFORE INSERT ON public.messages FOR EACH ROW`: if `NEW.thread_sequence IS NULL` or `<= 0`, raise `23514`. **Single sequence authority (`INT-06`):** no `next_thread_sequence(UUID)` helper is defined by `005`; the normal write path must lock the parent `conversation_threads` row (`SELECT ... FOR UPDATE`) and compute `COALESCE(MAX(thread_sequence), 0) + 1` for `(school_id, thread_id)` in the same transaction before insert (the function may additionally verify `NEW.thread_sequence` is not greater than current max+1 while holding that lock). Unique `(school_id, thread_id, thread_sequence)` rejects duplicates. Deleted messages remain persisted (tombstone via `deleted_at`, body redaction allowed only through controlled path) to preserve sequence/audit.
3. **`public.enforce_approval_state_transitions() RETURNS TRIGGER`** — `BEFORE INSERT OR UPDATE ON public.approval_requests FOR EACH ROW`:
   - Allowed status transitions: `PENDING → APPROVED | REVISION_REQUESTED | REJECTED | CANCELLED`; `REVISION_REQUESTED → PENDING` only with a new `current_version_number`; terminal `APPROVED`/`REJECTED`/`CANCELLED` cannot transition to another status (proposed; reopen requires new request).
   - `APPROVED` requires non-null `approved_version_id`, and that the referenced `submission_versions` row belongs to the same `(school_id, request_id)` and has `version_number = current_version_number` (enforced via trigger/owner helper query; exact locking `FOR SHARE` to prevent concurrent version mutation; `BR-013`). `approved_version_id` must be NULL for all non-`APPROVED` statuses per `chk_ar_approved_only` (§4.2).
   - **Single authoritative `approval_history` writer (`INT-07`, `G3` conditionally approved direction):** `public.record_approval_history()` (`SECURITY DEFINER`, owner `app_owner`, `SET search_path = pg_catalog, pg_temp`, bound as **`AFTER INSERT OR UPDATE OF status ON public.approval_requests FOR EACH ROW`**) inserts immutable history rows in the same transaction:
     - **On `INSERT` of an `approval_requests` row:** guarantee exactly one initial history row with `action = 'SUBMITTED'`, `from_status IS NULL`, `to_status = NEW.status` (initial `PENDING` per CHECK/default), `submission_version_id = NEW.approved_version_id` only when applicable (normally NULL), `actor_membership_id` = validated requester `NEW.requested_by_membership_id` (must be an active membership of the same school; otherwise reject `23514`).
     - **On `UPDATE` where `OLD.status IS DISTINCT FROM NEW.status`:** insert the immutable history row deriving `from_status`/`to_status` from `OLD`/`NEW`, `action` from the transition (`APPROVED`/`REVISION_REQUESTED`/`REJECTED`/`CANCELLED`; `SUBMITTED` only on initial insert/`REVISION_REQUESTED → PENDING` as defined by the approved state contract), and `submission_version_id` where applicable (e.g., `NEW.approved_version_id` on `APPROVED`). Same-status updates emit no history row (or fail closed if status shape invalid).
     - **Trusted validated actor attribution:** `actor_membership_id` must be the operation's validated actor/membership established by the approved controlled-write/auth path and revalidated in the same transaction as an active `tenant_memberships` row in the same tenant — **not** a plain client-settable `app.current_membership_id` GUC alone. Because no `005` `app_writes.*` contract is finalized, the exact validated actor mechanism (e.g., approved security-definer context set only inside the validated write function/session contract, with fail-closed revalidation) requires `B-SEC-04` and Gate 2 approval; missing/invalid/untrusted actor or cross-tenant actor raises `23514` and aborts the request mutation/history insert. The trigger never accepts an unvalidated client-supplied actor id.
     - `approval_history` remains append-only (UPDATE/DELETE/TRUNCATE blocked for non-owner) and `app_runtime` receives only `SELECT` (no direct INSERT/UPDATE/DELETE grant or insert policy), so runtime can neither double-insert nor forge history; any direct request status update/insert missing the transactionally inserted history fails by the trigger/required-history invariant.
   - Enforce `NEW.version = OLD.version + 1` on update (insert default `version = 1`).
4. **Append-only bindings (reuse `public.prevent_append_only_mutation()` from `001`)**:
   - `public.submission_versions`: `trg_sv_no_update_delete BEFORE UPDATE OR DELETE FOR EACH ROW`, `trg_sv_no_truncate BEFORE TRUNCATE FOR EACH STATEMENT`.
   - `public.approval_history`: `trg_ah_no_update_delete BEFORE UPDATE OR DELETE FOR EACH ROW`, `trg_ah_no_truncate BEFORE TRUNCATE FOR EACH STATEMENT`.
5. **`public.enforce_notification_link_state() RETURNS TRIGGER`** — `BEFORE INSERT OR UPDATE ON public.telegram_account_links FOR EACH ROW`: enforces one-way `PENDING → ACTIVE → REVOKED` (re-linking creates new row or explicit approved transition), `ACTIVE` requires `linked_at`/`telegram_chat_id`, `REVOKED` sets `revoked_at = COALESCE(revoked_at, NOW())`, tokens hashed only; enforces `version + 1` on update; rejects plaintext-looking token fields (no plaintext column exists).
6. **`public.enforce_notification_delivery_state() RETURNS TRIGGER`** — `BEFORE UPDATE ON public.notification_delivery_logs FOR EACH ROW`: `attempt_count` non-decreasing, delivered only from `PENDING`/`FAILED`, `DEAD_LETTERED` terminal, no channel/notification/recipient mutation, `version + 1` on update. Uniqueness `(school_id, notification_id, recipient_id, channel)` is the idempotency authority (`BR-011`).
7. **Optional/Open:** trigger/function to maintain `updated_at`; direct write path vs controlled-write functions for collaboration/workflow. No approved names exist; see §9.

---

## 6. Ownership, Grants, and RLS Matrix

### 6.1 Ownership & Table/Function Grants (Proposed Executable Contracts)

```sql
-- Ownership (all 005 tables/functions/triggers)
ALTER TABLE public.communication_book_entries, public.conversation_threads,
  public.conversation_participants, public.messages, public.announcements,
  public.staff_channels, public.shared_teaching_resources,
  public.workflow_rules, public.approval_requests, public.submission_versions,
  public.approval_history, public.notifications, public.notification_delivery_logs,
  public.telegram_account_links, public.integration_adapter_configs,
  public.vehicles, public.bus_routes, public.route_stops,
  public.student_transport_assignments, public.transport_attendance,
  public.facilities
  OWNER TO app_owner;

REVOKE ALL ON TABLE
  public.communication_book_entries, public.conversation_threads,
  public.conversation_participants, public.messages, public.announcements,
  public.staff_channels, public.shared_teaching_resources,
  public.workflow_rules, public.approval_requests, public.submission_versions,
  public.approval_history, public.notifications, public.notification_delivery_logs,
  public.telegram_account_links, public.integration_adapter_configs,
  public.vehicles, public.bus_routes, public.route_stops,
  public.student_transport_assignments, public.transport_attendance,
  public.facilities
  FROM PUBLIC, app_runtime, app_event_consumer,
       app_platform_runtime, app_outbox_relay, app_maintenance,
       app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner;

-- Mutable collaboration/notification/transport/facility runtime tables:
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.communication_book_entries, public.conversation_threads,
  public.conversation_participants, public.messages, public.announcements,
  public.staff_channels, public.shared_teaching_resources,
  public.workflow_rules, public.approval_requests,
  public.notifications, public.notification_delivery_logs,
  public.telegram_account_links, public.integration_adapter_configs,
  public.vehicles, public.bus_routes, public.route_stops,
  public.student_transport_assignments, public.transport_attendance,
  public.facilities
  TO app_runtime;

-- Append-only tables: submission_versions accepts runtime INSERT; approval_history is trigger-written only (SELECT only to runtime)
GRANT SELECT, INSERT ON TABLE public.submission_versions TO app_runtime;
GRANT SELECT ON TABLE public.approval_history TO app_runtime;

-- Workers/auditor read-only where proposed
GRANT SELECT ON TABLE public.notifications, public.notification_delivery_logs,
  public.announcements, public.workflow_rules, public.approval_requests,
  public.approval_history, public.facilities
  TO sec_compliance_auditor;
GRANT SELECT ON TABLE public.notifications, public.notification_delivery_logs
  TO app_event_consumer;  -- async notification worker reads only; writes via owner functions/controlled path (open Gate 2)
```

- `DELETE` and `TRUNCATE` are revoked from all runtime/worker roles on all 005 tables (deletion/archival is logical via status/timestamps). `app_owner` owns tables/functions; no grants to retired `app_migrator` or nonexistent `auth_lookup_owner`.
- `app_runtime` no direct grants on `auth.*`/`internal_migrations.*`; no `TRUNCATE` grants anywhere.

### 6.2 RLS Policies (Proposed Exact Pattern)

For every tenant table `T` in §4, policies are **grant-aligned** (a policy never substitutes for a missing table grant):

```sql
ALTER TABLE public.<T> ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.<T> FORCE ROW LEVEL SECURITY;
CREATE POLICY pol_<T>_runtime_select ON public.<T> FOR SELECT TO app_runtime USING (<pred>);
-- Mutable tables with SELECT, INSERT, UPDATE grant (explicit per-operation policies; never FOR ALL):
CREATE POLICY pol_<T>_runtime_insert ON public.<T> FOR INSERT TO app_runtime WITH CHECK (<pred>);
CREATE POLICY pol_<T>_runtime_update ON public.<T> FOR UPDATE TO app_runtime USING (<pred>) WITH CHECK (<pred>);
-- Append-only submission_versions: INSERT only, no UPDATE/DELETE policy:
CREATE POLICY pol_submission_versions_runtime_insert ON public.submission_versions FOR INSERT TO app_runtime WITH CHECK (<pred>);
-- approval_history: SELECT only to app_runtime (history inserted by app_owner trigger function; no runtime INSERT/UPDATE/DELETE policy)
CREATE POLICY pol_<T>_owner_controlled ON public.<T> FOR ALL TO app_owner USING (<pred>) WITH CHECK (<pred>);
CREATE POLICY pol_<T>_auditor_select ON public.<T> FOR SELECT TO sec_compliance_auditor USING (<pred>); -- only where §6.1 grants SELECT
```

For the read-only async-notification consumer (`app_event_consumer` has `SELECT` only on `notifications` and `notification_delivery_logs` in §6.1), add explicit tenant-predicate policies (otherwise FORCE RLS yields zero rows):
`CREATE POLICY pol_notifications_event_consumer_select ON public.notifications FOR SELECT TO app_event_consumer USING (<pred>);`
`CREATE POLICY pol_ndl_event_consumer_select ON public.notification_delivery_logs FOR SELECT TO app_event_consumer USING (<pred>);`

where `<pred>` is `school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`. Missing/blank tenant context fails closed. The `app_owner` tenant-predicated policy supports owner/SECURITY DEFINER paths under FORCE RLS (**Batch A conditionally approved standard, Report 27; prerequisite; subject to `B-SEC-01`/`B-SEC-04`/`B-DB-02`**); no `USING (true)`/`BYPASSRLS`/`app_controlled_writer` alternative is approved. Append-only `submission_versions` has `SELECT, INSERT` grants/policies only; `approval_history` has `SELECT` for runtime/auditor and owner-only INSERT via `record_approval_history()`; no runtime UPDATE/DELETE policy on either. The rejectable `app_event_consumer` write path remains owner-function/controlled-path only unless Gate 2 separately approves grants and policies for it; fail-closed by default.

---

## 7. FRESH_DB_CHG_003 Guard and Compatibility Requirements

`005` must leave absent all five forbidden objects expected absent before frozen `007`: `public.payment_allocation_batches`, `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, `auth.financial_idempotency_legal_holds`, `auth.kms_evidence_signing_keys`. It must not alter `auth.*`, `public.payment_allocations` (`batch_id`/`allocation_batch_id`), `public.verified_payments`, `public.financial_operation_idempotency`, `public.outbox_events`, `public.background_jobs`, or any 006 Knowledge/AI/Reporting/storage table.

`005` must remain compatible with frozen `007` prerequisites (`school_tenants`, `tenant_memberships`, `payment_allocations`, `verified_payments`, `financial_operation_idempotency`, `outbox_events`) and with `004` tables used only through read references (`sections`, `subjects`, etc.).

---

## 8. Audit Row / Fingerprint Contract

Atomic audit row inserted before `COMMIT`:

- `migration_id = 'DB-CHG-005'`
- `migration_version = '1.0.0'`
- `migration_run_id = uuidv7()`
- `starting_schema_variant = 'AT_DB_CHG_004'`
- `synthetic_batch_headers_created = 0`
- `legacy_allocation_rows_assigned = 0`
- `metadata_jsonb`:

```json
{
  "pre_fingerprint": "FP_DB_CHG_004",
  "post_fingerprint": "FP_DB_CHG_005",
  "implementation_of_record": "Option B IoR Replacement Baseline",
  "provenance": {
    "slot": 5,
    "file": "005_db_chg_005.sql",
    "identity": "DB-CHG-005/1.0.0",
    "historical_frozen_bytes_claimed": false
  },
  "cr_refs": ["MD-01", "MD-02", "MD-07", "MD-08"]
}
```

Runner `liveFingerprint()` must observe `FP_DB_CHG_005` after `005` commits; no SQL/digest is updated in Phase 2.

---

## 9. Traceability, Divergences, and Open Gate 2 Items

### 9.1 Requirements / Invariants Covered

- `FR-ERP-009` (transport & facilities EMIS counts), `FR-COL-001` (communication book), `FR-COL-002` (direct messaging), `FR-COL-003` (targeted announcements), `FR-COL-004` (staff spaces), `FR-COL-005` (resource sharing), `FR-WF-002`–`FR-WF-006` (workflow/approval notification integration), `FR-WF-003`/`FR-WF-006` (outbox/async), `BR-010`/`BR-011`/`BR-013`/`BR-016`, `NFR-001`/`NFR-005`.
- Physical §6.4 composite FK rows for `communication_book_entries`, `conversation_participants`/`messages`, `route_stops`/`student_transport_assignments`, `submission_versions`/`approval_history`, `notification_delivery_logs`; §6.3 facilities deferral; §9 outbox; persistence-first realtime and notification idempotency.

### 9.2 Divergences / Unapproved-Source Gaps to Resolve

| Gap / Divergence | Evidence | Proposed treatment | Status |
|---|---|---|---|
| No APPROVED — FROZEN `DB-CHG-005` schema or Part 4 endpoint spec located | `docs/` has no `DB-CHG-005` spec; Phase 4 strategy names only `DB-CHG-004` (Wave 2) and `DB-CHG-006` (Wave 3) | Batch G conditionally approved proposed `005` schema direction subject to recipient/history decisions; all columns/enums/triggers in §§4–5 remain proposed for Gate 2 | **Conditionally approved direction (Batch G); pending `B-DOM-03`/`B-SEC-04`/`B-DB-02` + Gate 2** |
| `MD-08` assigns collaboration/workflow/notifications/transport/facilities to `005` Wave 2, while `.agent/modules/communication.md` says Module 7 Wave 3/`DB-CHG-006` and Phase 4 strategy lists comms/AI in Wave 3 `DB-CHG-006` | `.agent/modules/communication.md`; `phase-4-implementation-strategy.md` line 55; approved `MD-08` | Follow approved `MD-08` split; future versioned correction of derived note/strategy wording under separately authorized Batch I reconciliation | **Resolved by `MD-08`; docs correction Batch I separate** |
| `app_writes.*` controlled-write function names/contracts absent for these domains | Phase 4 strategy requires controlled writes only explicitly for Wave 2 academics; no 005 function names found | Propose RLS-gated direct `SELECT/INSERT/UPDATE` + triggers, no DELETE/TRUNCATE; controlled-write alternative remains pending exact contract; direct grant not yet finally approved | **Conditionally approved schema direction; direct-write posture pending Gate 2** |
| Notification `recipient_id` semantics/FK (membership vs guardian/user) | `BR-011` names `(notification_id, recipient_id, channel)` without physical FK; guardian may lack membership | **`G2` deferred pending `B-DOM-03`:** membership-only FK NOT finalized; alternatives A (membership-only), B (polymorphic/discriminated), C (separate recipient table) recorded in §4.3; materialization fail-closed pending approved model + uniqueness | **DEFERRED — OWNER CONFIRMATION (`B-DOM-03`) + Gate 2** |
| `conversation_participants.last_read_message_id` circular FK; thread sequence allocation | Not specified in physical design | Proposed FK added after `messages` or left unconstrained; `thread_sequence` assigned under conversation thread row lock as `MAX+1` (no separate sequence helper function); confirm mechanism | **Open Gate 2** |
| Announcement publish workflow: direct `DRAFT → PUBLISHED` vs mandatory `PENDING_APPROVAL` | `communication.md` says `status = 'PUBLISHED'` rule; Phase 4 Wave 3 mentions announcements | Proposed state machine with `PENDING_APPROVAL` path; confirm whether direct publish allowed by role/policy | **Open Gate 2** |
| Approval history auto-insert vs controlled path; approved-version locking exact mechanism | `BR-013` requires exact version lock; no approved trigger/body | **`G3` conditionally approved direction:** single authoritative `record_approval_history()` `SECURITY DEFINER` `AFTER INSERT OR UPDATE OF status` trigger writer guaranteeing initial `SUBMITTED` row, validated actor attribution (not plain client GUC alone), append-only history, runtime `SELECT` only; exact validated-actor/`FOR SHARE`/lock contract pending `B-SEC-04` + Gate 2 | **Conditionally approved direction (`G3`); exact contract pending `B-SEC-04` + Gate 2** |
| Facilities EMIS/WASH taxonomy/column exactness | Conceptual v1.3 says WASH counts for EMIS; physical has no DDL | Proposed `facilities` columns/counts; confirm EMIS indicator taxonomy (`OPS-ST`/reporting alignment) | **Open Gate 2** |
| Transport attendance granularity (trip/session/direction) | Entity list has `TransportAttendance` only; no detailed spec | Proposed assignment/date/direction model; confirm actual trip/session representation | **Open Gate 2** |
| FORCE RLS/direct-RUNTIME-write policy approach | 001/003/004 propose FORCE RLS; owner vs policy role | Proposed `app_runtime`/`app_owner` policies; Batch A conditionally approved tenant-predicated owner policy standard; `app_controlled_writer` alternative not approved | **Conditionally approved direction (Batch A prerequisite); pending `B-SEC-04`/`B-DB-02` + Gate 2** |
| No SQL file, manifest digest change, P1 blocker removal, migration, or runtime execution in Phase 2 | Governance `APR-W0D2-01`, `APR-RUN-01` | Remain **NOT AUTHORIZED/NOT RUN** | Verified |

**Unresolved decision details (consequences and minimum information needed before materialization):**

- **Notification recipient identity (`recipient_id`, `G2` deferred pending `B-DOM-03`):** proposing FK to `tenant_memberships(school_id, id)` excludes external guardians/parents who have no membership; a nullable/alternate recipient reference or separate recipient table changes the FK/uniqueness contract and notification delivery tests. Alternatives A/B/C are recorded in §4.3; no option is selected/finalized. Minimum information: `B-DOM-03` confirmation whether external guardians are in scope for v1, authoritative recipient entity/key for each channel, and exact `BR-011` uniqueness columns; materialization fails closed until selected and approved.
- **Circular FKs (`conversation_participants.last_read_message_id → messages`, `approval_requests.approved_version_id → submission_versions`):** both require post-create `ALTER TABLE ... ADD CONSTRAINT` after referenced tables exist, with nullable cursor/version columns and insert/update ordering; if left unconstrained, referential integrity is lost. Minimum information: approve two-phase FK creation in `005` and whether `ON DELETE RESTRICT` applies; confirm trigger/controlled update path for `last_read_message_id` and exact version-row matching rule for approved version.
- **Write posture (direct runtime DML vs controlled functions/owner-only trigger inserts):** direct `SELECT/INSERT/UPDATE` plus triggers is proposed for the mutable tables subject to Gate 2; `approval_history` is already owner-trigger-written (`G3` conditionally approved direction) with runtime `SELECT` only, and `notification_delivery_logs` recipient contract is deferred (`G2` pending `B-DOM-03`). If Gate 2 requires `app_writes.*` controlled functions or owner-only inserts for other tables, the grant/RLS contract and functions must be added before SQL authoring, otherwise runtime writes will fail closed or bypass intended guards. Minimum information: approve direct-write posture per table or the exact controlled functions/grants and trigger ownership path.
- **Facilities EMIS/WASH taxonomy:** per-school rows with boolean WASH indicators and bounded counts may not match the authoritative EMIS/WASH indicator taxonomy; incorrect columns would produce non-reportable exports. Minimum information: exact approved EMIS/WASH indicator/count definitions and whether facilities are one row per school or per facility type.
- **Transport attendance granularity:** proposed assignment/date/direction uniqueness may not model actual trips/sessions or route-stop events; mismatch changes uniqueness keys and FK design. Minimum information: approved trip/session model, whether attendance is per assignment/date/direction or per trip/stop, and how route/vehicle/stop changes are versioned.
- **Announcement workflow and approval-history emission:** whether `DRAFT → PUBLISHED` is permitted and whether history inserts are trigger-generated or application/controlled-path generated changes runtime grants and audit completeness. `G3` conditionally approved the `AFTER INSERT OR UPDATE OF status` trigger-writer direction with validated actor attribution (not a plain client GUC alone), guaranteed initial `SUBMITTED` row, and runtime `SELECT`-only on `approval_history`; exact validated-actor mechanism, trigger/body, and `FOR SHARE`/version lock contract remain pending `B-SEC-04` and Gate 2. Minimum information: approved state machine/role policy and exact validated-actor/history-emission contract (`BR-013`/`BR-010`).
- **FORCE RLS owner policy design:** Batch A conditionally approved the `app_owner` tenant-predicate policy standard for SECURITY DEFINER/owner writes (`pol_<table>_owner_controlled`; no `USING (true)`/`BYPASSRLS`; `app_controlled_writer` alternative not approved); subject to `B-SEC-01`/`B-SEC-04`/`B-DB-02` and Gate 2. Minimum information: owner operations always run with tenant context set or an explicitly approved exception table exists.
- **Nullable-column register:** the §4 register is proposed; any mismatch with approved schemas will change DDL constraints. Minimum information: Gate 2 approval of the exact register or corrections per table.
- **No SQL file, manifest digest change, P1 blocker removal, migration, or runtime execution in Phase 2:** remains **NOT AUTHORIZED/NOT RUN** pending `APR-W0D2-01`/`APR-RUN-01` and Gate 2 approval.
