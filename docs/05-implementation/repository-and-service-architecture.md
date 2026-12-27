# Phase 4: Implementation Preparation — Document 4.2: Repository Architecture (v1.3)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 4 — Implementation Preparation (Document 2 of 6)  
**Last Updated:** 2026-12-26

**Version:** 1.3 (Supersedes v1.2; corrective reconciliation under `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01`; Stage 3 implementation remains NOT ACCEPTED)

**Status:** **APPROVED — FROZEN** (v1.3 corrective revision approved under `APR-FRZ-01`; this document status is separate from Stage 3 implementation acceptance — Stage 3 implementation is **NOT ACCEPTED**, runtime re-verification is **NOT RUN/BLOCKED**, and independent re-review is required)

> **Gate Boundary Notice:** All Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), and Document 4.1 (v1.1) baselines are **APPROVED — FROZEN** and are not reopened here. Gate 2 Runtime Verification remains **PENDING**. No application code is written until all six Phase 4 preparation documents are reviewed and approved. Stage 3 corrective implementation is static-checked only; runtime re-verification is **NOT RUN/BLOCKED** (see `.agent/tasks/evidence/w0-kms-stage3/`).

## Revision History (v1.0 → v1.3)

|**Finding**|**Resolution Applied**|
|---|---|
|**4.2-01**|Separated ordinary background workers (`svc_worker_login`) and maintenance workers (`svc_maintenance_login`) into independent runtime entrypoints, containers, deployment manifests, credentials, and connection pools (`apps/worker` vs. `apps/maintenance-worker`); codified the 4-component process-level identity boundary table, credential-isolation rules, and CI/deployment identity verification.|
|**v1.2 — KMS Stage 3 (`CR-KMS-004` F1 / `CR-KMS-006` D1)**|Recorded the local-dev-only `infra/kms-local/` service location and single-process key co-location exception (`CR-KMS-006` D1; `KMS_ENV=local-dev-only` fail-closed; staging/production banned; `P4-C06` remains open), authenticated local-only `GetPublicKey` public-key distribution with memory cache (never Redis/private-key export), and updated package/worker isolation and migration layout references. Stage 3 implementation verified only within scoped evidence; independent review/acceptance remains pending and Final Gate 2 remains pending.|
|**v1.3 — Corrective Reconciliation (`PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01`)**|Reconciled repository/migration layout after validated findings `S3-01`–`S3-18`: recorded `DEC-01` Option 1 approved fresh-install order (`Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`), contiguous Stage B manifest `001`–`009` with P1 blocker on `001`–`006`, approved `APR-SQL-04` Stage B `009` durable maintenance pending/retry state, audits `001`–`003`, phase-aware runners, and bounded public-key cache. Document approval/freeze under `APR-FRZ-01` is separate from Stage 3 acceptance: Stage 3 implementation remains **NOT ACCEPTED**, runtime re-verification is **NOT RUN/BLOCKED**, and independent re-review is required.|

## 1. Repository Strategy & Requirement Provenance

The platform uses a single polyglot monorepo (`pnpm` workspaces + Turborepo for TypeScript/NestJS/Next.js, with a dedicated `apps/mobile` Flutter/Dart workspace and `db/` SQL/migration workspace). A monorepo keeps OpenAPI 3.1 contracts, RFC 8785 JCS test vectors, and database migrations version-locked in the same commit without cross-repo synchronization overhead.

|**Provenance Category**|**Repository Design Implications**|
|---|---|
|**Research-Based Requirements**|Dedicated `packages/i18n` for Amharic/English/local-language `messageKey` dictionaries; isolated `apps/mobile` Flutter workspace for offline-first attendance/sync; dedicated `db/policies/` and compliance audit paths for Ethiopian statutory vs. operational retention separation.|
|**Practitioner-Validated Requirements**|Physical directory separation between `db/stage-a-security/` (`svc_sec_anchor_login`) and `db/stage-b-app/` (`svc_migrator_login`); process- and container-level separation of `apps/worker` (`svc_worker_login`), `apps/maintenance-worker` (`svc_maintenance_login`), `apps/outbox-relay` (`svc_outbox_relay_login`), and `apps/kms-worker` (`svc_kms_worker`); checked-in `packages/contracts/` + `packages/jcs-vectors/` for CI drift gates; checked-in `docs/lock-order-inventory.yaml` (G2-04).|

