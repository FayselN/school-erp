# Deliverable 18 — Validation and Resolution of Review Findings `R-01`–`R-04` (and Independent Verification of Proposed Runbook v1.11)

**Task / Scope:** `W0-KMS-S3-REMEDIATION-001` — read-only validation/classification of the four new review findings `R-01`–`R-04` against actual repository evidence, application of only the small directly authorized proposed-document correction (`R-01` in proposed `001`), proposal of required corrections/decisions for `R-02`–`R-04`, and independent static verification of proposed Runbook v1.11 against the actual runners and frozen SQL contracts.  
**Date:** 2026-12-27  
**Authority consulted:** `AGENTS.md`; approved `MD-01`–`MD-08` and `DEC-01`–`DEC-07`; frozen `DB-CHG-007 v1.4.8`; frozen Stage A `007`/`008` and Stage B `007`/`008`/`009` SQL; bootstrap `001`–`004`; `db/runner/migrate-stage-a.mjs`/`migrate-stage-b.mjs`; `db/migrations/stage-b-app/manifest.json`; prior evidence `09`–`17` and `GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md`.  
**Status:** **VALIDATION/RESOLUTION REPORT ONLY — ALL PROPOSED DOCUMENTS REMAIN `PROPOSED — PENDING APPROVAL`; GATE 2 NOT APPROVED; STAGE 3 IMPLEMENTATION REMAINS `NOT ACCEPTED`; STAGE 3 BLOCKER REMAINS ACTIVE.** No SQL was materialized or edited, no manifest/frozen/protected artifact was changed, no DB/container/runtime test was run, and no commit/push/acceptance occurred.

---

## 1. Classification Method and Allowed Classes

Each finding was checked against the actual repository bytes (not assumed from a prior summary). Classification uses the task's categories:

| Class | Meaning here |
|---|---|
| `CONFIRMED DEFECT` | Evidence contradicts the proposed contract and a concrete correction is required. |
| `PARTIALLY CONFIRMED` | Part of the finding is evidence-confirmed and part is not, or confirmation depends on a design premise that is itself unapproved. |
| `NOT A DEFECT` | Repository evidence supports the current proposed text. |
| `UNRESOLVED DESIGN DECISION` | The defect is real or the contract lacks an approved mechanism; resolution requires an explicit owner/security/architecture choice, not a silent text edit. |
| `IMPLEMENTATION-STAGE RISK` | Risk belongs to SQL authoring/materialization or runtime verification under separate authorization; not a current documentary blocker unless tied to an open decision. |
| `DOCUMENTATION-ONLY CORRECTION` | Inaccurate wording/line reference only; no schema/security contract change. |

No finding below is declared resolved merely by classification. `R-02`–`R-04` are **not** edited in this cycle beyond this evidence record; they require explicit Gate 2/owner approval and proposed-document revision before materialization. `R-01` is the only directly authorized proposed-document correction applied here.

---

## 2. Finding-by-Finding Validation and Resolution

### 2.1 `R-01` — Malformed Predicate Shorthand / Undefined `current_tenant` in Proposed `001`

**Classification:** `CONFIRMED DEFECT` — **small directly authorized proposed-document correction applied to `001`; remains proposed pending Gate 2 approval.**

**Evidence inspected (pre-correction defect):**
- `docs/04-system-design/database/001-activity-3-2-base.proposed.md` §9.3 and earlier §5.1/§8.2 used the shorthand `<pred>` as if it were a scalar UUID on the right-hand side of `school_id = <pred>` (reported at §9.3 L309/L314–L315 and earlier L162/L289–L290 before correction), while `<pred>` itself was intended to mean `school_id = <tenant_uuid>`. That produces the invalid/unusable `school_id = school_id = ...` expression.
- The same shorthand section referenced an undefined `current_tenant` in place of the actual GUC `current_setting('app.current_tenant_id', true)`.
- The actual frozen `DB-CHG-007` compatibility requirement and proposed `001` §3 require a fail-closed tenant predicate `school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid` on both `USING` and `WITH CHECK`.

