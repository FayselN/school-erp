# Phase 2 Completion & Gate 2 Review Report — Option B Replacement Baseline Specifications and Runbook Revision

**Task / Scope:** `W0-KMS-S3-REMEDIATION-001` Phase 2 — documentation/specification only for Stage B `001`–`006` replacement baselines (`MD-01`/`MD-02`) and versioned runbook revision (`MD-05`/`MD-06`), incorporating approved conflict resolutions `MD-03`/`MD-04`/`MD-07`/`MD-08` (`MD-09`/`MD-10` guardrails unchanged)  
**Date:** 2026-12-26  
**Approval Basis:** Gate 1 **ACCEPTED** (findings `C1`–`C8`, `MD-01`–`MD-10`, `R-01`–`R-14`); Phase 2 scope and conflict resolutions approved by user (`MD-01`–`MD-08`)  
**Status:** **PHASE 2 DELIVERABLES COMPLETE — READY FOR GATE 2 REVIEW**; Gate 2 acceptance/closure **PENDING**; no SQL materialization, manifest change, migration, runtime verification, or commit authorized/performed in Phase 2

---

## 1. Scope, Authority & Guardrails

Phase 2 produced **proposed specification documents only**:

- Six versioned proposed replacement-baseline specifications for Stage B slots `001`–`006`, marked `PROPOSED — PENDING APPROVAL` and authored as `.proposed.md` files under `docs/04-system-design/database/`.
- One versioned runbook revision draft (`v1.11 PROPOSED — PENDING APPROVAL`) under `docs/05-implementation/`, preserving frozen v1.10 unchanged.
- This sanitized Phase 2 evidence report.

**Not authorized / not performed in Phase 2:**

- `APR-W0D2-01`: creating `db/migrations/stage-b-app/001_activity_3_2_base.sql`–`006_db_chg_006.sql`, updating `manifest.json` digests/statuses, or removing `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`.
- `APR-RUN-01` / `WP-06`: container startup, migration execution, DB audits, runtime re-verification, or any runtime claim.
- Editing frozen `DB-CHG-007 v1.4.8`, Stage A/B `007`–`009` SQL, frozen runbook v1.10, `infra/redis/users.acl.template`, or reading/moving/modifying `session_history.json`.
- `git commit` / `git push`.
- Starting Wave 1, closing `P4-C06`, accepting Stage 3, or closing Gate 2.

**Lineage rule honored (`MD-02`):** all six replacement specifications reuse manifest slots/filenames/identities `001`–`006` and are labeled **Option B Implementation-of-Record (IoR) Replacement Baseline** in provenance metadata. None claims recovery of unavailable historical frozen SQL bytes; all state `historical_frozen_bytes_claimed: false` for the audit contract.

---

## 2. Authoritative Sources Consulted

