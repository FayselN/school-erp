# Unresolved Decision Register — Proposed Stage B `001`–`006` Specifications & Proposed Runbook v1.11

**Task / Scope:** `W0-KMS-S3-REMEDIATION-001` Phase 2 documentation/specification correction cycle  
**Date:** 2026-12-27  
**Status:** **OPEN REGISTER — GATE 2 APPROVAL REQUIRED**; none of the items below is approved, waived, or resolved by this correction cycle. All proposed documents remain `PROPOSED — PENDING APPROVAL`.  
**Authority:** Approved `MD-01`–`MD-08`, `DEC-01`–`DEC-07`, frozen `DB-CHG-007 v1.4.8`, frozen Stage A/B `007`–`009` SQL, bootstrap `001`–`004`, repository implementation. Derived `.agent/` notes are non-authoritative evidence.  
**Prohibited in this cycle:** creating/editing SQL, changing manifest digests/status, removing P1, running migrations/containers/audits/tests, executing DB policy changes, editing frozen baselines, committing/pushing, or beginning Wave 1.

---

## 1. How to Read This Register

- **Decision ID / type:**
  - `D-*` = Gate 2 / user policy, contract, ownership, or domain decision.
  - `B-*` = prerequisite requiring a separately approved versioned bootstrap/schema change.
  - `DOC-*` = versioned documentation correction outside this cycle's edit authority.
  - `AUTH-*` = separate authorization required before materialization/runtime.
- **Blocking semantics:** “Blocking” means materialized SQL must fail closed before DDL/audit row (and must not be fabricated) until the decision is approved for that exact scope. “Non-blocking for document review” means Gate 2 may approve the proposed specification while recording the decision for materialization; if the approved answer differs from the proposed baseline, the proposed spec must be revised before materialization.
- **No default approval:** proposed options/defaults in the documents are review candidates only; silence or a general instruction to continue is not approval (`AGENTS.md` ask-before-change protocol).
- **Synthetic data only:** no production/student/guardian/staff/FAN data or secrets are involved in these decisions or evidence files.

---

## 2. Register Summary

