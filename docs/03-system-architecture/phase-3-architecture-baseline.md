# Phase 3 — System Architecture Baseline

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 3 — System Design  
**Version:** 1.2 (Reconciled with Activity 3.2 v1.4.1, Activity 3.3.1–3.3.3, DB-CHG-007 v1.4.8)  
**Status:** APPROVED — FROZEN (Architecture frozen; Gate 2 runtime verification PENDING)  
**Last Updated:** 2026-12-23  
**Source Baseline:** Activity 3.1 v1.2; Activity 3.2 v1.4.1 (incl. `DOM-CHG-001`, `DB-CHG-002`); Activity 3.3 revisions 3.3.1–3.3.2 v1.1.2, 3.3.3 Part 1 v1.4.7, 3.3.3 Part 2 v1.3.2  
**Supplementary Artifacts:** `DB-CHG-003` (admissions/finance schema) and `DB-CHG-007 v1.4.8` (final migration artifact)

---

## 1. Purpose and Scope

This document consolidates the macro-architectural decisions and engineering boundaries established in Phase 3. It is the **Single Source of Truth** for the technology stack, modular monolith layout, boundary rules, cross-cutting architecture patterns, and `ADR-001`–`ADR-014` register. It does not certify that database migrations or runtime verification suites have been executed.

## 2. Architecture Style

The v1 platform is a **Modular Monolith**, not a collection of microservices. All 18 logical modules reside in one deployable backend application sharing a PostgreSQL 18 database while retaining explicit ownership boundaries:

- Explicit module facades (`*.facade.ts`) for cross-module business operations.
- Domain events and a PostgreSQL transactional outbox for asynchronous coordination.
- Shared background-job infrastructure (Redis/BullMQ) for execution, retries, scheduling, and monitoring.
- External adapters isolating third-party systems.
- Read-only reporting access to authoritative module data (Module 18).
- PostgreSQL as the durable source of truth for business records and persisted collaboration data.

The Workflow Engine (Module 14) coordinates deterministic processes and approval state machines; it must not directly mutate tables owned by other business modules.

## 3. Technology Baseline

| Layer / Concern | Selected Technology | Rationale, Conditions & Notes |
| --- | --- | --- |
| **Core Backend** | NestJS 12, TypeScript, Fastify, **Node.js 22.12+ LTS** | Modular Monolith enforcing `@Module()` encapsulation across 18 modules (`NFR-001`, `TC-001`). *(Authoritative locked Node.js version; see [open-questions.md](../09-project-management/open-questions.md) regarding a stray `Node.js 26 LTS` note in raw `revision-3.3-part2`.)* |
| **Primary DB & Vector Store** | PostgreSQL 18 + `pgvector` | Native `uuidv7()`, RLS (`BR-001`, `NFR-005`), `UNIQUE NULLS NOT DISTINCT` (`BR-011`), ACID ledgers (`BR-012`). Validate `pgvector` extension and benchmark filtered HNSW on target host. |
| **ORM & Migrations** | Drizzle ORM *(selected over Prisma)* | SQL-first TypeScript ORM with composite FK, custom index, transaction-bound `set_config` RLS, and raw SQL support. |
| **Async Jobs & Outbox** | PostgreSQL Transactional Outbox + Redis 7 + BullMQ | Eliminates dual-write failures (`ADR-006`). BullMQ manages retries/DLQs (`NFR-002`); business idempotency persisted in PostgreSQL (`BR-011`, `BR-012`). |
| **Web Application** | Next.js, React, TypeScript, Tailwind CSS, `next-intl` | EN/AM/Afaan Oromo i18n (`NFR-007`), dual EC/GC calendar formatting (`FR-ERP-004`), OpenAPI-generated TS client. |
| **Mobile Application** | **Flutter 3.50 / Dart 3.14** *(min baseline: Flutter 3.27+ per `P4-C01`)* | Versions pinned in `.fvmrc` and `pubspec.yaml`; consumes OpenAPI-generated Dart/Dio SDK (`ADR-004`). |
| **API Contract** | OpenAPI 3.1.0 | Generates TypeScript (`apps/web/src/generated/api/`) and Dart/Dio (`apps/mobile/lib/generated/api/`) clients in CI. |
| **Real-Time** | Socket.IO with Redis Adapter | Delivery channel only; PostgreSQL remains persistence authority (`ADR-011`). |
| **AI / OCR Processing** | Provider-agnostic adapters; optional Python/FastAPI worker | ACL revalidation (`BR-015`), PII pseudonymization (`FR-AI-009`), token/cost governance (`FR-AI-008`), EN/AM Ge'ez OCR. |
| **Documents / Reports** | Playwright (Headless Chromium) + ExcelJS | Dedicated BullMQ worker; reliable Amharic Ge'ez (Fidel) PDF shaping; `.xlsx`/`.csv` MoE NSID & EMIS exports (`FR-ERP-010`). |
| **Object Storage** | S3-compatible abstraction (R2 / S3 / MinIO) | Provider finalized in `ADR-010`; versioned exam papers, scanned policy photos, exports. |
| **Packaging & Observability** | Docker, OpenTelemetry, Pino JSON logs, error monitoring | Environment parity (`NFR-009`, `TC-004`), W3C `traceparent` propagation, `/health` probes (`NFR-004`). |

