# Deliverable 16 — Independent Migration Readiness Report (Proposed `001`–`006` + Runbook v1.11)

**Task / Scope:** `W0-KMS-S3-REMEDIATION-001` — independent readiness assessment after the targeted correction cycle for proposed Stage B replacement specifications `001`–`006` and proposed runbook v1.11.  
**Date:** 2026-12-27  
**Authority:** `GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md` (prior verdict `CHANGES REQUIRED`), targeted correction record `13`, open decisions/protected changes `15`, frozen `DB-CHG-007 v1.4.8`/Stage A/B `007`–`009`, bootstrap `001`–`004`, manifest/runner evidence.  
**Status:** **NOT READY FOR MATERIALIZATION / NOT READY FOR RUNTIME.** All proposed documents remain `PROPOSED — PENDING APPROVAL`; Gate 2 is **NOT APPROVED**; Stage 3 implementation remains `NOT ACCEPTED`; the Stage 3 blocker remains **ACTIVE**. No SQL was materialized, no migration executed, no runtime test run, no manifest/frozen artifact changed.

---

## 1. Readiness Scale Used

| Dimension | Meaning |
|---|---|
| **Technical correctness** | Internal syntax/constraint/trigger/contract consistency after targeted corrections; does not imply runtime validation. |
| **Architecture/security** | Role ownership, `FORCE RLS` owner policies, tenant isolation, grants/revocations, `SECURITY DEFINER` dependencies, least privilege. |
| **Requirements traceability** | Documented traceability to approved requirements/business rules and frozen `DB-CHG-007`; gaps/conflicts recorded, not inferred. |
| **Cross-migration compatibility** | Dependency compatibility with `001` predecessors and frozen Stage B `007`–`009`/Stage A `007`–`008`; no forbidden `FRESH_DB_CHG_003` objects. |
| **Outstanding decisions** | `D-*`/`B-*` owner decisions, protected changes, and `AUTH-*` authorizations still open. |
| **Materialization readiness** | Whether SQL authoring/execution may safely proceed now: **NO** for every migration `001`–`006`; **BLOCKED** by open decisions/protected changes/P1 manifest state. |
| **Reason** | Concise evidence-based justification. |

No dimension is claimed to be runtime-verified.

---

## 2. Per-Migration Assessment (`001`–`006`)

### `001` — Activity 3.2 Base

| Dimension | Assessment |
|---|---|
| **Technical correctness** | **Targeted corrections applied; no remaining textual defect identified from review §10 within this document.** Corrected `NEW-01` explicit `financial_operation_idempotency` owner policy (`USING (true)` for NOLOGIN `app_owner`), `NEW-05` owner-policy standard for `004` prerequisite tables, `INT-01` `tenant_role_permissions` `ON DELETE RESTRICT`, `INT-12` garbled wording, `INT-13` duplicate `app_runtime` grants, explicit auditor policy standard, `support_access_grants`/`school_tenants` policy-gap documentation, auditor `INSERT` anomaly noted, defensive revokes expanded. Still proposed SQL semantics only. |
| **Architecture/security** | **Open confirmation required.** Owner policy standard and exceptions (`financial_operation_idempotency`, `outbox_events`, `background_jobs`, audit logs) are proposed and must be explicitly approved by Gate 2; without `financial_operation_idempotency` owner policy frozen `007`/`008` legal-hold checks silently fail. Global/platform/auditor/relay/ACL-only policies remain open (`D-03`, `D-04`, `D-05`); consent revocation (`D-06`), base write posture (`D-07`), schema details (`D-08`), `background_jobs` (`D-13`). |
| **Requirements traceability** | Documented against `FR-ERP-001`/`002`/`003`/`006`/`008`, `FR-WF-*`, `NFR-002`/`005`/`006`; frozen Stage B `007` prerequisite six relations, canonical `amount_minor`, absence of `batch_id`/`allocation_batch_id`, and `FRESH_DB_CHG_003` guard documented. No new requirements invented. |
| **Cross-migration compatibility** | Compatible with frozen `007`/`008` **only if** proposed owner policy `USING (true)` on `financial_operation_idempotency` and retained `outbox_events` owner policy are approved; supplies `004` prerequisite tables and `003`-needed base objects; forbidden objects remain absent. `NEW-05` owner policy standard closes the `001`→`004` gap textually. |
| **Outstanding decisions** | `NEW-01`/`NEW-05` owner-policy confirmation; `D-03`–`D-08`, `D-13`; `D-04` relay; `D-05` ACL-only/auditor; `D-17`/`DOC-01` stale neighborhood docs. |
| **Materialization readiness** | **NOT READY / BLOCKED.** |
| **Reason** | Textual corrections complete, but owner-policy exception/standard and several schema/policy decisions require explicit Gate 2 approval; manifest P1 blocker (`sha256: null`) still blocks materialization; no SQL/materialization/runtime verification authorized. |