**Correction applied in proposed `001` (only):**
- Defined in §3 (current L76): `<tenant_uuid>` = `NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`; `<pred>` = `school_id = <tenant_uuid>`, and explicitly stated `<pred>` is always a complete boolean predicate, never a scalar tenant UUID.
- Rewrote the tenant/owner/global/auditor/runtime policy contracts to use scalar `<tenant_uuid>` on the right-hand side and explicit `USING (<pred>)` / `WITH CHECK (<pred>)` (current L73–L78, L163, L258–L263, L289–L291, L310–L322).
- Preserved the named frozen-SQL/global exceptions: `financial_operation_idempotency` owner `USING (true)`/`WITH CHECK (true)` (L313), `outbox_events` owner exception (L314), `background_jobs` owner-global policy using scalar `<tenant_uuid>` (L315), `security_audit_logs`/`backup_verification_logs` owner-global and auditor select policies (L163, L316–L319), `school_tenants` tenant-root predicate (L318), and ACL-only `internal_migrations` (L321).
- No SQL, manifest, protected/frozen file, or runtime behavior was changed. Proposed `001` remains `PROPOSED — PENDING APPROVAL`; current file is 398 lines / 63,138 bytes, SHA-256 `2bddf05c0422650bd03802f2043514143945c5acbfbdc4094076f0356e9976df`.

**Verification of correction (static):**
- No occurrence of malformed `school_id = <pred>` or undefined `\bcurrent_tenant\b` remains in proposed `001`–`006` or proposed Runbook v1.11 (inline Node assertion check, exit `0`; final fresh run recorded in `20-migration-readiness-and-next-execution-plan.md` §4).
- Exact owner/standard/exception strings and canonical/reference checks pass in the migration dependency/reference static check.
- Limitation: static checks confirm text consistency only; no PostgreSQL execution/validation occurred or is authorized.

**Gate 2/remaining action:** Gate 2 must approve the corrected proposed `001` text as part of the specification approval; this correction is not Gate 2 approval, does not freeze `001`, and does not authorize SQL materialization.

---

### 2.2 `R-02` — `004` `app.roster_reopen_authorized` Transaction-Local GUC Mandate

**Classification:** `PARTIALLY CONFIRMED` / `UNRESOLVED DESIGN DECISION` — **blocking design gap for `004` materialization (not silently edited).**

**Exact evidence:**
- `docs/04-system-design/database/004-db-chg-004-academics-attendance.proposed.md` §5.1 item 3 (current L120) mandates that `app_writes.record_student_marks` execute `SET LOCAL app.roster_reopen_authorized = 'true'` and states the trigger treats any session-level/absent/invalid value as unauthorized; it also says the trigger/application check rejects mark changes outside `('OPEN','REOPENED')` unless `current_setting('app.roster_reopen_authorized', true) = 'true'`.
- No trigger body, SQL file, or approved database mechanism exists elsewhere in the repository to implement transaction-locality discrimination for a custom PostgreSQL GUC. PostgreSQL `SET LOCAL`/`set_config(..., true)` controls the lifetime/scope of a custom setting, but a plain trigger reading `current_setting(...)` sees only the current value; it cannot inherently prove the value was transaction-local and function-set rather than session-level/earlier-set, nor can it identify that the setter was an authorized role/function. The claim "trigger treats any session-level/absent/invalid value as unauthorized" is therefore not implemented by the proposed text.
- `004` §5.2 L135 also proposes `app_writes.record_attendance_session` sets `app.attendance_change_reason`/`app.current_membership_id` for its audit trigger; the same setter/actor-trust question should be checked consistently when the mechanism is approved. `004` §4.1–§4.4 and §5.2 `SECURITY DEFINER` functions depend on `001` owner policies (§9.3) to read prerequisites under FORCE RLS.
- The part of the finding that is confirmed: the proposed mechanism does not establish the claimed authority/locality guarantee and is not executable as specified for approval. The part not yet confirmed: whether `app_writes.record_student_marks` itself is safely callable only under an approved Director/amendment check and whether a client can exploit the GUC depends on the eventual function/trigger/ACL design and runtime tests, which are NOT RUN.

