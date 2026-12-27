# Phase 4: Implementation Preparation — Document 4.5: Verification & Test Harness Plan (v1.3)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 4 — Implementation Preparation (Document 5 of 6)  
**Last Updated:** 2026-12-26

**Version:** 1.3 (Supersedes v1.2; corrective reconciliation under `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01`; Stage 3 implementation remains NOT ACCEPTED)

**Status:** **APPROVED — FROZEN** (v1.3 corrective revision approved under `APR-FRZ-01`; this document status is separate from Stage 3 implementation acceptance — Stage 3 implementation is **NOT ACCEPTED**, runtime re-verification is **NOT RUN/BLOCKED**, and independent re-review is required)

**Gate Boundary Notice:** All Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), and Phase 4 (4.1 v1.1, 4.2 v1.3, 4.3 v1.8, 4.4 v1.10, 4.5 v1.3) baselines are **APPROVED — FROZEN** and are not reopened here. Gate 2 Runtime Verification remains **PENDING** until all required runtime suites execute against real PostgreSQL 18 / Redis 7 / KMS-staging environments and cryptographically signed evidence is archived in `release-baseline-manifest.json`. Stage 3 corrective implementation is static-checked only; runtime re-verification is **NOT RUN/BLOCKED** (see `.agent/tasks/evidence/w0-kms-stage3/`).

### Revision Summary (v1.0 → v1.3)

- **Corrective Reconciliation (`PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01`, v1.3):** Updated harness/suite mappings to the approved `DEC-01` Option 1 migration order (`Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`), Stage B manifest `001`–`009`, audit `003` (`kms_pending_operations` retry/reconciliation/dead-letter), corrected suite counts (37 `kms-local` tests via explicit root `test:kms-local`, 7 end-to-end tests, 7 boundary checks, 6 JCS vectors; workspace scripts `kms-adapter` 10, `kms-worker` 8, `maintenance-worker` 18, `jcs-vectors` 14, `lint-boundaries` 7), and `APR-SQL-04` Stage B `009` contract tests. Added local KMS/adapter corrective tests under `DEC-02`–`DEC-04` (client `scheduledAt` rejected `400`/server UTC delay, deletion delay bounds, uniform `403` denial + malformed URI `400`, duplicate provisioning warning `"Stored public-key equality was NOT verified"`, bounded public-key cache TTL). Recorded that corrective edits are **statically checked only**; prior scoped runtime evidence predates corrections and corrective runtime re-verification is **NOT RUN/BLOCKED** pending `APR-RUN-01`/W0-D2; Stage 3 implementation remains **NOT ACCEPTED** and independent re-review is required.

- **KMS Stage 3 Alignment (§2–§4, §7) — v1.2:** Added the implemented Stage 3 KMS/DB/Redis suites and negative assertions under approved `CR-KMS-001`–`CR-KMS-006`: PostgreSQL `requestId` + `responseStatus = 'SUCCEEDED'` binding and rejection of missing/null/non-canonical/`FAILED`/contradictory evidence; `kms_deletion_effective_at` strict-before/at-or-after boundaries with zero-mutation assertions and idempotent `ALREADY_CANCELLED`; E1b provisioning registration/rotation overlap/retirement/terminal revocation with zero runtime table privileges; per-workload authenticated local-only `GetPublicKey` allowlist/public-key matrix (never Redis/private keys); request/failure replay TTL floors `305s`/`905s` with startup validation and fail-closed Redis; worker-facing failure-envelope vs PostgreSQL-evidence separation; local-dev-only single-process `kms-local` co-location checks (`KMS_ENV=local-dev-only`, staging/production banned, `P4-C06` open). Stage 3 scoped evidence recorded in `.agent/tasks/evidence/w0-kms-stage3/`; Stage B transition SQL/audit/tamper/competing-runner runtime tests remain **`BLOCKED`** on prerequisite P1 (missing approved frozen baseline SQL `001`–`006`); Stage 4 real-implementation parity mandatory.