### `002` — DB-CHG-002 Session Families & Resolver

| Dimension | Assessment |
|---|---|
| **Technical correctness** | **Corrections/recordation applied.** Ownership-handoff Option A exact grant syntax and read-path R1 exact contract (`USING (true)` `FOR SELECT` policies scoped only to NOLOGIN `sec_trust_anchor_owner` + column-scoped `SELECT` on exact columns/tables) recorded; R2 helper contract requirement and R3 ownership-change caution recorded; fail-closed preflight rejects broader `USING (true)`/`BYPASSRLS`; `INT-10` confirmed faithful to frozen physical design §13.1 (not a defect). |
| **Architecture/security** | **BLOCKED by unresolved protected decisions.** `D-01` resolver ownership handoff has no approved membership/`SET` mechanism; `D-02` read-path option R1/R2/R3 unselected; tenant-only RLS on `tenant_memberships`/`school_tenants` would return zero rows during login (R1 candidate avoids that only for NOLOGIN owner with exact column grants/policies). Requires separate versioned bootstrap/`001` change; no grant applied. |
| **Requirements traceability** | Session-family/refresh-token schema and resolver behavior traceable to approved `MD-03`/physical design; `REVOKED` `BOOL_AND` mapping matches frozen physical design §13.1; documented as confirmed behavior pending Gate 2 sign-off. |
| **Cross-migration compatibility** | Depends on `001` tables and role ownership; cannot execute until `001` and bootstrap changes are approved; no mutation of `001` grants beyond unresolved read-path change; `FRESH_DB_CHG_003` guard retained. |
| **Outstanding decisions** | `D-01`, `D-02`, `INT-10` confirmation; protected bootstrap `002`/`004` and/or `001` read-path change; `D-17`/`DOC-01` derived-note cleanup (`auth_lookup_owner`). |
| **Materialization readiness** | **NOT READY / BLOCKED.** |
| **Reason** | Specification now records exact candidate contracts, but `D-01`/`D-02` remain genuine owner/security decisions with protected bootstrap/SQL changes not authorized; cannot materialize an unexecutable resolver. |

### `003` — DB-CHG-003 Admissions & Finance

