# Context: Technology Stack

**SSOT:** [`docs/03-system-architecture/phase-3-architecture-baseline.md`](../../docs/03-system-architecture/phase-3-architecture-baseline.md#3-technology-baseline)  
**Last Updated:** 2026-12-23

| Layer | Locked Baseline | Notes |
| --- | --- | --- |
| Backend | **NestJS 12**, TypeScript, Fastify, **Node.js 22.12+ LTS** | Modular Monolith (`Node.js 22.12+ LTS` locked; ignore raw `Node.js 26` note) |
| Database | **PostgreSQL 18** (`pgsodium`, `pgaudit`, `pgvector`) | Native `uuidv7()`, forced RLS, composite FKs |
| ORM | **Drizzle ORM** | SQL-first; raw `.sql` migrations for Stage A/B |
| Async / Queues | PostgreSQL Transactional Outbox + **Redis 7** + **BullMQ** | Reference-only job payloads; DB-persisted idempotency |
| Pooling | **PgBouncer** (`edoburu/pgbouncer`, `SCRAM-SHA-256`, port `6432`) | Runtime API & ordinary worker only; bypass for migrations/maintenance/outbox/audit |
| Web | **Next.js**, React, TypeScript, Tailwind CSS, `next-intl` | OpenAPI-generated TS client (`apps/web/src/generated/api/`) |
| Mobile | **Flutter 3.50 / Dart 3.14** *(min `Flutter 3.27+`, `P4-C01`)* | Pinned in `.fvmrc` / `pubspec.lock`; OpenAPI Dart/Dio client (`apps/mobile/lib/generated/api/`) |
| API Contract | **OpenAPI 3.1.0** (`packages/contracts/openapi.json`) | RFC 9457 errors; RFC 8785 JCS vectors (`packages/jcs-vectors/`) |
| Real-Time | **Socket.IO** + Redis adapter | Delivery only; PostgreSQL persists |
| AI / OCR | Provider-agnostic adapters (+ optional Python/FastAPI worker) | `FR-AI-009` 4-tier privacy & `BR-015` 2-stage ACL |
| Exports | Playwright (Headless Chromium) + ExcelJS | Amharic Ge'ez PDF shaping; `.xlsx`/`.csv` EMIS/NSID |
| Storage | S3-compatible abstraction (R2 / S3 / MinIO) | Production provider TBD (`ADR-010`) |
| Observability | OpenTelemetry, W3C `traceparent`, Pino JSON logs | `pgaudit.log_parameter = off` |
