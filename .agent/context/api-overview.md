# Context: API Overview

**SSOT:** [`docs/04-system-design/backend/api-and-integration-specifications.md`](../../docs/04-system-design/backend/api-and-integration-specifications.md), [`docs/04-system-design/backend/admissions-and-finance-api-spec.md`](../../docs/04-system-design/backend/admissions-and-finance-api-spec.md)  
**Last Updated:** 2026-12-23

- **Base Path & Contract:** `/api/v1/...`, OpenAPI `3.1.0` (`packages/contracts/openapi.json`), `camelCase`, `UUIDv7`, UTC ISO-8601, ETB money as string-encoded minor units (`pattern: "^-?[0-9]+$"`).
- **Errors:** RFC 9457 `application/problem+json` with `traceId`, `messageKey`, and `errors[]` (`{ field, code }`).
- **Pagination:** HMAC-signed opaque keyset cursor (`max 100`) for high-volume feeds; offset (`max 100`) with deterministic tie-breakers for bounded admin tables.
- **Idempotency (`BR-012`, `R3`):** Mandatory `Idempotency-Key` + RFC 8785 JCS SHA-256 fingerprint on financial POSTs; `90d` response pruning with permanent key/hash tombstones (`TOMBSTONE_ONLY` recovery).
- **Optimistic Locking:** `ETag` / `If-Match` (and `If-None-Match: *` for attendance session creation).
- **Async Jobs (`R4`):** `202 Accepted` (`{ jobId, status, statusUrl }`, target <= 300 ms p95) backed by transactional outbox.
- **Real-Time (`ADR-011`):** Socket.IO + Redis adapter; persistence-first via REST; reconnect via `after=lastMessageId`.
