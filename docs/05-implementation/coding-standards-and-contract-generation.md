# Phase 4: Implementation Preparation — Document 4.6: Coding Standards, Contract Generation & PR Gate Checklist (v1.4)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 4 — Implementation Preparation (Document 6 of 6)  
**Last Updated:** 2026-12-26

**Version:** 1.4 (Supersedes v1.3; corrective reconciliation under `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01`; Stage 3 implementation remains NOT ACCEPTED)

**Status:** **APPROVED — FROZEN** (v1.4 corrective revision approved under `APR-FRZ-01`; this document status is separate from Stage 3 implementation acceptance — Stage 3 implementation is **NOT ACCEPTED**, runtime re-verification is **NOT RUN/BLOCKED**, and independent re-review is required)

**Gate Boundary Notice:** All Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), and Phase 4 (4.1 v1.1, 4.2 v1.3, 4.3 v1.8, 4.4 v1.10, 4.5 v1.3, 4.6 v1.4) baselines are **APPROVED — FROZEN** and are not reopened here. Gate 2 Runtime Verification remains **PENDING** until Wave 0–4 runtime suites execute and signed evidence is sealed in `release-baseline-manifest.json`. Stage 3 corrective implementation is static-checked only; runtime re-verification is **NOT RUN/BLOCKED** (see `.agent/tasks/evidence/w0-kms-stage3/`).

### Revision Summary (v1.0 → v1.4)

|**Finding / Rec.**|**Version**|**Severity**|**Resolution Applied**|
|---|---|---|---|
|**Corrective Reconciliation (`PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01`)**|**v1.4**|**High**|Recorded corrective code-level rules: `DEC-01` phase-aware migration order (`Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`) and fail-closed missing baselines; per-file Compose secret mounts with postgres `KMS_REGISTRY_DB_PASSWORD_FILE` tmpfs bootstrap (fail-closed both-set rejection/env fallback); `DEC-02` server UTC deletion scheduling with client `scheduledAt` rejected `400` and configurable delay default `604800`; `DEC-03` uniform `403` denial and malformed URI `400`, default bind `127.0.0.1` with Compose override `0.0.0.0`; `DEC-04` existence-only duplicate provisioning warning `"Stored public-key equality was NOT verified"` and bounded allowlist-gated public-key cache TTL `5..3600s` default `300s`; approved `APR-SQL-04` Stage B `009` durable `internal_maintenance.kms_pending_operations` state with 9 hardened `SECURITY DEFINER` functions, RLS, execute-only grants, bounded retry/reconciliation/dead-letter, and audit `003`; corrected audit `002` complete four-function grant/owner/`PUBLIC`/`MAINTAIN` assertions under `DEC-05`; aligned §5/§6/§7 versions, ownership, risks, and status wording. Document approval/freeze is separate from Stage 3 **NOT ACCEPTED**, runtime re-verification **NOT RUN/BLOCKED**, and independent re-review required; stop point remains `W0-D2-baseline` before WP-06.|
|---|---|---|---|
|**KMS Stage 3 Alignment (`CR-KMS-004/005/006`)**|**v1.3**|**High**|Recorded implemented code-level rules: strict `z.strictObject` schema fields for KMS request/success/failure envelopes with unknown-field rejection; startup TTL validation (`KMS_REQUEST_TTL_SECONDS` integer ≥ `305s`, `KMS_FAILURE_TTL_SECONDS` integer ≥ `905s`, defaults `600s`/`1200s`); fail-closed Redis errors with no memory/disk fallback; strict worker-facing failure-envelope vs PostgreSQL-verifiable success/reconciliation evidence separation (`requestId` + `responseStatus='SUCCEEDED'` only to PostgreSQL); per-workload authenticated local-only `GetPublicKey` helper allowlist (`infra/kms-local/`; staging/production bundle; never Redis); private-key export banned; local-dev-only `kms-local` guard (`KMS_ENV=local-dev-only`, no DB/Redis/cloud env/drivers); local single-process co-location exception (`CR-KMS-006` D1, `P4-C06` open).|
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