| ID | Type | Unresolved Decision | Affected Proposed Document(s) / Sections | Status / Blocking Effect |
|---|---|---|---|---|
| `D-01` | Gate 2 ownership mechanism | Resolver function ownership handoff from `app_owner` to `sec_trust_anchor_owner`: Option A narrow bootstrap role-membership/`SET` grant; Option B security-owned Stage A migration/handoff; Option C change owner (requires `MD-03` reapproval). | `002` §5.3, §6, §9.1 item 1; runbook §3 item 3 | **OPEN — BLOCKING for `002` materialization**; requires versioned bootstrap/Stage A change if A/B chosen. |
| `D-02` | Gate 2 read path | Resolver owner read path to `public.tenant_memberships`/`public.school_tenants`: R1 column-scoped `SELECT` + explicit RLS policies for `sec_trust_anchor_owner`; R2 approved controlled helper/owner path; R3 ownership change only if `MD-03` reapproved. | `002` §5.4, §6, §9.1 item 2; `001` §3, §12.2 item 9; runbook §3 item 3 | **OPEN — BLOCKING for `002` materialization**; current bootstrap/`001` contract fails closed (`42501`/zero rows). |
| `B-01` | Bootstrap prerequisite | Install `pgvector` via a separately approved versioned bootstrap change; approve embedding dimension and index (`vector(1536)` + HNSW vs IVFFlat/parameters) using target-host benchmark evidence (`ADR-002`). | `006` §2, §4.2, §9.2; runbook §2, §3 item 2, §5.1 | **OPEN — BLOCKING for `006` materialization**; current bootstrap `001` installs only `pgsodium`/`pgaudit`; `006` fails closed `42704`. |
| `D-03` | Gate 2 RLS | `001` global/platform-row policy set: `school_tenants` provisioning/read; `platform_role_assignments` mutation path; `security_audit_logs` global (`school_id IS NULL`); `backup_verification_logs` global rows; `background_jobs` platform rows + maintenance-worker policy/grants. | `001` §3, §5.1–§5.2, §8.2, §9.3, §12.2 item 3; cross-ref `003` §9, `004` §2, `005` §2, `006` §2 | **OPEN — BLOCKING/confirm before materialization**; current proposed baseline denies platform/global rows to runtime roles fail-closed. |
| `D-04` | Gate 2 RLS | `001` `outbox_events` cross-tenant relay policy scope (`app_outbox_relay`), `claimed_by` capture, owner/tenant-context policy, and whether relay may operate outside tenant context. | `001` §8.1, §9.3, §12.2 item 4; `003` §9; `004` §7; `005` §5/§6; `006` §7 | **OPEN — BLOCKING for relay/runtime tests; confirm before materialization**. |
| `D-05` | Gate 2 RLS/ACL | `internal_migrations.migration_audit_logs`/`migration_batch_progress` remain ACL-only with `sec_compliance_auditor` `SELECT` (no RLS), or an explicit RLS policy/tenant context is approved; auditor tenant-context requirements across tenant tables. | `001` §4.1–§4.2, §9.3, §12.2 item 5; `003` §7.2; `004` §2; `005` §6; `006` §6 | **OPEN — BLOCKING/confirm before migration/auditor tests**; no RLS is claimed in the proposed `001` ACL-only posture. |
| `D-06` | Gate 2 business/contract | `guardian_consent_records` revocation contract: column-level `UPDATE (revoked_at)` vs append-only supersession/immutability trigger; repeated-revocation/clearing semantics. | `001` §6.2, §9.2, §12.2 item 6 | **OPEN — confirm before materialization**; proposed column-level `UPDATE (revoked_at)` only. |
| `D-07` | Gate 2 write posture | Base hierarchy/setup write posture: direct `app_runtime` DML for `divisions` and siblings (`academic_years`, `grade_levels`, `sections`, `subjects`, `departments`, `staff_profiles`) vs `004` controlled-write coverage; `school_settings` write path/role; `platform_role_assignments` platform path. | `001` §5.1–§6.1, §12.2 items 3/7/8; `004` §5.2 coverage gap | **OPEN — confirm before materialization**; proposed `001` direct DML matches sibling base tables unless Gate 2 extends `004` coverage. |
| `D-08` | Gate 2 schema | Exact proposed base columns/enums/tables not fixed by an approved executable DDL baseline: status domains, `support_access_grants`, `backup_verification_logs`, `platform_role_assignments`, and related 001 names; confirmation of `guardian_consent_records` fields. | `001` §5–§7, §12.2 item 2 | **OPEN — confirm/revise before SQL authoring**; all are explicitly proposed. |
| `D-09` | Gate 2 contract + DOC | Canonical `payment_allocations.amount_minor` (not `allocated_amount_minor`); `003` must not add `batch_id` or `allocation_batch_id`; future versioned correction of frozen `DB-CHG-003`/API wording; confirm `007` trigger replacement compatibility. | `003` §4.3, §6.2, §8, §9, §11 item 1; `001` §7, §12.2 item 1; `DOC-01` | **OPEN — approve canonical contract; versioned doc correction required**; frozen `007` already enforces canonical behavior. |
| `D-10` | Gate 2 grant/trigger | `student_external_ids` column-level rotation grant `UPDATE (is_active, superseded_at, superseded_by_id)` and exact rotation/supersession trigger semantics; encrypted/verification columns remain immutable. | `001` §6.2; `003` §4.1, §7.1, §9, §11 item 2 | **OPEN — confirm before materialization**; proposed column-level only, no DELETE/TRUNCATE. |
| `D-11` | Gate 2 function contract | `normalize_payment_ref(TEXT)` deterministic fallback semantics vs Module 15 provider-specific normalization; fail-closed if parity unapproved; exact revoke/grant. | `003` §4.4, §7.1, §9, §11 item 3 | **OPEN — BLOCKING for payment reference uniqueness materialization** until approved. |
| `D-12` | Gate 2 schema/helper contract | `financial_ledger_entries.reference_id` nullable external reference vs `source_operation_id`; `academic_years.status` default/enum (`'PLANNING'` proposed); `mig_003_*` helper retention/exact bodies; owner FORCE-RLS policy/tenant-context setup for `SECURITY INVOKER` helpers. | `003` §4.2–§4.3, §5.5, §7.2, §9, §11 items 4–7 | **OPEN — confirm before materialization**; helpers require approved owner policy or tenant context under FORCE RLS. |
| `D-13` | Gate 2 schema/ownership | `background_jobs` created/owned by `001`; `003` verifies only; platform-row and maintenance-worker policy/grants remain `D-03`; confirm no other spec alters it. | `001` §8.2, §12.2 item 3; `003` §2, §9, §11 item 5; `004`–`006` §2 | **OPEN — linked to `D-03`**; no direct grants to `app_maintenance` etc. until approved. |
| `D-14` | Gate 2 schema/security | `004` proposed schema/columns/enums/checks/triggers; five `app_writes.*` names/signatures/coverage (setup tables `periods`/`timetable_slots`/`grading_scales`/`supplementary_exams`/`external_exam_records`); new `periods` and composite FKs absent from physical §6.4 register; attendance `UNMARKED`/`session_date`/enum; weight-sum/KG mapping; roster lock/reopen and same-state no-op; attendance edit-window config key/auditor context; FORCE-RLS writer design. | `004` §2–§7, §9.2; `001` §12.2 item 7; `docs/lock-order-inventory.yaml` conflict | **OPEN — BLOCKING/approve proposed schema and functions before materialization**; no approved `DB-CHG-004` Part 3/DLL baseline exists. |
| `D-15` | Gate 2 schema/security | `005` proposed schema/columns/enums/checks/triggers/RLS; direct-write vs controlled-write posture and append-only `communication_book_entries` update rule; notification `recipient_id` entity/FK; circular FKs (`conversation_participants.last_read_message_id`, `approval_requests.approved_version_id`) and thread sequence allocation; announcement `DRAFT → PUBLISHED` vs `PENDING_APPROVAL`; approval-history emission/version locking; EMIS/WASH taxonomy; transport attendance granularity; owner/worker policy design; nullable register. | `005` §2–§7, §9.2; `MD-08` vs `.agent/modules/communication.md`/Phase 4 strategy (`DOC-01`) | **OPEN — BLOCKING/approve proposed schema and contracts before materialization**; no approved `DB-CHG-005` schema/Part 4 spec exists. |
| `D-16` | Gate 2 schema/security | `006` proposed schema/columns/enums/checks/triggers/RLS; OCR/PII/prompt-injection/retention mechanics; storage lifecycle/legal-hold authority, provider key format, `retention_until` immutability, `file_attachments`↔version linkage; AI quota cost unit/rollover/enforcement boundary; reporting metadata/EMIS/NSID output fields/package lifecycle; `app_event_consumer` derived-index and `storage_object_versions` worker write path; owner policy design; nullable register. | `006` §2–§7, §9.2 | **OPEN — BLOCKING/approve proposed schema and contracts before materialization**; no approved `DB-CHG-006` schema/Part 4 spec exists; `B-01` separately blocks. |
| `D-17` | Versioned docs | Reconcile derived/approved-neighborhood conflicts with `MD-08`/actual names: `.agent/modules/communication.md`, `phase-4-implementation-strategy.md` wording, `.agent/modules/iam.md` stale `auth_lookup_owner`, `.agent/modules/academics.md` unnamed functions, `docs/lock-order-inventory.yaml` canonical names; future versioned correction of `DB-CHG-003`/API wording. | `001` §12.2; `003` §9; `004` §9.2; `005` §9.2; `006` §9.2 | **OPEN — future versioned docs changes; not edited in this cycle** (`DOC-01`). |
| `AUTH-01` | Authorization | Separate `APR-W0D2-01` authorization to materialize `001`–`006` `.sql` from approved Option B IoR replacement specifications, update `manifest.json` digests/statuses, and remove `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` only after Gate 2 approval and prerequisite resolution. | Manifest entries `001`–`006`; runbook §5.1/§5.3; all proposed specs §1/§2 | **NOT AUTHORIZED — BLOCKED**; runner fails closed exit 2 before DB connection while P1 remains. |
| `AUTH-02` | Authorization | `APR-RUN-01` / `WP-06` runtime verification (containers/bootstrap/migrations/audits/DB tests) after materialization and approvals. | Runbook §3–§6; Stage 3 evidence | **NOT AUTHORIZED — NOT RUN/BLOCKED**. |
| `AUTH-03` | Governance | Approve, reject, or revise proposed runbook v1.11 and replace/freeze v1.10 through versioned governance; approve the proposed replacement specifications `001`–`006` and close Gate 2 only on explicit approval. | `database-bootstrap-and-migration-runbook.v1.11.proposed.md`; `001`–`006`; `08-phase-2-completion-report.md`; this cycle deliverables | **PENDING — Gate 2 review**; frozen v1.10 remains effective until approved. |

