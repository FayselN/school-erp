# Context: System Architecture

**SSOT:** [`docs/03-system-architecture/phase-3-architecture-baseline.md`](../../docs/03-system-architecture/phase-3-architecture-baseline.md), [`docs/05-implementation/repository-and-service-architecture.md`](../../docs/05-implementation/repository-and-service-architecture.md)  
**Last Updated:** 2026-12-23

- **Architecture Style:** Single **NestJS 12 Modular Monolith** (`apps/api`) housing 18 logical modules across 6 domains, backed by one PostgreSQL 18 database with strict ownership and RLS boundaries.
- **Standard Module Layout:** `domain/`, `application/`, `infrastructure/`, `presentation/`, `*.module.ts`, `*.facade.ts`.
- **Cross-Module Calls:** Exported facades or domain events only; acyclic dependency graph enforced by `eslint-plugin-boundaries`.
- **Transactional Outbox (`ADR-006`):** Domain write + `outbox_events` commit atomically; publisher claims via `FOR UPDATE SKIP LOCKED` + `claim_token` + 5-min lease (batch <= 100); workers heartbeat every 30s with fenced updates.
- **Independent Runtime Processes (`4.2-01`):** `apps/api`, `apps/worker`, `apps/maintenance-worker`, `apps/outbox-relay`, `apps/kms-worker` (no DB login).
- **ADR Register:** `ADR-001`–`ADR-014` in `phase-3-architecture-baseline.md`.