- **Runtime Validation:** Every external boundary (HTTP DTOs, BullMQ job payloads, KMS request/result/failure envelopes, environment variables) is validated with strict Zod schemas; unknown fields on security-sensitive envelopes are rejected (`z.strictObject`). KMS request envelopes require exact schema fields (`requestId`, `dispositionOperationId`, `operationType`, `schoolId`, `pepperVersion`, `kmsKeyArn`, `issuedAt`, `expiresAt`, operation-specific fields) and reject malformed schema, invalid UUID/timestamps, unsupported operation/message types, lifetime > 5m, and oversized messages. Worker-facing failure envelopes (`responseStatus='FAILED'`, `errorCode`, `retryable`) are a distinct schema from PostgreSQL-verifiable success/reconciliation evidence (`responseStatus='SUCCEEDED'` plus `schoolId`, `pepperVersion`, `kmsKeyArn`, `awsRequestId`, and operation-specific `effectiveAt`/`observedKeyState`); failure envelopes are never passed to PostgreSQL or accepted as evidence. `ScheduleKeyDeletion` request validation rejects client-supplied `scheduledAt` with `400` and accepts only bounded `deletionDelaySeconds` (`1..2592000`, default `604800`) with server-authoritative UTC scheduling; adapter schemas reject `scheduledAt`/private-key fields, validate `keyUsage`, and forward cancellation timestamps.

- **Startup Identity & Secret Hygiene:** Every service validates its `.env` schema and executes its fail-closed startup identity assertion (`current_user`, `SHOW pgaudit.log_parameter = 'off'` for maintenance, KMS provider/key/public-key checks for `kms-worker`) before accepting traffic or polling queues. Startup validation rejects KMS replay TTLs that are non-integer or below floors (`KMS_REQUEST_TTL_SECONDS` ≥ `305s`, default `600s`; `KMS_FAILURE_TTL_SECONDS` ≥ `905s`, default `1200s`), forbidden/cross-service env including DB/Redis/cloud vars in `kms-local`, and any KMS configuration lacking `KMS_ENV=local-dev-only` in local development. Redis replay operations fail closed: any Redis error/timeout/connection loss/ACL denial results in zero KMS call, zero DB mutation, zero retry/reconciliation trigger, and no in-memory/disk fallback. Secret handling uses per-file Compose mounts and ephemeral `0400` tmpfs copies; bootstrap `004` prefers `KMS_REGISTRY_DB_PASSWORD_FILE` and fails closed if both file and env passwords are set, with env fallback for isolated environments; secret values are never passed in argv or logs. Local public-key retrieval uses authenticated local-only `GetPublicKey` with strict per-workload allowlists and bounded allowlist-gated memory `kid` caches (TTL `5..3600s`, default `300s`; max entries; `maintenance-worker` → `kms-evidence-signing` public keys; `kms-worker` → `maintenance-request-signing` public keys); public keys are never fetched from Redis, wrong-purpose requests fail closed without existence disclosure, and private key/seed export is banned in every environment. Local `kms-local` default bind is `127.0.0.1` (Compose override `KMS_LOCAL_BIND_HOST=0.0.0.0`; host publish remains loopback); unknown/unauthorized keys return uniform `403` denial and malformed key URI percent-encoding returns `400`.

#### 2.2 PostgreSQL 18 SQL, Migration Transaction Ownership & Immutability (`db/`) _(4.6-02, 4.6-04 & Rec. D)_

- **Raw SQL Hygiene:** All `.sql` files are stored as raw, unescaped PostgreSQL 18 SQL and validated against a disposable PG 18 container via `psql -v ON_ERROR_STOP=1`.

