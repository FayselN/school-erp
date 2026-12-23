# Phase 4: Implementation Preparation — Document 4.5: Verification & Test Harness Plan (v1.1)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 4 — Implementation Preparation (Document 5 of 6)  
**Last Updated:** 2026-12-23

**Version:** 1.1 (Supersedes v1.0; incorporates all technical review fixes)

**Status:** **APPROVED — FROZEN**

**Gate Boundary Notice:** All Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), and Phase 4 (4.1 v1.1, 4.2 v1.1, 4.3 v1.6, 4.4 v1.8, 4.5 v1.1) baselines are **APPROVED — FROZEN** and are not reopened here. Gate 2 Runtime Verification remains **PENDING** until all required runtime suites execute against real PostgreSQL 18 / Redis 7 / KMS-staging environments and cryptographically signed evidence is archived in `release-baseline-manifest.json`. No application code is written until all six Phase 4 preparation documents are approved and frozen.

### Revision Summary (v1.0 → v1.1)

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

All cross-service verification harnesses live under `tests/` (per Document 4.2 v1.1), while co-located unit tests live alongside their source modules. Security, RLS, locking, and migration suites execute exclusively against real containerized services (no SQLite or in-memory DB mocks):

|**Harness / Suite Location**|**CI Stage & Backing Services**|**Primary Responsibility**|
|---|---|---|
|**Co-located Unit Suites** (`apps/api`, `apps/*-worker`, `apps/outbox-relay`, `packages/*`, `apps/mobile/test/`)|**Stage 1** — Pure Node/TypeScript (Jest/Vitest) & `flutter test` (no external DB/Redis)|Pure domain logic, ETB `bigint`/`BigInt` arithmetic & parsers, Zod strict envelope schemas, RFC 9457 error mappers, JCS canonicalization unit checks, and Flutter offline-queue state reducers.|
|`packages/contracts/` **&** `packages/jcs-vectors/`|**Stage 2** — Lockfile-pinned OpenAPI Generator CLI + Node & Flutter runners|Zero-drift verification for `packages/contracts/openapi.json`, `apps/web/src/generated/api/`, and `apps/mobile/lib/generated/api/`; cross-platform RFC 8785 JCS SHA-256 vector parity.|
|`tests/db-verification/`|**Stage 3** — Disposable `postgres18-pgsodium` (with `pgaudit`) via `psql` + Node/TS runner|Bootstrap repeatability, Stage A/B migrations, DB-CHG-007 v1.4.8 catalog/privilege/fingerprint suites, `DB-CR22–DB-CR30`, effective/inherited role audits, migration runner concurrency/TOCTOU/digest tests (`4.4-04–4.4-10`), and lock-order concurrency tests (`G2-04`).|
|`tests/integration/`|**Stage 3** — `postgres18-pgsodium` + PgBouncer + Redis 7 (`infra/redis/users.acl`) + MinIO + `kms-local` + isolated NestJS/Worker containers|NestJS lifecycle (`JwtAuthGuard` → `TenantResolutionGuard` → `PreTransactionPermissionGuard` → `UnitOfWorkInterceptor`), domain API suites (`ST-1–ST-7`, `P2/P3/P4-ALIGN-ST1`, `P3-ST1–P3-ST10`, `P4-ST1–P4-ST8`, `INT-ST1–INT-ST49`), BullMQ lifecycle, Redis ACL isolation, and authenticated KMS request/result/failure protocol tests.|
|`apps/web` **&** `apps/mobile` **E2E Suites**|**Stage 3 (PR subsets) & Stage 4 (Full sweep)** — Playwright (Web) + Flutter integration/E2E (Mobile)|`UI-ST1–UI-ST14`: Next.js & Flutter offline mutation queue, `X-Recovery-Token`, committed-sequence catch-up, and `TOMBSTONE_ONLY` / `409` / `412` / `428` handling.|
|`tests/ops-dr/`|**Stage 4** — Dedicated Staging environment (real external KMS provider, production-parity object storage with Object Lock, WAL-archived PG 18)|`OPS-ST1–OPS-ST13`: real staging KMS contract tests (`ScheduleKeyDeletion`, `CancelKeyDeletion`, `DescribeKey`), production storage Object Lock retention/legal-hold verification, `OPS-ST5` PITR restore drills, and `OPS-ST6` privileged-role audits.|

### 3. Master Suite-to-Wave Verification Matrix

|**Wave**|**Milestone**|**Mandatory Test Suites**|**Pass Gate**|
|---|---|---|---|
|**Wave 0**|Database Foundation Verification _(Does not close Gate 2)_|• **Unit & Static (Stage 1):** Kernel, config, schema, and JCS unit tests.<br><br>  <br><br>• **DB & Migration Core:** DB-CHG-007 v1.4.8 (`R1-A–R1-H` including inherited `MAINTAIN` via `test_maint_parent`, `R2`, `R3`, `R4`, `R5`, `R6`, all 6 starting fingerprints).<br><br>  <br><br>• **Catalog & Audit:** `DB-CR22–DB-CR30`, `audit_sync_sequence_unique_indexes()`, `SHOW pgaudit.log_parameter = 'off'`, effective/inherited role assertions.<br><br>  <br><br>• **Runner & Concurrency (`4.4-04–4.4-10`):** Fresh-install `EMPTY_BOOTSTRAPPED` → `001` transition, crash-interruption resumption, SHA-256 manifest tamper rejection, Legacy Baseline Adoption auth/TOCTOU/one-time/exclusion of `FRESH_DB_CHG_003`, competing-runner commit & rollback serialization, and all 7 post-lock revalidation checks.<br><br>  <br><br>• **Kernel & Queue Infra (`4.3-06–4.3-08`):** BullMQ lifecycle under `infra/redis/users.acl`, Redis namespace/Pub-Sub denials, authenticated KMS request/success/failure protocol, `INT-ST47–INT-ST49`.|100% pass in CI Stages 1 & 3 against real PG 18 + Redis 7 containers.|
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
|**Local Stub Passing While Staging KMS/Storage Fails**|Low|High|Enforce identical `packages/kms-adapter` contract tests in both Stage 3 (`kms-local`) and Stage 4 (`tests/ops-dr/` against real staging KMS & Object Lock storage).|

---

## Related Documents

- [evidence-archival-and-gate-2-closure.md](evidence-archival-and-gate-2-closure.md)
- [phase-4-implementation-strategy.md](../05-implementation/phase-4-implementation-strategy.md)
- [coding-standards-and-contract-generation.md](../05-implementation/coding-standards-and-contract-generation.md)
- [open-questions.md](../09-project-management/open-questions.md) (`P4-C03`, `P4-C06`)