**Required resolution before `004` materialization (choose explicitly at Gate 2):**
1. **Recommended — database-state authorization:** replace the GUC authorization premise with an approved database-state check, e.g., an immutable/controlled approved roster reopen or amendment record (keyed by `(school_id, academic_year_id, semester_id, section_id)` and/or roster id, with actor/role and status/expiry), checked under lock/transaction by the trigger/controlled function; the controlled function validates the Director/approved-amendment precondition and writes the state in the same transaction. The trigger then authorizes only when the approved state row exists and matches; no client-settable GUC is trusted for authorization.
2. **Alternative — owner-function-only transaction marker:** approve a mechanism that cannot be forged by a runtime session (e.g., owner-owned transaction-local state row/table or invoker-checked SECURITY DEFINER function ownership + nonce/actor record) with exact grants/ACL and fail-closed behavior; plain custom-GUC value reading alone is not acceptable as the sole discriminator.
3. **Reject/redesign:** if Gate 2 rejects both, `004` must be revised with a fail-closed alternative; until one option is approved, `004` remains **NOT READY for materialization** and `R-02` is blocking.

**Proposed-document corrections required after approval (not applied):** rewrite `004` §5.1 item 3 (and align any related GUC language in §5.2) to the approved mechanism, explicitly stating the trigger's authorization source, fail-closed behavior, actor capture, locking, and that no session/client-settable flag alone authorizes post-publication mark changes. No runtime/legal conclusion is claimed.

---

### 2.3 `R-03` — `006` `storage_object_versions` INSERT Bypasses Lifecycle / Deletion Guard

**Classification:** `CONFIRMED DEFECT` / `UNRESOLVED DESIGN GAP` — **blocking for `006` materialization (not silently edited).**

**Exact evidence:**
- `docs/04-system-design/database/006-db-chg-006-knowledge-ai-reporting-storage.proposed.md` §5 item 6 (current L157) defines `enforce_storage_object_version_lifecycle()` only as `BEFORE UPDATE OR DELETE ON public.storage_object_versions FOR EACH ROW`; there is no `BEFORE INSERT` trigger.
- §4.3 (current L124) defines `chk_sov_lifecycle_shape` so an initial row can satisfy `lifecycle_status = 'DELETED' AND deleted_at IS NOT NULL` on INSERT; the `DELETED` shape is legal in the CHECK, and the lifecycle transition rule requiring `OLD.lifecycle_status IN ('VERIFIED','ARCHIVED')` and no legal hold exists only in the UPDATE trigger.
- §6.1 (current L215) grants `SELECT, INSERT ON TABLE public.storage_object_versions TO app_runtime, app_event_consumer;` and L216–L217 grants column-level lifecycle `UPDATE` (excluding `legal_hold`/`retention_until`/`object_lock_mode`). Thus runtime/worker can directly insert a `DELETED` (or otherwise non-STAGED) row, or insert `legal_hold = TRUE`/restrictive retention/object-lock fields, bypassing the UPDATE-only lifecycle/legal-hold controls. The `chk_ail_tier4`/reporting checks elsewhere do not constrain this table's INSERT.
- No INSERT-time guard, column restriction, or owner-only insert contract is specified. No SQL exists to run; the defect is in the proposed contract.

