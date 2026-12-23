# Phase 4: Implementation Preparation — Document 4.6: Coding Standards, Contract Generation & PR Gate Checklist (v1.2)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 4 — Implementation Preparation (Document 6 of 6)  
**Last Updated:** 2026-12-23

**Version:** 1.2 (Supersedes v1.1; enumerates the 7 post-lock revalidation checks aligned with Document 4.4 v1.8 and freezes Phase 4 Preparation)

**Status:** **APPROVED — FROZEN**

**Gate Boundary Notice:** All Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), and Phase 4 (4.1 v1.1, 4.2 v1.1, 4.3 v1.6, 4.4 v1.8, 4.5 v1.1, 4.6 v1.2) baselines are **APPROVED — FROZEN** and are not reopened here. Gate 2 Runtime Verification remains **PENDING** until Wave 0–4 runtime suites execute and signed evidence is sealed in `release-baseline-manifest.json`. With Document 4.6 v1.2 approved and frozen, Phase 4 Implementation Preparation is **COMPLETE** and Wave 0 implementation may begin.

### Revision Summary (v1.0 → v1.2)

|**Finding / Rec.**|**Version**|**Severity**|**Resolution Applied**|
|---|---|---|---|
|**4.6-01**|v1.1|High|Standardized on one canonical generated-artifact layout across §2.3, §4, and CI Stage 2 drift checks (aligned with Document 4.5 v1.1): OpenAPI spec at `packages/contracts/openapi.json`, generated TypeScript client at `apps/web/src/generated/api/`, and generated Dart/Flutter client at `apps/mobile/lib/generated/api/`.|
|**4.6-02**|v1.1|High|Explicitly defined the single file-owned transaction boundary aligned with Document 4.4 v1.8 in §2.2: the runner never wraps migration files in an outer transaction; each Stage B `.sql` file owns its `BEGIN; SET LOCAL ROLE app_owner; ... COMMIT;` transaction, acquires the shared database-scoped advisory lock, performs post-lock revalidation (`4.4-10`), and atomically commits DDL + `migration_audit_logs`; explicitly distinguished Stage A's `sec_trust_anchor_owner` transaction and R5 verification model.|
|**4.6-03**|v1.1|Medium|Added explicit PR-level frontend E2E merge gates in §5.1 (aligned with Documents 4.3 v1.6 and 4.5 v1.1, without inventing a new CI stage): `apps/web/**` triggers Playwright E2E (`UI-ST1–UI-ST14` web subset), `apps/mobile/**` triggers Flutter integration/E2E (`UI-ST1–UI-ST14` mobile subset), and shared contract/JCS/i18n changes trigger both; clearly separated mandatory PR merge gates from Stage 4 release/staging verification.|
|**Rec. A–D**|v1.1|Non-blocking|Distinguished KMS worker permitted platform/runtime deps from banned domain/PostgreSQL imports (§3); mandated OpenAPI `type: string` (`pattern: "^-?[0-9]+$"`) for ETB money fields with centralized `bigint`/`BigInt` conversion (§3); required executable GitHub branch protection for `CODEOWNERS` (§5.2); required PR gate to reject modifying an already-merged migration even if its `manifest.json` digest is also updated (§2.2, §5.1).|
|**4.6-04 (Post-Lock Alignment)**|**v1.2**|**High**|Explicitly enumerated all **seven mandatory post-lock revalidation checks** inside the Stage B migration transaction in §2.2 (aligned with Document 4.4 v1.8 / `4.4-10`) so developers and reviewers have an exact, auditable SQL contract before Wave 0 coding begins.|

### 1. Purpose & Requirement Provenance

This document establishes the enforceable coding standards, automated API/contract generation workflow, and Pull Request merge gates that keep daily implementation aligned with the frozen Phase 2–4 architecture without relying on manual memory.

|**Provenance Category**|**Coding & Gate Implications**|
|---|---|
|**Research-Based Requirements**|Strict `BIGINT` minor-unit ETB arithmetic (zero floating-point money types); mandatory `messageKey` i18n keys (`packages/i18n`, `en`/`am`) for all user-facing errors and notifications; deterministic Flutter offline-queue serialization and `X-Recovery-Token` replay safety; PII scrubbing before AI/OCR or log emission (Fayda FAN, guardian phones).|
|**Engineering-Validated Requirements**|Strict TypeScript + `eslint-plugin-boundaries` module isolation in `apps/api`; mandatory NestJS Guard-before-Interceptor (`UnitOfWorkInterceptor`) transaction discipline; raw unescaped PostgreSQL 18 `.sql` with file-owned transactions, 7 post-lock revalidation checks, and immutable `manifest.json` SHA-256 digest rules; OpenAPI 3.1 single-source-of-truth generation with zero-drift TS/Dart clients; RFC 8785 JCS canonicalization parity; executable `CODEOWNERS` branch-protection gates.|