---

## 3. Detailed Consequences & Minimum Information Needed

### 3.1 Resolver Ownership & Read Path (`D-01`, `D-02`) — Blocking

- **Evidence:** bootstrap `002` creates all group roles `NOLOGIN NOINHERIT`; `sec_trust_anchor_owner` owns schema `auth` and has schema `USAGE, CREATE` there, but no membership/`SET` capability in `app_owner` and no table `SELECT`/RLS policy on `public.tenant_memberships` or `public.school_tenants`. Proposed `001` assigns those tables to `app_owner`, revokes runtime grants, and applies `ENABLE` + `FORCE ROW LEVEL SECURITY` with runtime-style policies only. `002` specifies `auth.resolve_tenant_membership` as `SECURITY DEFINER` owned by `sec_trust_anchor_owner`, with `ALTER FUNCTION ... OWNER TO sec_trust_anchor_owner` executed via `app_owner`.
- **Consequences if unresolved or wrong:** `ALTER FUNCTION ... OWNER TO` fails (`42501`) or leaves wrong owner; if owner is changed, `SECURITY DEFINER` lookup fails with missing table `SELECT` (`42501`) or returns zero rows under FORCE RLS; authentication/session/tenant membership resolution can fail closed or produce false negatives for every tenant. Granting broad DML or `BYPASSRLS` would violate least privilege/tenant isolation.
- **Minimum information required:** choose one ownership mechanism (`D-01` Option A/B/C) **and** one read-path option (`D-02` R1/R2/R3); for R1, exact columns granted (`tenant_memberships(id, user_id, school_id, status)`, `school_tenants(id, status)`) and exact RLS predicate/policy names; for R2, controlled helper owner/security boundary/signature; for Option B, Stage A migration ownership/version and rollback plan. A separate versioned bootstrap/`001` change must be approved for either A or R1. No change is made in this cycle.