- **Evidence Signing & Verification Contract (§6):** Defined the cryptographic signing and verification workflow for execution reports and `release-baseline-manifest.json` using CI-managed detached signatures and mandatory Stage 4 signature verification.

- **Flutter Lockfile Digest in Manifest (§6):** Added `apps/mobile/pubspec.lock` SHA-256 digest alongside `pnpm-lock.yaml` and `db/migrations/stage-b-app/manifest.json` in `release-baseline-manifest.json`.

- **Unit Test Layer & CI Stage Alignment (§2, §3):** Explicitly added Stage 1 unit test suites (`apps/api`, `apps/*-worker`, `packages/*`, `apps/mobile`) and aligned Stage 2 canonical contract/client paths (`packages/contracts/openapi.json`, `apps/web/src/generated/api/`, `apps/mobile/lib/generated/api/`) and Stage 3 PR-level Web/Mobile E2E gates with Documents 4.3 and 4.6.

- **Bidirectional Requirement-to-Test Traceability (§6, §7):** Enforced automated bidirectional traceability validating both 100% coverage of frozen Phase 3/4 IDs and zero orphaned or drifted test tags.

- **Mandatory Post-Failure State Assertions (§4):** Required every negative security, privilege, migration, Redis ACL, and KMS protocol test to assert post-failure database, queue, and audit state—not only HTTP status codes or SQLSTATE errors.

### 1. Purpose & Requirement Provenance

This document defines the concrete test harness architecture, suite-to-wave mapping, negative security test catalog, bidirectional traceability rules, and cryptographically signed evidence-archival contract required to verify the frozen architecture from Wave 0 through Final Gate 2 Closure.

|**Provenance Category**|**Verification & Harness Implications**|
|---|---|
|**Research-Based Requirements**|Deterministic ETB `BIGINT` minor-unit ledger reconciliation and permanent financial tombstone tests; Fayda FAN encryption/unmasking audit tests; MoE NSID/EMIS export schema validation; Flutter offline-queue and intermittent-connectivity sync recovery tests (`UI-ST1–UI-ST14`); Ethiopian legal-counsel sign-off tracking (`CR-76` / `G2-03`).|
|**Engineering-Validated Requirements**|Fast Stage 1 unit tests across backend, workers, shared packages, and Flutter; disposable PostgreSQL 18 (`pgsodium` + `pgaudit`) harnesses executing raw `.sql` migrations via `svc_sec_anchor_login` and `svc_migrator_login`; fail-closed catalog/privilege assertions (`R1-A–R1-H`, `DB-CR22–DB-CR30`); BullMQ + Redis 7 ACL + end-to-end authenticated KMS request/success/failure protocol suites (`4.3-06–4.3-08`); migration runner concurrency, digest-tamper, and Legacy Baseline Adoption suites (`4.4-04–4.4-10`); OpenAPI 3.1 + TS/Dart client drift and shared JCS canonicalization tests; signed evidence archival with bidirectional ID traceability.|

### 2. Test Harness Architecture & Directory Layout

All cross-service verification harnesses live under `tests/` (per Document 4.2 v1.3), while co-located unit tests live alongside their source modules. Security, RLS, locking, and migration suites execute exclusively against real containerized services (no SQLite or in-memory DB mocks):