## 2. Top-Level Directory Structure
school-platform/
├── apps/
│   ├── api/                    # NestJS 12 modular monolith (svc_api_login) + Socket.IO gateway
│   ├── worker/                 # Ordinary BullMQ background workers (svc_worker_login)
│   ├── maintenance-worker/     # Privileged maintenance & offboarding jobs (svc_maintenance_login)
│   ├── outbox-relay/           # Transactional outbox relay process (svc_outbox_relay_login)
│   ├── kms-worker/             # Isolated Ed25519 KMS signing & disposition worker (svc_kms_worker)
│   ├── web/                    # Next.js web application (Admin, Staff, Guardian portals)
│   └── mobile/                 # Flutter mobile application (offline queue, sequence catch-up)
├── packages/
│   ├── contracts/              # Generated OpenAPI 3.1 spec, TS/Dart DTOs, RFC 9457 ProblemDetails
│   ├── jcs-vectors/            # Shared RFC 8785 JCS canonicalization & fingerprint test vectors
│   ├── kms-adapter/            # Provider-independent KMS interface + staging AWS KMS adapter
│   ├── i18n/                   # Shared messageKey catalogs (en, am)
│   └── tsconfig/               # Shared strict TypeScript & ESLint boundary configs
├── db/
│   ├── bootstrap/              # Cluster-level role & extension bootstrap (pgsodium, roles)
│   ├── migrations/
│   │   ├── stage-a-security/   # Executed strictly as svc_sec_anchor_login -> sec_trust_anchor_owner
│   │   └── stage-b-app/        # Executed strictly as svc_migrator_login -> app_owner
│   ├── audits/                 # Read-only catalog & privilege audit SQL (DB-CR22..30, R1-A..H)
│   └── seeds/                  # Deterministic dev/test fixtures & starting-fingerprint snapshots
├── tests/
│   ├── db-verification/        # PG 18 migration, privilege, RLS & lock-concurrency harnesses
│   ├── integration/            # API/Worker/Outbox suites (ST-1..7, P2/P3/P4-ALIGN, INT-ST1..49)
│   └── ops-dr/                 # PITR IDENTIFY_SYSTEM, S3 Object Lock & KMS sandbox drills (OPS-ST1..13)
├── infra/                      # Terraform/IaC, Docker Compose (local/CI PG 18 + Redis + MinIO)
│   └── kms-local/              # Local-dev-only KMS stub service (CR-KMS-006 D1; never staging/production)
├── docs/
│   ├── baselines/              # Frozen Phase 2, Phase 3 & Phase 4 prep documents
│   └── lock-order-inventory.yaml # Single source of truth for explicit, trigger & FK locks (G2-04)
└── .github/workflows/          # CI pipelines (lint, contract-drift, PG 18 verification, builds)

## 3. Application & Module Boundaries

### 3.1 `apps/api` (NestJS 12 Modular Monolith)

Structured into a thin core kernel and isolated domain modules matching Activity 3.3.3 Parts 1–4:

- `src/kernel/`**:** `JwtAuthGuard`, `TenantResolutionGuard` (calls bounded `auth.resolve_tenant_membership`), `PreTransactionPermissionGuard` (in-memory fast-fail only), `UnitOfWorkInterceptor` (`BEGIN` + `app.current_tenant_id` + `app.context_proof`), RFC 9457 exception filter, idempotency & JCS recovery-token service.

- **Domain Modules:** `src/modules/iam/` (Part 1) · `src/modules/admissions/` & `src/modules/finance/` (Part 2) · `src/modules/academics/` & `src/modules/attendance/` (Part 3) · `src/modules/comms/`, `src/modules/ai/`, & `src/modules/exports/` (Part 4).

- **Boundary Rule:** Domain modules may import from `src/kernel/` and `packages/*`, never directly from another domain module's internal repository/table layer. Cross-domain coordination uses explicit module service facades or transactional `outbox_events`.

### 3.2 Worker & Service-Identity Isolation (4.2-01)