| Dimension | Assessment |
|---|---|
| **Technical correctness** | **Targeted corrections applied.** `INT-02` expanded `prevent_verified_payment_principal_mutation()` to block changes to `submission_id`, `payer_guardian_id`, `verified_at`, `verified_by_membership_id` in addition to original four fields; `INT-14` corrected `007` trigger drop/recreate wording; `INT-11` records exact `mig_003_*` PL/pgSQL bodies remain materialization-stage deliverables; defensive revokes expanded. Canonical `payment_allocations.amount_minor` and no `batch_id`/`allocation_batch_id` remain consistent. |
| **Architecture/security** | Proposed `student_external_ids` column-level rotation grant (`D-10`), `normalize_payment_ref` fallback (`D-11`), ledger `reference_id`/`academic_years.status`/helper bodies (`D-12`), owner FORCE-RLS helper path (`NEW-05` standard) remain open/confirmation. No SQL executed; `007` compatibility only verified textually. |
| **Requirements traceability** | Finance/admission requirements, ETB-only checks, canonical amount/minor-unit contract, reversal FKs, and frozen `007` compatibility documented; frozen `DB-CHG-003`/API wording conflict (`DOC-01`) remains a future versioned correction, not edited. |
| **Cross-migration compatibility** | Depends on `001`/`002`; canonical `amount_minor` and trigger/constraint names compatible with frozen `007` textually; forbidden `FRESH_DB_CHG_003` objects guarded; `003` must not create `batch_id`/`allocation_batch_id`. Exact helper bodies still unvalidated. |
| **Outstanding decisions** | `D-09`–`D-13`; `INT-11` bodies; `D-17`/`DOC-01` wording; `001` owner policy standard. |
| **Materialization readiness** | **NOT READY / BLOCKED.** |
| **Reason** | Key integrity defect fixed, but multiple finance/contract decisions and exact helper bodies remain open; manifest P1 and materialization authorization absent. |

### `004` — DB-CHG-004 Academics & Attendance

| Dimension | Assessment |
|---|---|
| **Technical correctness** | **Targeted corrections applied.** `NEW-02` parameter order corrected to `p_expected_version INTEGER, p_reason TEXT DEFAULT NULL`; `INT-03` `grading_scales UNIQUE (school_id, grade_level_id, id)` + `fk_ac_grading_scale` includes `grade_level_id`; `INT-04` specifies proposed `app_writes.manage_academic_setup(p_school_id UUID, p_actor_membership_id UUID, p_setup_type TEXT, p_record_id UUID, p_payload JSONB, p_expected_version INTEGER DEFAULT NULL)` for the five setup/exam tables with documented alternative direct-DML option (no auto-grant); `app.roster_reopen_authorized` now requires function-only transaction-local `SET LOCAL` and reset before return/commit, session/absent denied; defensive revokes expanded. |
| **Architecture/security** | **Blocked by `001`–`003` dependencies and open `D-14`.** `app_writes.*` `SECURITY DEFINER` functions need approved `001` owner policies (`NEW-05`); `INT-04` coverage function/alternative and exact five/six function boundaries need Gate 2 approval; GUC mechanism open to database-state alternative; attendance/session/roster rules and lock-order naming (`DOC-01`) unresolved. |
| **Requirements traceability** | BR-009 weight-sum, BR-010/attendance/roster invariants, `BP-002`/`BP-005`, nullability register and composite FK documentation traceable per `004`; proposed `periods`/composite FKs absent from physical §6.4 register remain owned decisions (`D-14`), not invented approvals. |
| **Cross-migration compatibility** | Depends on `001` prerequisite tables (requires `NEW-05` owner policies), `002`, `003`; `FRESH_DB_CHG_003` guard retained; no direct DML on protected tables; `app_owner` FORCE-RLS policy standard applies to `004` tables too. |
| **Outstanding decisions** | `D-14` (schema/functions/coverage/attendance/roster/GUC/owner policy); `NEW-05` confirmation; `001`–`003` approvals; `D-17`/`DOC-01` lock-order names. |
| **Materialization readiness** | **NOT READY / BLOCKED.** |
| **Reason** | Syntax/integrity corrections applied textually, but proposed schema/function coverage and owner-policy dependencies require Gate 2 decisions; 5 setup/exam tables remain unwritable until boundary approved; no SQL materialized. |

### `005` — DB-CHG-005 Collaboration, Workflow/Approvals, Notifications, Transport & Facilities