**Required resolution before `006` materialization (choose explicitly at Gate 2):**
1. **Recommended — INSERT-time guard + least-privilege insert contract:** extend the lifecycle trigger to `BEFORE INSERT OR UPDATE OR DELETE ON public.storage_object_versions`, rejecting any INSERT whose `lifecycle_status <> 'STAGED'` or whose `verified_at`/`archived_at`/`deleted_at` are non-null, and rejecting at INSERT non-default `legal_hold`/`retention_until`/`object_lock_mode` unless performed through the separately approved compliance function/owner path. Optionally replace the direct `INSERT` grant with an approved owner-controlled `SECURITY DEFINER` registration function (e.g., `public.register_storage_object_version(...)`) that validates actor/tenant/keys/metadata and inserts only a `STAGED` row; runtime/worker keep `SELECT` and the approved lifecycle-column `UPDATE` only.
2. **Alternative — restrict grants only:** keep INSERT but revoke direct runtime/worker INSERT and require owner-controlled registration; this still needs the INSERT guard for owner/controlled paths and exact function/ACL contract.
3. **If Gate 2 chooses a narrower rule,** specify exact allowed initial status/columns and trigger/CHECK behavior; direct runtime/worker INSERT of `DELETED` or hold/retention fields must remain impossible/fail-closed.

**Proposed-document corrections required after approval (not applied):** update `006` §4.3/§5 item 6/§6.1/§6.2/§9.2 with the approved INSERT guard/contract, grants, and fail-closed test expectations. `R-03` remains blocking until approved and materialized/tested under separate authorization.

---

### 2.4 `R-04` — `005` Initial `approval_requests` INSERT Emits No `SUBMITTED` History / Actor Capture Gap

**Classification:** `CONFIRMED DEFECT` / `UNRESOLVED DESIGN GAP` — **blocking for `005` materialization (not silently edited).**

**Exact evidence:**
- `docs/04-system-design/database/005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md` §4.2 (current L124) defines `approval_requests.status TEXT NOT NULL DEFAULT 'PENDING'` with statuses `PENDING/APPROVED/REVISION_REQUESTED/REJECTED/CANCELLED`; initial INSERT is not forced to `PENDING` by the table shape, and the before-insert state trigger (§5 item 3, L167–L171) handles allowed transitions/version, not history emission.
- §5 item 3 (current L170) binds `public.record_approval_history()` only as `AFTER UPDATE OF status ON public.approval_requests FOR EACH ROW`; it emits a row only when `OLD.status IS DISTINCT FROM NEW.status`, deriving `from_status`/`to_status` from `OLD`/`NEW` and `action` from the transition (`SUBMITTED`/`APPROVED`/`REVISION_REQUESTED`/`REJECTED`/`CANCELLED`), with `actor_membership_id` from `current_setting('app.current_membership_id')` GUC. An initial `INSERT` of `PENDING` (or any initial status) fires no history trigger, so no `SUBMITTED`/initial history row exists; the `SUBMITTED` action in §4.2 L126 is never emitted for initial creation.
- §6.1 grants `SELECT, INSERT, UPDATE` on `approval_requests` to `app_runtime` (L213–L223, specifically L217 includes `approval_requests`), `SELECT, INSERT` on `submission_versions` and `SELECT` only on `approval_history` (L225–L227); §9.2 L323 records approval-history auto-insert/mechanism as an open Gate 2 item. Thus initial insert has no trigger-captured actor/version/history; the `app.current_membership_id` GUC source is also a caller-settable value unless bound to an approved actor-validation/controlled path (same class of trust question as `R-02`, though `approval_history` itself is not runtime-insertable).
- If `005` were materialized as proposed, an approval request's `SUBMITTED` history step would be absent/missing by construction, breaking the workflow/audit invariant (`BR-013` history completeness and `BR-010` events-only for Module 14) and leaving no reliable actor provenance for initial submission.