All background and security-sensitive workloads run as independent processes and containers with dedicated runtime entrypoints, deployment configurations, secret mounts, and database connection pools. They may share common internal libraries and the monorepo build system where appropriate, but never share runtime credentials or execution processes:

|**Component**|**Repository Target**|**Required Identity Boundary**|
|---|---|---|
|**Ordinary background workers**|`apps/worker`|Separate process/container using `svc_worker_login`.|
|**Maintenance workers**|`apps/maintenance-worker`|Separate process/container using `svc_maintenance_login`.|
|**Outbox relay**|`apps/outbox-relay`|Separate process/container using `svc_outbox_relay_login`.|
|**KMS worker**|`apps/kms-worker`|Separate process/container using `svc_kms_worker`.|

**Mandatory Isolation Rules:**

- Ordinary workers (`apps/worker`) must never receive `svc_maintenance_login` credentials or mount maintenance secrets.

- Maintenance jobs (e.g., tombstone pruning, closed-tenant pseudonymization, legal-hold/disposition transitions) must not be registered or executable through the ordinary worker's runtime identity.

- `apps/kms-worker` (`svc_kms_worker`) remains strictly isolated from `apps/api`, `apps/worker`, and `apps/maintenance-worker`, importing only `packages/kms-adapter` and `packages/jcs-vectors` and holding exclusive runtime access to the external KMS/Vault Ed25519 signing key. It has no PostgreSQL driver or DB credentials, and receives maintenance request-verification public keys only via the authenticated local-only `GetPublicKey` helper in local development (memory `kid` cache) or the read-only deployment/Vault bundle in staging/production—never via Redis.
- `apps/maintenance-worker` holds the maintenance request-signing identity and verifies KMS response/evidence signatures via the local-only `GetPublicKey` helper (local development) or read-only deployment/Vault bundle (staging/production); failure envelopes are worker-facing only and are never passed to PostgreSQL as evidence.
- **Local-dev-only KMS co-location exception (`CR-KMS-006` D1):** `infra/kms-local/` is a local-development/CI-only single-process stub that holds ephemeral maintenance request-signing, KMS evidence-signing, and simulated target keys in memory with distinct per-workload bearer tokens. It is not a production trust-boundary design, must fail closed unless `KMS_ENV=local-dev-only`, and must never be used or claimed in staging/production; `P4-C06` remains **OPEN** until Stage 4 real-provider parity proof.

- CI and deployment manifests (Docker Compose, Terraform/IaC) must explicitly validate the database login role and secret binding assigned to each process/container at build and startup time, and reject forbidden cross-service environment variables/drivers.

## 4. Database & Migration Layout (`db/`)

- **Strict Two-Stage Separation:**

    - `db/migrations/stage-a-security/` contains only security-anchor DDL: the verbatim frozen `007_db_chg_007_stage_a.sql` and versioned `008_db_chg_007_stage_a_kms_provisioning.sql` (KMS provisioning/verifier contract, corrective strictness/ACL updates under `WP-02`). CI enforces that only `svc_sec_anchor_login` runs files in this directory (`sec_trust_anchor_owner`).

    - `db/migrations/stage-b-app/` contains the ordered manifest-governed migrations `001_activity_3_2_base.sql` through `009_db_chg_007_stage_b_maintenance_state.sql` (versioned Stage B KMS transition contract `008` plus approved `APR-SQL-04` durable maintenance pending/retry state `009`). CI enforces that only `svc_migrator_login` runs files in this directory (`app_owner`). Approved `DEC-01` Option 1 fresh-install order is `Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`; phase-aware runners enforce the split. Baseline `001`–`006` remain prerequisite P1/W0-D2 `BLOCKED` until approved frozen SQL is materialized verbatim; never fabricate SQL.

    - `db/bootstrap/` provisions cluster extensions/schemas and the role hierarchy including the tenth login `svc_kms_registry_login` → `kms_registry_provisioner` (`CR-KMS-003` Option E1b; bootstrap `004` supports secret-file `KMS_REGISTRY_DB_PASSWORD_FILE` with fail-closed both-set rejection and env fallback). `db/audits/` includes E1b provisioning (`001`), verifier/transition (`002`), and maintenance-state (`003`) contract audits.