| Dimension | Assessment |
|---|---|
| **Technical correctness** | **Targeted corrections applied.** `INT-05` `route_stops UNIQUE (school_id, route_id, id)` and `fk_sta_pickup_stop`/`fk_sta_dropoff_stop` include `route_id`; `INT-06` dangling `next_thread_sequence(UUID)` removed and parent thread-row lock + `MAX+1` mandated; `INT-07` single authoritative `record_approval_history()` `SECURITY DEFINER` writer selected with `app_runtime` `SELECT` only on `approval_history`; `INT-08` `chk_ar_approved_only` requires `approved_version_id` iff `APPROVED`; redundant runtime `FOR ALL` policy replaced with explicit per-operation policies; guardian recipient model documented open. |
| **Architecture/security** | **Open policy/security contracts remain.** `D-15` covers direct-write vs controlled functions, recipient identity/FK (guardians without `tenant_memberships` need separate approved model), circular FKs/version locking, announcement policy, `record_approval_history()` exact trigger/`FOR SHARE` mechanics, EMIS/WASH taxonomy, transport attendance granularity, owner/worker policy design, and nullable register. `app_event_consumer` write path stays fail-closed/owner-controlled unless Gate 2 approves grants/policies. |
| **Requirements traceability** | Append-only/invariant/notification idempotency/workflow requirements and approved `MD-08` Wave 2 split documented (including deliberate divergence from derived `.agent/modules/communication.md` recorded as future `DOC-01`, not silently edited); no external guardian assumptions silently embedded. |
| **Cross-migration compatibility** | Depends on `001` base/outbox/owner policy standard, `003` (`file_attachments`), `004` references only; `FRESH_DB_CHG_003` guard retained; `007` compatibility textually verified; no mutation of frozen SQL. |
| **Outstanding decisions** | `D-15`, `D-17`/`DOC-01`; `NEW-05`/owner-policy standard; recipient model; circular FK exact creation/ordering; exact `approval_history` trigger/version lock. |
| **Materialization readiness** | **NOT READY / BLOCKED.** |
| **Reason** | Key defects corrected textually, but schema/security/recipient/trigger decisions remain open Gate 2; `app_runtime` direct writes require approved posture; no manifest/SQL materialization. |

### `006` — DB-CHG-006 Knowledge, AI, Reporting & Storage

| Dimension | Assessment |
|---|---|
| **Technical correctness** | **Targeted corrections applied.** `NEW-03` `chk_ail_tier4` now allows only `BLOCKED` Tier 4 rows with zero tokens/cost and NULL `model_provider`/`model_id`; `NEW-04` removed table-level `UPDATE`, grants column-level lifecycle `UPDATE` excluding `legal_hold`/`retention_until`/`object_lock_mode`, proposes compliance-only `SECURITY DEFINER` function (not created/granted) + trigger guard; `INT-09` `chk_oij_completed_text` rewritten to explicit completed-job/text/review invariant; `B-01` fail-closed `vector` preflight retained and detailed (extension/type check, Dockerfile + bootstrap install, dimension approval, `ADR-002` benchmark). |
| **Architecture/security** | **BLOCKED by `B-01` and open `D-16`.** `pgvector` absent from `infra/docker/postgres18-pgsodium.Dockerfile` and `db/bootstrap/001_extensions_and_schemas.sql`; no allowed `CREATE EXTENSION` by `app_owner`; compliance function name/signature/role/authorization requires Gate 2; worker `app_event_consumer` derived-index/storage write path gated; OCR/PII/retention/reporting/quota contracts and owner policy standard open. |
| **Requirements traceability** | `FR-AI-002`/`004`/`005`/`008`/`009`, `BR-014`/`015`, human review and Tier 4 prohibition documented; storage legal-hold/retention isolation and fail-closed extension prerequisite recorded; no raw sensitive identifiers/secrets stored by proposal; no new requirements invented. |
| **Cross-migration compatibility** | Depends on `001` owner policy standard, `003` `file_attachments`, `005`; must not mutate `auth.*`/`001`/`003`/`005` objects beyond read-only composite FKs; `FRESH_DB_CHG_003` guard retained; requires protected Dockerfile/bootstrap change (`B-01`) before any materialization/execution; frozen `007`–`009` untouched. |
| **Outstanding decisions** | `B-01` (`pgvector` image/bootstrap/version/dimension/index benchmark); `D-16`; `NEW-01`/`NEW-05` owner standard; worker write-path approval; `D-17`/`DOC-01`. |
| **Materialization readiness** | **NOT READY / BLOCKED.** |
| **Reason** | Content defects fixed textually, but protected `pgvector` prerequisite is absent and must be installed via separately approved versioned bootstrap/image change; schema/retention/worker/compliance-function decisions remain open; manifest P1 blocker remains; no SQL executed. |