### 3.2 `pgvector` Bootstrap & Embedding Contract (`B-01`) — Blocking for `006`

- **Evidence:** `db/bootstrap/001_extensions_and_schemas.sql` installs only `pgsodium` and `pgaudit`; it asserts `pgsodium` and `uuidv7()`, not `vector`. Proposed `006` defines `public.document_chunk_indexes` with `vector(1536)` and HNSW `vector_cosine_ops` (proposed). Stage A/B `007`–`009` do not install `pgvector`.
- **Consequences:** materialized `006` fails closed (`42704`) before DDL/audit row if `vector` is absent; choosing a different dimension/index changes every embedding column/producer/consumer and requires re-benchmarking. `CREATE EXTENSION` must remain bootstrap/superuser, not `app_owner` migration privilege.
- **Minimum information:** approve a versioned bootstrap change/version installing `pgvector`; approve embedding dimension, index type/parameters (HNSW vs IVFFlat) with `ADR-002` benchmark evidence on the target host; confirm `app_owner` migration assertion approach.

### 3.3 Global/Platform & Relay RLS (`D-03`, `D-04`, `D-05`)

- **Consequences:** without explicit policies, `school_tenants` root provisioning, `platform_role_assignments` updates, global audit/backup rows, and `background_jobs` platform rows (`school_id IS NULL`) are denied to runtime roles (fail-closed). A too-permissive policy would cross tenant isolation. `outbox_events` deliberately omits tenant predicate for `app_outbox_relay`; if role scope or tenant context is wrong, relay can read/update across tenants or fail closed; if owner policy is not approved, `app_owner` `SECURITY DEFINER` writes (including frozen Stage B `008` outbox insert) may be blocked under FORCE RLS.
- **Minimum information:** approved policy predicate/role sets for each table; whether platform provisioning/global rows need a dedicated worker role; exact relay scope/claim/lease contract and `claimed_by` semantics; decision whether `internal_migrations` stays ACL-only (auditor reads without tenant context) or needs RLS; auditor tenant-context requirement across all tenant tables.

### 3.4 `001` Table Contracts & Write Paths (`D-06`, `D-07`, `D-08`)

- **Consequences:** `guardian_consent_records` column-level revocation vs append-only affects legal/audit semantics and trigger design; `divisions`/base hierarchy DML vs `004` controlled-write coverage decides whether runtime can mutate setup tables directly; `school_settings` write path controls attendance edit-window config and other policy settings; `platform_role_assignments` path controls platform authorization; exact column/enums decide DDL and API compatibility.
- **Minimum information:** approved state model for consent revocation (and immutability/repeat behavior); list of base tables to remain direct-write vs move under `004` functions; approved `school_settings` writer/role/RLS; platform-role mutation path; approved exact column/enum definitions for `001` proposed tables.

### 3.5 `003` Finance Contracts (`D-09`–`D-13`)