### 2. Cross-Stack Coding Standards

#### 2.1 TypeScript, NestJS 12 & Workers (`apps/api`, `apps/*-worker`, `apps/outbox-relay`, `packages/*`)

- **Compiler Strictness:** `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, and `noImplicitReturns: true` inherited from `packages/tsconfig/`. No `any` or `@ts-ignore` without a justified, reviewed `// eslint-disable-next-line` comment.

- **Module Boundaries:** Enforced via `eslint-plugin-boundaries`. Domain modules (`iam`, `admissions`, `finance`, `academics`, `attendance`, `comms`, `ai`, `exports`) may import only from `src/kernel/`, `packages/*`, or another module's explicitly exported service facade—never from another module's internal repository or SQL layer.

- **Runtime Validation:** Every external boundary (HTTP DTOs, BullMQ job payloads, KMS request/result/failure envelopes, environment variables) is validated with strict Zod schemas; unknown fields on security-sensitive envelopes are rejected (`z.strictObject`).

- **Startup Identity & Secret Hygiene:** Every service validates its `.env` schema and executes its fail-closed startup identity assertion (`current_user`, `pgaudit.log_parameter = 'off'` for maintenance, KMS provider/key/public-key checks for `kms-worker`) before accepting traffic or polling queues.

#### 2.2 PostgreSQL 18 SQL, Migration Transaction Ownership & Immutability (`db/`) _(4.6-02, 4.6-04 & Rec. D)_

- **Raw SQL Hygiene:** All `.sql` files are stored as raw, unescaped PostgreSQL 18 SQL and validated against a disposable PG 18 container via `psql -v ON_ERROR_STOP=1`.

- **Single Transaction-Ownership Model (Aligned with Document 4.4 v1.8):**

    - Each migration `.sql` file owns its own transaction boundary. The runner never wraps a migration file in an outer transaction and never passes `--single-transaction` to `psql`, preventing nested-transaction hazards.

    - **Stage B (`db/migrations/stage-b-app/`):**

        1. The runner performs pre-execution `manifest.json` SHA-256 digest verification and preflight checks.

        2. The runner invokes `psql "$MIGRATOR_DB_URL" -v ON_ERROR_STOP=1 -f <file>` as a standalone execution.

        3. Inside the file's explicit `BEGIN; SET LOCAL ROLE app_owner;` transaction, the file applies `SET LOCAL lock_timeout = '10s'` and `SET LOCAL statement_timeout = '5min'`, acquires the shared database-scoped advisory transaction lock (`pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0))`), executes **all seven mandatory post-lock revalidation checks** (`4.4-10`), executes DDL/data changes, and inserts its completion row into `internal_migrations.migration_audit_logs` atomically before `COMMIT`.

        4. **Mandatory Seven Post-Lock Revalidation Checks (Inside Stage B Locked Transaction):**

            1. **Execution Role & Guardrail Verification:** Confirm active execution role is `app_owner` (via `svc_migrator_login` session) with `lock_timeout` and `statement_timeout` active.

            2. **Stage A Security Anchor Intact (`R5`):** Confirm the Stage A `sec_trust_anchor_owner` security foundation and anchor objects are present and committed.

            3. **No Unadopted Legacy Baseline:** Confirm the database is not in an unadopted `V1_3` state (or an invalid `FRESH_DB_CHG_003` state during adoption).

            4. **Audit Table Integrity & Clean State:** Confirm `internal_migrations.migration_audit_logs` exists with expected ownership/constraints and contains no corrupted, in-progress, or inconsistent state.

            5. **Duplicate / Replay Guard:** Confirm the target migration version has not already been committed in `internal_migrations.migration_audit_logs` by a competing runner that released the lock.

            6. **Strict Predecessor Lineage Check:** Confirm the latest committed row in `internal_migrations.migration_audit_logs` matches the exact required immediate predecessor (or `EMPTY_BOOTSTRAPPED` / approved adopted baseline for migration `001`).

            7. **Live Catalog Fingerprint Match (TOCTOU Guard):** Recompute and verify the live schema/catalog fingerprint against the expected pre-migration fingerprint, aborting immediately if any out-of-band or concurrent drift occurred prior to lock acquisition.

        5. The runner verifies exit code `0` and committed state before advancing to the next file.

    - **Stage A (`db/migrations/stage-a-security/`):**

        - Executed directly as `svc_sec_anchor_login` via `psql "$SEC_ANCHOR_DB_URL" -v ON_ERROR_STOP=1 -f <file>` without an outer transaction.

        - Each Stage A file owns its own `BEGIN; SET LOCAL ROLE sec_trust_anchor_owner; ... COMMIT;` transaction. Stage A does not use Stage B's `internal_migrations.migration_audit_logs` or `stage_b_lock`; its clean commit state is independently verified by Stage B's `R5` preflight and post-lock check #2.