- **Single Transaction-Ownership Model (Aligned with Document 4.4 v1.10; approved `DEC-01` Option 1 phase order):**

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
|**KMS & Worker Isolation (Rec. A)**|`apps/kms-worker` may import permitted platform/infrastructure runtime dependencies (NestJS core, BullMQ, Redis client, Zod, Pino, configuration) plus `packages/kms-adapter` and `packages/jcs-vectors`. It must never import unrelated application/domain modules, must never include PostgreSQL drivers or DB credentials, and must never export private key material. `apps/maintenance-worker` holds the maintenance request-signing identity; `apps/kms-worker` holds the KMS response/evidence-signing identity; `infra/kms-local/` is local-dev-only (`KMS_ENV=local-dev-only` fail-closed, no DB/Redis/cloud env or drivers, default bind `127.0.0.1` with Compose override `KMS_LOCAL_BIND_HOST=0.0.0.0`, host publish `127.0.0.1:8088`, server UTC deletion scheduling with `KMS_LOCAL_DELETION_DELAY_SECONDS` default `604800`, client `scheduledAt` rejected `400`, uniform `403` unknown/unauthorized denial, malformed URI `400`, per-file secret mounts to `0400` tmpfs tokens, no private keys) and never used in staging/production. `public-key-cache.ts` / `response-verifier.ts` must not reference Redis and cache TTL/entries must be bounded (`5..3600s`, default `300s`); local-only co-location risk is accepted only under `CR-KMS-006` D1 with `P4-C06` **OPEN**.|
|**KMS Provisioning & DB Binding (`CR-KMS-001/003/APR-SQL-04`)**|Verification-key provisioning uses only the `sec_trust_anchor_owner`-owned `SECURITY DEFINER`, fixed-`search_path` functions via `svc_kms_registry_login` → `kms_registry_provisioner` (execute-only; zero runtime/worker table privileges; public material only, never private keys). Duplicate local registration is an existence-only documented no-op under approved `DEC-04` Option A with explicit warning `"Stored public-key equality was NOT verified"`. PostgreSQL evidence verification requires expected `requestId` canonical lowercase UUIDv7 binding and `responseStatus = 'SUCCEEDED'`; transition functions accept `p_request_id` and enforce `CR-KMS-002` effective-time guards (`cancel_kms_deletion_for_legal_hold` strictly before with idempotent `ALREADY_CANCELLED`; `record_kms_cancellation_failed_key_destroyed` at/after) with zero mutation on reject. Approved `APR-SQL-04` Stage B `009` adds `app_owner`-owned `internal_maintenance.kms_pending_operations` durable pending/retry state with RLS, zero direct table grants to runtime/maintenance roles, and 9 `SECURITY DEFINER` functions with fixed `search_path = pg_catalog, pg_temp`, execute-only to `app_maintenance`, bounded retry (`KMS_THROTTLED`/`KMS_UNAVAILABLE`, `next_attempt_at > NOW()`, dead-letter at `attempt_count >= max_attempts`), and fresh-UUID retry/reconciliation claims within due/status/attempt bounds; audit `003` asserts the full contract.|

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

Aligned with the 4-stage CI pipeline in Document 4.3 (v1.8) and Document 4.5 (v1.3):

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

- **[ ] Security/Database Engineering Approval Required** for `db/migrations/stage-a-security/**`, `db/bootstrap/**`, `db/runner/**`, `infra/kms-local/**`, `infra/docker/kms-local.Dockerfile`, `infra/docker-compose.yml`, `apps/kms-worker/**`, `apps/maintenance-worker/**`, `packages/kms-adapter/**`, and `infra/redis/users.acl`/`users.acl.template`.

