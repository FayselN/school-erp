# Change Request — Public-Key Distribution Matrix & Local Mechanism Definition

- **CR ID:** `CR-KMS-004`
- **Date:** 2026-12-25
- **Status:** `APPROVED — IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED` (Option F1; explicit user approval 2026-12-25; implemented under `PLAN-W0-KMS-S3-001` and corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001`; runtime re-verification `NOT RUN/BLOCKED`; independent re-review required)
- **Affected Baselines:** `docs/05-implementation/local-and-ci-environment-blueprint.md` Doc 4.3 v1.6 §5.1 lines 102–108, §5.2 lines 114–119, §7 line 150; `docs/05-implementation/repository-and-service-architecture.md` Doc 4.2 v1.1 lines 89–93; `docs/05-implementation/coding-standards-and-contract-generation.md` Doc 4.6 v1.2 lines 41–43, 116; `docs/06-testing/verification-and-test-harness-plan.md` Doc 4.5 v1.1 lines 86–96; `docs/05-implementation/kms-local-service-specification.proposed.md` §§3.3, 4, 5.3, 14, 16, 18.
- **Finding:** `F-04`.

## 1. Exact Current Statement(s)

- **Doc 4.3 §5.1 line 106:** `maintenance-worker` startup asserts `KMS response-verification public key loaded`; its secret/key isolation holds maintenance request-signing identity with no KMS disposition-signing private key access.
- **Doc 4.3 §5.1 line 108:** `kms-worker` startup asserts `maintenance request-verification public key loaded`; holds `redis_kms` ACL and exclusive KMS disposition/response-signing authorization; no maintenance request-signing private key.
- **Doc 4.3 §5.2 line 114:** local dev ephemeral development Ed25519 keypairs generated inside `kms-local` (including ephemeral maintenance request-signing keypair).
- **Doc 4.3 §5.2 line 119:** maintenance request-signing public key set (`kid`-indexed) is provisioned to `apps/kms-worker` via read-only deployment configuration/Vault bundle (never fetched over Redis); rotation uses dual-key overlap (`ACTIVE_SIGNING` + `RETIRED_VERIFY_ONLY`).
- **Doc 4.2 line 91:** `apps/kms-worker` imports only `packages/kms-adapter` and `packages/jcs-vectors` and holds exclusive runtime access to external KMS/Vault Ed25519 signing key.
- **Doc 4.6 line 116:** `apps/kms-worker` must never export private key material and has no PostgreSQL drivers/credentials.
- **Proposal R0 §4 (corrected in R1):** earlier matrix denied `maintenance-worker` public-key read of `kms-evidence-signing` and denied `kms-worker` public-key read of `maintenance-request-signing`, even though each must verify the other's envelopes; "read-only local bundle" was referenced without mechanism/format/location.

## 2. Problem & Evidence

- Verification requires cross-party public keys: `kms-worker` must verify signed maintenance requests using the maintenance request-signing public key; `maintenance-worker` must verify signed KMS success/failure/reconciliation evidence using the KMS evidence/response-signing public key. Denying those reads makes the protocol unimplementable.
- Denying private-key/signing capability is correct and must remain, but public verification keys are non-secret yet still require least-privilege distribution, integrity/authenticity of provisioning, freshness/`kid` rotation, and never via untrusted/Redis transport.
- Local ephemeral keys change every `kms-local` start, so a static deployment bundle alone does not define how restart/rotation updates public keys; no local distribution mechanism/file path/format/auth policy was defined.
- PostgreSQL resolves evidence verification keys independently from `auth.kms_evidence_verification_keys` (provisioning gap F-03/CR-KMS-003), not from worker bundles.
- **Static validation only (historical proposal-time):** no implementation/tests run at proposal time (NOT RUN / PENDING approval at that time; later implemented under Stage 3 — see §6; corrective runtime verification `NOT RUN/BLOCKED`).

## 3. Alternatives Considered

1. **Option F1 (recommended) — Authenticated local-only `GetPublicKey` helper (local dev only):**
   - `kms-local` exposes read-only `GET /v1/keys/{keyId}/public-key` (or equivalent proposal operation) returning `kid`, `algorithm = 'Ed25519'`, raw 32-byte public key (base64) and optional SPKI PEM plus key state/purpose metadata; never private key or seed.
   - Per-workload bearer tokens + allowlist: `maintenance-worker` may fetch only KMS evidence/response-verification public keys; `kms-worker` may fetch only maintenance request-verification public keys (and its own evidence-signing public key if needed for bootstrap); wrong purpose/key denied fail-closed without existence disclosure; all requests validated/rate-limited/audited carefully without secrets.
   - Workers cache keys in memory indexed by `kid`; refresh on unknown `kid`/restart or periodic short refresh; fail closed on missing/wrong key. Public keys never fetched from Redis; private keys never returned.
   - Doc 4.3 requires clarification that local dev uses this approved local-only helper, while staging/production continue to use read-only deployment config/Vault bundle; helper is not a production provider operation.
   - Trade-off: consistent with ephemeral local key regeneration/restart, no file/volume orchestration; adds an authenticated HTTP endpoint surface and tests, and must be clearly scoped local-only.
2. **Option F2 — Approved read-only local public-key bundle:**
   - Approved local init/orchestration writes a `0400`/read-only `kid`-indexed public-key manifest (JSON/PEM, algorithm/state metadata) from `kms-local`-provided public material and mounts it to the specific worker container; no public-key endpoint needed.
   - Trade-off: closer to Doc 4.3 "read-only deployment configuration/Vault bundle" wording and no KMS HTTP key endpoint; but requires defining safe local generation/handoff for ephemeral keys (kms-local must still output public keys via some controlled mechanism), container reload/restart coordination on key rotation, file permissions/path contracts, and tests; Compose/services changes may be needed. Must never contain private keys and never be written to Redis.
3. **Option F3 — Hybrid (helper plus bundle):** more complexity/overlap; not recommended.
4. **Option F4 — Workers skip verification or mock keys:** violates approved authenticated protocol and mandatory negative tests; rejected.

## 4. Impacts & Risks

- **Affected documents:** Doc 4.3 v1.6 §5.1–5.2/§7 tests (version bump via approved CR); Doc 4.2 v1.1 boundary clarification if needed; Doc 4.6 v1.2 strict validation/startup checks; Doc 4.5 v1.1 cross-verification negative tests; proposal §§3.2/3.3/4/5.3/14/16/18.
- **Affected code/contracts (future only):** local `kms-local` public-key exposure (if F1), worker startup/config loading and `kid`-indexed verification key cache; no worker private-key exposure, no DB credentials added, no change to `packages/kms-adapter` provider contract in staging/production, no Redis key/ACL changes.
- **Affected tests:** authorized worker retrieves only its required verification public keys; wrong token/purpose/key denied (401/403) without revealing existence; public keys work for Ed25519 verification of peer envelopes; private keys never returned/logged/stored; rotation/new `kid` handled; unknown/retired/revoked key handling; public keys never fetched from Redis; fail-closed on missing/invalid config; parity test with fixed/public vectors where applicable.
- **Risks:** if F1, endpoint/token authz bugs could expose metadata or key material (public keys are non-secret but still integrity-critical; private keys must never be reachable); if F2, stale bundle after rotation/restart causes verification failures or stale trust; setting `0400` files and mounting to workers must preserve container secret patterns; cross-CR coordination with CR-KMS-003 (registry provisioning from same public keys) and CR-KMS-006 (trust boundaries/local process co-location).
- No schema/migration change is required under F1/F2; CR-KMS-003 handles DB registry provisioning.

## 5. Proposed Resolution

**Approved 2026-12-25: Option F1** (explicit user approval): corrected Stage 1 public-key authorization matrix (proposal §4 R1) with local distribution mechanism **F1** (authenticated local-only `GetPublicKey`):
1. Each worker gets read-only access only to the peer verification public keys it needs: `kms-worker` → maintenance request-signing verification public keys; `maintenance-worker` → KMS evidence/response-verification public keys; strict per-workload allowlists; no private keys/signing rights; public keys never from Redis.
2. Staging/production retain read-only deployment configuration/Vault bundle; the local-only helper remains local-dev-only and cannot be used for production.
3. Update Doc 4.3 §5.1–5.2/§7, Doc 4.5 tests, Doc 4.2/4.6 wording, and proposal; add cross-verification/negative/rotation tests.
4. At approval time status was `APPROVED — PENDING IMPLEMENTATION`; implementation followed under separate explicit Stage 3 authorization (`PLAN-W0-KMS-S3-001`) and corrective scope (`PLAN-W0-KMS-S3-REMEDIATION-001`). See §6 and the corrective status note; runtime verification is `NOT RUN/BLOCKED` and Stage 3 remains `NOT ACCEPTED`.

## 6. Explicit Approval Record

- Approved by: Project user — explicit Stage 2 approval decision (2026-12-25, session history messages #342/#353)
- Approved scope: `CR-KMS-004` **Option F1** — authenticated local-only `GetPublicKey` helper with strict per-workload allowlists; never Redis, never private keys; Doc 4.3/4.5/4.2/4.6 alignment and cross-verification/negative/rotation tests. Documentation/plan approval scope only.
- Decision date: 2026-12-25
- Implementation status: **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED** (implemented in `infra/kms-local`, worker public-key caches, and adapter under `PLAN-W0-KMS-S3-001`; corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001` (`WP-04`); static verifier/syntax checks only; runtime migrations/audits/containers/builds/tests `NOT RUN/BLOCKED` pending `APR-RUN-01`/`WP-06` and W0-D2 baseline; independent re-review required). Plan: `.agent/tasks/wave-0-kms-stage3-implementation-plan.md`; corrective plan: `.agent/tasks/wave-0-kms-stage3-corrective-engineering-plan.md`.