- **Strict Immutability of Merged Migrations (Rec. D):** Merged migration files are never edited in place. The CI PR gate explicitly distinguishes:

    - Adding a new migration file with a valid new `manifest.json` entry → **Allowed** (subject to DB Engineering review).

    - Modifying an already-merged migration file without updating `manifest.json` → **Rejected**.

    - Modifying an already-merged migration file together with updating its `manifest.json` digest → **Rejected** (updating a digest never legitimizes altering an already-merged migration; any change requires a new versioned migration file).

- **Lock-Order Compliance (`G2-04`):** Any new `SELECT ... FOR UPDATE`, trigger, or foreign-key lock path must be recorded in `docs/lock-order-inventory.yaml` and reviewed by Database Engineering.

#### 2.3 Next.js Web (`apps/web`) & Flutter Mobile (`apps/mobile`) _(4.6-01)_

- **Generated Clients Only:** Neither `apps/web` nor `apps/mobile` may hand-write API request/response DTOs that duplicate backend contracts. All API models and clients are imported exclusively from their canonical generated output paths:

    - **Web (`apps/web`):** `apps/web/src/generated/api/`

    - **Mobile (`apps/mobile`):** `apps/mobile/lib/generated/api/`

- **Flutter Dependency Isolation:** `apps/mobile` manages Dart dependencies strictly via `flutter pub get` / `apps/mobile/pubspec.lock` (independent of `pnpm`). Static analysis runs `dart format --set-exit-if-changed` and `flutter analyze --fatal-infos`.

- **Offline & Idempotency Discipline:** Mutating mobile requests must attach deterministic `Idempotency-Key` / `X-Recovery-Token` headers and RFC 8785 JCS request fingerprints verified against `packages/jcs-vectors/`, handling `409 Conflict`, `412 Precondition Failed`, `428 Precondition Required`, and `TOMBSTONE_ONLY` responses explicitly.

### 3. Non-Negotiable Architecture & Security Invariants in Code

|**Invariant**|**Mandatory Code-Level Rule**|
|---|---|
|**Tenant & Transaction Lifecycle**|Authenticated routes execute `JwtAuthGuard` → `TenantResolutionGuard` → `PreTransactionPermissionGuard` → `UnitOfWorkInterceptor` (`BEGIN` + `SET LOCAL app.current_tenant_id` + `SET LOCAL app.context_proof`). Never run tenant queries outside `UnitOfWorkInterceptor`.|
|**Controlled Writes (`app_writes.*`)**|Academic and attendance mutations must invoke the frozen `app_writes.*` `SECURITY DEFINER` functions—never direct `INSERT`/`UPDATE`/`DELETE` on protected tables from `svc_api_login`.|
|**ETB Financial Precision (Rec. B)**|All monetary amounts use PostgreSQL `BIGINT`, TypeScript `bigint`, and Dart `BigInt` minor units. In OpenAPI 3.1 (`packages/contracts/openapi.json`), monetary fields must be declared as `type: string` with `pattern: "^-?[0-9]+$"` (never `type: integer, format: int64`, which code generators map to IEEE-754 JS `number`). Conversion between API strings and internal `bigint`/`BigInt` types is centralized and validated.|
|**RFC 9457 Error Format**|All API errors emit RFC 9457 `ProblemDetails` (`type`, `title`, `status`, `detail`, `instance`, `messageKey`, `errors[]`) via the global NestJS exception filter—never raw stack traces or ad-hoc JSON objects.|
|**Secret & PII Redaction**|Structured loggers (`pino`) redact `authorization`, `cookie`, `faydaFan`, `closurePepper`, `password`, and `privateKey` fields by default; BullMQ job payloads carry reference IDs only (zero PII).|
|**KMS & Worker Isolation (Rec. A)**|`apps/kms-worker` may import permitted platform/infrastructure runtime dependencies (NestJS core, BullMQ, Redis client, Zod, Pino, configuration) plus `packages/kms-adapter` and `packages/jcs-vectors`. It must never import unrelated application/domain modules, must never include PostgreSQL drivers or DB credentials, and must never export private key material.|