- **[ ] Database Engineering Approval Required** for `db/migrations/stage-b-app/**` (including `manifest.json`), `db/audits/sql/**`, and `docs/lock-order-inventory.yaml`.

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
|**Local KMS Co-Location / Production Divergence (`P4-C06`)**|Medium|High|`CR-KMS-006` D1 accepts local-dev-only single-process risk with `KMS_ENV=local-dev-only` fail-closed and per-workload token allowlists only; staging/production use banned; Stage 4 real external KMS contract and trust-boundary separation tests remain mandatory; `P4-C06` stays **OPEN**.|
|**KMS Failure-Envelope Misuse as PostgreSQL Evidence**|Low|High|Separate strict schemas and startup/code separation; PostgreSQL verifier requires `responseStatus='SUCCEEDED'` and canonical `requestId` binding and rejects failure envelopes; negative tests assert zero DB mutation.|
|**KMS Replay Cache Unavailable (Redis Error/ACL)**|Low|High|Startup TTL floors (`305s`/`905s`, defaults `600s`/`1200s`); atomic `SET NX EX` only after verification and before KMS/DB; any Redis error/timeout/ACL denial fails closed with zero KMS call/DB mutation/retry and no memory/disk fallback.|
|**Stage B KMS Migration Blocked on Missing Baseline SQL (P1)**|High (current)|High|Manifest entries `001`–`006` remain `sha256:null`/`BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; runner fails closed exit 2; never fabricate SQL; materialize verbatim from approved frozen baselines under W0-D2 (`APR-W0D2-01`) before Stage B `008`/`009` runtime verification and audits `002`/`003`.|
|**Corrective Edits Not Runtime Re-Verified (`S3-01`–`S3-18` / `WP-06`)**|High (current)|High|`WP-01`–`WP-05` corrective changes were statically checked only; prior runtime evidence predates corrections. `WP-06` runtime re-verification is `NOT RUN/BLOCKED` pending explicit `APR-RUN-01`; Stage 3 implementation remains **NOT ACCEPTED** and independent re-review is required.|

### 7. Phase 4 Implementation Preparation Status (Corrective Reconciliation)

|**Document**|**Title**|**Version**|**Status**|
|---|---|---|---|
|**4.1**|Implementation Strategy|v1.1|**APPROVED — FROZEN**|
|**4.2**|Repository Architecture|v1.3|**APPROVED — FROZEN** under `APR-FRZ-01` (corrective revision); Stage 3 implementation **NOT ACCEPTED**, runtime re-verification **NOT RUN/BLOCKED**, independent re-review required|
|**4.3**|Local & CI Environment Blueprint|v1.8|**APPROVED — FROZEN** under `APR-FRZ-01` (corrective revision); Stage 3 implementation **NOT ACCEPTED**, runtime re-verification **NOT RUN/BLOCKED**, independent re-review required|
|**4.4**|Migration & Database Bootstrap Runbook|v1.10|**APPROVED — FROZEN** under `APR-FRZ-01` (corrective revision); Stage 3 implementation **NOT ACCEPTED**, runtime re-verification **NOT RUN/BLOCKED**, independent re-review required|
|**4.5**|Verification & Test Harness Plan|v1.3|**APPROVED — FROZEN** under `APR-FRZ-01` (corrective revision); Stage 3 implementation **NOT ACCEPTED**, runtime re-verification **NOT RUN/BLOCKED**, independent re-review required|
|**4.6**|Coding Standards, Contract Generation & PR Gate Checklist|v1.4|**APPROVED — FROZEN** under `APR-FRZ-01` (corrective revision); Stage 3 implementation **NOT ACCEPTED**, runtime re-verification **NOT RUN/BLOCKED**, independent re-review required|

All six Phase 4 Implementation Preparation documents remain **APPROVED — FROZEN**; Docs 4.2–4.6 received versioned corrective revisions under explicit user approval (`APR-FRZ-01` / `PLAN-W0-KMS-S3-REMEDIATION-001`). This document approval/freeze is distinct from Stage 3 acceptance: Stage 3 implementation remains **NOT ACCEPTED**, corrective runtime re-verification is **NOT RUN/BLOCKED**, and independent re-review is required. Frozen `DB-CHG-007 v1.4.8`, Stage A/B `007` files, and `infra/redis/users.acl.template` were not modified; versioned Stage A/B `008`, approved `APR-SQL-04` Stage B `009`, and addendum `DB-CHG-007-v1.4.9-kms-addendum.md` v1.4.10 record the contract. The corrective work stops at `W0-D2-baseline` before `WP-06`; baseline `001`–`006` recovery/materialization (`APR-W0D2-01`) and runtime verification (`APR-RUN-01`) are not authorized. `P4-C06` and `W0-D1-OPEN-002`/`W0-D1-OPEN-003` remain open; W0-D1 acceptance `BLOCKED`; Final Gate 2 `PENDING`.

> **Consistency Clarifications:** For `P4-C02` (acquire shared advisory lock **before** recomputing live catalog fingerprint per Doc 4.4 v1.10) and `P4-C03` (CI Stage 4 reserved for release/staging sweeps vs. PR merge gates), see [open-questions.md](../09-project-management/open-questions.md).

---

## Related Documents

- [phase-4-implementation-strategy.md](phase-4-implementation-strategy.md) (Doc 4.1 v1.1)
- [repository-and-service-architecture.md](repository-and-service-architecture.md) (Doc 4.2 v1.3)
- [local-and-ci-environment-blueprint.md](local-and-ci-environment-blueprint.md) (Doc 4.3 v1.8)
- [database-bootstrap-and-migration-runbook.md](database-bootstrap-and-migration-runbook.md) (Doc 4.4 v1.10)
- [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md) (Doc 4.5 v1.3)
- [DB-CHG-007-v1.4.9-kms-addendum.md](../04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md) (v1.4.10 corrective addendum)
- [kms-local-service-specification.proposed.md](kms-local-service-specification.proposed.md) (corrective implementation record; Stage 3 NOT ACCEPTED; runtime re-verification NOT RUN/BLOCKED)
- [client-and-realtime-integration-design.md](../04-system-design/frontend/client-and-realtime-integration-design.md)