- `docs/04-system-design/database/physical-database-design-and-migration.md` (v1.4.1) — physical conventions, composite FK register, outbox, ACL/live-revalidation rule, facilities deferral.
- `docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md` (v1.3) — modules/entities and business rules `BR-010`, `BR-011`, `BR-013`–`BR-016`.
- `docs/02-domain-analysis/business-process-flows.md` (v1.3) — notification idempotency, workflow/approval separation, real-time persistence.
- `docs/03-system-architecture/phase-3-architecture-baseline.md` (v1.2) — module ownership, outbox, persistence authority, external isolation, `pgvector`/object storage decisions.
- `docs/01-requirements/functional-requirements.md` (v1.1) — `FR-COL-*`, `FR-WF-*`, `FR-AI-*`, `FR-ERP-009`/`010`, 4-tier AI privacy model.
- `docs/04-system-design/backend/api-and-integration-specifications.md` (v1.4.7) — Telegram/object storage/AI-OCR/realtime and background-job contracts.
- `docs/04-system-design/frontend/client-and-realtime-integration-design.md` (v1.0) — persistence-first threads/messages/unread and reconnect cursor.
- `docs/04-system-design/infrastructure/external-integrations-and-operations.md` (v1.0) — Telegram link token, provider isolation, storage controls, queues.
- `docs/05-implementation/phase-4-implementation-strategy.md` (v1.1) — Wave 2/3 scope, `DB-CHG-004`/`006`, controlled-write and storage-lifecycle requirements.
- `docs/06-testing/verification-and-test-harness-plan.md` (v1.3) — Wave 2/3 verification boundaries referenced by `MD-08`.
- `docs/05-implementation/database-bootstrap-and-migration-runbook.md` (v1.10, frozen) — baseline runbook source for proposed v1.11 revision.
- `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md`, `docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md` (v1.4.10, §4A), frozen Stage B `007`–`009` SQL, Stage A `007`–`008` SQL, `db/bootstrap/001`–`004`, `db/runner/migrate-*.mjs`, `db/audits/sql/003_kms_maintenance_state_contract.sql`, `apps/maintenance-worker/src/db-transitions.ts`.
- `docs/lock-order-inventory.yaml` — Level 9 inventory; known naming divergences recorded as open items.
- Phase 1 deliverables `01-approved-source-inventory.md` through `07-phase-1-completion-report.md` (Gate 1 accepted).
- Derived notes inspected only for conflict confirmation: `.agent/modules/communication.md` (Wave 3/`DB-CHG-006` mapping conflicting with approved `MD-08`), `.agent/modules/iam.md` (stale `auth_lookup_owner` mention), `.agent/modules/academics.md` (unnamed `app_writes.*` functions).

---

## 3. Deliverables Produced

All new deliverables are untracked proposed documents; none modifies an existing approved baseline.

| # | Deliverable | Lines / Bytes | SHA-256 | Status |
|---|---|---|---|---|
| 1 | `docs/04-system-design/database/001-activity-3-2-base.proposed.md` | 374 / 49,876 | `1f229c215f54f469614e336206fe76404cb42456301736581e1dc3d1105acc8a` | `PROPOSED — PENDING APPROVAL` |
| 2 | `docs/04-system-design/database/002-db-chg-002-session-families.proposed.md` | 196 / 13,666 | `a3bc5c4d7a6979712f1849855e99ce1bd48ef1f8a78a21fe51c2dcb0a1e19ad0` | `PROPOSED — PENDING APPROVAL` |
| 3 | `docs/04-system-design/database/003-db-chg-003-admissions-finance.proposed.md` | 385 / 39,336 | `af25f7f30e09cf6dd42662fddccec761ed813936677e6ab6b8d08bbcde41d750` | `PROPOSED — PENDING APPROVAL` |
| 4 | `docs/04-system-design/database/004-db-chg-004-academics-attendance.proposed.md` | 277 / 43,972 | `92433bbe03c5a29849d33b1b118047a571fd16338766119bb0987768b6ecde56` | `PROPOSED — PENDING APPROVAL` |
| 5 | `docs/04-system-design/database/005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md` | 280 / 43,537 | `a669581d3b9df9dfb79e720c0531d66fb9bf7756b229eb63e34ad582ee7687bc` | `PROPOSED — PENDING APPROVAL` |
| 6 | `docs/04-system-design/database/006-db-chg-006-knowledge-ai-reporting-storage.proposed.md` | 285 / 45,859 | `44015e0b8576ad8b3b0bfc7a14ecd607506228b367a798c4ad1754e9c411f090` | `PROPOSED — PENDING APPROVAL` |
| 7 | `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md` | 371 / 51,391 | `e2bda232fdd4da299da5232dcc47401dc628b677c2c0934590ba073b5585a13f` | `PROPOSED — PENDING APPROVAL` |
| 8 | `.agent/tasks/evidence/w0-kms-stage3-remediation/08-phase-2-completion-report.md` | this file | — | Phase 2 evidence |

