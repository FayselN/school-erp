# Change Request — Effective-Time Guards for Cancellation & Cancellation-Failed Transitions

- **CR ID:** `CR-KMS-002`
- **Date:** 2026-12-25
- **Status:** `APPROVED — IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED` (Option A; explicit user approval 2026-12-25; implemented under `PLAN-W0-KMS-S3-001` and corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001`; runtime re-verification `NOT RUN/BLOCKED`; independent re-review required)
- **Affected Baselines:** `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` (new versioned migration only; never edit v1.4.8 in place); `docs/05-implementation/local-and-ci-environment-blueprint.md` Doc 4.3 v1.6 §5.3; `docs/06-testing/verification-and-test-harness-plan.md` Doc 4.5 v1.1 lines 90–96; `docs/05-implementation/kms-local-service-specification.proposed.md` §§6.2, 7, 8, 12, 15, 16, 18.
- **Finding:** `F-01c`.

## 1. Exact Current Statement(s)

- **`DB-CHG-007 v1.4.8` `internal_maintenance.record_kms_deletion_scheduled` lines 1127–1130:** requires `effectiveAt` non-null and future (`v_effective_at <= NOW()` raises `23514`).
- **`DB-CHG-007 v1.4.8` `internal_maintenance.confirm_kms_key_destroyed` lines 1269–1271:** rejects destruction confirmation while `NOW() < v_row.kms_deletion_effective_at`.
- **`DB-CHG-007 v1.4.8` `internal_maintenance.cancel_kms_deletion_for_legal_hold` lines 1164–1222:** locks row and checks state/ARN/operation/legal-hold flag, but contains **no** comparison of `NOW()` to `kms_deletion_effective_at` before clearing schedule fields and setting `disposition_state = 'ACTIVE'` (lines 1206–1213).
- **`DB-CHG-007 v1.4.8` `internal_maintenance.record_kms_cancellation_failed_key_destroyed` lines 1291–1345:** validates `observedKeyState` and state, then records `disposition_state = 'KMS_DESTROYED_UNDER_LEGAL_HOLD'`, `kms_destruction_confirmed_at = NOW()`, evidence, event `KMS_CANCELLATION_FAILED_KEY_ALREADY_DESTROYED`, and outbox event, but contains **no** check that `NOW() >= kms_deletion_effective_at`.
- **Doc 4.3 §5.3 line 128–132:** protocol/authority expects PostgreSQL to enforce one-time/idempotent state transitions and reconciliation; does not explicitly state these two guards.
- **Proposal §6.2/§12:** identifies missing guards; correction pending this CR.

## 2. Problem & Evidence

- **Late cancellation accepted:** after the scheduled effective deletion time, `cancel_kms_deletion_for_legal_hold` can still accept signed evidence (if state/flag match), move the row back to `ACTIVE`, clear `kms_deletion_scheduled_at`/`kms_deletion_effective_at`, and record `KMS_DELETION_CANCELLED`—even though provider-side key destruction may already have occurred and is irreversible. This can create a row claiming an active usable key that no longer exists.
- **Premature destruction reconciliation accepted:** before the scheduled effective time, `record_kms_cancellation_failed_key_destroyed` can record `KMS_DESTROYED_UNDER_LEGAL_HOLD` and `kms_destruction_confirmed_at = NOW()` even though destruction was not yet effective, breaking timing/audit semantics.
- `app_maintenance` executes these `SECURITY DEFINER` functions; worker-only pre-checks cannot enforce invariants against direct/database callers. Database is the authority.
- Contrast: schedule and destroy-confirm transitions already enforce equivalent timing checks, demonstrating an inconsistency/omission in the frozen baseline.
- **Static validation only (historical proposal-time):** no migration/runtime boundary test executed at proposal time (NOT RUN / PENDING approval at that time; later implemented under Stage 3 — see §6; corrective runtime verification `NOT RUN/BLOCKED`).

## 3. Alternatives Considered

1. **Option A (recommended) — New versioned migration with DB-enforced effective-time guards:**
   - `cancel_kms_deletion_for_legal_hold`: retain `ALREADY_CANCELLED` idempotency result for already-cancelled terminal rows first; for cancellable `KMS_DELETION_SCHEDULED` state, after row lock and state validation (or before UPDATE), require `kms_deletion_effective_at IS NOT NULL` and `NOW() < kms_deletion_effective_at`; otherwise raise domain validation error (`23514` consistent with existing guards) with no UPDATE/event insert. Equality (`NOW() = effective_at`) rejects cancellation.
   - `record_kms_cancellation_failed_key_destroyed`: after row lock/state checks and before any UPDATE/event/outbox insert, require `kms_deletion_effective_at IS NOT NULL` and `NOW() >= kms_deletion_effective_at`; otherwise raise `23514` with no mutation. Equality accepts reconciliation.
   - Update `CREATE OR REPLACE FUNCTION` body only (signatures unchanged) in new versioned migration; add contract assertions/closure matrix entries; update Doc 4.3/4.5 wording and boundary tests.
   - Preserves DB state-machine authority and existing function signatures/grants; low migration risk.
2. **Option B (worker-only checks):** maintenance-worker refuses late cancellation/premature reconciliation before calling DB. Rejected as sole fix: `app_maintenance` can call DB functions directly, leaving invariants unenforced; still requires tests to prove DB authority.
3. **Option C (allow late cancellation via provider key retention/re-creation):** would require key-retention/re-provisioning architecture and conflict with irreversible destruction/legal-hold guarantees; rejected.
4. **Option D (document-only note accepting current behavior):** leaves state-machine corruption/audit timing risk; rejected unless user explicitly accepts risk (not recommended).

## 4. Impacts & Risks

- **Affected documents:** `DB-CHG-007` new versioned migration/assertions/closure matrix (do not edit v1.4.8 in place); Doc 4.3 v1.6 §5.3 timing clarifications; Doc 4.5 v1.1 negative/boundary tests lines 90–96; proposal §§6.2/7/8/12/15/16/18.
- **Affected DB functions:** `internal_maintenance.cancel_kms_deletion_for_legal_hold`, `internal_maintenance.record_kms_cancellation_failed_key_destroyed` (no signature/grants/table changes under Option A); assertions/closure matrix entries.
- **Affected tests:** deterministic boundary tests `<`, `=` (same-transaction `NOW()` value), `>` effective time for both functions; rejection asserts zero row/event/outbox mutation; ensure `ALREADY_CANCELLED` replay path is not broken; Stage 3/Stage 4 integration where relevant (without executing migrations in Stage 1/2 without approval).
- **Risks:** clock semantics (use consistent `NOW()`/transaction timestamp like existing functions); ordering of guard relative to `ALREADY_CANCELLED` branch must preserve idempotent duplicate cancellation for already-cancelled rows; client/worker error handling must map new rejection consistently (Doc 4.3 stable error code policy); interaction with `CR-KMS-001` verifier changes when touching same functions; existing tests/data with past effective times must be evaluated.
- **No schema/table/column change** and no new roles under Option A.

## 5. Proposed Resolution

**Approved 2026-12-25: Option A** (explicit user approval). Approved scope for implementation: new versioned `DB-CHG-007` migration adding effective-time guards to both functions (never edit frozen `DB-CHG-007 v1.4.8` in place):
1. `cancel_kms_deletion_for_legal_hold`: reject cancellation at/after `kms_deletion_effective_at` (require strictly `NOW() < kms_deletion_effective_at`), preserving `ALREADY_CANCELLED` semantics for already-cancelled rows.
2. `record_kms_cancellation_failed_key_destroyed`: reject reconciliation/failed-destruction recording before effective time (require `NOW() >= kms_deletion_effective_at`).
3. Update Doc 4.3/4.5 tests/contract statements, assertions/closure matrix, and proposal references consistently; preserve frozen v1.4.8 lineage/manifest history.
4. At approval time status was `APPROVED — PENDING IMPLEMENTATION`; implementation followed under separate explicit Stage 3 authorization (`PLAN-W0-KMS-S3-001`) and corrective scope (`PLAN-W0-KMS-S3-REMEDIATION-001`). See §6 and the corrective status note; runtime verification is `NOT RUN/BLOCKED` and Stage 3 remains `NOT ACCEPTED`.

## 6. Explicit Approval Record

- Approved by: Project user — explicit Stage 2 approval decision (2026-12-25, session history messages #342/#353)
- Approved scope: `CR-KMS-002` **Option A** — new versioned migration adding strict `kms_deletion_effective_at` guards to `cancel_kms_deletion_for_legal_hold` (`NOW() < effectiveAt`) and `record_kms_cancellation_failed_key_destroyed` (`NOW() >= effectiveAt`), preserving `ALREADY_CANCELLED` idempotency; boundary tests, assertions/closure matrix, and Doc 4.3/4.5 alignment. Never edit frozen `DB-CHG-007 v1.4.8` in place. Documentation/plan approval scope only.
- Decision date: 2026-12-25
- Implementation status: **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED** (implemented in versioned Stage B `008` under `PLAN-W0-KMS-S3-001`; corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001` (`WP-02`/`WP-03`); static verifier/syntax checks only; runtime migrations/audits/containers/builds/tests `NOT RUN/BLOCKED` pending `APR-RUN-01`/`WP-06` and W0-D2 baseline; independent re-review required). Plan: `.agent/tasks/wave-0-kms-stage3-implementation-plan.md`; corrective plan: `.agent/tasks/wave-0-kms-stage3-corrective-engineering-plan.md`.