## 4. Logical Module Architecture (6 Domains, 18 Modules)

| Domain | Modules & Folder Names |
| --- | --- |
| **1. Core School Management** | 1 `students/`, 2 `staff-hr/`, 3 `academics/`, 4 `attendance/`, 5 `guardians/`, 6 `finance/` |
| **2. School Operations & Collaboration** | 7 `collaboration/`, 8 `events/` *(v1.1+)*, 9 `transport/`, 10 `facilities/` *(EMIS in v1.0; equipment/maintenance v1.1)*, 11 `partnerships/` *(v1.1+)* |
| **3. Knowledge & AI Intelligence** | 12 `knowledge/`, 13 `ai-assistant/` |
| **4. Workflow Automation & Integration** | 14 `workflow/`, 15 `notifications/` |
| **5. Reporting, Analytics & Compliance** | 18 `reporting/` *(read-only facades + Excel/PDF generators)* |
| **6. Platform Administration & Governance** | 16 `iam/`, 17 `tenancy/` |

For full entity ownership and business rules (`BR-001`–`BR-016`), see [conceptual-domain-model-and-business-rules.md](../02-domain-analysis/conceptual-domain-model-and-business-rules.md).

## 5. Standard Module Structure

```text
src/
├── modules/
│   ├── <module>/                  # Repeated for all 18 logical modules
│   │   ├── domain/                # Entities, value objects, domain rules, versioned events
│   │   ├── application/           # Commands, queries, use-case services
│   │   ├── infrastructure/        # Drizzle repositories, module-specific mappers
│   │   ├── presentation/          # HTTP controllers, DTOs, OpenAPI decorators
│   │   ├── <module>.module.ts     # NestJS DI wiring
│   │   └── <module>.facade.ts     # Explicit public interface (intentional ops only)
├── shared/                        # Cross-cutting infrastructure ONLY (zero business logic)
│   ├── database/                  # Drizzle pool, UnitOfWork + RLS context runner
│   ├── outbox/                    # Transactional outbox writer & publisher
│   ├── queue/                     # BullMQ connection, worker base classes, DLQ config
│   ├── events/                    # Typed internal event bus & versioned event contracts
│   ├── security/                  # JWT auth, composite RBAC guards, EncryptionService
│   ├── observability/             # OpenTelemetry, Pino logger, health probes
│   └── adapters/                  # Provider-agnostic interfaces (Telegram, Verify, AI/OCR)
└── main.ts
```

## 6. Module Boundary Enforcement (`TC-008`)

CI enforces:

1. Acyclic module dependency graph (no circular dependencies).
2. Zero cross-module table access or repository imports.
3. Cross-module calls occur through exported `*.facade.ts` or domain events.
4. Facades expose intentional business operations, never raw repositories.
5. `src/shared/` contains zero business logic.

## 7. Cross-Cutting Architecture Patterns

### 7.1 Transactional Outbox and Background Jobs (`ADR-006`)

A business change and its outbox event commit in the same PostgreSQL transaction. The outbox publisher claims events with `FOR UPDATE SKIP LOCKED`, a fresh `claim_token`, a **five-minute lease**, and batches of up to **100 events**; commits the claim before publishing to Redis/BullMQ; and marks an event `PUBLISHED` only when `event_id`, `claim_token`, and `status = 'PROCESSING'` still match. Workers use lease heartbeats and fenced state updates.

`UnitOfWorkService` copies W3C `traceparent` context into every `outbox_events` row and BullMQ job payload. Sensitive data (credentials, raw FANs, closure peppers) must never be written to logs.

### 7.2 Real-Time Collaboration (`ADR-011`)

PostgreSQL stores persistent threads, messages, and unread state. Socket.IO with a Redis adapter provides delivery only, never durable storage. Clients reconnect using a last-seen message cursor and fetch missed data via REST.

### 7.3 External-System Isolation