Frozen source `docs/05-implementation/database-bootstrap-and-migration-runbook.md` (v1.10) remains unchanged at SHA-256 `654a615699f56612ae8e2ca1fb5bbb8887c152f2d871491512e22be252e43e3d`.

---

## 4. Deliverable Content Summary

Each replacement specification contains provenance/lineage, execution contract (not executed), global conventions, concrete proposed table/column/constraint/index/RLS/grant/trigger/function contracts, `FRESH_DB_CHG_003` guard, atomic audit row/fingerprint contract (`FP_DB_CHG_003` → `FP_DB_CHG_004` → `FP_DB_CHG_005` → `FP_DB_CHG_006` as applicable), traceability, and an explicit open Gate 2 item table.

### 4.1 `001` — Activity 3.2 Base (`ACT-3.2` / `1.4.0`)

- Owns `internal_migrations.migration_audit_logs` (unique `(migration_id, migration_version)`, single-row `LEGACY_BASELINE_ADOPTION` guard, `app_owner` owner, read-only `SELECT` to `sec_compliance_auditor`), `internal_migrations.migration_batch_progress`, and all Activity 3.2 base tables.
- Includes explicit RLS/FORCE and composite FKs for tenancy/IAM/security, academics foundation, guardians/admissions, finance base, `outbox_events`, and proposed `public.background_jobs`; corrected `payment_submissions` status domain.
- Retires bootstrap-undefined `auth_lookup_owner`/`app_migrator` references; no `003` closure, `FRESH_DB_CHG_003` objects pre-created.
- Audit metadata includes `post_fingerprint: FP_ACT_3_2_BASE` and Option B provenance.
- Open Gate 2 items include base columns/enums, platform RLS for tenant root/security audit, outbox relay RLS/claim, audit-log RLS/auditor access, guardian consent revocation, school settings write path, `background_jobs` ownership/RLS.

### 4.2 `002` — DB-CHG-002 Session Families & Resolver (`1.0.0`)

- Owns `public.refresh_token_families`, its FK/indexes, and `auth.resolve_tenant_membership`, aligned to owner `sec_trust_anchor_owner` per `MD-03`.
- Defines concrete RLS/grants/trigger behavior; retires `auth_lookup_owner` and `app_migrator`.
- **Open Gate 2 decision required:** §5.3 function ownership handoff mechanics (Options A/B/C) — `app_owner` cannot `ALTER FUNCTION ... OWNER TO sec_trust_anchor_owner` without an approved bootstrap role-membership/ownership handoff path.

### 4.3 `003` — DB-CHG-003 Admissions & Finance (`1.0.0`)

- Replaces comment-only RLS/trigger placeholders and undefined `mig_003_*` stubs with concrete proposed contracts; standardizes actors/grants on `svc_migrator_login` → `app_owner` per `MD-04`.
- Covers admissions/external IDs, invoices/payments/allocations/ledger/reversals/idempotency, `file_attachments`, counters, `payment_reversals`, `payment_allocation_reversals`, `mig_003_*` retention/helper contracts; reconciles fresh-install `NOT NULL` semantics vs staged backfill helpers; includes `FRESH_DB_CHG_003` guard and `FP_DB_CHG_002` → `FP_DB_CHG_003` audit row.
- Open Gate 2 items include `normalize_payment_ref` parity, `financial_ledger_entries.reference_id`, `academic_years.status` default/enum, `background_jobs` ownership, auditor RLS tenant context, `mig_003_*` retention/bodies, future versioned doc corrections for `DB-CHG-003`/API wording.

### 4.4 `004` — DB-CHG-004 Academics & Attendance (`1.0.0`, Wave 2)