- **Canonical amount name (`D-09`):** frozen `007` reads `payment_allocations.amount_minor`; adding `allocated_amount_minor`/`batch_id` would break frozen assertions; `007` owns `allocation_batch_id`. Wrong choice breaks `007` R2/backfill or creates schema drift. Need Gate 2 confirmation of canonical name and approval to correct frozen `DB-CHG-003`/API wording in a future versioned change.
- **`student_external_ids` rotation (`D-10`):** column-level UPDATE on only rotation columns preserves encrypted hash/identifier immutability; missing grant fails rotation; broader grant weakens integrity. Need exact grant columns and trigger/supersession lifecycle.
- **`normalize_payment_ref` (`D-11`):** deterministic uppercase/strip-separator fallback is not an approved provider-specific contract; materializing active-reference uniqueness on unapproved normalization could reject/accept wrong payment references. Need approved canonical normalization rules or explicit deferral; fail closed otherwise.
- **Ledger/status/helpers (`D-12`):** `reference_id` nullable external reference vs required source operation affects API/reporting; `academic_years.status` default/enum affects existing/new academic year rows; `mig_003_*` helper bodies/retention are undefined for staged upgrades; `SECURITY INVOKER` helpers under FORCE RLS need owner policy/tenant context or they will fail/zero-row.
- **`background_jobs` (`D-13`):** `001` proposes ownership; `003` verifies only; platform rows/worker policy remains uncoupled with `D-03`. A mismatch breaks provisioning/payment jobs or leaks platform rows.

### 3.6 `004` Academics/Attendance (`D-14`)

- **Consequences:** All schema details are paper proposals; wrong enums/nullability/checks break domain invariants (attendance `UNMARKED`, KG weights, roster locking, exam separation); missing approved `app_writes.*` names/signatures/coverage leaves setup tables (`periods`, `timetable_slots`, `grading_scales`, `supplementary_exams`, `external_exam_records`) without a safe write path; proposed `periods`/timetable/FK objects absent from physical §6.4 register require register/domain approval; owner policy needed under FORCE RLS for `SECURITY DEFINER` functions and `app_owner` writes; lock-order inventory names diverge from canonical tables (`DOC-01`). `same-state no-op` must be decided so triggers do not spuriously bump `version`.
- **Minimum information:** approved `DB-CHG-004` schema/columns/enums/checks/triggers (or approval of proposed §4–§7); exact five `app_writes.*` names/signatures and coverage mapping for setup/exam/timetable tables; approved §6.4 register additions; approved attendance status/date-column semantics and `UNMARKED` rejection; weight-sum scope/KG encoding; roster lock/reopen/no-op rules and actor roles; attendance edit-window config key/authorization; owner/worker RLS design and lock-order canonical naming.

### 3.7 `005` Collaboration/Workflow/Transport/Facilities (`D-15`)

- **Consequences:** No approved `DB-CHG-005` schema/Part 4 spec exists. Wrong notification `recipient_id` identity excludes external guardians or breaks `BR-011` uniqueness; circular FKs/version locking/`last_read_message_id` ordering can block inserts or lose integrity; announcement publish policy and approval-history emission affect `BR-010`/`BR-011`/`BR-013`; EMIS/WASH taxonomy and transport attendance granularity can make exports/attendance unusable; direct runtime DML vs controlled functions changes grants/RLS/trigger ownership; nullable register mismatches alter DDL.
- **Minimum information:** approved schema/columns/enums/checks/triggers/RLS; approved recipient entity/key per channel and whether external guardians are in scope; chosen circular-FK/two-phase creation mechanism and thread sequence allocation; announcement state machine and approval-history emission/version-lock mechanism; exact EMIS/WASH indicator/column taxonomy; exact transport attendance model (assignment/date/direction vs trip/stop) and versioning; direct-write vs controlled-function posture; owner/worker policy design; approved nullable register.

### 3.8 `006` Knowledge/AI/Reporting/Storage (`D-16`) + `B-01`

