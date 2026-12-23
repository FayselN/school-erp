# Frontend, Mobile Client & Real-Time Integration Design

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 3 — System Design  
**Version:** 1.0  
**Status:** APPROVED — FROZEN  
**Last Updated:** 2026-12-23  
**Dependencies:** OpenAPI 3.1.0 contracts (`ADR-004`); backend authentication & API governance (`ADR-008`, `ADR-009`, `ADR-011`)

---

## 1. Client Architecture

- **Web client:** Next.js, React, TypeScript, Tailwind CSS, and `next-intl` (EN/AM/Afaan Oromo i18n; dual EC/GC calendar presentation).
- **Mobile client:** **Flutter 3.50 / Dart 3.14** pinned in `.fvmrc` and `pubspec.yaml` *(minimum baseline: Flutter 3.27+ stable — tracked under `P4-C01` in [open-questions.md](../../09-project-management/open-questions.md))*.
- **Contract boundary:** REST API (`/api/v1`) with client SDKs generated from pinned OpenAPI 3.1.0 specs.

## 2. Contract-First Client Generation (`ADR-004`)

CI generates and type-checks:

- TypeScript client SDKs at `apps/web/src/generated/api/` (via `openapi-typescript`).
- Dart/Dio client SDKs at `apps/mobile/lib/generated/api/` (via `openapi-generator` / `swagger_parser`).

Clients must not independently invent request/response contracts. See [coding-standards-and-contract-generation.md](../../05-implementation/coding-standards-and-contract-generation.md) for the canonical codegen and parity workflow.

## 3. Authentication Storage and Transport (`ADR-008`)

### Web

- Refresh token stored in `__Host-rt` (`HttpOnly; Secure; SameSite=Lax; Path=/`, no `Domain`).
- CSRF cookie `__Host-csrf` (`Secure; SameSite=Lax; Path=/`, JS-readable, no `Domain`), echoed in `X-CSRF-Token` on mutating requests.
- `Origin` / `Referer` validation required. Cookie deletion mirrors exact name, `Path=/`, and attributes (`Max-Age=0`).

### Mobile

- Refresh tokens stored in secure device storage and passed via request/response JSON bodies.
- Mobile requests omit web CSRF headers.

For authoritative session validation and cookie/revocation rules, see [api-and-integration-specifications.md](../backend/api-and-integration-specifications.md).

## 4. Error Handling (`ADR-009`)

All API errors use RFC 9457 `application/problem+json`. Clients branch on stable problem `type` and `errors[].code`, never on human-readable `detail`. Preserve `Retry-After` handling for `429` rate limits and `409 IDEMPOTENCY_REQUEST_IN_PROGRESS` responses.

## 5. Real-Time Messaging (`ADR-011`)

Socket.IO with a Redis adapter provides real-time delivery only; PostgreSQL persists threads, messages, and unread state:

- Authenticated handshake validates JWT and active `schoolId` membership.
- Rooms scoped as `school:{schoolId}:user:{userId}` and `school:{schoolId}:thread:{threadId}`.
- Persistence-first: REST writes commit before Socket.IO delivery is emitted.
- Reconnect synchronization uses `GET /threads/:id/messages?after=<lastMessageId>`.

## 6. Client-Side Permission and Tenant Context

Clients supply `X-School-Id` for tenant-scoped operations. The backend resolves membership and permissions authoritatively. Client-side UI hiding/disabling is a usability aid only and never replaces server-side authorization.

## 7. Offline and Synchronization Boundary

Clients respect authoritative server state, idempotency keys, and optimistic-locking `ETag`/`If-Match` rules. Additional mobile offline queue semantics and JCS parity testing are covered in [verification-and-test-harness-plan.md](../../06-testing/verification-and-test-harness-plan.md).

## 8. CI Quality Gates

- OpenAPI 3.1.0 pinned at `packages/contracts/openapi.json`.
- Generated TypeScript and Dart SDKs rebuilt and type-checked on CI Stage 2.
- No client may bypass the REST/API authorization boundary for business operations.

## Related Documents

- [phase-3-architecture-baseline.md](../../03-system-architecture/phase-3-architecture-baseline.md)
- [api-and-integration-specifications.md](../backend/api-and-integration-specifications.md)
- [coding-standards-and-contract-generation.md](../../05-implementation/coding-standards-and-contract-generation.md)