---

## 3. Runbook v1.11 Assessment

| Dimension | Assessment |
|---|---|
| **Technical correctness** | **NEW-06 corrected.** §4.2 prose and code block now document Stage A runner commands `node db/runner/migrate-stage-a.mjs --phase stage-a-007` and `--phase stage-a-008`; explicitly state one phase per invocation, legacy `--only 007`/`--only 008` accepted only as aliases, bare/invalid/conflicting flags fail closed exit `2`, and never claim full `007`→`008` in one invocation. Removed direct `psql -f` Stage A fallback from the fresh-install code block. Stage B commands `--phase stage-b-baseline` and `--phase stage-b-008`, Stage B `009` nine function names, `DEC-04` warning/`002` audit details, `D-01`/`D-02`/`B-01` preflights, and frozen v1.10 preservation remain documented. |
| **Architecture/security** | No authority claim; retains Gate 2/approval boundary notices, fail-closed P1/runner behavior, resolver/`pgvector` prerequisites, no secrets in argv/logs guidance, and separation of document approval from runtime verification. Proposed only; cannot substitute for protected bootstrap/role changes or execution authorization. |
| **Requirements traceability** | Aligns with approved `DEC-01` order (`Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`), `MD-05`/`MD-06`, frozen `DB-CHG-007 v1.4.8`, actual runner flags, and manifest P1 blocker. |
| **Cross-migration compatibility** | Commands match actual `migrate-stage-a.mjs`/`migrate-stage-b.mjs` flags statically (11/11 checks); references proposed specs `001`–`006` and their outstanding prerequisites; frozen v1.10 and SQL untouched. |
| **Outstanding decisions** | Runbook approval `AUTH-03`/Gate 2 explicit approval/freeze; all upstream spec/protected decisions in §2 and `15`; not itself a source of new policy decisions. |
| **Materialization readiness** | **Documentation-ready for Gate 2 approval decision, but NOT approved and cannot unblock migration execution.** |
| **Reason** | All requested targeted runbook corrections verified statically; however it remains `PROPOSED — PENDING APPROVAL`, and execution remains blocked by manifest P1/null, open owner decisions, protected changes, and absent `APR-W0D2-01`/`APR-RUN-01`. |

---

## 4. Cross-Migration Dependency Verification (Read-Only Static)