|**Harness / Suite Location**|**CI Stage & Backing Services**|**Primary Responsibility**|
|---|---|---|
|**Co-located Unit Suites** (`apps/api`, `apps/*-worker`, `apps/outbox-relay`, `packages/*`, `apps/mobile/test/`)|**Stage 1** — Pure Node/TypeScript (Jest/Vitest) & `flutter test` (no external DB/Redis)|Pure domain logic, ETB `bigint`/`BigInt` arithmetic & parsers, Zod strict envelope schemas, RFC 9457 error mappers, JCS canonicalization unit checks, and Flutter offline-queue state reducers.|
|`packages/contracts/` **&** `packages/jcs-vectors/`|**Stage 2** — Lockfile-pinned OpenAPI Generator CLI + Node & Flutter runners|Zero-drift verification for `packages/contracts/openapi.json`, `apps/web/src/generated/api/`, and `apps/mobile/lib/generated/api/`; cross-platform RFC 8785 JCS SHA-256 vector parity.|
|`tests/db-verification/`|**Stage 3** — Disposable `postgres18-pgsodium` (with `pgaudit`) via `psql` + Node/TS runner|Bootstrap repeatability (`001`–`004` incl. idempotent `svc_kms_registry_login` and secret-file `KMS_REGISTRY_DB_PASSWORD_FILE`/both-set fail-closed behavior), approved `DEC-01` Option 1 migration order (`Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`), Stage A `007`→`008` and Stage B `001`–`009` migrations, DB-CHG-007 v1.4.8 catalog/privilege/fingerprint suites, `tests/db-verification/migrations/008-kms-contract.test.{sql,mjs}` (Stage A contract assertions + Stage B transition/Stage B `009` maintenance-state assertions; Stage B `008`/`009` and audits `002`/`003` currently `BLOCKED` on P1), `DB-CR22–DB-CR30`, effective/inherited role audits (10 logins), migration runner concurrency/TOCTOU/digest tests (`4.4-04–4.4-10`), and lock-order concurrency tests (`G2-04`). Corrective edits are statically checked only; runtime re-verification is `NOT RUN/BLOCKED`.|
|`tests/integration/`|**Stage 3** — `postgres18-pgsodium` + PgBouncer + Redis 7 (`infra/redis/users.acl`) + MinIO + `infra/kms-local/` + isolated NestJS/Worker containers|NestJS lifecycle (`JwtAuthGuard` → `TenantResolutionGuard` → `PreTransactionPermissionGuard` → `UnitOfWorkInterceptor`), domain API suites (`ST-1–ST-7`, `P2/P3/P4-ALIGN-ST1`, `P3-ST1–P3-ST10`, `P4-ST1–P4-ST8`, `INT-ST1–INT-ST49`), BullMQ lifecycle, Redis ACL isolation, and authenticated KMS request/result/failure protocol tests. Stage 3 KMS suites: `tests/integration/kms-local/{startup-config,auth-public-key,operations-lifecycle,envelopes-jcs,worker-replay}.test.mjs` (37 tests; explicit root `package.json` `test:kms-local` runs exactly these five files, helper excluded), `tests/integration/kms-protocol/end-to-end.test.mjs` (7 tests with real local KMS + real Redis ACL, recording fake DB pool), `tests/lint-boundaries/kms-isolation.test.mjs` (7 boundary/hygiene checks), `packages/jcs-vectors` (6 vectors), `db/audits/sql/001_kms_provisioner_contract.sql`, `002_kms_verifier_transition_contract.sql`, and `003_kms_maintenance_state_contract.sql`; workspace suites `kms-adapter` 10, `kms-worker` 8, `maintenance-worker` 18, `jcs-vectors` 14, `lint-boundaries` 7. Corrective edits are statically checked only; runtime re-verification is `NOT RUN/BLOCKED`.|
|`apps/web` **&** `apps/mobile` **E2E Suites**|**Stage 3 (PR subsets) & Stage 4 (Full sweep)** — Playwright (Web) + Flutter integration/E2E (Mobile)|`UI-ST1–UI-ST14`: Next.js & Flutter offline mutation queue, `X-Recovery-Token`, committed-sequence catch-up, and `TOMBSTONE_ONLY` / `409` / `412` / `428` handling.|
|`tests/ops-dr/`|**Stage 4** — Dedicated Staging environment (real external KMS provider, production-parity object storage with Object Lock, WAL-archived PG 18)|`OPS-ST1–OPS-ST13`: real staging KMS contract tests (`ScheduleKeyDeletion`, `CancelKeyDeletion`, `DescribeKey`), production storage Object Lock retention/legal-hold verification, `OPS-ST5` PITR restore drills, and `OPS-ST6` privileged-role audits.|

### 3. Master Suite-to-Wave Verification Matrix

