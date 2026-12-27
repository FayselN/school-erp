# Change Request — Local `kms-local` Trust-Boundary Co-Location Risk Decision / Isolation

- **CR ID:** `CR-KMS-006`
- **Date:** 2026-12-25
- **Status:** `APPROVED — IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED` (Option D1; explicit user approval 2026-12-25; implemented under `PLAN-W0-KMS-S3-001` and corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001`; runtime re-verification `NOT RUN/BLOCKED`; independent re-review required)
- **Affected Baselines:** `docs/05-implementation/local-and-ci-environment-blueprint.md` Doc 4.3 v1.6 §5.1 lines 102–108, §5.2 lines 110–119, §7 line 150, §9 risk line 184; `docs/05-implementation/repository-and-service-architecture.md` Doc 4.2 v1.1 §3.2 lines 74–93; `docs/05-implementation/coding-standards-and-contract-generation.md` Doc 4.6 v1.2 lines 41–43, 116; `docs/06-testing/verification-and-test-harness-plan.md` Doc 4.5 v1.1 lines 86–96; `docs/05-implementation/kms-local-service-specification.proposed.md` §§1.2, 4, 13, 15, 16, 18.
- **Finding:** `F-02` (related open risk `P4-C06`).

## 1. Exact Current Statement(s)

- **Doc 4.3 §5.2 line 117:** "(1) `apps/api` JWT signing keys, (2) `apps/maintenance-worker` KMS request-signing identity, and (3) `apps/kms-worker` Ed25519 KMS disposition/response-signing keys are three completely separate keys, purposes, and trust boundaries."
- **Doc 4.3 §5.1 line 106:** maintenance request-signing identity's private signing capability is unavailable to `apps/kms-worker`; no KMS disposition-signing private key access.
- **Doc 4.3 §5.1 line 108:** `apps/kms-worker` has exclusive authorization to invoke KMS disposition/response-signing operations; no maintenance request-signing private key and no API JWT keys.
- **Doc 4.3 §5.2 line 114:** local dev ephemeral development Ed25519 keypairs generated inside `kms-local` (and an ephemeral maintenance request-signing keypair for local dev).
- **Doc 4.2 line 91:** `apps/kms-worker` isolated with only `packages/kms-adapter`/`packages/jcs-vectors`, exclusive runtime access to external KMS/Vault Ed25519 signing key.
- **Doc 4.6 line 116:** `apps/kms-worker` must never export private key material.
- **Doc 4.3 §9 risk line 184:** local `kms-local` divergence from staging KMS provider risk; Stage 4 tests same contract against real provider (`P4-C06` open).
- **Proposal R1 §§4/13:** one `kms-local` process generates/holds maintenance request-signing, KMS evidence-signing, and simulated target keys in memory; distinct workload tokens enforce API-level purpose authorization only. Explicitly marked local-only risk pending this CR; not equivalent to production trust boundaries.

## 2. Problem & Evidence

- A single `kms-local` process holding both `maintenance-request-signing` and `kms-evidence-signing` private keys means compromise/memory disclosure of that process exposes both signing capabilities plus target simulated keys. Tokens, ACLs, and purpose allowlists enforce per-call authorization but do not isolate memory or key material. This does not satisfy Doc 4.3 line 117's "completely separate keys, purposes, and trust boundaries" at the process/key-material level.
- Local dev is explicitly disposable/synthetic and `KMS_ENV=local-dev-only`, but the baseline does not record whether co-location is accepted local-only risk or requires split isolation. Without explicit decision, local stub results could be misrepresented as proving production trust-boundary separation; `P4-C06` remains open and Stage 4 real-provider tests are still mandatory.
- **Static validation only (historical proposal-time):** no code/process/container/runtime test executed at proposal time (NOT RUN / PENDING approval at that time; later implemented under Stage 3 — see §6; corrective runtime verification `NOT RUN/BLOCKED`).

## 3. Alternatives Considered

1. **Option D1 (recommended) — Explicit local-only co-location risk acceptance:**
   - Record in Doc 4.3/decision record that local dev `kms-local` is a single process co-locating maintenance request-signing and KMS evidence-signing keys; distinct workload tokens provide API-level purpose separation only, not process/memory isolation.
   - Restrict strictly to local dev (`KMS_ENV=local-dev-only`, loopback/Compose local network, synthetic data, fail-closed against non-local config/staging/production use). Require Stage 4 real-provider contract and trust-boundary verification (`OPS-ST*`, `4.1-02`, `P4-C06` remains open) before any parity claim.
   - Trade-off: minimal complexity/consistent with existing Compose `kms-local` service; explicitly accepts dev-only process co-location residual risk; cannot claim full three-boundary parity locally.
2. **Option D2 — Split local stub into isolated processes/containers for key purposes:**
   - Split local signing into at least two isolated services/processes: maintenance request-signing service (holds maintenance request-signing key only) and KMS evidence-signing/simulated-target service (holds KMS evidence-signing key and target lifecycle state only), with separate tokens/config/health/memory/key stores. Possibly separate containers on `sp-net` with defined ports/Compose service definitions and startup wiring; update Doc 4.3 service/port/config table and tests to verify compromise isolation (no shared private key env/files/mounts, separate memory spaces).
   - Trade-off: stronger local fidelity to the three-boundary model and better negative tests; more complexity (two services/ports/health/configs, update approved Doc 4.3 deployment contract, scripts/tests) and still cannot prove real production provider parity. Requires explicit approval to change local service architecture/Compose proposal scope.
3. **Option D3 — Use local Vault/KMS or OS-level process/secret isolation:** higher operational complexity/out of W0-D1 scope; still not real production provider parity; not recommended now.
4. **Option D4 — Ignore risk and claim trust-boundary parity:** rejected; factually incorrect and would misrepresent `P4-C06`.

## 4. Impacts & Risks

- **Affected documents:** Doc 4.3 v1.6 §5.2/§9 (and §5.1 if split) version bump; decision/risk record in governance docs (`docs/09-project-management/decision-log.md`/open-questions via approved change control); Doc 4.2 v1.1 §3.2 clarification for local-dev exception if D1/D2 approved; Doc 4.6 v1.2 Rec. A wording if needed; Doc 4.5 v1.1 tests; proposal §§1.2/4/13/15/16/18; `P4-C06` remains open regardless.
- **Affected infrastructure/code (future only):** under D1 no Compose/service change beyond existing `kms-local` definition (Dockerfile still absent); under D2 new proposal-level split local services/ports/configs/Compose changes and separate key stores/startup wiring (not executed now).
- **Affected tests:** D1 — verify `KMS_ENV` local-only fail-closed, tokens cannot cross-sign purposes, no private key exported, risk acceptance recorded, stamp "not production parity"; D2 — verify separate processes/containers/key stores/memory (compromise simulation/secret boundary tests), each service only holds its purpose key, health/startup failure behavior; Stage 4 real-provider tests still required.
- **Risks:** D1 residual risk that local co-location hides bugs relying on memory/process isolation; must never use real/sensitive data or connect to production; D2 increases local operational/test complexity and requires approved infrastructure/document changes; either option must avoid weakening JWT-key separation (`ADR-008`) and worker isolation (`4.1-02`). At proposal time no runtime assets were modified pending approval; implementation later followed under Stage 3 and corrective scope (see §6), with corrective runtime verification `NOT RUN/BLOCKED`.

## 5. Proposed Resolution

**Approved 2026-12-25: Option D1** (explicit user approval) — local-dev-only single-process co-location risk acceptance:
1. Record explicit local-dev-only co-location risk acceptance and non-parity limitation in the approved change/decision record and Doc 4.3/Doc 4.2 clarifications; enforce `KMS_ENV=local-dev-only` fail-closed configuration, ban staging/production use, and keep `P4-C06` open for Stage 4 real-provider proof. No architectural split or Compose service-topology change.
2. Update proposal acceptance criteria and Doc 4.3/4.2/4.5/4.6 wording to match the approved D1 choice.
3. At approval time status was `APPROVED — PENDING IMPLEMENTATION`; implementation followed under separate explicit Stage 3 authorization (`PLAN-W0-KMS-S3-001`) and corrective scope (`PLAN-W0-KMS-S3-REMEDIATION-001`). See §6 and the corrective status note; runtime verification is `NOT RUN/BLOCKED` and Stage 3 remains `NOT ACCEPTED`.

## 6. Explicit Approval Record

- Approved by: Project user — explicit Stage 2 approval decision (2026-12-25, session history messages #342/#353)
- Approved scope: `CR-KMS-006` **Option D1** — accept local-dev-only single-process co-location risk; enforce `KMS_ENV=local-dev-only` fail-closed; ban staging/production use; keep `P4-C06` open for Stage 4 real-provider proof; Doc 4.3/4.2/4.5/4.6/proposal/tests alignment. Documentation/plan approval scope only.
- Decision date: 2026-12-25
- Implementation status: **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED** (implemented in `infra/kms-local` `KMS_ENV=local-dev-only` fail-closed guard/config under `PLAN-W0-KMS-S3-001`; corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001` (`WP-04`/`WP-05`); static verifier/syntax checks only; runtime migrations/audits/containers/builds/tests `NOT RUN/BLOCKED` pending `APR-RUN-01`/`WP-06` and W0-D2 baseline; independent re-review required). Plan: `.agent/tasks/wave-0-kms-stage3-implementation-plan.md`; corrective plan: `.agent/tasks/wave-0-kms-stage3-corrective-engineering-plan.md`.