| Dependency | Provided by | Consumed by | Static status after corrections | Remaining blocker |
|---|---|---|---|---|
| `school_tenants`, `tenant_memberships`, `payment_allocations`, `verified_payments`, `financial_operation_idempotency`, `outbox_events` | Proposed `001` (with `003` canonical additions) | Frozen Stage B `007`/`008`/`009`, `002`–`006` | Textually present; canonical `amount_minor`; no `batch_id`/`allocation_batch_id`; `FRESH_DB_CHG_003` forbidden objects absent | Manifest `001`–`006` `sha256: null`/`BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; no SQL materialized |
| `app_owner` FORCE-RLS policies for `001` prerequisite tables | Proposed `001` owner-policy standard | `004` `app_writes.*` `SECURITY DEFINER`; frozen `007`/`008` on `financial_operation_idempotency`/`outbox_events` | `NEW-05` standard + `NEW-01` explicit exception documented | Gate 2 must confirm owner-policy standard/`USING (true)` exceptions; no SQL executed |
| Resolver ownership and read path | `002` + protected bootstrap/`001` changes | Login/auth, `001` tables | Exact `D-01` Option A and `D-02` R1 contracts recorded | **BLOCKED** `D-01`/`D-02`; protected change not approved/applied |
| `pgvector`/`vector(1536)`/HNSW or IVFFlat | Missing from `infra/docker/postgres18-pgsodium.Dockerfile` and `db/bootstrap/001_extensions_and_schemas.sql` | `006` `document_chunk_indexes` | Fail-closed preflight and prerequisite list documented | **BLOCKED** `B-01`; needs approved Dockerfile/bootstrap install + dimension + `ADR-002` benchmark |
| `001` `prevent_append_only_mutation()` and `007` trigger compatibility | `001`/`003` | Frozen `007`/`008`/`009`; `005`/`006` append-only | Textually compatible; `003` `INT-14` wording corrected | Requires materialization/runtime verification under separate authorization |
| `009` maintenance state + nine functions | Frozen `009` | `apps/maintenance-worker` transitions/audit `003` | Names unchanged and verified statically; runbook references match | Runtime/audit execution `NOT RUN/BLOCKED` absent `APR-RUN-01`/`WP-06` |

Static dependency/reference checks executed: **17/17 PASS** (see `17` for commands/results); documented-command vs runner-flag checks: **11/11 PASS**. These do not establish runtime correctness.

---

## 5. Remaining Blockers and Final Readiness Conclusions

**Materialization blockers (must be resolved before SQL authoring/execution):**
1. `D-01`/`D-02` resolver ownership/read-path decisions + separate approved bootstrap/`001` change.
2. `B-01` `pgvector` Dockerfile/bootstrap install, approved embedding dimension, and `ADR-002` benchmark evidence.
3. Gate 2 confirmation of `NEW-01`/`NEW-05` owner-policy standard and explicit `USING (true)` exceptions on frozen-SQL-dependent tables.
4. Open policy/schema decisions `D-03`–`D-16` (including `INT-04` setup coverage boundary, `INT-07`/`D-15` approval-history mechanics, `D-16` compliance/worker/storage contracts, `INT-11` exact `mig_003_*` bodies, `D-03` global/platform policies, guardian recipient model).
5. Manifest P1 state: entries `001`–`006` remain `sha256: null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; no `.sql` materialized; runner fails closed exit `2` before DB connection; P1 removal only via separate approved process.
6. Separate `APR-W0D2-01` materialization authorization after Gate 2 approval/prerequisites; `D-17`/`DOC-01` versioned docs corrections.

**Execution/runtime blockers:**
- `APR-RUN-01`/`WP-06` not authorized: no PostgreSQL/container start, migration execution, `pgvector` benchmark, RLS/legal-hold negative test, resolver login test, audit, or runtime test run.
- Frozen v1.10 remains effective until v1.11 is explicitly approved/frozen; no Gate 2 closure; Stage 3 implementation remains `NOT ACCEPTED` and blocker remains active; Wave 1 not started.

**Readiness verdict per document:**
- `001`: **NOT READY** for materialization (text corrections complete; owner-policy confirmations/open decisions/P1 block).
- `002`: **NOT READY** for materialization (`D-01`/`D-02` unresolved; protected bootstrap/`001` changes needed).
- `003`: **NOT READY** for materialization (open finance/helper decisions; `INT-11` bodies; P1).
- `004`: **NOT READY** for materialization (`D-14`, `INT-04` boundary, `001` owner-policy dependency; P1).
- `005`: **NOT READY** for materialization (`D-15`, recipient model, exact trigger/locking/direct-write decisions; P1).
- `006`: **NOT READY** for materialization (`B-01` `pgvector` protected change + `D-16`; P1).
- **Runbook v1.11:** targeted documentation corrections **complete and statically verified**, **eligible for an independent Gate 2 approval decision** on its own scope, but **PROPOSED — PENDING APPROVAL**, not approved, and **cannot by itself unblock migration execution**.
- **No individual migration `001`–`006` is ready for materialization or executable now.** None is declared Gate 2 approved; combined approval must not be assumed.
