# Stage 1 KMS Findings Investigation & Stage 2 Approval Package

**Status:** **STAGE 1 COMPLETE (HISTORICAL) — STAGE 2 APPROVED BY USER 2026-12-25 (DOCUMENTATION ONLY; CR-KMS-001–006 APPROVED — PENDING IMPLEMENTATION); STAGE 3 IMPLEMENTATION NOT AUTHORIZED**
**Date:** 2026-12-25 · **Stage 2 Approval Recorded:** 2026-12-26 (explicit user decision 2026-12-25; session messages #342/#353)
**Task:** Independent validation of findings `F-01a`, `F-01b`, `F-01c`, `F-02`, `F-03`, `F-04`, `F-05`, `F-06`; proposed-spec revision; proposed change-request drafting.
**Authorized scope:** Investigate/validate findings; revise only `docs/05-implementation/kms-local-service-specification.proposed.md`; prepare proposed change requests for affected Phase 3/4 baselines; identify affected documents/SQL/functions/objects/security boundaries/tests/dependencies; provide alternatives, trade-offs, and architectural-impact assessment; stop at Stage 2.
**Explicitly NOT authorized/done:** Editing approved/frozen `docs/` baselines (other than the proposed spec), migrations, SQL/DDL execution, `infra/` or code changes, tokens/credentials creation, Compose/Redis/DB changes, commits, pushes.

---

## 1. Authority & Sources Consulted

1. `AGENTS.md`, `.agent/README.md`, `.agent/instructions/change-control.md`, `.agent/instructions/security-rules.md`, `.agent/templates/change-request-template.md`.
2. `.agent/decisions/proposed-changes.md`, `active-constraints.md`, `deferred-decisions.md`.
3. `docs/05-implementation/kms-local-service-specification.proposed.md` (Revision R0 reviewed; revised to R1).
4. `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` v1.4.8: registry/triggers/revokes (lines 39–172), `auth._verify_kms_evidence_core` and live/historical verifiers (178–319), `auth.tenant_closure_peppers` schema/constraints (1003–1103), all four `internal_maintenance.*` KMS transition functions (1106–1345), contract assertions/closure matrix (1352–1435).
5. `docs/05-implementation/local-and-ci-environment-blueprint.md` Doc 4.3 v1.6: §3 service table (lines 50–56), §4.2 Redis ACLs/trust boundary (76–94), §5.1 identity matrix (102–108), §5.2 local/staging key handling and public-key provisioning (110–119), §5.3 authenticated request/success/failure protocol (121–132), §6 validation (134–140), §7 Stage 3 tests (142–151), §8 quick-start (153–165), risk table (184).
6. `docs/05-implementation/database-bootstrap-and-migration-runbook.md` Doc 4.4 v1.8: execution principals/roles (29–39), Stage A contract (89–112), Stage B contract (114–175).
7. `docs/05-implementation/phase-4-implementation-strategy.md` Doc 4.1 v1.1 (`4.1-01`, `4.1-02`, lines 42, 58–72).
8. `docs/05-implementation/repository-and-service-architecture.md` Doc 4.2 v1.1 worker isolation (lines 74–93, 117–120).
9. `docs/06-testing/verification-and-test-harness-plan.md` Doc 4.5 v1.1 Wave 0 tests (line 52) and mandatory negative KMS/Redis tests (lines 86–96), risk (line 117).
10. `docs/05-implementation/coding-standards-and-contract-generation.md` Doc 4.6 v1.2 strict validation/KMS isolation (lines 41–43, 110–116, 183–191).
11. `infra/docker-compose.yml` existing `kms-local` service (lines 172–183); `infra/redis/users.acl.template` (lines 1–12); `docs/05-implementation/wave-0-deliverable-1-scaffold.md` v1.3 (scaffold hunk and §7).
12. Existing W0-D1 evidence package: `.agent/tasks/wave-0-d1-corrective-verification-report.md`, `.agent/tasks/evidence/w0-d1/`.

**Repository/DB runtime state:** No migrations, DB containers, Redis instances, or KMS service were started or executed during Stage 1. All finding validation below is static source/contract inspection; runtime verification is **NOT RUN/PENDING** under separate authorization. `DB-CHG-007 v1.4.8` remains an approved migration specification only; `db/` directories contain only `.gitkeep` placeholders.

---

## 2. Findings Registry (Traceability)

| Finding | Priority | Short title | Stage 1 classification | Proposed CR |
| --- | --- | --- | --- | --- |
| F-01a | P1 | Response-status / failure-metadata verification gap | **VALIDATED DEFECT** | `CR-KMS-001` (DB binding/status) + `CR-KMS-005` (failure metadata stays worker-only) |
| F-01b | P1 | `requestId` binding gap / Doc 4.3+4.5 vs SQL mismatch | **VALIDATED DEFECT** | `CR-KMS-001` |
| F-01c | P1 | Cancellation / cancellation-failed effective-time guards missing | **VALIDATED DEFECT** | `CR-KMS-002` |
| F-02 | P3 | One local process holds both signing keys (trust-boundary co-location) | **VALIDATED LOCAL-ONLY RISK / ARCHITECTURAL DECISION REQUIRED** | `CR-KMS-006` |
| F-03 | P2 | No key registration/provisioning/rotation/retirement/revocation path exists | **VALIDATED IMPOSSIBILITY UNDER FROZEN BASELINE** | `CR-KMS-003` |
| F-04 | P4 | Public-key distribution matrix contradiction; local bundle undefined | **VALIDATED SPEC DEFECT (proposal R0)** | `CR-KMS-004` |
| F-05 | P4 | Failure replay-cache TTL unspecified; no minimum TTL/fail-closed Redis rule | **VALIDATED DEFECT** | `CR-KMS-005` |
| F-06 | P4 | Worker failure-response contract vs PostgreSQL success/reconciliation evidence conflated | **VALIDATED CONTRACT CONFLICT** | `CR-KMS-005` + `CR-KMS-001` |

At Stage 1 all correction statuses were **PROPOSED — NOT APPROVED — NOT IMPLEMENTED**. On 2026-12-25 the user approved `W0-D1-PROP-001` Revision R1 as documentation only and approved `CR-KMS-001`–`CR-KMS-006` with options A1 / A / E1b / F1 / A / D1, all **APPROVED — PENDING IMPLEMENTATION**; see §8 and `.agent/tasks/wave-0-kms-stage3-implementation-plan.md`. No correction is implemented.

---

## 3. Finding-by-Finding Independent Validation

### F-01a — Response-status and failure-metadata verification gap (P1)

**Exact approved statements:**
- Doc 4.3 v1.6 §5.3 line 129: success evidence binds `operationType`, `responseStatus = 'SUCCEEDED'`, `schoolId`, `pepperVersion`, `kmsKeyArn`, `dispositionOperationId`, `requestId`, `awsRequestId`, `issuedAt`.
- Doc 4.3 §5.3 line 130: failure response binds `requestId`, `dispositionOperationId`, `operationType`, `responseStatus = 'FAILED'`, `errorCode`, `retryable`, `issuedAt`; verifies signature/freshness/binding before processing.
- Doc 4.3 §5.3 line 131: PostgreSQL independently verifies signature and state-machine authorization for success results or non-retryable failure reconciliations.

**Validated SQL behavior (`DB-CHG-007 v1.4.8`):**
- `auth._verify_kms_evidence_core` lines 262–269 checks only: `schoolId`, `pepperVersion`, `dispositionOperationId`, `kmsKeyArn`, `operationType`, non-empty `awsRequestId`.
- It does **not** check `requestId`, `responseStatus`, `errorCode`, or `retryable`.
- `auth.verify_kms_evidence_live` (lines 277–297) and `auth.verify_kms_evidence_historical` (lines 299–319) accept only the six parameters and no expected status/requestId.
- All four transition functions call `auth.verify_kms_evidence_live` with only `(evidence, school, pepper, operation, keyArn, operationType)` and ignore `responseStatus`/failure fields: `record_kms_deletion_scheduled` lines 1123–1125, `cancel_kms_deletion_for_legal_hold` 1180–1182, `confirm_kms_key_destroyed` 1245–1247, `record_kms_cancellation_failed_key_destroyed` 1307–1309.
- Concrete consequence: `cancel_kms_deletion_for_legal_hold` has no required operation-specific payload field; a signed envelope with `operationType = 'CANCEL_KEY_DELETION'`, `responseStatus = 'FAILED'` (or missing status) could be accepted as transition evidence if it carries the six bound fields and matches row state; other transitions rely on incidental `effectiveAt`/`observedKeyState` fields rather than status semantics. Failure metadata is nowhere independently verified by PostgreSQL.

**Alternatives / trade-offs:**
1. **A1 (recommended, CR-KMS-001):** New versioned DB migration extends verifier/transition signatures to bind expected `responseStatus` (and requestId per F-01b) and validates status semantics; failure metadata remains worker-facing (F-06) unless user approves direct DB verification. Preserves Doc 4.3's independent-verification intent; cost is new migration + signature/test/assertion changes.
2. **A2 (document-only narrowing):** Amend Doc 4.3 §5.3/Doc 4.5 to state PostgreSQL does not verify `responseStatus`/failure metadata; worker validates status before DB call. Lower migration cost, but weakens PostgreSQL independent authorization and leaves incidental-field reliance; requires explicit risk acceptance.
3. **A3 (full failure-envelope DB verification):** Add all common/failure fields to failure envelope and DB verifier checks `FAILED` metadata per transition; larger contract change, adds failure JSON schema to DB, not required if failure reconciliation uses fresh success evidence.

**Affected artifacts if A1 approved:** `DB-CHG-007` new versioned migration/assertions/closure matrix (never edit v1.4.8 in place); `auth._verify_kms_evidence_core`, `verify_kms_evidence_live`, `verify_kms_evidence_historical`, four `internal_maintenance.*` functions/grants; Doc 4.3 §5.3; Doc 4.5 negative tests lines 90–94; proposal §§5.2/7/12/16/18. **Status:** `PROPOSED — NOT APPROVED`.

### F-01b — `requestId` binding gap (P1)

**Exact approved statements:**
- Doc 4.3 §5.3 line 131: PostgreSQL matches `dispositionOperationId`, `requestId`, `kmsKeyArn`, and `operationType` against the expected pending row (`FOR UPDATE`).
- Doc 4.5 v1.1 line 92: PostgreSQL rejects validly signed success results for unauthorized/already-completed operations or mismatched `operationType`/`dispositionOperationId`/`requestId`.
- Doc 4.3 line 127: each request has a unique `requestId` (UUIDv7); line 129 success envelope binds `requestId` and `awsRequestId`.

**Validated SQL behavior:**
- `auth._verify_kms_evidence_core` lines 178–273 and both verifier wrappers lines 277–319 have no `p_expected_request_id` parameter and no check of `v_env->>'requestId'`.
- All four transition functions lack a `request_id` argument and never compare protocol `requestId` to a row value.
- `auth.tenant_closure_peppers` schema lines 1003–1034 has no protocol `requestId` column; `record_kms_deletion_scheduled` line 1147 stores `v_env->>'awsRequestId'` into `kms_schedule_request_id` (provider request ID, not protocol UUIDv7 `requestId`). `cancel_kms_deletion_for_legal_hold` clears `kms_schedule_request_id` line 1209. There is no "expected pending row" field corresponding to protocol `requestId`.
- Therefore the baseline's mandatory negative test (mismatched `requestId`) cannot pass against frozen SQL; any success/failure envelope with other bound fields matches regardless of `requestId`.

**Alternatives / trade-offs:**
1. **B1 (recommended, CR-KMS-001):** New versioned DB migration adds expected `requestId` parameter (and `responseStatus` per A1) to verifier/transition functions, validates canonical UUID / equality, and updates callers/grants/assertions/tests. Preserves approved Doc 4.3/4.5 security guarantee. Trade-off: function signature migration affects `app_maintenance` callers and tests; no table column strictly required if caller supplies expected `requestId` (optional durable `requestId` correlation column only if future audit requires; would need additional schema approval). Note PostgreSQL cannot independently know original requestId unless persisted; binding to caller-supplied expected requestId + Redis replay claim still rejects mismatched envelopes/tests while signature remains authority. If a stronger durable "pending request row" binding is desired, additional schema/history design is required (larger CR).
2. **B2 (document-only, CR-KMS-001 alternative):** Amend Doc 4.3 §5.3 line 131 and Doc 4.5 line 92 to remove PostgreSQL `requestId` match/rejection claims; assign `requestId` verification to `maintenance-worker`/`kms-worker` protocol handling and keep PostgreSQL bound to operation/key/school/pepper/awsRequestId. Trade-off: no DB change, but drops an explicitly approved DB-level binding and requires test/acceptance criterion change; weaker defense-in-depth.

**Affected:** as F-01a plus Doc 4.5 line 92; `kms_schedule_request_id` semantics must be documented (`awsRequestId`, not protocol `requestId`). **Status:** `PROPOSED — NOT APPROVED`; explicit user choice between B1/B2 required.

### F-01c — Cancellation / cancellation-failed effective-time guard gaps (P1)

**Validated SQL behavior:**
- `record_kms_deletion_scheduled` lines 1127–1130 requires non-null `effectiveAt > NOW()` before state change.
- `confirm_kms_key_destroyed` lines 1269–1271 rejects `NOW() < v_row.kms_deletion_effective_at`.
- `cancel_kms_deletion_for_legal_hold` lines 1164–1222 has **no** effective-time comparison before updating state back to `ACTIVE`, clearing `kms_schedule_request_id`, schedule/effective timestamps, and legal-hold flag (lines 1206–1213). After the effective time, provider key destruction may already have occurred; accepting cancellation can resurrect `ACTIVE` with an irreversibly destroyed key.
- `record_kms_cancellation_failed_key_destroyed` lines 1291–1345 has **no** `NOW() >= v_row.kms_deletion_effective_at` check before setting `disposition_state = 'KMS_DESTROYED_UNDER_LEGAL_HOLD'` and `kms_destruction_confirmed_at = NOW()` and inserting event `KMS_CANCELLATION_FAILED_KEY_ALREADY_DESTROYED` (lines 1326–1337), allowing premature destruction reconciliation evidence before the scheduled effective time.
- Both functions also inherit F-01a/F-01b gaps (no status/requestId checks).

**Alternatives / trade-offs:**
1. **C1 (recommended, CR-KMS-002):** New versioned DB migration adds `IF NOW() >= v_row.kms_deletion_effective_at THEN RAISE EXCEPTION ...` in `cancel_kms_deletion_for_legal_hold` and `IF NOW() < v_row.kms_deletion_effective_at THEN RAISE EXCEPTION ...` in `record_kms_cancellation_failed_key_destroyed`; add boundary tests (<, =, > effective time) and doc/test updates. Preserves state-machine/timing invariants at the database authority.
2. **C2 (worker-only guard):** Require maintenance-worker to check effective time before calling DB; insufficient because `app_maintenance` execute privilege/SQL functions remain directly reachable and DB remains authority; rejected as sole fix.
3. **C3 (allow post-effective cancellation via provider key re-creation):** Conflicts with irreversible destruction/legal-hold guarantees and architecture; rejected.

**Affected:** `DB-CHG-007` new migration transition functions, assertions/closure matrix; Doc 4.3 §5.3 stage 5 timing clarification; Doc 4.5 lines 90–96 negative tests/boundaries; proposal §§6.2/7/8/16/18. **Status:** `PROPOSED — NOT APPROVED`.

### F-02 — Trust-boundary separation / local key co-location (P3)

**Exact approved statements:**
- Doc 4.3 §5.2 line 117: JWT signing keys, maintenance request-signing identity, and kms-worker Ed25519 disposition/response-signing keys are "three completely separate keys, purposes, and trust boundaries."
- Doc 4.3 §5.1 line 106: maintenance-worker holds maintenance request-signing identity whose private signing capability is unavailable to `apps/kms-worker`; line 108: `apps/kms-worker` has exclusive authorization for KMS disposition/response-signing operations, no maintenance request-signing private key, no DB credentials.
- Doc 4.2 line 91: `apps/kms-worker` exclusive runtime access to external KMS/Vault Ed25519 signing key; Doc 4.6 line 116 isolation/import boundary.

**Validated risk:**
- Proposal R0 §1.2/§6.3 has one `kms-local` process generating and holding both `maintenance-request-signing` and `kms-evidence-signing` private keys (plus target keys) in memory. §4 used distinct workload bearer tokens/purpose allowlists; this enforces per-request API authorization only. Any compromise/read of the `kms-local` process memory exposes both signing capabilities, so it does not meet "completely separate trust boundaries" at process/key-material level. This is local simulation only; staging/production use external provider identities and are not changed by this proposal, but `P4-C06` (local/staging parity risk) remains open and Stage 4 must verify real separation.

**Alternatives / trade-offs:**
1. **D1 (recommended, CR-KMS-006 Option D1):** Explicitly accept local-only co-location risk for the dev stub; document that tokens provide API-level not memory-level separation, keep `KMS_ENV=local-dev-only` fail-closed, forbid staging/production use, and require Stage 4 production parity proof. Minimal complexity; truthful limitation.
2. **D2 (CR-KMS-006 Option D2):** Split local stub into two isolated processes/containers (maintenance request-signing service vs KMS evidence-signing/target service) with separate key stores, tokens, and startup. Stronger local simulation and closer to boundary model, but changes Compose/service table (Doc 4.3 currently one `kms-local` service port 8088), adds configuration/health/tests, and still does not prove production parity.
3. **D3:** Use external local Vault/KMS or OS-level process isolation; outside W0-D1 scope/complexity; not recommended now.

**Affected:** Doc 4.3 §§5.1–5.2/§9 risk; Doc 4.2 line 91 clarification if needed; Doc 4.6 line 116; proposal §§1.2/4/13/14/16/18; tests only token separation or split-process isolation depending on decision. **Status:** `PROPOSED — NOT APPROVED`; explicit risk-acceptance decision required.

### F-03 — Key registration / provisioning / rotation / retirement / revocation impossible under frozen DB (P2)

**Exact approved statements:**
- Doc 4.3 §5.2 line 114: local ephemeral Ed25519 keypairs generated inside `kms-local`; line 119: maintenance request-signing public key set (`kid`-indexed) provisioned to `apps/kms-worker` via read-only deployment config/Vault bundle; rotation dual-key overlap (`ACTIVE_SIGNING` + `RETIRED_VERIFY_ONLY` until in-flight expiry).
- Doc 4.4 v1.8 lines 36, 106, 108: `svc_sec_anchor_login` → `sec_trust_anchor_owner` owns `auth.kms_evidence_verification_keys` and verifier functions; Stage A installs append-only + TRUNCATE triggers and revokes all privileges on the table from `PUBLIC`, `app_owner`, and runtime/worker roles.
- Proposal R0 claims local/rotation/retirement/revocation registry integration (§1.2, §6.1, §6.3 lines 302, 326–332).

**Validated SQL behavior:**
- Table lines 40–49; triggers `trg_kevk_immutable_pubkey` / `trg_kevk_block_truncate` lines 129–169 block DELETE/TRUNCATE and enforce monotonic state; `REVOKE ALL ... FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer` lines 171–172; `sec_compliance_auditor` also lacks table privileges; only owner `sec_trust_anchor_owner` has owner privileges (and Stage A's `svc_sec_anchor_login` can SET LOCAL ROLE to it).
- No `INSERT` statement, seed row, provisioning function, or runbook step anywhere in `DB-CHG-007 v1.4.8` or Docs 4.3/4.4 for registering/rotating/retiring/revoking a verification key. `auth._verify_kms_evidence_core` rejects unknown `kid` lines 235–242.
- `kms-local` is explicitly DB-less (no driver/credentials/login) and cannot insert keys. Workers/runtime roles cannot access the table. There is no runtime path for production keys either; deployment/IAM/Vault may manage provider keys but the PostgreSQL registry is unseeded.
- Ephemeral `kms-local` keys generated at startup will therefore never verify in PostgreSQL unless an approved privileged provisioning step inserts their public keys; restart destroys keys/lifecycle state while registry is append-only (cannot delete), so naive re-registration accumulates rows and historical evidence semantics depend on approved retirement.

**Alternatives / trade-offs:**
1. **E1 (recommended, CR-KMS-003):** Approved security-owner provisioning contract: new versioned migration defines narrowly scoped `SECURITY DEFINER` provisioning functions owned by `sec_trust_anchor_owner` (register new `kid` + 32-byte Ed25519 public key; monotonic retire with `retired_at`; terminal revoke with reason) with explicit role grants/execution procedure, and new runbook/init step. Preserves zero runtime table privileges, append-only triggers, revocation invariants. Decide principal: (a) reuse `svc_sec_anchor_login` via controlled direct-5432 runbook/provisioning script (no new role; keep Stage A-only migration separation), or (b) add a dedicated provisioning login/role (Doc 4.4 role matrix change, stronger separation but expands 9-login hierarchy). Local dev init obtains public keys from `kms-local`/approved local helper and provisions via this controlled step before workers start; tests use disposable DB.
2. **E2:** Persist local dev keypair in host `.secrets/` or volume and seed at bootstrap; would still need rotation/revocation procedure, conflicts with private-key-never-on-disk local design and requires Doc 4.3/security changes; not recommended.
3. **E3:** Grant runtime roles INSERT/UPDATE on registry; rejected—violates ownership/least-privilege/append-only security boundary.
4. **E4:** Scope local stub tests to in-memory/mocked verification without DB registry; fails approved Stage 3 mandatory authenticated KMS protocol/PostgreSQL rejection tests and leaves production gap; incomplete.

**Affected:** `DB-CHG-007` new versioned migration (schema/function privileges/assertions/fingerprints/closure matrix; never edit v1.4.8); Doc 4.4 v1.8 runbook/roles/privileges/tests; Doc 4.3 v1.6 §5.2 local/staging provisioning/rotation wording; Doc 4.5 CI tests; Doc 4.6 CODEOWNERS/review gates (existing security/database approval paths cover new migration); proposal §§1.2/6.1/6.3/12/14/16/18; `kms-local` init interface (public-key export mechanism pending F-04). **Refinement in `CR-KMS-003`:** Option E1 splits into E1a (controlled runbook via `svc_sec_anchor_login`, minimal role count but expands Stage A principal scope) and E1b (dedicated provisioning principal, recommended for least privilege). **Status:** `PROPOSED — NOT APPROVED`.

### F-04 — Public-key distribution matrix contradiction / undefined local bundle (P4)

**Exact approved statements:**
- Doc 4.3 §5.1 line 106: maintenance-worker startup asserts KMS response-verification public key loaded; line 108: kms-worker startup asserts maintenance request-verification public key loaded; line 119: maintenance request-signing public key set provisioned via read-only deployment configuration/Vault bundle (never fetched over Redis).
- Doc 4.3 §5.2 line 114: local `kms-local` ephemeral Ed25519 keypairs; no explicit local public-key handoff mechanism defined.
- Proposal R0 §4 lines 205–209 denied maintenance-worker `GetPublicKey` access to `kms-evidence-signing` and denied kms-worker `GetPublicKey` access to `maintenance-request-signing`; R0 also mentioned an undefined "read-only local bundle" (lines 189, 308, 466).

**Validated defect:** Each worker must verify the other counterparty's envelopes: `kms-worker` needs maintenance request-verification public key(s); `maintenance-worker` needs KMS response/evidence-verification public key(s). The R0 matrix denied exactly those public keys, and the local bundle mechanism/path/format/generation was unspecified. Public keys are non-secret; authorizing their read is not private-key access, but must still be strictly limited (no signing capability, no private key, never from Redis). PostgreSQL also needs evidence verification keys in its registry (F-03).

**Alternatives / trade-offs:**
1. **F1 (recommended, CR-KMS-004):** Define authenticated local-only `GetPublicKey` helper for local dev (already proposed as not a production operation): allowlist each worker to fetch only the verification public keys it needs; strict token auth; fail closed; memory cache; rotation refresh on `kid` change/restart. Requires Doc 4.3 clarification that local dev may use this non-production helper (never Redis). Works naturally with ephemeral keys/restart.
2. **F2:** Read-only local bundle file generated by approved local init/step and mounted `0400`/read-only into each worker container (kid-indexed JSON/PEM + algorithm/state metadata); aligns closer to Doc 4.3's "read-only deployment configuration/Vault bundle" wording; no KMS public-key endpoint needed, but requires init orchestration with ephemeral key generation/restart and documented file paths/permissions/rotation reload. 
3. **F3:** Hybrid endpoint + bundle; more complexity; not recommended.
4. **F4:** No public-key distribution (workers skip verification/mock); rejected—violates authenticated protocol and Stage 3 tests.

**Affected:** Doc 4.3 v1.6 §5.1–5.2 and Stage 3 tests line 150; Doc 4.2 line 91/worker config references; Doc 4.6 lines 41–43/116; Doc 4.5 lines 86–96; proposal §§3.3/4/5.3/14/16/18; tests for correct cross-verification and wrong-purpose denial. **Status:** `PROPOSED — NOT APPROVED`; proposal R1 matrix corrected, mechanism pending CR-KMS-004.

### F-05 — Failure replay protection and minimum Redis TTLs (P4)

**Exact approved statements:**
- Doc 4.3 §5.3 line 128: request replay claim `SET kms-worker:seen-requests:<requestId> 1 NX EX <ttl>` where TTL exceeds maximum request lifetime (5 min) + skew (±5s).
- Doc 4.3 §5.3 line 130: failure replay claim `SET ... NX EX` with no TTL floor; failure freshness ±5s skew and max 15m.
- Proposal R0 §7 line 342: e.g. 600s request TTL with exact pending; failure TTL unspecified; fail-closed Redis errors unspecified.

**Validated defect:** Request cache minimum safe TTL = max request lifetime (300s) + allowable future skew (5s) = **305s** (a request can be issued up to 5s in future and expires up to 5m later; caching from acceptance/claim time for less could allow replay while still fresh). R0 600s suggestion satisfies it but exact floor wasn't fixed. Failure cache: failure can have `issuedAt` up to 15m old and up to 5s in future at verification; to retain claim for the full freshness validity window at claim time TTL must be ≥ 900s + 5s = **905s** (extending to 905s covers a response issued 5s future at claim time). Without floor, shorter TTL allows replay after expiry while still accepted fresh, causing duplicate failure processing/retry/reconciliation triggers or alert spam. Redis errors/timeouts must fail closed; otherwise an attacker/outage could force bypass or unclaimed operation; no fallback memory cache.

**Alternatives / trade-offs:**
1. **G1 (recommended, CR-KMS-005):** Define request floor 305s (configured value e.g. 600s pending approval) and failure floor 905s (configured e.g. 1200s pending approval); require `SET NX EX` with positive TTL; any Redis error/timeout/ACL denial fails closed (no KMS call/no DB mutation/no fallback). Tests for boundary/expiry/concurrent duplicates/Redis failure.
2. **G2:** Fixed arbitrary long TTLs only; reject—floors should derive from validity windows and tests must assert them.
3. **G3:** Rely on PostgreSQL one-time state instead of Redis for failures; reject—failures don't mutate DB and retry/reconciliation side effects need cache-level protection; PostgreSQL success one-time state remains separate.

**Affected:** Doc 4.3 v1.6 §5.3 lines 128–130/Stage 3 tests line 150; Doc 4.5 lines 90–94; Doc 4.6 lines 41/116; `infra/redis/users.acl.template` (no ACL change needed; existing namespaces present); proposal §§7/8/11/16/18. **Status:** `PROPOSED — NOT APPROVED`.

### F-06 — Separate failure-response vs PostgreSQL success/reconciliation contracts (P4)

**Exact approved statements:**
- Doc 4.3 §5.3 line 130 failure fields: `requestId`, `dispositionOperationId`, `operationType`, `responseStatus = FAILED`, `errorCode`, `retryable`, `issuedAt` — omits `schoolId`, `pepperVersion`, `kmsKeyArn`, `awsRequestId` and operation-specific evidence.
- Doc 4.3 §5.3 line 131: PostgreSQL independently verifies signature for success results or non-retryable failure reconciliations; matches `dispositionOperationId`, `requestId`, `kmsKeyArn`, `operationType` against expected row.
- Doc 4.5 line 92 (success result rejects mismatches) and line 94 (failure response handled without DB mutation; xrefs lines 92–96 tests).

**Validated SQL behavior:** Frozen `auth._verify_kms_evidence_core` lines 262–269 requires `schoolId`, `pepperVersion`, `dispositionOperationId`, `kmsKeyArn`, `operationType`, non-empty `awsRequestId`. Transition functions require operation-specific fields: schedule future `effectiveAt` lines 1127–1130; confirm/reconciliation allowed `observedKeyState` lines 1249–1253 and 1311–1314. A Doc 4.3 line 130 failure envelope cannot satisfy these checks; passing it to `internal_maintenance.*` fails binding/field checks (or would only pass if extended, which is undefined). Proposal R0 §5.2 incorrectly listed all protocol/failure fields as "required by DB-CHG-007 v1.4.8" in one envelope.

**Alternatives / trade-offs:**
1. **H1 (recommended, CR-KMS-005):** Separate two signed contracts: (a) worker-facing failure response per Doc 4.3 line 130, validated by maintenance-worker only, never passed directly to PostgreSQL; (b) PostgreSQL-verifiable success/reconciliation evidence per §5.2 item 2 carrying all common binding fields + `responseStatus` + operation-specific fields; non-retryable failure reconciliation triggers a fresh signed reconciliation request whose success produces (b). Update Doc 4.3 §5.3, Doc 4.5 lines 92–96, Doc 4.6 strict schemas, proposal. Aligns with SQL; no need to add failure metadata to DB.
2. **H2:** Extend Doc 4.3 failure envelope with `schoolId`/`pepperVersion`/`kmsKeyArn`/`awsRequestId` and have PostgreSQL verify failure envelope/status metadata for `record_kms_cancellation_failed_key_destroyed`; more invasive (requires DB verifier accepting `FAILED` + errorCode/retryable semantics or still requires observedKeyState not in line 130); likely still needs fresh DescribeKey evidence for observed key state; not recommended.
3. **H3:** Keep conflation and rely on worker checks only; rejects—contradicts frozen SQL and Doc 4.5 mandatory negative tests.

**Affected:** Doc 4.3 §5.3 lines 129–131; Doc 4.5 lines 90–96; Doc 4.6 line 41 strict Zod boundary schemas; `DB-CHG-007` verifier/transition docs if status binding approved (CR-KMS-001/002); proposal §§5.2/9/10/16/18. **Status:** `PROPOSED — NOT APPROVED`.

---

## 4. Architectural Impact Assessment

1. **No production architecture change requested.** All findings concern either (a) local `kms-local` stub contract/provisioning gaps or (b) internal contract mismatches between approved Phase 4 docs and frozen `DB-CHG-007 v1.4.8` SQL. Modular monolith, NestJS 12, PostgreSQL 18 authority, BullMQ/outbox, RLS, EdDSA JWT (`ADR-008`), external KMS/Vault trust anchor (`ADR-005`/4.1-02), and worker isolation remain unchanged.
2. **Frozen DB baseline change is required for F-01a/b/c and likely F-03/F-06 alignment.** Under change control, any SQL fix requires new versioned migration(s) + manifest + updated assertions/closure matrix/tests; `DB-CHG-007 v1.4.8` must remain preserved (never edited in place). Function signature changes affect `app_maintenance` callers, `sec_compliance_auditor` historical verification invocation, and test fixtures; role/privilege invariants must be re-verified.
3. **Key provisioning is a missing cross-environment control**, not just a local stub issue. Adding a security-owner-only provisioning contract touches Doc 4.4 role/runbook, Doc 4.3 provisioning/rotation, Doc 4.5 tests, and the `CR-KMS-003` E1a/E1b provisioning-principal decision (E1b recommended); it must preserve append-only, terminal revocation, and zero runtime table privileges.
4. **F-02 decision is a local stub fidelity/risk trade-off**, not a production boundary change; must be explicitly recorded so the local stub isn't misrepresented as proving Doc 4.3's three separate trust boundaries (`P4-C06` open).
5. **No new Redis namespace/ACL change is needed**; existing `infra/redis/users.acl.template` already defines both replay caches. TTL enforcement is protocol/worker config/tests, and fail-closed Redis error behavior is application logic.
6. **No code/infra/migration is created or executed** until the user approves specific CRs and separately authorizes implementation.

---

## 5. Proposed Change Requests (Drafts at Stage 1; Approved 2026-12-25 — Pending Implementation)

Draft files created under `.agent/decisions/change-requests/` using the change-request template; all follow the required escalation sections (exact statements, problem/evidence, alternatives, impacts/risks, proposed resolution, explicit approval PENDING):

| CR | Scope | Findings | Primary baselines affected |
| --- | --- | --- | --- |
| `CR-KMS-001` | PostgreSQL `v2.` evidence binding/status verification | F-01a, F-01b (F-06 alignment) | `DB-CHG-007 v1.4.8` (new versioned migration); Doc 4.3 §5.3; Doc 4.5 lines 90–94 |
| `CR-KMS-002` | Effective-time guards on cancel & cancellation-failed transitions | F-01c | `DB-CHG-007 v1.4.8` (new versioned migration); Doc 4.3 §5.3; Doc 4.5 lines 90–96 |
| `CR-KMS-003` | Security-owner key provisioning/registration/rotation/retirement/revocation contract | F-03 | `DB-CHG-007 v1.4.8` (new versioned migration); Doc 4.4 v1.8; Doc 4.3 §5.2; Doc 4.5; Doc 4.6 gates |
| `CR-KMS-004` | Public-key distribution matrix + local mechanism | F-04 | Doc 4.3 §5.1–5.2/Stage 3 tests; Doc 4.2/4.5/4.6; proposal |
| `CR-KMS-005` | TTL floors/fail-closed Redis + worker-failure vs PostgreSQL-evidence contract separation | F-05, F-06 | Doc 4.3 §5.3; Doc 4.5; Doc 4.6; proposal; coordinated with CR-KMS-001/002 |
| `CR-KMS-006` | Local trust-boundary co-location risk acceptance or split-process design | F-02 | Doc 4.3 §5.2/§9; Doc 4.2/4.6; proposal |

`W0-D1-PROP-001` Revision R1 of `docs/05-implementation/kms-local-service-specification.proposed.md` was recorded as a pending revision in `.agent/decisions/proposed-changes.md` (original row preserved). **Stage 2 update (2026-12-25):** the user approved Revision R1 as documentation only and approved all six CRs with options A1 / A / E1b / F1 / A / D1; status is **APPROVED — PENDING IMPLEMENTATION** for CR-KMS-001–006 and **APPROVED (Documentation Only)** for the proposal.

---

## 6. Stage 2 Consolidated Approval Package — STOP POINT (Historical; Satisfied 2026-12-25)

No corrections are implemented, no approved/frozen baseline was modified, and no migration/code/credential/infra/DB/config action was taken. Explicit approval is requested for each separate scope below (approving one does not approve others):

1. **Proposal approval (`W0-D1-PROP-001` R1):** approve revised local KMS stub specification (documentation only); implementation still requires separate authorization after approval.
2. **`CR-KMS-001` (F-01a/F-01b):** choose Option A (new versioned DB migration binding expected `requestId`/`responseStatus`, recommended) or Option B (document-only narrowing with residual-risk acceptance); approve corresponding Doc 4.3/4.5 test alignment.
3. **`CR-KMS-002` (F-01c):** approve new versioned DB migration adding effective-time guards to `cancel_kms_deletion_for_legal_hold` (`NOW() < effectiveAt`) and `record_kms_cancellation_failed_key_destroyed` (`NOW() >= effectiveAt`) plus boundary tests/docs.
4. **`CR-KMS-003` (F-03):** approve security-owner provisioning contract direction (new versioned migration + runbook; recommended E1b dedicated provisioning principal, or alternative E1a `svc_sec_anchor_login` controlled runbook reuse) preserving append-only/zero runtime privileges; approve local/staging key registration/rotation/retirement/revocation procedure and tests.
5. **`CR-KMS-004` (F-04):** approve corrected public-key matrix and choose local distribution mechanism (Option F1 authenticated local-only `GetPublicKey`, recommended; or Option F2 read-only local bundle) plus Doc 4.3/4.5/4.6 tests.
6. **`CR-KMS-005` (F-05/F-06):** approve TTL floors (request ≥305s with proposed 600s configured; failure ≥905s with proposed 1200s configured), fail-closed Redis handling, and separate worker-facing failure vs PostgreSQL success/reconciliation contracts.
7. **`CR-KMS-006` (F-02):** choose Option D1 local-only co-location risk acceptance (recommended) or Option D2 split-process local stub; record decision/risk acceptance and non-production scope.

**Preserved status at Stage 1 stop point:** `W0-D1-DEF-001` remains in force as to implementation; `CR-W0D1-004` remains pending approval; full Compose boot `DEFERRED`/`NOT RUN`; MinIO image blocker `W0-D1-OPEN-003` unchanged; PgBouncer pool health `W0-D1-OPEN-002` `BLOCKED` on W0-D2 roles; overall W0-D1 runtime acceptance `BLOCKED`; W0-D2/migrations/audits/Wave 1 `NOT RUN`; Final Gate 2 `PENDING`. No commits/pushes.

---

## 7. Stage 1 Verification Commands & Status

- Source/line inspections: `grep`/`nl`/`read` over listed authoritative docs/SQL/compose/templates — completed.
- Runtime/DB/Redis/KMS execution: **NOT RUN** (not authorized; Stage 1 static only).
- Migrations/audits/Gate 2: **NOT RUN/PENDING**.
- Stage 1 artifact checks (link/secret/diff hygiene): **PASSED** — `.agent/tasks/evidence/w0-d1/kms-stage1-checks.log` (sanitized; no secret values printed): all 9 artifacts present with `PROPOSED — NOT APPROVED` marker, frozen/approved baselines unmodified in git status, markdown links 4 checked/0 broken, secret pattern hits 0, exact secret values 14 extracted/232 candidate text files scanned/0 leak matches, `.secrets/` mode 700 and files mode 600, no commits/pushes. Runtime/DB/Redis/KMS execution: **NOT RUN** (out of Stage 1 scope).

---

## 8. Stage 2 Approval Outcome (2026-12-25) — Stage 3 Stop Point

**Explicit user decision (2026-12-25, session messages #342/#353):** `W0-D1-PROP-001` Revision R1 was approved as **documentation only**, and `CR-KMS-001`–`CR-KMS-006` were approved with the final options below. Implementation was **not** authorized; all corrections remain **APPROVED — PENDING IMPLEMENTATION** until separate explicit Stage 3 execution authorization.

| Scope | Approved Decision | Status |
| --- | --- | --- |
| `W0-D1-PROP-001` R1 | **APPROVED (Documentation Only)** | Documentation approved; implementation separately unauthorized |
| `CR-KMS-001` (F-01a/F-01b) | **Option A1** — new versioned migration binding expected `requestId` and `responseStatus = 'SUCCEEDED'`; never edit frozen `DB-CHG-007 v1.4.8` in place | APPROVED — PENDING IMPLEMENTATION |
| `CR-KMS-002` (F-01c) | **Option A** — new versioned migration adding strict `kms_deletion_effective_at` guards while preserving `ALREADY_CANCELLED` idempotency | APPROVED — PENDING IMPLEMENTATION |
| `CR-KMS-003` (F-03) | **Option E1b** — `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions + dedicated provisioning principal; preserve zero runtime/worker table privileges; update Doc 4.4/4.3/4.5 | APPROVED — PENDING IMPLEMENTATION |
| `CR-KMS-004` (F-04) | **Option F1** — authenticated local-only `GetPublicKey` with strict per-workload allowlists; never Redis, never private keys | APPROVED — PENDING IMPLEMENTATION |
| `CR-KMS-005` (F-05/F-06) | **Option A** — request/failure TTL floors `305s`/`905s`, defaults `600s`/`1200s`, startup validation, fail-closed Redis, strict worker failure-envelope vs PostgreSQL evidence separation | APPROVED — PENDING IMPLEMENTATION |
| `CR-KMS-006` (F-02) | **Option D1** — accept local-dev-only single-process co-location risk; enforce `KMS_ENV=local-dev-only` fail-closed; ban staging/production use; keep `P4-C06` open for Stage 4 proof | APPROVED — PENDING IMPLEMENTATION |

**Stage 3 stop point:** The exact Stage 3 Implementation Plan is recorded in `.agent/tasks/wave-0-kms-stage3-implementation-plan.md` (files to create/update, migration version order after `007_db_chg_007_stage_a.sql` / `007_db_chg_007_stage_b.sql`, and verification steps). **No migration, SQL/DDL execution, container boot, code/infra/baseline/token/credential change, commit, or push has been performed after Stage 2 approval.** `W0-D1-DEF-001` remains in force as to implementation; `CR-W0D1-004` remains **PENDING APPROVAL**; full Compose boot `DEFERRED`/`NOT RUN`; MinIO blocker `W0-D1-OPEN-003` unchanged; PgBouncer pool health `W0-D1-OPEN-002` `BLOCKED` on W0-D2 roles; W0-D1 acceptance `BLOCKED`; W0-D2/migrations/audits/Wave 1 `NOT RUN`; Final Gate 2 `PENDING`. Stage 3 execution requires separate explicit user authorization.