- Owns `section_subjects`, `academic_assignments`, proposed `periods`, `grading_scales`, `timetable_slots`, `assessment_components`, `assessments`, `student_marks`, `semester_rosters`, `supplementary_exams`, `external_exam_records`, `attendance_sessions`, `attendance_records`, `attendance_audit_logs`.
- Includes concrete triggers, five proposed `app_writes.*` contracts (names/signatures open for Gate 2 confirmation), RLS/FORCE, grants, `FRESH_DB_CHG_003` guard, audit row `FP_DB_CHG_003` → `FP_DB_CHG_004`.
- Open Gate 2 items: five unnamed `app_writes.*` functions, `periods`/`timetable_slots`/`grading_scales`/`supplementary_exams` composite FKs absent from §6.4 register, lock-order name divergence, exact attendance enum/`UNMARKED` handling/`session_date` naming, weight-sum trigger scope/KG encoding, roster lock status set, controlled-writer RLS approach, attendance window config key/auditor context.

### 4.5 `005` — DB-CHG-005 Collaboration, Workflow & Approvals, Notifications, Transport & Facilities (`1.0.0`, Wave 2 per `MD-08`)

- Owns collaboration tables (`communication_book_entries`, `conversation_threads`, `conversation_participants`, `messages`, `announcements`, `staff_channels`, `shared_teaching_resources`), workflow/approvals (`workflow_rules`, `approval_requests`, `submission_versions`, `approval_history`), notifications/integration (`notifications`, `notification_delivery_logs` with `UNIQUE (school_id, notification_id, recipient_id, channel)`, `telegram_account_links`, `integration_adapter_configs`), transport (`vehicles`, `bus_routes`, `route_stops`, `student_transport_assignments`, `transport_attendance`), and v1.0 EMIS/WASH `facilities` (v1.1 `equipment_assets`/`maintenance_requests` explicitly deferred).
- Includes concrete state-machine/applicability triggers, append-only bindings for `submission_versions`/`approval_history`, RLS/FORCE, grants, `FRESH_DB_CHG_003` guard, audit row `FP_DB_CHG_004` → `FP_DB_CHG_005`.
- Open Gate 2 items: no approved `DB-CHG-005` schema/Part 4 spec, no `app_writes.*` names for these domains, notification `recipient_id` semantics/FK, participant `last_read_message_id` circular FK/thread sequence allocation, announcement direct-publish policy, approval-history auto-insert/version locking mechanics, EMIS/WASH exact taxonomy, transport attendance granularity, `MD-08` vs `.agent/modules/communication.md`/Phase 4 strategy wording, FORCE-RLS/controlled-writer design.

### 4.6 `006` — DB-CHG-006 Knowledge Base, AI, Reporting & Storage Object Versions (`1.5.1`, Wave 3 per `MD-08`)

- Owns knowledge (`knowledge_documents`, append-only `document_versions`, `document_acls` with exactly-one-of `(tenant_role_id, department_id, membership_id)` CHECK and composite FKs, `ocr_ingestion_jobs`), AI (`document_chunk_indexes` with `pgvector` `vector(1536)` + HNSW proposed, `ai_sessions`, append-only `ai_interaction_logs`, `ai_quota_usage`, `ai_approval_drafts`), `storage_object_versions` with lifecycle guards, and reporting (`report_definitions`, `export_templates`, `report_access_policies`, `scheduled_report_configs`, `report_generation_jobs`, append-only `report_execution_history`, `compliance_export_packages`).
- Enforces `BR-014` (reporting metadata only, no authoritative-table mutation), `BR-015` (published/non-deleted document + live ACL revalidation; chunks never authorization authority), `BR-016`, append-only triggers, lifecycle transitions, `FRESH_DB_CHG_003` guard; audit row `FP_DB_CHG_005` → `FP_DB_CHG_006` under `DB-CHG-006` / `1.5.1`.
- Open Gate 2 items: no approved `DB-CHG-006` schema/Part 4 spec, `pgvector` not installed by bootstrap `001` (bootstrap change and dimension/index benchmark required before materialization), OCR/PII/prompt-injection retention mechanics, storage lifecycle/object-lock/provider key format, controlled-write posture, AI quota cost units/enforcement boundary, exact EMIS/NSID output fields/package lifecycle, lock-order canonical names and `communication.md` conflict, FORCE-RLS/controlled-writer design.