|**Wave**|**Milestone**|**Mandatory Test Suites**|**Pass Gate**|
|---|---|---|---|
|**Wave 0**|Database Foundation Verification _(Does not close Gate 2)_|• **Unit & Static (Stage 1):** Kernel, config, schema, and JCS unit tests.<br><br>  <br><br>• **DB & Migration Core:** DB-CHG-007 v1.4.8 (`R1-A–R1-H` including inherited `MAINTAIN` via `test_maint_parent`, `R2`, `R3`, `R4`, `R5`, `R6`, all 6 starting fingerprints).<br><br>  <br><br>• **Catalog & Audit:** `DB-CR22–DB-CR30`, `audit_sync_sequence_unique_indexes()`, `SHOW pgaudit.log_parameter = 'off'`, effective/inherited role assertions.<br><br>  <br><br>• **Runner & Concurrency (`4.4-04–4.4-10`):** Fresh-install `EMPTY_BOOTSTRAPPED` → `001` transition, crash-interruption resumption, SHA-256 manifest tamper rejection, Legacy Baseline Adoption auth/TOCTOU/one-time/exclusion of `FRESH_DB_CHG_003`, competing-runner commit & rollback serialization, and all 7 post-lock revalidation checks.<br><br>  <br><br>• **Kernel & Queue Infra (`4.3-06–4.3-08`):** BullMQ lifecycle under `infra/redis/users.acl`, Redis namespace/Pub-Sub denials, authenticated KMS request/success/failure protocol, `INT-ST47–INT-ST49`.<br><br>  <br><br>• **KMS Stage 3 Corrective (`PLAN-W0-KMS-S3-001` / `PLAN-W0-KMS-S3-REMEDIATION-001`):** Static/isolation/digest/TTL gate (`scripts/verify-kms-stage3-static.mjs`), 7 boundary/hygiene checks, 37 `kms-local` tests (startup/config fail-closed, per-workload `GetPublicKey` auth matrix, operations lifecycle with server UTC deletion scheduling/client `scheduledAt` rejection/deletion-delay bounds, Ed25519/JCS/envelopes, worker replay TTL/fail-closed Redis and `pgaudit.log_parameter` startup), workspace suites (`kms-adapter` 10, `kms-worker` 8, `maintenance-worker` 18, `jcs-vectors` 14), 7 end-to-end protocol tests against real Redis ACL/local KMS (synthetic recording fake DB pool), safe-interval correction (`DEC-03`: uniform `403` denial, malformed URI `400`), `DEC-04` provisioning duplicate warning/`GetPublicKey` bounded cache tests, disposable PG 18 bootstrap/`DEC-01` order/Stage A `008`/audit `001`/real E1b provisioning flow/SQL contract test. Stage B `008`/`009` transition/maintenance-state SQL assertions (retry/reconciliation/dead-letter under `APR-SQL-04`), audits `002`/`003`, tamper/competing-runner tests and full Stage B chain remain `BLOCKED` on P1 (missing frozen baseline `001`–`006`); full Compose/MinIO boot `NOT RUN`. **Corrective edits are statically checked only; runtime re-verification is `NOT RUN/BLOCKED` and prior runtime evidence predates corrections; Stage 3 implementation remains `NOT ACCEPTED`.**|100% pass in CI Stages 1 & 3 against real PG 18 + Redis 7 containers; Stage B runtime, corrective runtime re-verification, and real-provider parity cannot be claimed until prerequisites/Stage 4 execute.|
|**Wave 1**|IAM, Admissions & ETB Finance|• Stage 1 unit tests (ETB minor-unit arithmetic, auth/RBAC, Fayda FAN validation).<br><br>  <br><br>• `ST-1–ST-7` (+ 15 finance gates).<br><br>  <br><br>• `P2-ALIGN-ST1` (NestJS Guard-before-Interceptor lifecycle log proof, 90-day pruning/tombstone `409` vs. `200`, multi-scenario lock concurrency).<br><br>  <br><br>• Fayda FAN encryption & audited unmasking negative/positive tests.|100% pass in CI Stages 1, 2 & 3; zero cross-tenant RLS leaks.|
|**Wave 2**|Academics, Assessment & Attendance|• Stage 1 unit tests (grading/attendance domain rules).<br><br>  <br><br>• `P3-ST1–P3-ST10`, `V-N1–V-N4` (all 5 `app_writes.*` controlled-write functions, `+1` version invariant, Levels 1–9 lock order).<br><br>  <br><br>• `P3-ALIGN-ST1` (historical-gap alert recovery, `If-None-Match: *` vs. `If-Match`, explicit `UNMARKED` rejection, `428`/`412`/`400`/`422`, concurrent teacher-assignment revocation).|100% pass in CI Stages 1, 2 & 3; zero lock-order inversions.|
|**Wave 3**|Comms, Real-Time, AI/OCR, Exports & Clients|• Stage 1 unit tests (Web/Mobile/Worker/Export modules).<br><br>  <br><br>• `P4-ST1–P4-ST8`, `P4-ALIGN-ST1`, `INT-ST1–INT-ST46`.<br><br>  <br><br>• Stage 2 OpenAPI 3.1 + TS/Dart client drift gate (`packages/contracts/openapi.json`, `apps/web/src/generated/api/`, `apps/mobile/lib/generated/api/`) + shared `packages/jcs-vectors/` parity (Node & Flutter).<br><br>  <br><br>• `UI-ST1–UI-ST14` (Stage 3 PR subsets for Web/Mobile; Stage 4 full sweep).|100% pass in CI Stages 1, 2, 3, and 4.|
|**Wave 4**|SecOps, DR & Final Gate 2 Closure|• `OPS-ST1–OPS-ST13` in staging (real external KMS provider contract suite, production-parity storage Object Lock verification, `OPS-ST5` PITR restore drills, `OPS-ST6` privileged-role audit).<br><br>  <br><br>• Multi-scenario load/concurrency verification against `docs/lock-order-inventory.yaml` (`G2-04`).<br><br>  <br><br>• Bidirectional traceability audit (100% frozen ID coverage, zero orphaned tags).<br><br>  <br><br>• Ethiopian legal-counsel sign-off (`CR-76` & `G2-03`).|All Wave 0–4 cryptographically signed reports archived and verified in `release-baseline-manifest.json` → **Final Gate 2 Closure**.|

