# External Integrations, Infrastructure & Operational Design

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 3 — System Design  
**Version:** 1.0  
**Status:** APPROVED — FROZEN  
**Last Updated:** 2026-12-23  
**Related ADRs:** `ADR-003`, `ADR-006`, `ADR-010`, `ADR-011`, `ADR-012`, `ADR-013`, `ADR-014`

---

## 1. Integration Architecture

External services (Telegram, transaction-verification APIs, AI/OCR providers, S3-compatible object storage, Redis/BullMQ, Socket.IO) are isolated behind explicit adapter interfaces. Business modules never couple domain logic directly to vendor SDKs, and **external provider failures must never block or roll back core ERP transactions**.

## 2. Telegram Integration (Module 15)

- Link token lifetime: **10 minutes** (`POST /notifications/telegram/link-token`).
- Webhook validation: `X-Telegram-Bot-Api-Secret-Token` (`POST /webhooks/telegram`).
- Outbound delivery via BullMQ + `ITelegramAdapter.sendMessage()`.
- Strictly asynchronous; never holds a PostgreSQL business transaction open.

## 3. Transaction Verification Adapter (Module 15)

- Interface: `ITransactionVerificationAdapter.verify()`.
- Controls: **10-second timeout**, circuit breaker, and manual-review fallback.
- On `PROVIDER_UNAVAILABLE`, `PaymentSubmission` transitions to `MANUAL_REVIEW_REQUIRED` without creating a false `VerifiedPayment` or mutating the ledger.

## 4. AI and OCR Adapters (Modules 12–13)

- Interfaces: `IOcrProviderAdapter.extractText()` and `IAiProviderAdapter.generateGroundedAnswer()` (TypeScript + optional Python/FastAPI worker).
- Controls: two-stage ACL revalidation (`BR-015`), PII pseudonymization, token/cost governance (`FR-AI-008`), mandatory Admin OCR review before indexing, and prompt-injection defense (treat OCR/document chunks as untrusted data).
- All AI processing enforces the **4-Tier AI Privacy Model** defined in [functional-requirements.md](../../01-requirements/functional-requirements.md#5-four-tier-ai-privacy-model). Technical design does not replace formal ECA legal review.

## 5. Object Storage (`ADR-010`)

Uses an S3-compatible abstraction (R2, S3, or MinIO). Local MinIO is a development simulation only (see `P4-C06` in [open-questions.md](../../09-project-management/open-questions.md)). Required controls: tenant-prefixed buckets, short-lived presigned URLs, access control, and retention policies. Final production provider selection remains governed by `ADR-010`.

## 6. Background Jobs & Queue Infrastructure (`ADR-003`, `ADR-006`)

PostgreSQL transactional outbox ensures domain writes and event publication intent commit atomically:

- Lease heartbeat every **30 seconds**.
- Stale `RUNNING` job recovery after **5 minutes**.
- Fenced updates keyed on `(id, lease_owner, execution_version, status = 'RUNNING')`; abort if `rowCount === 0`.
- W3C `traceparent` propagated from `UnitOfWorkService` into outbox rows and BullMQ payloads.

See [local-and-ci-environment-blueprint.md](../../05-implementation/local-and-ci-environment-blueprint.md) for the Redis 7 namespace ACLs and isolated worker process matrix.

## 7. Real-Time Delivery (`ADR-011`)

Socket.IO + Redis adapter provides delivery only; PostgreSQL persists messages and unread state with reconnect sync via `after=<lastMessageId>`. See [client-and-realtime-integration-design.md](../frontend/client-and-realtime-integration-design.md).

## 8. Deployment & Environment Strategy (`ADR-012`)

Docker packaging enforces Dev / Staging / Production parity with secrets management and CI/CD pipelines. Environment topology and bootstrap procedures live in [local-and-ci-environment-blueprint.md](../../05-implementation/local-and-ci-environment-blueprint.md) and [wave-0-deliverable-1-scaffold.md](../../05-implementation/wave-0-deliverable-1-scaffold.md).

## 9. Observability (`ADR-013`)

OpenTelemetry traces/metrics, W3C `traceparent`, Pino structured JSON logs, alerting, and error monitoring. Sensitive data (raw student external IDs, credentials, closure peppers) must never be logged. `pgaudit.log_parameter = off` is enforced in PostgreSQL 18.

## 10. Backup and Recovery (`ADR-014`)

Daily encrypted backups retained **30 days** (`RPO <= 24h`, `RTO <= 4h`), monthly staging restore tests, and zero-downtime expand/contract migrations. Pre-migration PITR procedures are maintained in [database-bootstrap-and-migration-runbook.md](../../05-implementation/database-bootstrap-and-migration-runbook.md).

## 11. Performance & Resilience Targets

Design benchmark targets (pending runtime measurement): synchronous CRUD **p95 <= 500 ms**, async job trigger **p95 <= 300 ms** under 50 schools / 50,000 students / 500 concurrent users (see [phase-3-architecture-baseline.md](../../03-system-architecture/phase-3-architecture-baseline.md#9-performance-and-workload-target-nfr-003-nfr-006)).