### 4. Contract Generation & Cross-Platform Parity Workflow _(4.6-01)_

- **Canonical Output Locations (Authoritative Across Docs 4.3, 4.5 & 4.6):**

    - **OpenAPI 3.1 Specification:** `packages/contracts/openapi.json` (generated from `apps/api`)

    - **Generated TypeScript Client (Web):** `apps/web/src/generated/api/`

    - **Generated Dart/Flutter Client (Mobile):** `apps/mobile/lib/generated/api/`

- **Deterministic Regeneration Command:**

    ```bash
    pnpm contracts:generate
    ```

    Executes three steps in order: (1) extracts `packages/contracts/openapi.json` from `apps/api`, (2) regenerates `apps/web/src/generated/api/`, and (3) regenerates `apps/mobile/lib/generated/api/` using the lockfile-pinned OpenAPI Generator CLI.

- **Zero-Drift CI Enforcement (Stage 2):** CI runs `pnpm contracts:generate` and executes:

    ```bash
    git diff --exit-code \
      packages/contracts/openapi.json \
      apps/web/src/generated/api \
      apps/mobile/lib/generated/api
    ```

    Any uncommitted schema or generated-client drift fails the PR immediately.

- **Cross-Platform JCS Parity:** Any change to canonicalization or idempotency fingerprinting must pass the identical `packages/jcs-vectors/` test suite in both Jest (Node) and `flutter test` (Dart).

- **Lockfile Hygiene:** Both `pnpm-lock.yaml` and `apps/mobile/pubspec.lock` must be committed and in sync with `package.json` / `pubspec.yaml`; CI runs `pnpm install --frozen-lockfile` and `flutter pub get --enforce-lockfile`.

### 5. Pull Request Gate Checklist & Review Governance

#### 5.1 Automated CI Merge Gates (Required Green Before Merge — _4.6-03 & Rec. D_)

Aligned with the 4-stage CI pipeline in Document 4.3 (v1.6) and Document 4.5 (v1.1):

- **[ ] Stage 1 (Every PR — Static, Boundaries, Unit & Migration Immutability):**

    - `pnpm lint`, `eslint-plugin-boundaries`, `tsc --noEmit`, `dart format --set-exit-if-changed`, `flutter analyze --fatal-infos`, and all Stage 1 unit tests pass.

    - `docs/lock-order-inventory.yaml` schema check and `CODEOWNERS` path/team check pass.

    - **Migration Immutability Gate (Rec. D):** Verifies `manifest.json` ordering/digests and rejects any PR that modifies an already-merged migration file—even if its `manifest.json` digest was also changed.

- **[ ] Stage 2 (Contract, Client Drift & Cross-Platform Parity):**

    - Triggered on `apps/api/**`, `packages/contracts/**`, `packages/jcs-vectors/**`, `apps/web/**`, `apps/mobile/**`.

    - Zero drift on `packages/contracts/openapi.json`, `apps/web/src/generated/api/`, and `apps/mobile/lib/generated/api/`; `packages/jcs-vectors/` passes in both Node and Flutter.

- **[ ] Stage 3 (Backend, DB, Security & PR-Level Frontend E2E —** _**4.6-03**_**):**

    - **Backend / DB / Security Track** (triggered on `db/**`, `infra/**`, `apps/api/**`, `apps/worker/**`, `apps/maintenance-worker/**`, `apps/outbox-relay/**`, `apps/kms-worker/**`, `packages/kms-adapter/**`, `tests/**`): All PG 18 migration (including all 7 post-lock checks), `pgaudit`, RLS, effective-role, BullMQ/Redis ACL, authenticated KMS protocol, and integration suites pass.

    - **Web E2E Track** (triggered on `apps/web/**`, `packages/contracts/**`, `packages/jcs-vectors/**`, `packages/i18n/**`): Mandatory Playwright E2E suites (`UI-ST1–UI-ST14` web subset) pass before merge.

    - **Mobile E2E Track** (triggered on `apps/mobile/**`, `packages/contracts/**`, `packages/jcs-vectors/**`, `packages/i18n/**`): Mandatory Flutter integration/offline-sync E2E suites (`UI-ST1–UI-ST14` mobile subset) pass before merge.

    - **Bidirectional Test Traceability:** Every new or modified test targeting a frozen Phase 3/4 requirement carries its exact frozen ID tag and passes bidirectional validation.