**Required resolution before `005` materialization (choose explicitly at Gate 2):**
1. **Recommended — INSERT + UPDATE history writer with validated actor source:** bind `record_approval_history()` to `AFTER INSERT OR UPDATE OF status ON public.approval_requests` (or a separate `AFTER INSERT` trigger that emits `SUBMITTED` with `from_status = NULL`, `to_status = NEW.status`/`'PENDING'`, linked `submission_version_id` where applicable, and a validated actor). Require initial `approval_requests` INSERT to be `PENDING` (or explicitly define allowed initial statuses/shape) and atomically create/capture the initial `submission_versions` row where the workflow requires it. Do not trust an unvalidated client GUC as the sole actor proof: either validate the actor through a controlled owner path/function or bind actor to a validated membership FK plus caller check, and verify the history row is inserted in the same transaction (runtime remains `SELECT`-only on `approval_history`).
2. **Alternative — owner-controlled creation contract:** replace direct runtime INSERT on `approval_requests`/`submission_versions` with an approved `SECURITY DEFINER` controlled function that validates actor/membership/tenant, creates the request plus initial submission version, and emits the `SUBMITTED` history row; runtime keeps `SELECT`/controlled update path only. Exact function name/signature/ACL must be supplied.
3. **If direct INSERT is retained,** the approved trigger/contract must close both gaps (initial history emission and actor/version capture) and define fail-closed behavior for missing/invalid actor, history, or initial shape; the current UPDATE-only trigger + direct INSERT grants are not acceptable as proposed.

**Proposed-document corrections required after approval (not applied):** update `005` §4.2/§5 item 3/§6.1/§6.2/§9.2 with the approved INSERT capture/trigger/controlled-function contract, actor binding, and grants. `R-04` remains blocking until approved and materialized/tested under separate authorization.

---

## 3. Independent Verification of Proposed Runbook v1.11

**Scope:** verify the proposed Runbook v1.11 commands/claims against actual `db/runner/migrate-stage-a.mjs`, `db/runner/migrate-stage-b.mjs`, frozen Stage A/B SQL signatures, digests, and manifest P1 behavior. This is static/documentation verification only; no runner was executed against a database.

**Artifacts inspected (fresh hashes):**

| Artifact | Current SHA-256 / state |
|---|---|
| `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md` | `79dca50bcd2e8963e8d82a9b4f23bf4927aa07b7f6b5566aed26a910853b8079`; 374 lines / 56,101 bytes; `PROPOSED — PENDING APPROVAL` |
| `docs/05-implementation/database-bootstrap-and-migration-runbook.md` (frozen v1.10) | `654a615699f56612ae8e2ca1fb5bbb8887c152f2d871491512e22be252e43e3d`; preserved unchanged |
| `db/runner/migrate-stage-a.mjs` | inspected current working tree (no edits) |
| `db/runner/migrate-stage-b.mjs` | inspected current working tree (no edits) |
| `db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql` | `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0`; exactly four six-argument `internal_maintenance.*` transition functions matching runbook names |
| `db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql` | `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b`; nine functions matching runbook names |
| Stage A `007`/`008` SQL | `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5` / `c6fd2a41b14a0686e6421f74bc81cc54c6f84d2ed0c56871b5969f989d422aa1` (match runbook digests) |
| Stage B `007` SQL | `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d` (frozen) |
| `db/migrations/stage-b-app/manifest.json` | `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48`; entries 1–6 `sha256: null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` |