- **Raw SQL Integrity:** Every `.sql` file is stored as raw, unescaped PostgreSQL 18 SQL and linted via `psql -v ON_ERROR_STOP=1` in CI—preventing Markdown/escaping defects before execution.

- **Immutable Migrations:** Once a migration file is merged and verified, it is never edited in place; subsequent changes require a new versioned `DB-CHG-NNN` file.

## 5. Shared Contract & Codegen Boundaries

- **Single Source of Truth:** `apps/api` emits the canonical OpenAPI 3.1 specification into `packages/contracts/openapi.json`.

- **Generated Clients:** TypeScript types/SDK (`apps/web`) and Dart/Flutter models (`apps/mobile`) are generated from `packages/contracts/openapi.json`.

- **CI Drift Gate:** Any PR that modifies an endpoint, DTO, `ProblemDetails.errors[]`, or `TOMBSTONE_ONLY` / `409` response without regenerating `packages/contracts/` fails CI automatically.

- **Shared JCS Vectors:** `packages/jcs-vectors/` stores canonical JSON + conditional-header fingerprint test cases consumed by both `apps/api` (Jest) and `apps/mobile` (Flutter test) to guarantee identical SHA-256 request fingerprints across platforms.

## 6. CODEOWNERS & Protection Rules (Lightweight Governance)

- `db/migrations/stage-a-security/**`, `db/bootstrap/**`, `apps/kms-worker/**`, `apps/maintenance-worker/**`, and `packages/kms-adapter/**` require Security/Database Engineering review before merge.

- `db/migrations/stage-b-app/**` and `docs/lock-order-inventory.yaml` require Database Engineering review.

- `packages/contracts/**` requires Backend + Client review when breaking or additive API changes occur.

## 7. Implementation-Stage Risks & Mitigations

|**Risk**|**Likelihood**|**Impact**|**Practical Mitigation**|
|---|---|---|---|
|**Accidental Cross-Module Imports in NestJS Monolith**|Medium|Medium|Enforce module-boundary ESLint rules (`eslint-plugin-boundaries`) in CI from Wave 0.|
|**Polyglot CI Slowdown (Node + Flutter + PG 18)**|Medium|Low|Use Turborepo/path-filtered CI triggers so Flutter builds run on `apps/mobile` or `packages/contracts` changes, while PG 18 DB suites always run on `db/` or `apps/api` changes.|
|**Worker Credential or Job-Routing Bleed (4.2-01)**|Low|High|Enforce separate Dockerfiles, BullMQ queue prefixes, and startup role-identity assertions (`SELECT current_user`) per container; verify in OPS-ST6.|
|**Local KMS Co-Location / Staging Divergence (`P4-C06`)**|Medium|High|`CR-KMS-006` D1 accepts local-dev-only single-process co-location risk with `KMS_ENV=local-dev-only` fail-closed and no production-parity claim; Stage 4 real external KMS contract tests and production trust-boundary separation remain mandatory and `P4-C06` stays **OPEN**.|
|**Stage B KMS Migrations Blocked on Missing Baseline SQL (P1)**|High (current)|High|Manifest entries `001`–`006` remain `sha256:null`/`BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; Stage B runner fails closed without fabricating SQL; materialize `001`–`006` verbatim under separate `APR-W0D2-01`/W0-D2 authorization before Stage B `008`/`009` runtime verification and audits `002`/`003`.|

---

## Related Documents

- [phase-4-implementation-strategy.md](phase-4-implementation-strategy.md) (Doc 4.1 v1.1)
- [local-and-ci-environment-blueprint.md](local-and-ci-environment-blueprint.md) (Doc 4.3 v1.8 — runtime process & identity matrix)
- [wave-0-deliverable-1-scaffold.md](wave-0-deliverable-1-scaffold.md) (Wave 0 Deliverable 1)
- [coding-standards-and-contract-generation.md](coding-standards-and-contract-generation.md) (Doc 4.6 v1.4)
- [DB-CHG-007 v1.4.9 KMS Addendum](../04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md) (v1.4.10 corrective addendum)
- [kms-local-service-specification.proposed.md](kms-local-service-specification.proposed.md) (Stage 3 corrective implementation record; §18/§19 history preserved; Stage 3 NOT ACCEPTED; runtime re-verification NOT RUN/BLOCKED)
