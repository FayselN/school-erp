# Change Request — PostgreSQL `v2.` Evidence Binding & Response-Status Verification

- **CR ID:** `CR-KMS-001`
- **Date:** 2026-12-25
- **Status:** `APPROVED — IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED` (Option A1; explicit user approval 2026-12-25; implemented under `PLAN-W0-KMS-S3-001` and corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001`; runtime re-verification `NOT RUN/BLOCKED`; independent re-review required)
- **Affected Baselines:** `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` (new versioned migration only; never edit v1.4.8 in place); `docs/05-implementation/local-and-ci-environment-blueprint.md` Doc 4.3 v1.6 §5.3 lines 127–131; `docs/06-testing/verification-and-test-harness-plan.md` Doc 4.5 v1.1 lines 90–94; `docs/05-implementation/kms-local-service-specification.proposed.md` §§5.2, 12, 15, 16, 18.
- **Findings:** `F-01a`, `F-01b` (aligned with `F-06` contract separation in `CR-KMS-005`).

## 1. Exact Current Statement(s)

- **Doc 4.3 v1.6 §5.3 line 129:** signed success envelope binds `requestId`, `dispositionOperationId`, `operationType`, `responseStatus = 'SUCCEEDED'`, `schoolId`, `pepperVersion`, `kmsKeyArn`, `awsRequestId`, `issuedAt`.
- **Doc 4.3 v1.6 §5.3 line 130:** worker-facing failure envelope binds `requestId`, `dispositionOperationId`, `operationType`, `responseStatus = 'FAILED'`, `errorCode`, `retryable`, `issuedAt`.
- **Doc 4.3 v1.6 §5.3 line 131:** PostgreSQL independently verifies the signature (`auth.verify_kms_evidence_live()`), matches `dispositionOperationId`, `requestId`, `kmsKeyArn`, and `operationType` against the expected pending row (`FOR UPDATE`), and enforces one-time/idempotent state transitions.
- **Doc 4.5 v1.1 line 92:** PostgreSQL rejects validly signed success results for unauthorized/already-completed operations or mismatched `operationType`/`dispositionOperationId`/`requestId`.
- **Frozen `DB-CHG-007 v1.4.8`:**
  - `auth._verify_kms_evidence_core(...)` lines 178–273 validates `v2.` parts, known/relevant key state, Ed25519 signature, and payload binding ONLY for `schoolId`, `pepperVersion`, `dispositionOperationId`, `kmsKeyArn`, `operationType`, and non-empty `awsRequestId` (lines 262–269).
  - `auth.verify_kms_evidence_live(...)` and `auth.verify_kms_evidence_historical(...)` (lines 277–319) take no expected `requestId` and no expected `responseStatus`.
  - All four `internal_maintenance.*` KMS transition functions (lines 1106–1345) take no `requestId` parameter and never inspect `requestId`, `responseStatus`, `errorCode`, or `retryable` (lines 1123–1125, 1180–1182, 1245–1247, 1307–1309).
  - `auth.tenant_closure_peppers` lines 1003–1034 has no protocol `requestId` column; `record_kms_deletion_scheduled` stores `v_env->>'awsRequestId'` in `kms_schedule_request_id` (line 1147), not protocol `requestId`; `cancel_kms_deletion_for_legal_hold` clears `kms_schedule_request_id` (line 1209).

## 2. Problem & Evidence

- **F-01a:** `responseStatus` is not verified by PostgreSQL; a signed envelope missing or contradicting the required status can pass if the six currently bound fields are present. Failure metadata (`errorCode`, `retryable`) is also unverified by SQL.
- **F-01b:** `requestId` is never bound by PostgreSQL; the approved Doc 4.3/4.5 claim that PostgreSQL matches/rejects mismatched `requestId` cannot pass against frozen SQL. This is a baseline contradiction between approved Phase 4 documents and frozen Phase 3 `DB-CHG-007 v1.4.8`.
- **F-06 alignment:** Doc 4.3 line 130 failure envelopes omit `schoolId`, `pepperVersion`, `kmsKeyArn`, `awsRequestId` and operation-specific evidence and cannot satisfy current transition checks. `CR-KMS-005` proposes keeping failure metadata worker-facing; this CR asks PostgreSQL to verify only independent success/reconciliation evidence with matching expected `requestId` and `responseStatus = 'SUCCEEDED'`, unless a different approved scope explicitly adds failure verification.
- **Static validation (historical proposal-time):** code/line inspection only; no migration or runtime test executed at proposal time (NOT RUN / PENDING approval at that time; later implemented under Stage 3 — see §6; corrective runtime verification `NOT RUN/BLOCKED`).

## 3. Alternatives Considered

1. **Option A1 (recommended) — Versioned migration binding expected `requestId` + `responseStatus` for success/reconciliation evidence:**
   - New versioned `DB-CHG-007` migration (new file + manifest entry; v1.4.8 preserved).
   - Extend `auth._verify_kms_evidence_core` with expected `responseStatus` (success/reconciliation transitions constrain to `'SUCCEEDED'`; reject missing/non-string/mismatched/contradictory) and expected `requestId` (canonical UUID string equality after validation; reject missing/malformed/mismatched).
   - Add expected `requestId`/`responseStatus` parameters to `auth.verify_kms_evidence_live` / `verify_kms_evidence_historical` and to the four `internal_maintenance.*` transition functions (or add constrained success-only wrapper while retaining historical interface); update `REVOKE`/`GRANT`, function owner, callers, assertions, and tests.
   - Trade-off: database-level binding and status verification restored, matching Doc 4.3/4.5 intent; requires carefully versioned signature change and coordinated caller/test updates. The caller supplies expected `requestId`; no durable protocol `requestId` column exists, so this does not prove the DB independently persisted the original request ID (optional Option A2 below addresses that at larger schema cost).
2. **Option A2 (stronger schema, larger scope):** In addition to A1, persist protocol `requestId` (and possibly expected status/reconciliation correlation) in a new disposition/operation correlation column or table updated when an operation request is created. Trade-off: stronger durable binding, but requires new write path/function, RLS/privilege review, and broader schema change; no such existing creation function is defined in the frozen baseline. Not recommended for the minimal P1 fix.
3. **Option B (document-only narrowing, no DB change):** Amend Doc 4.3 §5.3 line 131 and Doc 4.5 line 92 to remove PostgreSQL `requestId` matching/rejection and `responseStatus` enforcement claims; document that worker-level checks and PostgreSQL's existing six-field binding are the actual contract; require explicit residual-risk acceptance. Trade-off: avoids migration and caller changes, but weakens the approved independent-verification/database-authority defense-in-depth and changes mandatory negative-test acceptance criteria.
4. **Option C (base-binding only via document freeze):** Do nothing and treat v1.4.8 SQL as authoritative, overriding Doc 4.3/4.5 text. Trade-off: leaves an unresolved baseline conflict and unreachable mandatory tests; rejected because baseline contradiction requires explicit change-control resolution.

## 4. Impacts & Risks

- **Affected documents:** `DB-CHG-007` new versioned migration/assertions/closure matrix (never edit v1.4.8); Doc 4.3 v1.6 §5.3 (version bump under approved CR); Doc 4.5 v1.1 negative tests lines 90–94 (version bump under approved CR); proposal §§5.2/12/15/16/18.
- **Affected DB objects/functions:** `auth._verify_kms_evidence_core`, `auth.verify_kms_evidence_live`, `auth.verify_kms_evidence_historical`, `internal_maintenance.record_kms_deletion_scheduled`, `cancel_kms_deletion_for_legal_hold`, `confirm_kms_key_destroyed`, `record_kms_cancellation_failed_key_destroyed`; their owners, `REVOKE`/`GRANT` statements, and contract assertions; no table change under A1 (A2 would add schema).
- **Affected code/tests:** future `packages/kms-adapter` / worker callers and PostgreSQL integration fixtures must pass expected `requestId` and status; Stage 3/Stage 4 tests must include mismatched/missing/malformed `requestId` and non-`SUCCEEDED`/missing/contradictory `responseStatus` rejection with zero state/audit mutation. No implementation now.
- **Risks:** signature/overload migration risk for existing callers (`app_maintenance` / `sec_compliance_auditor`); strict UUID validation must avoid accepting alternate textual forms/casts; caller-supplied expected requestId is not a durable row correlation unless A2 is approved; failure metadata remains unverified by DB by design under CR-KMS-005 (worker must reject before DB call). Rollback/forward migration must preserve frozen history and audit logs.
- **Approval dependency:** F-06 separation (`CR-KMS-005`) should be approved consistently; F-01c guards (`CR-KMS-002`) are independent but touch the same transition functions and should be sequenced/combined carefully in versioned migration design.

## 5. Proposed Resolution

**Approved 2026-12-25: Option A1** (explicit user approval). Approved scope for implementation:
1. New versioned migration updating verifier and transition function contracts to bind expected UUID `requestId` and require `responseStatus = 'SUCCEEDED'` for PostgreSQL-verifiable transition/reconciliation evidence; reject missing/malformed/mismatched fields before any state mutation/event insertion. Implement via a new versioned migration; **do NOT edit frozen `DB-CHG-007 v1.4.8` in place**.
2. Preserve live-vs-historical verifier separation and role ownership/privilege least privilege; preserve `DB-CHG-007 v1.4.8` untouched with new version/manifest lineage.
3. Update Doc 4.3/4.5 tests/contract statements and closure matrix to match approved Option A1.
4. At approval time status was `APPROVED — PENDING IMPLEMENTATION`; implementation followed under separate explicit Stage 3 authorization (`PLAN-W0-KMS-S3-001`) and corrective scope (`PLAN-W0-KMS-S3-REMEDIATION-001`). See §6 and the corrective status note; runtime verification is `NOT RUN/BLOCKED` and Stage 3 remains `NOT ACCEPTED`.

## 6. Explicit Approval Record

- Approved by: Project user — explicit Stage 2 approval decision (2026-12-25, session history messages #342/#353)
- Approved scope: `CR-KMS-001` **Option A1** — new versioned migration binding expected `requestId` and `responseStatus = 'SUCCEEDED'` to PostgreSQL KMS evidence verification/transitions; never edit frozen `DB-CHG-007 v1.4.8` in place; align Doc 4.3/Doc 4.5/tests/assertions under approved change control. Documentation/plan approval scope only.
- Decision date: 2026-12-25
- Implementation status: **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED** (implemented in versioned Stage A `008` / Stage B `008` under `PLAN-W0-KMS-S3-001`; corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001` (`WP-02`/`WP-03`); static verifier/syntax checks only; runtime migrations/audits/containers/builds/tests `NOT RUN/BLOCKED` pending `APR-RUN-01`/`WP-06` and W0-D2 baseline; independent re-review required). Plan: `.agent/tasks/wave-0-kms-stage3-implementation-plan.md`; corrective plan: `.agent/tasks/wave-0-kms-stage3-corrective-engineering-plan.md`.
