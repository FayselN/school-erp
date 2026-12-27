# Change Request — Verification-Key Registration, Provisioning, Rotation, Retirement & Revocation Contract

- **CR ID:** `CR-KMS-003`
- **Date:** 2026-12-25
- **Status:** `APPROVED — IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED` (Option E1b; explicit user approval 2026-12-25; implemented under `PLAN-W0-KMS-S3-001` and corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001`; runtime re-verification `NOT RUN/BLOCKED`; independent re-review required)
- **Affected Baselines:** `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` (new versioned migration only; never edit v1.4.8 in place); `docs/05-implementation/database-bootstrap-and-migration-runbook.md` Doc 4.4 v1.8 lines 29–39, 102–112 (and Stage A/B runbook sections); `docs/05-implementation/local-and-ci-environment-blueprint.md` Doc 4.3 v1.6 §5.2 lines 110–119 / §7 line 150; `docs/06-testing/verification-and-test-harness-plan.md` Doc 4.5 v1.1 lines 88–96; `docs/05-implementation/coding-standards-and-contract-generation.md` Doc 4.6 v1.2 lines 41/43/116; `docs/05-implementation/kms-local-service-specification.proposed.md` §§1.2, 6.1, 6.3, 12, 14, 16, 18.
- **Finding:** `F-03`.

## 1. Exact Current Statement(s)

- **`DB-CHG-007 v1.4.8` lines 40–49:** `auth.kms_evidence_verification_keys` holds `kid` PK, `algorithm = 'Ed25519'`, 32-byte `public_key_bytes`, `key_state` (`ACTIVE_SIGNING` default, `RETIRED_VERIFY_ONLY`, `REVOKED_COMPROMISED`), timestamps/reason.
- **lines 121–126:** state constraints require matching `retired_at`/`revoked_at`/`revocation_reason`.
- **lines 129–169:** append-only trigger prohibits DELETE/TRUNCATE and immutable key fields, blocks reactivation from retired and any transition out of `REVOKED_COMPROMISED`; allows only limited monotonic state updates.
- **lines 171–172:** `REVOKE ALL ON TABLE auth.kms_evidence_verification_keys FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer`.
- **lines 235–242:** verifier rejects unknown `kid` (`42501`); verifier reads table as invoker? (`auth._verify_kms_evidence_core` owned by security owner and granted to app_owner/auditor, likely SECURITY DEFINER; exact mechanics preserved).
- **Doc 4.4 v1.8 lines 36, 106–110:** `svc_sec_anchor_login` → `sec_trust_anchor_owner` executes Stage A exclusively and owns `auth.kms_evidence_verification_keys` and verifier functions; Stage A creates/upgrades table, installs triggers, revokes all privileges, installs verifier functions.
- **Doc 4.3 v1.6 line 114:** local dev ephemeral Ed25519 keypairs generated inside `kms-local`; line 119 maintenance request-signing public key set provisioned via read-only deployment configuration/Vault bundle, dual-key overlap `ACTIVE_SIGNING` + `RETIRED_VERIFY_ONLY`.
- **Proposal R1 §§6.1/6.3:** acknowledges no approved registration/provisioning/rotation/retirement/revocation path exists; earlier R0 claim that `kms-local` could register keys in this table was withdrawn.

## 2. Problem & Evidence

- The frozen SQL defines the registry/schema/verifier, but there is **no** `INSERT`, seed row, provisioning function, rotation/retirement/revocation procedure, or runbook step anywhere in `DB-CHG-007 v1.4.8` or approved Docs 4.3/4.4.
- Table privileges are revoked from all runtime/worker roles and `app_owner`; only `sec_trust_anchor_owner` (via `svc_sec_anchor_login`) can access it directly. `kms-local` is intentionally DB-less (no driver/credentials/login) and cannot write the registry.
- Consequence: any locally generated ephemeral public key or production/staging provider public key is unknown to PostgreSQL; signed evidence is rejected (`Unknown Ed25519 KMS verification key`). Approved Stage 3 mandatory authenticated KMS protocol/PostgreSQL tests cannot pass; production/staging KMS evidence verification has the same missing provisioning control.
- Rotating/retiring local ephemeral keys on restart is also undefined; append-only registry grows across restarts while old keys remain valid unless retired, and there is no approved local DB reset or retirement path.
- **Static validation only (historical proposal-time):** no migration/runtime provisioning executed at proposal time (NOT RUN / PENDING approval at that time; later implemented under Stage 3 — see §6; corrective runtime verification `NOT RUN/BLOCKED`).

## 3. Alternatives Considered

1. **Option E1 (recommended) — Approved security-owner provisioning contract via new versioned migration + runbook:**
   - Add narrowly scoped `SECURITY DEFINER` functions owned by `sec_trust_anchor_owner` with fixed `search_path = pg_catalog, pg_temp`, `PUBLIC` revoked, `EXECUTE` restricted to an approved provisioning principal only:
     1. `auth.register_kms_evidence_verification_key(p_kid text, p_public_key_bytes bytea)` — strict non-empty bounded `kid`, `octet_length = 32`, insert only `ACTIVE_SIGNING` with `created_at = NOW()`; reject duplicate `kid` (append-only, no overwrite).
     2. `auth.retire_kms_evidence_verification_key(p_kid text)` — only `ACTIVE_SIGNING → RETIRED_VERIFY_ONLY` with `retired_at = NOW()`; reject missing/already-retired/revoked/invalid transitions.
     3. `auth.revoke_kms_evidence_verification_key(p_kid text, p_reason text)` — any non-revoked state → `REVOKED_COMPROMISED` with `revoked_at = NOW()` and non-empty bounded reason; terminal; idempotency/duplicate handling explicit (e.g., reject already revoked or return existing with no change — must be fixed in approved migration spec).
   - Keep table ownership, append-only/immutability/TRUNCATE triggers, revocation terminality, and zero runtime/worker role table or function EXECUTE privileges. Never grant table INSERT/UPDATE/DELETE/TRUNCATE to runtime/worker roles.
   - **Sub-option E1a (minimal principal count):** grant provisioning function `EXECUTE` to `svc_sec_anchor_login` and document a controlled operational provisioning runbook step separate from Stage A migration execution. Trade-off: no new role, but expands `svc_sec_anchor_login` beyond "Stage A migrations exclusively" and mixes migration/operations privilege.
   - **Sub-option E1b (recommended for least privilege):** add a dedicated provisioning principal (e.g., `svc_kms_registry_login` → non-login `kms_registry_provisioner` or direct narrowly scoped login) with `EXECUTE` only on these provisioning functions, direct `5432` (bypass PgBouncer), no table ownership, no runtime privileges; update Doc 4.4 role table/hierarchy and bootstrap/runbook/assertions. Trade-off: expands the approved 9-login hierarchy and requires Doc 4.4 updates/tests, but preserves strict separation between schema migration and runtime key operations.
   - **Local/staging procedure:** local init after `kms-local` starts obtains public keys via approved F-04 mechanism and invokes provisioning through the approved principal against the disposable local DB before workers process evidence; restart registers fresh `kid`s, retiring old ones (or resets only the disposable local DB through an approved test harness procedure). Staging/production public keys from provider/Vault are provisioned via the same approved operational procedure. Private keys never enter DB, SQL, logs, env, or secrets files.
2. **Option E2 — Persist local keypairs in `.secrets/`/volume and seed at bootstrap:** Conflicts with ephemeral/in-memory local design and "no private key material on disk"; still needs rotation/retirement/revocation procedure; rejected.
3. **Option E3 — Grant runtime roles INSERT/UPDATE on registry:** Violates least privilege, security ownership, and append-only/immutability invariants; rejected.
4. **Option E4 — Mock verification/skip DB registry tests:** Fails approved Stage 3 mandatory tests and leaves production gap; rejected.

## 4. Impacts & Risks

- **Affected documents:** new versioned `DB-CHG-007` migration + manifest + assertions/closure matrix (v1.4.8 preserved); Doc 4.4 v1.8 execution principals/Stage A/key-provisioning runbook (version bump); Doc 4.3 v1.6 §5.2 local/staging key lifecycle and §7 tests; Doc 4.5 v1.1 KMS/PostgreSQL tests; Doc 4.6 v1.2 review/security gates remain in force; proposal §§6/12/14/16/18.
- **Affected DB objects/functions:** `auth.kms_evidence_verification_keys` (unchanged schema/ownership/triggers), new `auth.register_kms_evidence_verification_key`, `auth.retire_kms_evidence_verification_key`, `auth.revoke_kms_evidence_verification_key`; function owners/grants/assertions; possible new role/login under E1b.
- **Affected tests:** registration succeeds only for authorized provisioning principal; unauthorized/runtime calls denied; duplicate/wrong-length/empty/invalid input rejected; rotation dual-key overlap (two valid kids, old retired with `retired_at` and rejected for `issuedAt > retired_at`); revocation terminal; delete/truncate/update attempts rejected; private-key absence scan; local restart lifecycle; pgaudit/audit assertions; CI privilege assertions. Runtime/DB execution only after separate authorization.
- **Risks:** adding privileged provisioning functions requires careful `SECURITY DEFINER` hardening/search_path/EXECUTE grants and ownership assertions; E1b expands role hierarchy and bootstrap/runbook; provisioning race/retry duplicates; local registry growth across restarts; cross-CR dependency with `CR-KMS-001`/`CR-KMS-004`/`CR-KMS-005`/`CR-KMS-006`; any approved function contract must be tested for function-hijack/privilege escalation; no existing production provisioning contract means staging/production operations depend on this approval.

## 5. Proposed Resolution

**Approved 2026-12-25: Option E1b** (explicit user approval). Approved scope for implementation:
1. New versioned migration defining `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions for register/retire/revoke, with a dedicated provisioning principal; preserve table ownership/append-only/immutability/TRUNCATE/terminal-revocation guards and **zero runtime/worker table or provisioning-function privileges**.
2. New/updated Doc 4.4 runbook/procedure and role matrix (including the dedicated E1b provisioning principal), Stage A/B boundary clarification (key provisioning is an operational security-owner step, not migration DDL), and audit/assertion coverage.
3. Update Doc 4.4, Doc 4.3, and Doc 4.5 (and coordinated Doc 4.6 wording where applicable) for local/staging key lifecycle/provisioning/rotation/retirement/revocation tests; local/CI disposable DB behavior documented; no private key persistence.
4. At approval time status was `APPROVED — PENDING IMPLEMENTATION`; implementation followed under separate explicit Stage 3 authorization (`PLAN-W0-KMS-S3-001`) and corrective scope (`PLAN-W0-KMS-S3-REMEDIATION-001`). See §6 and the corrective status note; runtime verification is `NOT RUN/BLOCKED` and Stage 3 remains `NOT ACCEPTED`. Never edit frozen `DB-CHG-007 v1.4.8` in place.

## 6. Explicit Approval Record

- Approved by: Project user — explicit Stage 2 approval decision (2026-12-25, session history messages #342/#353)
- Approved scope: `CR-KMS-003` **Option E1b** — `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions (register/retire/revoke) with a dedicated provisioning principal; preserve zero runtime/worker table privileges; update Doc 4.4/Doc 4.3/Doc 4.5 (and associated tests/assertions/runbook) accordingly. Never edit frozen `DB-CHG-007 v1.4.8` in place. Documentation/plan approval scope only.
- Decision date: 2026-12-25
- Implementation status: **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED** (implemented in versioned Stage A `008` + bootstrap `003`/`004` + provisioning script under `PLAN-W0-KMS-S3-001`; corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001` (`WP-02`/`WP-05`); static verifier/syntax checks only; runtime migrations/audits/containers/builds/tests `NOT RUN/BLOCKED` pending `APR-RUN-01`/`WP-06` and W0-D2 baseline; independent re-review required). Plan: `.agent/tasks/wave-0-kms-stage3-implementation-plan.md`; corrective plan: `.agent/tasks/wave-0-kms-stage3-corrective-engineering-plan.md`.