### 4.7 Runbook Revision Draft `v1.11 PROPOSED — PENDING APPROVAL`

- Preserves frozen v1.10 as the effective approved baseline; the proposed revision is a separate file.
- **`C4` corrected:** Stage A retains `node db/runner/migrate-stage-a.mjs --only 007` / `--only 008`; Stage B uses explicit phase flags `node db/runner/migrate-stage-b.mjs --phase stage-b-baseline` (`001`–`007`) and `node db/runner/migrate-stage-b.mjs --phase stage-b-008` (`008`–`009`). Invalid prior `--only 001..007`, `--only 007`, and bare Stage B invocations are documented as fail-closed (exit 2).
- **`C5` corrected:** Stage B `009` paragraph now lists the actual nine SQL functions: `record_kms_pending_operation`, `get_kms_pending_operation`, `record_kms_retryable_failure`, `mark_kms_reconciliation_pending`, `complete_kms_pending_operation`, `list_due_kms_pending_operations`, `claim_kms_pending_retry`, `claim_kms_pending_reconciliation`, `get_kms_disposition_state`.
- Cross-references authoritative `DB-CHG-007-v1.4.9-kms-addendum.md` §4A, `db/audits/sql/003_kms_maintenance_state_contract.sql`, and `apps/maintenance-worker/src/db-transitions.ts`.
- No effective order change: `Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`.

---

## 5. Approved Conflict Resolution Traceability

| Decision | Resolution | Implemented in |
|---|---|---|
| `MD-01` | Option B Phase 2 proposed specs under `docs/04-system-design/database/`, `PROPOSED — PENDING APPROVAL` | `001`–`006` proposed docs |
| `MD-02` | Reuse manifest slot/filename/identity, label Option B IoR Replacement Baseline, never claim frozen bytes | Provenance sections of `001`–`006`; audit metadata `historical_frozen_bytes_claimed: false` |
| `MD-03` (`C2`) | Retire unbootstrapped `auth_lookup_owner`; resolver ownership aligned to `sec_trust_anchor_owner` | `001`, `002`; ownership handoff open item in `002` §5.3 |
| `MD-04` (`C3`) | Retire undefined `app_migrator`; standardize actors/grants on `svc_migrator_login` → `app_owner` | All six specs; `003` `mig_003_*` contracts |
| `MD-05`/`MD-06` (`C4`, `C5`) | Versioned runbook revision preserving v1.10; correct phase runner commands and 7 mismatched `009` names; reference §4A/audit `003`/`db-transitions.ts` | `database-bootstrap-and-migration-runbook.v1.11.proposed.md` |
| `MD-07` (`C6`–`C8`) | Ownership/completeness fixes: `001` owns migration logs/progress/base tables; `002` owns token families/resolver; `003` concrete RLS/trigger/stub specs; `001`–`006` do not pre-create five `FRESH_DB_CHG_003` objects | `001`–`003` specs and §7 guard in `005`/`006` |
| `MD-08` (`C8`) | Domain split: `004` Wave 2 Academics/Attendance; `005` Wave 2 Collab/Workflow/Notifications/Transport/Facilities; `006` Wave 3 Knowledge/AI/Reporting/storage | `004`, `005`, `006` specs; conflicting derived `communication.md` mapping explicitly flagged for future versioned doc correction |
| `MD-09`/`MD-10` | `APR-W0D2-01` and `APR-RUN-01`/`WP-06` remain NOT AUTHORIZED during Phase 2 | Guardrail notice in every deliverable; no `.sql`/manifest/runtime change |

---

## 6. Verification Actually Run (Read-Only)

### PASSED