**Verified findings:**
1. **Stage A:** Runner A defines `stage-a-007` and `stage-a-008`; explicit `--phase` is required, duplicates/conflicts/unknown/bare invocations fail closed with exit code `2`; legacy `--only 007`/`--only 008` are accepted only as aliases for the corresponding single phase; one invocation executes one phase only. Runbook v1.11 L106/L110/L114 document `node db/runner/migrate-stage-a.mjs --phase stage-a-007` and `--phase stage-a-008`; no claim of a single `007`→`008` invocation remains, and the code block contains no direct `psql -f` Stage A migration fallback.
2. **Stage B:** Runner B defines `stage-b-baseline` (`endSeq: 7`) and `stage-b-008` (`endSeq: 9`); explicit `--phase` is required, bare/unknown/`--only` invocations fail closed with exit code `2`; `loadManifest()` rejects entries with `sha256 === null`/missing P1 file and exits `2` before reading `MIGRATOR_DB_URL`/connecting. Runbook v1.11 L106/L112/L116 document `--phase stage-b-baseline` (`001`–`007`) and `--phase stage-b-008` (`008`–`009`).
3. **SQL contract names:** Stage B `008` SQL contains exactly 4 `CREATE OR REPLACE FUNCTION` functions with six arguments matching runbook names (`record_kms_deletion_scheduled`, `cancel_kms_deletion_for_legal_hold`, `confirm_kms_key_destroyed`, `record_kms_cancellation_failed_key_destroyed`). Stage B `009` SQL contains the nine `internal_maintenance.*` functions named in the runbook (`record_kms_pending_operation`, `get_kms_pending_operation`, `record_kms_retryable_failure`, `mark_kms_reconciliation_pending`, `complete_kms_pending_operation`, `list_due_kms_pending_operations`, `claim_kms_pending_retry`, `claim_kms_pending_reconciliation`, `get_kms_disposition_state`).
4. **Digests/status:** Runbook v1.11's explicitly listed digests — Stage A `007`/`008` (`ca7d23…`/`c6fd2a…`) and Stage B `008`/`009` (`82d999…`/`f36cf7…`) — match the actual file hashes. Runbook v1.11 does not list the frozen Stage B `007` digest inline; that frozen file's digest `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d` matches `manifest.json` and the static verifier. Manifest `001`–`006` remain null/blocked; manifest P1 preflight means Stage B baseline execution cannot start until a separate approved materialization/manifest change. Runbook v1.10 remains preserved unchanged and distinct.
5. **Verdict:** Proposed Runbook v1.11 is **independently statically consistent with the actual runners, SQL function names/arity, the digests it lists, manifest digest verification for frozen Stage B `007`, and P1 fail-closed behavior**; no remaining textual contradiction with those contracts was found in this verification. It remains **`PROPOSED — PENDING APPROVAL`**; this verification is not approval, does not freeze v1.11, and does not authorize execution.

**Final fresh command outputs/exit codes** (rerun after creation of reports `18`–`20`) are recorded in `20-migration-readiness-and-next-execution-plan.md` §4; earlier inline Node checks from this resolution pass produced all-pass exit `0` and are not used as the final fresh gate record.

---

## 4. Resolution Summary and What Remains Blocking

| Finding | Classification | Disposition now | Blocks materialization? | Required next approval |
|---|---|---|---|---|
| `R-01` | CONFIRMED DEFECT — corrected in proposed `001` | Small authorized proposed-doc correction applied and statically verified; no SQL/protected change | Was blocking `001`; text now corrected, but `001` remains blocked by open policies/decisions/P1 | Gate 2 approval of proposed `001` text (`AUTH-03`); remains proposed |
| `R-02` | PARTIALLY CONFIRMED / UNRESOLVED DESIGN DECISION | Not edited; proposed mechanisms (`DB-state` recommended or owner-function-only marker) documented | **YES — `004`** | Gate 2/owner security decision + proposed `004` revision; then materialization authorization |
| `R-03` | CONFIRMED DEFECT / UNRESOLVED DESIGN GAP | Not edited; INSERT-time guard / restricted insert contract proposed | **YES — `006`** | Gate 2/owner decision + proposed `006` revision; `B-01` also blocks `006` |
| `R-04` | CONFIRMED DEFECT / UNRESOLVED DESIGN GAP | Not edited; INSERT+UPDATE history emission / actor binding / controlled creation proposed | **YES — `005`** | Gate 2/owner decision + proposed `005` revision |

**No silent resolution:** `R-02`–`R-04` remain open design gaps and must not be treated as resolved by this report or by static verification. `R-01` is recorded as a proposed-document correction only; it does not approve Gate 2, freeze `001`, authorize SQL materialization, or change manifest/protected baselines. Open decisions and batched owner approvals are consolidated in `19-decision-resolution-and-approval-register.md`; per-migration readiness, dependency gates, and the conditional next execution plan are in `20-migration-readiness-and-next-execution-plan.md`.