### 4. Mandatory Negative Security & Concurrency Test Catalog

Every PR touching `db/**`, `infra/**`, `apps/**` (backend/workers), or `packages/kms-adapter/**` must pass these fail-closed negative tests in CI Stage 3.

**Mandatory Post-Failure State Assertion Rule:** Every negative test below must assert **both** (a) the expected rejection signal (HTTP status code, RFC 9457 `ProblemDetails`, SQLSTATE, or Redis ACL error) **and** (b) **post-failure system state**—proving zero unauthorized database row mutations, zero forged `migration_audit_logs` entries, zero unauthorized queue/job transitions, intact financial balances/tombstones, and presence of the expected security/audit log entry where required.

- **PostgreSQL Privilege & RLS Boundaries:**

    - Cross-tenant RLS probe (`svc_api_login` attempting to read/write another tenant's rows with mismatched or missing `app.current_tenant_id` / `app.context_proof`) → asserts denial and zero target-tenant row changes.

    - Inherited PostgreSQL 18 `MAINTAIN` privilege escalation (`test_maint_parent` 3-condition check in `R1-H`) → asserts failure and unchanged catalog privileges.

    - Direct table write bypass attempt against `app_writes.*`-protected academic/attendance tables as `svc_api_login` → asserts `42501` and unchanged table rows/versions.

    - `svc_compliance_auditor_login` attempting any `INSERT`/`UPDATE`/`DELETE`/`DDL` → asserts `42501` and unchanged target state.

- **Migration Runner & Adoption Integrity (`4.4-04–4.4-10`):**

    - Modified `.sql` file without updated `manifest.json` digest halts before opening a transaction → asserts zero DDL executed and unchanged `internal_migrations.migration_audit_logs`.

    - Unadopted `V1_3` database rejected by normal runner; `FRESH_DB_CHG_003` rejected by Legacy Baseline Adoption tool → asserts zero state mutation.

    - Nonexistent, unapproved, mismatched-scope, unauthorized-operator, or unreachable-approval-API adoption attempts fail closed → asserts no adoption row written.

    - Catalog drift between initial fingerprint check and locked adoption/migration transaction (TOCTOU / 7 post-lock checks) aborts; duplicate/replayed adoption attempt rejected → asserts transaction rollback and unchanged audit/catalog state.

    - Competing runners (migration vs. adoption; migration vs. migration commit & rollback paths) serialize cleanly → asserts exactly-once execution and consistent `migration_audit_logs`.

- **Redis ACL & Authenticated KMS Protocol (`4.3-06–4.3-08`):**

    - `redis_worker`, `redis_api`, and `redis_outbox` denied all access to `bull:kms-*`, `bull:maintenance:*`, `kms-worker:*`, and `maint-worker:*`; `redis_outbox` denied `SUBSCRIBE` on `socketio:*` → asserts `NOPERM` and zero unintended key/stream writes.

    - `apps/kms-worker` rejects unsigned, forged, altered, expired (greater than 5 minutes or outside plus/minus 5 seconds clock skew), and replayed/concurrently duplicate `requestId` deliveries (atomic `SET NX EX`) → asserts zero external KMS calls invoked and no duplicate result emitted.

    - PostgreSQL rejects validly signed success results for unauthorized/already-completed operations or mismatched `operationType`/`dispositionOperationId`/`requestId` → asserts disposition row state unchanged and audit rejection recorded.

    - `apps/maintenance-worker` rejects forged, unsigned, altered, mismatched-`requestId`, or replayed failure responses → asserts zero DB state mutation; handles legitimate retryable and non-retryable failures with verified DB/queue state transitions.

    - Simulated queue record deletion/tampering detected and reconciled cleanly by maintenance sweep → asserts reconciled DB/queue parity.

- **KMS Stage 3 Contract, Provisioning, Failure & Local-Only Co-Location (`CR-KMS-001`–`CR-KMS-006`):**

    - PostgreSQL verifier/transition assertions reject missing/null/non-canonical/mismatched `requestId` and missing/non-string/mismatched/`FAILED`/contradictory `responseStatus`; only properly bound `responseStatus = 'SUCCEEDED'` success/reconciliation evidence is accepted → asserts `23514` and zero state mutation; failure envelopes are never passed to PostgreSQL or accepted as evidence.

    - Effective-time boundary assertions: `cancel_kms_deletion_for_legal_hold` accepts strictly before `kms_deletion_effective_at`, rejects at/after with zero UPDATE/event insert, and preserves idempotent `ALREADY_CANCELLED`; `record_kms_cancellation_failed_key_destroyed` rejects strictly before (zero mutation) and accepts at/after. Current Stage B runtime tests: `BLOCKED` on P1.

    - E1b provisioning tests: `svc_kms_registry_login` → `kms_registry_provisioner` execute-only functions register (`ACTIVE_SIGNING`), rotate with dual-key overlap, retire (`RETIRED_VERIFY_ONLY` + `retired_at`), and terminally revoke (`REVOKED_COMPROMISED` + reason); rejects duplicates/unknown/invalid inputs/public-key length; proves zero runtime/worker table privileges (including PostgreSQL 18 `MAINTAIN`), no `PUBLIC` execute, fixed `search_path`, owner `sec_trust_anchor_owner`; operational provisioning flow accepts public material only and no private key/seed appears in DB, SQL, or logs.

    - Public-key matrix (`CR-KMS-004` F1): missing/invalid/wrong-purpose bearer tokens rejected `401`/`403`; `maintenance-worker` may fetch only `kms-evidence-signing` public keys and `kms-worker` only `maintenance-request-signing` public keys; cross-purpose signing/lifecycle fails closed; memory `kid` cache fail-closed on unknown/missing/invalid/revoked `kid`; public keys never fetched from Redis and private key/seed never returned or exported.

    - TTL/Redis fail-closed (`CR-KMS-005`): startup rejects non-integer or below-floor request `<305s` / failure `<905s` TTLs and accepts defaults `600s`/`1200s`; replay rejected at/after boundary, duplicate accepted only before expiry, concurrent duplicate has exactly one KMS call/claim; any Redis error/timeout/connection loss/ACL denial causes zero KMS call, zero DB mutation, zero retry/reconciliation, no memory/disk fallback.

    - Local-only co-location checks (`CR-KMS-006` D1): `KMS_ENV=local-dev-only` exact/fail-closed; invalid values/staging/production-like env rejected; no DB/Redis/cloud env or drivers in `kms-local`; distinct per-workload tokens; local-only risk acceptance recorded and no production-parity claim; `P4-C06` stays **OPEN** until Stage 4 real-provider trust-boundary proof.

    - Stage B `009` durable maintenance-state checks (`APR-SQL-04` / `WP-03` / `WP-04`): `internal_maintenance.kms_pending_operations` table owned by `app_owner` with RLS and zero direct `SELECT`/DML/`MAINTAIN` grants to `app_maintenance`/`app_runtime`/runtime roles; 9 hardened `SECURITY DEFINER` functions owned by `app_owner` with fixed `search_path = pg_catalog, pg_temp` and execute-only to `app_maintenance`; `get_kms_pending_operation` returns only `status = 'PENDING'`; retryable failure accepts only `KMS_THROTTLED`/`KMS_UNAVAILABLE` with `next_attempt_at > NOW()` and dead-letters at `attempt_count >= max_attempts`; `list_due_kms_pending_operations` emits `due_reason` `RETRY_DUE`/`RECONCILIATION_PENDING`/`REQUEST_TIMEOUT`; retry/reconciliation claims rotate `request_id` to fresh UUIDs within due/status/attempt bounds; audit `003` asserts schema/RLS/ACL/owner/`PUBLIC`. Current runtime status: `BLOCKED` on P1 (`WP-06` `NOT RUN`).

    - Local KMS/adapter corrective contract checks (`DEC-02`–`DEC-05`, `CR-KMS-005`): `ScheduleKeyDeletion` rejects client `scheduledAt` `400` and uses server UTC with configurable delay `1..2592000` default `604800`; unknown/unauthorized key denial is uniform `403` and malformed key percent-encoding is `400`; default bind `127.0.0.1` with Compose override `0.0.0.0`; provisioning duplicate path is existence-only documented no-op with warning `"Stored public-key equality was NOT verified"`; public-key cache TTL bounded `5..3600s` default `300s` and max entries; adapter rejects `scheduledAt`/private-key fields, validates `keyUsage`, streams/caps payload. Runtime status after corrective edits: `NOT RUN/BLOCKED`.

### 5. Test Determinism, Isolation & Data Hygiene Rules

- **Disposable Per-Run State:** Every CI Stage 3 run boots fresh PostgreSQL 18 and Redis 7 containers (or isolated per-suite databases) so test order never affects outcomes.

- **Zero Real PII / Zero Production Secrets:** All fixtures in `db/seeds/` use synthetic Ethiopian names, synthetic Fayda FANs, and ephemeral dev keys; CI logs are scanned/masked to ensure zero credentials or raw closure peppers appear.

- **Explicit Timeout & Concurrency Controls:** Concurrency tests use deterministic barrier synchronization (e.g., PostgreSQL advisory locks or test-harness latches) rather than brittle `sleep()` timers.

### 6. Evidence Archival, Signing & Gate 2 Closure Contract (SSOT Link)

The complete `release-baseline-manifest.json` contract, cryptographic signing rules, operational evidence checklist, and mandatory Gate 2 pending suite inventory are maintained authoritatively in [evidence-archival-and-gate-2-closure.md](evidence-archival-and-gate-2-closure.md).

### 7. Implementation-Stage Risks & Mitigations

|**Risk**|**Likelihood**|**Impact**|**Practical Mitigation**|
|---|---|---|---|
|**Flaky Concurrency Tests Under CI CPU Contention**|Medium|Medium|Use deterministic barrier latches and advisory-lock synchronization instead of wall-clock sleeps; cap parallel DB test workers to match CI runner vCPUs.|
|**Test Suite Drift From Frozen Phase 3/4 IDs**|Low|High|Tag every automated test case with its exact frozen ID (e.g., `@tag('R1-H')`, `@tag('P3-ALIGN-ST1')`) and enforce automated **bidirectional** traceability (no missing frozen IDs and no orphaned test tags) in Stage 3 and the Gate 2 manifest generator.|
|**False-Positive Negative Tests (Status-Only Checks)**|Medium|High|Enforce mandatory post-failure DB/queue/audit state assertions in code review and test harness helpers for all Section 4 security and concurrency tests.|
|**Local Stub Passing While Staging KMS/Storage Fails**|Low|High|Enforce identical `packages/kms-adapter` contract tests in both Stage 3 (`kms-local`) and Stage 4 (`tests/ops-dr/` against real staging KMS & Object Lock storage). Local results never close `P4-C06` or Gate 2.|
|**Local Single-Process Key Co-Location (`CR-KMS-006` D1 / `P4-C06`)**|Accepted (local-dev-only)|High for production parity|`KMS_ENV=local-dev-only` fail-closed; per-workload token allowlists test purpose separation only; staging/production use and reuse of local tokens/ARNs/endpoints banned; Stage 4 must prove production trust-boundary separation.|
|**Stage B KMS Runtime Verification Blocked on P1**|High (current)|High|Stage B `001`–`006` remain `sha256:null`/`BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; runner fails closed exit 2; never fabricate SQL; Stage B `008`/`009` transition/maintenance-state SQL, audits `002`/`003`, tamper and competing-runner tests remain `BLOCKED` until approved frozen baselines are materialized verbatim under W0-D2 (`APR-W0D2-01`).|
|**Corrective Edits Not Runtime Re-Verified (`S3-01`–`S3-18` / `WP-06`)**|High (current)|High|Corrective implementation (`WP-01`–`WP-05`) was checked statically only; prior `PASSED` runtime evidence predates corrections and cannot be reused as proof. Runtime re-verification (`WP-06`) is `NOT RUN/BLOCKED` until explicit `APR-RUN-01` authorization; Stage 3 implementation remains **NOT ACCEPTED** and independent re-review is required.|
|**Real Postgres Driver Not Exercised End-to-End in Protocol Test**|Medium|Medium|Stage 3 protocol suite uses real Redis/local KMS with a recording fake DB pool; real SQL contract harness covers Stage A SQL and P1 blocker; full worker→PostgreSQL path must execute after P1/W0-D2 resolution and in Stage 4 parity.|

---

## Related Documents

- [evidence-archival-and-gate-2-closure.md](evidence-archival-and-gate-2-closure.md)
- [phase-4-implementation-strategy.md](../05-implementation/phase-4-implementation-strategy.md)
- [coding-standards-and-contract-generation.md](../05-implementation/coding-standards-and-contract-generation.md) (Doc 4.6 v1.4)
- [DB-CHG-007-v1.4.9-kms-addendum.md](../04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md) (v1.4.10 corrective addendum)
- [kms-local-service-specification.proposed.md](../05-implementation/kms-local-service-specification.proposed.md) (corrective implementation record; Stage 3 NOT ACCEPTED; runtime re-verification NOT RUN/BLOCKED)
- [Stage 3 Implementation Plan](../../.agent/tasks/wave-0-kms-stage3-implementation-plan.md)
- [Stage 3 Corrective Engineering Plan](../../.agent/tasks/wave-0-kms-stage3-corrective-engineering-plan.md)
- [open-questions.md](../09-project-management/open-questions.md) (`P4-C03`, `P4-C06`)