Telegram, transaction-verification providers, AI/OCR providers, and object storage are accessed through adapters. External outages must not corrupt or roll back core ERP transactions. **PostgreSQL transactions must never remain open while waiting on external AI, OCR, Telegram, or transaction-verification providers.**

### 7.4 Reporting

Module 18 is read-only with respect to authoritative business tables. It consumes source-module facades or derived read views and generates exports; it does not duplicate or own operational source data.

## 8. Architecture Decision Record (ADR) Register (`/docs/adr/` — `TC-009`)

| ID | Decision / Title | Status | Mandatory Conditions / Scope |
| --- | --- | --- | --- |
| `ADR-001` | NestJS 12 Modular Monolith + Fastify | Accepted | Strict 18-module layout + CI boundary linting. |
| `ADR-002` | PostgreSQL 18 + Drizzle ORM + `pgvector` | Accepted (Conditional) | Validate `pgvector` on target host; benchmark filtered HNSW latency. |
| `ADR-003` | Redis + BullMQ Async Workers | Accepted (Conditional) | Paired with Transactional Outbox (`ADR-006`) and DB-persisted idempotency. |
| `ADR-004` | OpenAPI-Driven Client Contracts | Accepted | Pin OpenAPI 3.1.0; automate TypeScript (Next.js) and Dart (Flutter) SDK codegen in CI. |
| `ADR-005` | Field-Level Encryption (`StudentExternalId`) | Accepted (Conditional) | External KMS/vault keys, key rotation, AAD binding, log redaction, AI exclusion, immutable audit logs. |
| `ADR-006` | Transactional Outbox Pattern | Required | Outbox schema, claim-token publisher, lease recovery, retention. |
| `ADR-007` | Multi-Tenant RLS Enforcement Strategy | Required | `FORCE RLS`, `NOBYPASSRLS` role, `UnitOfWork` wrapper, worker context propagation. |
| `ADR-008` | Authentication & Session Management | Required | EdDSA JWTs, PostgreSQL-authoritative `refresh_token_families`, rotating refresh tokens, CSRF, Flutter secure storage. |
| `ADR-009` | API Versioning & Error Contract | Required | `/api/v1/...` URI versioning, RFC 9457 Problem Details error format. |
| `ADR-010` | Object Storage & File Access Strategy | Required | Provider selection, tenant-prefixed buckets, short-lived pre-signed URLs, retention. |
| `ADR-011` | Real-Time Messaging Architecture | Required | PostgreSQL persistence, Socket.IO + Redis adapter delivery, unread tracking, reconnect sync. |
| `ADR-012` | Deployment & Environment Strategy | Required | Dev / Staging / Production parity, secrets management, CI/CD pipelines. |
| `ADR-013` | Observability & Operational Monitoring | Required | OpenTelemetry traces/metrics, W3C `traceparent`, Pino logs, alerting, error tracking. |
| `ADR-014` | Database Migration & Backup Strategy | Required | Zero-downtime expand-and-contract Drizzle migrations, daily encrypted backups, 30-day retention, monthly restore tests (`NFR-010`). |

## 9. Performance and Workload Target (`NFR-003`, `NFR-006`)

Design benchmark workload (target, not measured production evidence):

- 50 active schools, 50,000 students, 500 concurrent active users.
- Traffic mix: 60% reads, 25% standard writes, 10% auth/session requests, 5% async job triggers.
- Target: synchronous CRUD **p95 <= 500 ms**.

## 10. Phase Status & Related Documents

Phase 2 v1.3 and Phase 3 Activities 3.1–3.5 are **APPROVED — FROZEN**. Gate 2 runtime verification remains **PENDING** (see [evidence-archival-and-gate-2-closure.md](../06-testing/evidence-archival-and-gate-2-closure.md)).

- [api-and-integration-specifications.md](../04-system-design/backend/api-and-integration-specifications.md)
- [admissions-and-finance-api-spec.md](../04-system-design/backend/admissions-and-finance-api-spec.md)
- [physical-database-design-and-migration.md](../04-system-design/database/physical-database-design-and-migration.md)
- [DB-CHG-003-admissions-finance-schema.md](../04-system-design/database/DB-CHG-003-admissions-finance-schema.md)
- [DB-CHG-007-v1.4.8-migration-specification.md](../04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md)
- [client-and-realtime-integration-design.md](../04-system-design/frontend/client-and-realtime-integration-design.md)
- [external-integrations-and-operations.md](../04-system-design/infrastructure/external-integrations-and-operations.md)
- [document-status-register.md](../10-documentation-management/document-status-register.md)