- **Consequences:** No approved `DB-CHG-006` schema/Part 4 spec; plus `pgvector` absent from bootstrap. Incorrect embedding dimension/index breaks AI retrieval; wrong PII/prompt-injection/retention mechanics violates `BR-015`/`FR-AI-008`/`009`; storage lifecycle/legal-hold/provider key/`retention_until` immutability affects premature deletion vs retention compliance; `app_event_consumer` derived-index/storage write path without approved grants/policies either fails closed or over-privileges; quota micro-units/enforcement boundary can misstate usage/cost; reporting/EMIS/NSID package schema/lifecycle and storage linkage (including `file_attachments` relationship) can break compliance exports; owner policy under FORCE RLS required.
- **Minimum information:** approved `006` schema/columns/enums/checks/triggers/RLS; approved `pgvector` bootstrap/version + dimension/index benchmark; approved OCR/PII/prompt-injection sanitization/retention/purge rules; storage lifecycle statuses/transitions, legal-hold set/release authority, retention and provider key prefix rule, `retention_until` immutability, `file_attachments`↔`storage_object_versions` linkage; AI quota unit/window/rollover/enforcement owner; exact reporting/EMIS/NSID fields/package lifecycle/schedule validation; `app_event_consumer` grant/policy scope or removal; owner policy design and nullable register.

### 3.9 Versioned Documentation Corrections (`D-17`)

- **Conflicts to correct later (not edited this cycle):**
  - `.agent/modules/communication.md`: maps Module 7 to Wave 3/`DB-CHG-006`, conflicting with approved `MD-08` (`005` Wave 2 collaboration/workflow/notifications/transport/facilities).
  - `docs/05-implementation/phase-4-implementation-strategy.md`: wording grouping communication/AI under Wave 3 `DB-CHG-006` conflicts with `MD-08`/proposed split; requires versioned clarification.
  - `.agent/modules/iam.md`: stale `auth_lookup_owner` mentions (retired by `MD-03`).
  - `.agent/modules/academics.md`: unnamed `app_writes.*` references need alignment once names approved.
  - `docs/lock-order-inventory.yaml`: divergent names (`schools`/`academic_terms`/`enrollments`/`invoice`/`payments`/`grade_entries`, and `auth.kms_evidence_verification_keys` vs `...signing_keys` naming) need versioned correction.
  - Frozen `DB-CHG-003` and API spec wording `allocated_amount_minor` vs canonical `payment_allocations.amount_minor` requires future versioned correction (do not silently edit frozen docs).
- **Minimum information/approval:** a versioned documentation change record under governance (likely `APR-DOC-*`/change-log/decision-log updates) after Gate 2 approval; this cycle does not modify these docs.

### 3.10 Authorizations & Gate Closure (`AUTH-01`–`AUTH-03`)

- **`AUTH-01` (`APR-W0D2-01`):** materialization of `001`–`006` `.sql` from approved Option B IoR replacement specs, manifest digest/status updates, and removal of `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` remain **NOT AUTHORIZED/BLOCKED**. Manifest entries `001`–`006` remain `sha256: null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`. Runner `db/runner/migrate-stage-b.mjs` fails closed exit 2 before DB connection.
- **`AUTH-02` (`APR-RUN-01`/`WP-06`):** no runtime/container/migration/audit/DB test execution is authorized in this cycle; all runtime claims remain `NOT RUN/BLOCKED`.
- **`AUTH-03`:** Gate 2 may approve/reject/revise the proposed specs and runbook v1.11 only through explicit user decision. Until then v1.10 remains effective frozen baseline and all proposed docs remain `PROPOSED — PENDING APPROVAL`.

---

## 4. Explicitly Resolved vs Still Open (Preventing Misread)

- **Resolved by approved prior decisions (not reopened here):** `MD-03` retire `auth_lookup_owner` and align resolver ownership to `sec_trust_anchor_owner` (but handoff/read-path mechanics remain `D-01`/`D-02`); `MD-04` retire `app_migrator`, actor `svc_migrator_login` → `app_owner`; `MD-07` `001` owns migration logs/progress and base objects, `002` owns token families/resolver, `003` resolves its placeholders; `MD-08` domain split for `004`/`005`/`006`; all six `FRESH_DB_CHG_003` forbidden objects remain absent; `DEC-01` phase order; `DEC-07` do not read/move/modify `session_history*.json`.
- **Still open:** every `D-*`, `B-*`, `DOC-*`, and `AUTH-*` item above. None is implicitly approved by completion of this correction cycle or by the static verifier passing.

---

## 5. Evidence / References

- Correction-to-section mapping: `09-correction-traceability-matrix.md`.
- Cross-spec dependency/RLS/grant/outbox/`pgvector` review: `11-cross-migration-integration-review.md`.
- Completion/test record and protected hashes: `12-correction-cycle-completion-report.md`.
- Prior Phase 1/2 evidence: `01-approved-source-inventory.md` through `08-phase-2-completion-report.md`.