1. **`node scripts/verify-kms-stage3-static.mjs`** — exit 0, **31/31 checks PASSED**: frozen `DB-CHG-007 v1.4.8` SHA-256 and working-tree cleanliness; `infra/redis/users.acl.template` unchanged; Stage A/B `007` digests; Stage 3 files present; KMS isolation/ACL/contract markers; Stage A/B `008` signatures/hardening; Stage B `009` durable pending/retry contract, audit `003`, pgaudit startup assertion; Stage B manifest contiguous `001`–`009` with P1 blocker and exact `007`/`008`/`009` digests; Compose/secret/dockerignore/gitignore checks.
2. **Protected artifact SHA-256 spot-check (`sha256sum`)** — all expected hashes match:
   - `manifest.json`: `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48`
   - frozen `DB-CHG-007 v1.4.8`: `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb`
   - Stage B `007`: `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d`
   - Stage B `008`: `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0`
   - Stage B `009`: `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b`
   - Stage A `007`: `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5`
   - Stage A `008`: `c6fd2a41b14a0686e6421f74bc81cc54c6f84d2ed0c56871b5969f989d422aa1`
   - `infra/redis/users.acl.template`: `2f8d091086b8ceb24a13e40ab806122ee3a86713ba038ac53cbabf1ae4e350bb`
   - frozen runbook v1.10: `654a615699f56612ae8e2ca1fb5bbb8887c152f2d871491512e22be252e43e3d`
3. **Stage B baseline directory check (`ls db/migrations/stage-b-app/`)** — contains only `007_db_chg_007_stage_b.sql`, `008_db_chg_007_stage_b_kms_contract.sql`, `009_db_chg_007_stage_b_maintenance_state.sql`, and `manifest.json`; no `001`–`006` `.sql` exists.
4. **Static document markers** — all six replacement specs and proposed runbook carry `PROPOSED — PENDING APPROVAL`; `005`/`006` contain the explicit five-object `FRESH_DB_CHG_003` guard; runbook v1.11 contains no old mismatched function names or invalid Stage B `--only` commands (grep check).
5. **`diff -u` between frozen v1.10 and v1.11 draft** — differences limited to header/status/revision summary, Stage B phase commands, and Stage B `009` contract paragraph/cross-references.

### NOT RUN / BLOCKED

- **NOT RUN:** SQL materialization (`APR-W0D2-01` not authorized), manifest changes, PostgreSQL/container migration execution, migration runtime/audits/tests, DB contract or policy execution, Compose startup, commits/pushes.
- **BLOCKED:** Stage B `001`–`006` execution remains blocked by P1 (`sha256: null`, `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`), runner fail-closed exit 2; Stage B `008`/`009` runtime/audits `002`/`003` remain blocked on P1 and `APR-RUN-01`/`WP-06`; Stage 3 implementation remains **NOT ACCEPTED**; W0-D1 remains **BLOCKED**; `P4-C06` remains **OPEN**; Final Gate 2 remains **PENDING**.
- **Workspace state:** pre-existing dirty working tree preserved as found; proposed docs are new untracked files; no modifications to frozen/approved or protected artifacts.

---

## 7. Consolidated Open Gate 2 Approval Items

Gate 2 review must decide/approve the following before any SQL materialization or runtime work:

1. **Approve or request revisions to all six proposed replacement baseline specs** (`001`–`006`) as Option B IoR replacement baselines and the proposed runbook v1.11 revision.
2. **`001` open items:** base columns/enums; platform RLS for `school_tenants`/`security_audit_logs`; outbox relay RLS/claim contract; `migration_audit_logs` RLS/auditor context; guardian consent revocation; `school_settings` write path; `background_jobs` ownership/RLS.
3. **`002` §5.3 ownership handoff:** choose approved bootstrap role-membership/ownership mechanism for `auth.resolve_tenant_membership` → `sec_trust_anchor_owner`.
4. **`003` open items:** `normalize_payment_ref` parity; `financial_ledger_entries.reference_id`; `academic_years.status` default/enum; auditor RLS tenant context; `mig_003_*` retention/bodies; future versioned doc corrections.
5. **`004` open items:** exact names/signatures for five `app_writes.*` functions; missing composite-FK register entries for proposed tables; lock-order name divergence; attendance enum/`UNMARKED`/`session_date`; weight-sum trigger scope/KG encoding; roster lock status set; controlled-writer RLS; attendance window config/auditor context.
6. **`005` open items:** approve proposed columns/enums/checks/triggers/RLS/grants; `app_writes.*` vs direct RLS-gated writes; notification `recipient_id` entity/FK; participant read-cursor circular FK/thread sequence helper; announcement publish policy; approval-history auto-emission/version-locking mechanics; EMIS/WASH facilities taxonomy; transport attendance granularity; FORCE-RLS design.
7. **`006` open items:** approve proposed schema/triggers; authorize a **separate bootstrap change** to install `pgvector` and approve embedding dimension/index benchmark choice; OCR/PII/prompt-injection retention mechanics; storage lifecycle/object-lock/provider key format/legal-hold authority; controlled-write posture; AI quota/cost units; EMIS/NSID output fields/package lifecycle; FORCE-RLS design.
8. **Derived/documentation corrections requiring future versioned changes (not edited in Phase 2):** `.agent/modules/communication.md` Wave 3/`DB-CHG-006` mapping vs approved `MD-08`; `.agent/modules/iam.md` stale `auth_lookup_owner`; `.agent/modules/academics.md` unnamed function references; Phase 4 strategy wording; `docs/lock-order-inventory.yaml` divergent table names/Level 9 naming (`auth.kms_evidence_verification_keys` vs `auth.kms_evidence_signing_keys`, etc.).
9. **Separate authorizations still required after Gate 2 approval:** `APR-W0D2-01` to materialize `001`–`006.sql` under Option B IoR (and update manifest digests/P1 state); `APR-RUN-01`/`WP-06` for runtime verification.
10. **Runbook v1.11 approval:** if approved, replace/version frozen v1.10 via governance; until then v1.10 remains effective and untouched.

---

## 8. Residual Risks

- **No runtime validation of proposed schemas exists.** All six proposed specs are paper DDL; syntax, transaction atomicity, trigger behavior, composite FK validity, RLS/privilege tests, and pgvector behavior are unexecuted. Risk of schema defects remains until materialized and run under separate authorization.
- **Specs `004`–`006` rest on conceptual entity names and partial physical register rows** because no approved `DB-CHG-004`/`005`/`006` schemas or full Part 3/Part 4 API specs exist. Every concrete detail is explicitly marked proposed; Gate 2 should expect substantive review, not rubber-stamp.
- **`006` depends on `pgvector` not installed by bootstrap.** Even if approved, `006` fails closed until an approved bootstrap change installs `vector` and fixes dimension/index parameters.
- **Ownership handoff (`002` §5.3)** is unresolved; picking an implementation without bootstrap role authority could fail or create privilege risk.
- **Derived notes/strategy/lock-order inventory conflict with approved `MD-08`/actual names**; future versioned corrections are needed to avoid downstream agents following stale guidance.
- **Scope creep risk:** materialization (`APR-W0D2-01`) and runtime (`APR-RUN-01`) remain unauthorized and must not start automatically from Gate 2 review approval unless explicitly granted.

---

## 9. Gate 2 Stop & Approval Request

Phase 2 is **COMPLETE and STOPPED at Gate 2** for user review.

**Requested user decision:** review deliverables `001`–`006` proposed specs, runbook v1.11 proposed revision, and this report; then explicitly approve, request revisions, or choose resolutions for open items (especially `002` §5.3 ownership handoff, `004` five `app_writes.*` names, `005`/`006` proposed DDL, and `006` `pgvector` bootstrap). Do not treat silence or a general continuation request as approval.

No `.sql` file, manifest digest, migration/audit result, container state, Stage 3 acceptance, `P4-C06` status, or Final Gate 2 status has changed.