- **Stage 4 Reservation (Main Branch / Release Tags — Not a PR Merge Gate):** Full production web/mobile release builds, full cross-environment `UI-ST1–UI-ST14` release sweeps, staging `OPS-ST1–OPS-ST13` (real external KMS, production-parity Object Lock, PITR drills), and cryptographically signed `release-baseline-manifest.json` verification for Gate 2 closure.

#### 5.2 Executable `CODEOWNERS` & Human Review Checklist _(Rec. C)_

- **Branch-Protection Enforcement:** Repository branch protection on `main` must enforce: (1) required code-owner approval enabled, (2) ordinary PR merge bypass disabled, (3) every protected path below mapped to an active `CODEOWNERS` entry, and (4) all referenced GitHub reviewer teams/groups verified to exist with repository permissions.

- **[ ] Security/Database Engineering Approval Required** for `db/migrations/stage-a-security/**`, `db/bootstrap/**`, `apps/kms-worker/**`, `apps/maintenance-worker/**`, `packages/kms-adapter/**`, and `infra/redis/users.acl`.

- **[ ] Database Engineering Approval Required** for `db/migrations/stage-b-app/**` (including `manifest.json`) and `docs/lock-order-inventory.yaml`.

- **[ ] Backend + Client Approval Required** for any breaking or additive change in `packages/contracts/openapi.json` or generated clients.

- **[ ] No Frozen Baseline Drift:** Reviewer confirms PR introduces zero unapproved changes to frozen Phase 2/3 contracts, role privileges, or KMS trust boundaries.

- **[ ] Post-Failure State Assertions Verified:** Reviewer confirms any new negative security or concurrency test asserts post-failure database/queue/audit state—not only HTTP status or SQLSTATE.

### 6. Implementation-Stage Risks & Mitigations

|**Risk**|**Likelihood**|**Impact**|**Practical Mitigation**|
|---|---|---|---|
|**Developers Bypassing OpenAPI Regeneration Locally**|Medium|Low|Enforced automatically by CI Stage 2 `git diff --exit-code` gate on all three canonical contract/client paths and optional local pre-push hook.|
|**Floating-Point Money Creep in TypeScript or Dart**|Low|High|OpenAPI schema enforces `type: string` (`^-?[0-9]+$`) for money fields; centralized `EtbMinorUnits` (`bigint` / `BigInt`) parsers and ESLint rules ban `number`/`double` in finance modules.|
|**Silent Drift in** `docs/lock-order-inventory.yaml`|Medium|High|Require `CODEOWNERS` DB review on migration/repository PRs and run multi-scenario lock-concurrency tests in Wave 1–4 CI.|
|**Incomplete Post-Lock Guardrails in New Stage B Migrations**|Low|High|Enforce a shared SQL migration template + automated Stage 3 verification checking all 7 post-lock revalidation checks under competing-runner concurrency tests.|

### 7. Phase 4 Implementation Preparation Status (Final)

|**Document**|**Title**|**Version**|**Status**|
|---|---|---|---|
|**4.1**|Implementation Strategy|v1.1|**APPROVED — FROZEN**|
|**4.2**|Repository Architecture|v1.1|**APPROVED — FROZEN**|
|**4.3**|Local & CI Environment Blueprint|v1.6|**APPROVED — FROZEN**|
|**4.4**|Migration & Database Bootstrap Runbook|v1.8|**APPROVED — FROZEN**|
|**4.5**|Verification & Test Harness Plan|v1.1|**APPROVED — FROZEN**|
|**4.6**|Coding Standards, Contract Generation & PR Gate Checklist|v1.2|**APPROVED — FROZEN**|

All six Phase 4 Implementation Preparation documents are now **APPROVED — FROZEN**, clearing the gate to begin **Wave 0 — Foundation & Database Verification**.

> **Consistency Clarifications:** For `P4-C02` (acquire shared advisory lock **before** recomputing live catalog fingerprint per Doc 4.4 v1.8) and `P4-C03` (CI Stage 4 reserved for release/staging sweeps vs. PR merge gates), see [open-questions.md](../09-project-management/open-questions.md).

---

## Related Documents

- [phase-4-implementation-strategy.md](phase-4-implementation-strategy.md) (Doc 4.1 v1.1)
- [repository-and-service-architecture.md](repository-and-service-architecture.md) (Doc 4.2 v1.1)
- [database-bootstrap-and-migration-runbook.md](database-bootstrap-and-migration-runbook.md) (Doc 4.4 v1.8)
- [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md) (Doc 4.5 v1.1)
- [client-and-realtime-integration-design.md](../04-system-design/frontend/client-and-realtime-integration-design.md)
