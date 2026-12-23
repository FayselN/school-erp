# Architecture Rules

**Derived From:** [`docs/03-system-architecture/phase-3-architecture-baseline.md`](../../docs/03-system-architecture/phase-3-architecture-baseline.md), [`docs/05-implementation/repository-and-service-architecture.md`](../../docs/05-implementation/repository-and-service-architecture.md)  
**Last Updated:** 2026-12-23

---

## Modular Monolith Boundaries (`TC-001`, `TC-008`)

1. All 18 logical modules reside inside **one NestJS 12 Modular Monolith** (`apps/api`) — never split into ad-hoc microservices.
2. **Acyclic Graph:** Zero circular dependencies between modules (`eslint-plugin-boundaries` enforced in CI).
3. **No Cross-Module Table/Repo Access:** Modules import only from `src/kernel/`, `src/shared/`, `packages/*`, or another module's explicitly exported `*.facade.ts` / service facade.
4. **Intentional Facades:** Facades expose domain operations, never raw Drizzle repositories or table objects.
5. **Zero Business Logic in `src/shared/`:** Restrict `src/shared/` strictly to technical infrastructure (DB pool, `UnitOfWork`, outbox, queue, events, security, observability, adapters).
6. **Workflow Ownership (Module 14):** Coordinates deterministic rules/approvals and emits events; never directly mutates another module's authoritative tables (e.g., `SemesterRoster.status`).
7. **Reporting Ownership (Module 18):** Strictly read-only against authoritative business tables.

## Standard NestJS Request Lifecycle

Authenticated tenant routes **must** execute in this exact order:

`JwtAuthGuard` → `TenantResolutionGuard` → `PreTransactionPermissionGuard` → `UnitOfWorkInterceptor` → `Controller / Service`

- Never execute tenant queries outside `UnitOfWorkInterceptor`.
- `UnitOfWorkService` propagates W3C `traceparent` into `outbox_events` and BullMQ payloads.

## Process & Service-Identity Isolation (`4.2-01`)

Keep separate entrypoints, containers, credentials, and connection pools for:
`apps/api` (`svc_api_login`), `apps/worker` (`svc_worker_login`), `apps/maintenance-worker` (`svc_maintenance_login`), `apps/outbox-relay` (`svc_outbox_relay_login`), and `apps/kms-worker` (`svc_kms_worker`, **no PostgreSQL login**).

## Locked Runtime Versions

- **Node.js:** `22.12+ LTS` (authoritative; do not use `Node.js 26`).
- **PostgreSQL:** `18` (`pgsodium`, `pgaudit`, native `uuidv7()`).
- **Flutter / Dart:** Target `Flutter 3.50 / Dart 3.14` (min `Flutter 3.27+`, `P4-C01`).
