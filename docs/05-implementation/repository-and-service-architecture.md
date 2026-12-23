# Phase 4: Implementation Preparation — Document 4.2: Repository Architecture (v1.1)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 4 — Implementation Preparation (Document 2 of 6)  
**Last Updated:** 2026-12-23

**Version:** 1.1 (Supersedes v1.0; closes Finding 4.2-01)

**Status:** APPROVED — FROZEN

> **Gate Boundary Notice:** All Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), and Document 4.1 (v1.1) baselines are **APPROVED — FROZEN** and are not reopened here. Gate 2 Runtime Verification remains **PENDING**. No application code is written until all six Phase 4 preparation documents are reviewed and approved.

## Revision History (v1.0 → v1.1)

|**Finding**|**Resolution Applied**|
|---|---|
|**4.2-01**|Separated ordinary background workers (`svc_worker_login`) and maintenance workers (`svc_maintenance_login`) into independent runtime entrypoints, containers, deployment manifests, credentials, and connection pools (`apps/worker` vs. `apps/maintenance-worker`); codified the 4-component process-level identity boundary table, credential-isolation rules, and CI/deployment identity verification.|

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

- `apps/kms-worker` (`svc_kms_worker`) remains strictly isolated from `apps/api`, `apps/worker`, and `apps/maintenance-worker`, importing only `packages/kms-adapter` and `packages/jcs-vectors` and holding exclusive runtime access to the external KMS/Vault Ed25519 signing key.

- CI and deployment manifests (Docker Compose, Terraform/IaC) must explicitly validate the database login role and secret binding assigned to each process/container at build and startup time.

## 4. Database & Migration Layout (`db/`)

- **Strict Two-Stage Separation:**

    - `db/migrations/stage-a-security/` contains only security-anchor DDL (e.g., `007_db_chg_007_stage_a.sql`). CI enforces that only `svc_sec_anchor_login` runs files in this directory.

    - `db/migrations/stage-b-app/` contains ordered schema migrations (`001_activity_3_2_base.sql` through `007_db_chg_007_stage_b.sql`). CI enforces that only `svc_migrator_login` runs files in this directory.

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

---

## Related Documents

- [phase-4-implementation-strategy.md](phase-4-implementation-strategy.md) (Doc 4.1 v1.1)
- [local-and-ci-environment-blueprint.md](local-and-ci-environment-blueprint.md) (Doc 4.3 v1.6 — runtime process & identity matrix)
- [wave-0-deliverable-1-scaffold.md](wave-0-deliverable-1-scaffold.md) (Wave 0 Deliverable 1)
- [coding-standards-and-contract-generation.md](coding-standards-and-contract-generation.md) (Doc 4.6 v1.2)
