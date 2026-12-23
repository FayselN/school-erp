# Phase 3 — API and Integration Specifications

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 3 — System Design (Activity 3.3, Revisions 3.3.1–3.3.2 v1.1.2 & 3.3.3 Part 1 v1.4.7)  
**Version:** 1.4.7  
**Status:** APPROVED — FROZEN (Implementation-ready; Gate 2 PENDING)  
**Last Updated:** 2026-12-23  
**API Version:** `/api/v1`  
**OpenAPI Version:** 3.1.0  
**Detailed IAM/Tenancy Revision:** Activity 3.3.3 Part 1 v1.4.7

---

## 1. Purpose

This document records the backend API and integration contracts established during Phase 3.

It covers:

- Global API conventions.

- Authentication and session management.

- Tenant membership and authorization.

- Tenant provisioning and lifecycle.

- School settings.

- Financial idempotency.

- Asynchronous jobs.

- External integration adapters.

- AI and OCR integration.

- Real-time messaging.

- OpenAPI client generation.

- Verification requirements.

## 2. Global API Conventions

### 2.1 API Versioning

All REST endpoints use:

```text
/api/v1
```

Breaking API changes require a new major API version.

### 2.2 Content Types

Successful requests and responses use:

```text
Content-Type: application/json
```

Errors use:

```text
Content-Type: application/problem+json
```

The error format follows RFC 9457.

### 2.3 Request Context

W3C trace context is propagated through:

```text
traceparent: <trace-context>
```

Trace IDs must be available in structured logs and error responses.

### 2.4 Error Handling

The problem response supports:

- Stable problem type.

- HTTP status.

- Error title.

- Human-readable detail.

- Trace ID.

- Structured validation or domain errors.

Clients must use stable problem types and `errors[].code` rather than parsing detail strings.

### 2.5 HTTP Status Semantics

|Status|Meaning|
|---|---|
|400|Malformed request or cursor|
|401|Authentication failure or expired/invalid token|
|403|Suspended tenant/membership or insufficient action permission|
|404|Missing or non-discoverable resource|
|409|State or idempotency conflict|
|422|Domain or validation failure|
|429|Rate limit or quota exceeded|
|202|Asynchronous job accepted|
|204|Successful operation without response body|

Rate-limit responses should include `Retry-After` where applicable.

## 2.6 NestJS Execution Pipeline & Performance Benchmark (Revision 3.3.2 & `R11`)

```text
HTTP Request
  │
  ▼
1. JwtAuthGuard            ──► Verifies EdDSA (Ed25519) signature, iss/aud/exp, and authoritative
  │                            PostgreSQL primary lookup on (users, refresh_token_families)
  ▼
2. TenantResolutionGuard   ──► Reads X-School-Id (400 if missing); calls auth.resolve_tenant_membership()
  │                            using JWT sub; rejects SUSPENDED/REVOKED (403); attaches TenantContext
  ▼
3. PermissionGuard         ──► Checks @RequirePermissions() against versioned cache:
  │                            effective-perms:v{globalPolicyVersion}:m{membershipPermissionVersion}:{userId}:{schoolId}
  ▼
4. UnitOfWorkInterceptor   ──► Opens 1 PostgreSQL tx; runs set_config('app.current_tenant_id', $1, true);
  │                            binds Drizzle tx to AsyncLocalStorage; commits on Observable completion,
  │                            rolls back on error/cancellation (bypassed on /auth/*, /webhooks/*, /health, /platform/*)
  ▼
5. Controller → Service    ──► Executes fine-grained resource authorization (AcademicAssignment,
                               StudentGuardianLink, conversation_participants) & atomic audit logs
                               (e.g., fan.view_unmasked) INSIDE the RLS transaction
```
- **External I/O & Traceability:** Never hold PostgreSQL transactions open across external AI, OCR, Telegram, or Transaction Verification calls. `UnitOfWorkService` explicitly copies W3C `traceparent` into every `outbox_events` row and BullMQ job payload.

- **Performance Benchmark Workload (`NFR-003`,** `NFR-006`**):** 50 active schools, 50,000 students, 500 concurrent users; 60% reads, 25% standard writes, 10% auth/session checks, 5% async job triggers → **p95 ≤ 500 ms** on synchronous CRUD endpoints.

## 3. Authentication and Session Management

### 3.1 JWT Contract

Access tokens use EdDSA Ed25519.

The backend validates:

- Algorithm allowlist.

- Key identifier.

- Issuer.

- Audience.

- Expiration.

- Not-before.

- Maximum lifetime of 900 seconds.

The token's `sid` references:

```text
refresh_token_families.id
```

### 3.2 Authoritative Session Validation

Every authenticated request queries PostgreSQL primary for the user and corresponding refresh-token family.

The backend rejects:

- Missing user or family.

- Inactive user.

- Token-version mismatch.

- Revoked family.

Redis is not authoritative for session revocation or token-version state.

### 3.3 High-Risk Session Revalidation — R10

The following operation classes require authoritative session revalidation inside the final write transaction:

- Financial mutations.

- Roster and examination approvals.

- Membership and role changes.

- Unmasked student external identifier access.

The transaction locks the relevant user and family records using `FOR SHARE`.

Logout and global revocation use stronger locks to serialize against these operations.

Ordinary requests that already passed an ACTIVE session check may complete. The next request must observe the committed revocation.

> **Schema Cross-Link:** The canonical `DB-CHG-002` `refresh_token_families` DDL and 4-phase concurrency-safe migration live in [physical-database-design-and-migration.md](../database/physical-database-design-and-migration.md#13-db-chg-002-session-family-migration).

### 3.4 Authoritative Session Validation & Revocation Serialization (Full v1.4.7 Spec)

#### 3.4.1 PostgreSQL-Authoritative Validation (`JwtAuthGuard`)

Redis is **retired** from the authorization-critical session-revocation and `token_version` path (`session-state:{sid}`, `revoked-sid:{sid}`, and `user:tv:{userId}` are removed). Redis remains in use for BullMQ, Socket.IO pub/sub, permission caching, and non-authoritative rate limiting.

For every authenticated request (both ordinary and high-risk), `JwtAuthGuard` executes against the **PostgreSQL primary** (never an asynchronous read replica):

1. **Cryptographic & Claim Validation:** Verify EdDSA (Ed25519) signature against the server allowlist and `kid`, plus `iss`, `aud`, `exp` (max 900s), and `nbf`. Reject expired or malformed tokens immediately (`401`) without querying PostgreSQL.

2. **Authoritative Primary-DB Lookup:**

SELECT
  u.status        AS user_status,
  u.token_version AS current_token_version,
  f.status        AS family_status,
  f.revoked_at    AS family_revoked_at
FROM public.users u
INNER JOIN public.refresh_token_families f
  ON f.user_id = u.id
WHERE u.id = $1
  AND f.id = $2
LIMIT 1;

3. **Strict Rejection Rules:**

    - No row returned → `401 Unauthorized`.

    - `u.status <> 'ACTIVE'` → `403 ACCOUNT_SUSPENDED` (if suspended) or `401 Unauthorized`.

    - `u.token_version <> jwt.tokenVersion` → `401 Unauthorized` (global logout, password reset, forced revocation).

    - `f.status <> 'ACTIVE'` or `f.revoked_at IS NOT NULL` → `401 Unauthorized` (single-session logout, refresh-token reuse revocation).

4. **Redis Outage & Outbox Independence:** Redis outages and outbox delivery delays have zero effect on session revocation or `token_version` enforcement. Outbox events (`auth.session.revoked.v1`, `auth.all_sessions.revoked.v1`) are used solely to disconnect active Socket.IO connections.

5. **In-Flight Request Policy:**

    - **Ordinary Requests:** A request that passed `JwtAuthGuard` before a revocation transaction committed is permitted to complete its short-lived operation.

    - **High-Risk Operations (R10):** Financial allocations/refunds/reversals, roster/exam approvals, role/membership changes, and unmasked FAN access must serialize against concurrent revocation inside the final write transaction (Section 2.2).

#### 3.4.2 High-Risk Authorization & Concurrent Revocation Serialization

To eliminate transaction-level races between an in-flight high-risk mutation and a concurrent logout, both paths acquire conflicting PostgreSQL row-level locks on the primary:

**High-Risk Mutation Transaction (`FOR SHARE`):**

BEGIN;

SELECT
  u.status        AS user_status,
  u.token_version AS current_token_version,
  f.status        AS family_status,
  f.revoked_at    AS family_revoked_at
FROM public.users u
INNER JOIN public.refresh_token_families f
  ON f.user_id = u.id
WHERE u.id = $1
  AND f.id = $2
FOR SHARE OF u, f;

-- Mandatory invariant check:
-- 1. user_status = 'ACTIVE'
-- 2. current_token_version = jwt.tokenVersion
-- 3. family_status = 'ACTIVE' AND family_revoked_at IS NULL
-- If ANY check fails: ROLLBACK immediately and return 401 Unauthorized.

-- Execute protected business mutation + audit log + outbox event.

COMMIT;
**Single-Session Logout (`FOR UPDATE`):**
BEGIN;
  SELECT id FROM public.refresh_token_families
  WHERE id = $1 AND user_id = $2
  FOR UPDATE;

  UPDATE public.refresh_token_families
  SET status = 'REVOKED', revoked_at = NOW(), updated_at = NOW()
  WHERE id = $1 AND user_id = $2 AND status = 'ACTIVE';

  -- Insert outbox_events (auth.session.revoked.v1)
COMMIT;
**Global Logout / Password Reset (`FOR UPDATE`):**
BEGIN;
  SELECT id FROM public.users
  WHERE id = $1
  FOR UPDATE;

  UPDATE public.users
  SET token_version = token_version + 1, updated_at = NOW()
  WHERE id = $1;

  UPDATE public.refresh_token_families
  SET status = 'REVOKED', revoked_at = NOW(), updated_at = NOW()
  WHERE user_id = $1 AND status = 'ACTIVE';

  -- Insert outbox_events (auth.all_sessions.revoked.v1)
COMMIT;

**Guaranteed Serialization Ordering:**

- **High-Risk Locks First:** The high-risk transaction holds `FOR SHARE` on `u` and `f`; concurrent logout blocks on `FOR UPDATE` until the high-risk transaction commits.

- **Logout Locks First:** Logout holds `FOR UPDATE` on `f` (or `u` and `f`) and commits `REVOKED` / incremented `token_version`. The high-risk transaction's `FOR SHARE` waits until logout commits, reads the revoked state under `READ COMMITTED`, rolls back immediately, and returns `401 Unauthorized`.

## 4. 3.3.3.1 — IAM & Authentication Endpoints (Module 16)

### 1. `POST /api/v1/auth/login`

- **Purpose:** Authenticate a global user identity and establish a new session family.

- **Actors:** All Users (Platform Operators, School Staff, Parents, Eligible Students).

- **Authentication:** Public. Web clients require Pre-Authentication CSRF (`X-CSRF-Token` bound to anonymous nonce) + `Origin`/`Referer` check.

- **Permissions:** None (public).

- **Tenant Context:** Global (excludes `X-School-Id` and `UnitOfWorkInterceptor`).

- **Request DTO:**
{
  "identifier": "abebe.kebede@school.et",
  "password": "StrongPassword!2026",
  "clientType": "WEB",
  "clientFingerprint": "optional-client-risk-signal"
}
- **Validation & Normalization:** Trim and lowercase email; normalize phone to E.164 (`+251...`). `password` (1–128 chars). `clientType` (`WEB` | `MOBILE`). `clientFingerprint` is optional and treated strictly as a supplementary risk signal, never as authentication proof; server derives its own normalized representation.

- **Response DTO (200 OK):**
{
  "accessToken": "example-token",
  "tokenType": "Bearer",
  "expiresInSeconds": 900,
  "issuedAt": "2026-12-15T07:30:00Z",
  "user": {
    "id": "01946a2b-1111-7000-8000-000000000001",
    "fullName": "Abebe Kebede",
    "status": "ACTIVE"
  }
}

- _Web vs. Mobile:_ For `WEB`, sets `Set-Cookie: __Host-rt=<token>; HttpOnly; Secure; SameSite=Lax; Path=/` and rotates `__Host-csrf` to a session-bound token (`Path=/`), omitting `refreshToken` from JSON. For `MOBILE`, includes `"refreshToken": "<opaque-256bit-token>"` in JSON.

- **Authorization:** Global user lookup; account must be `ACTIVE`.

- **Error Responses:** `400` (`INVALID_SYNTAX`), `401` (`INVALID_CREDENTIALS` — uniform for unknown identifier or bad password), `403` (`ACCOUNT_SUSPENDED`, `CSRF_INVALID`), `429` (`RATE_LIMIT_EXCEEDED` with `Retry-After`), `503` (during `AUTH_MAINTENANCE_MODE` with `Retry-After: 30`).

- **Rate Limiting & Lockout:** Combines IP + identifier sliding-window rate limits in Redis with progressive backoff delays after 5 consecutive failures (bounded 15-minute cooldown, reset on success).

- **Transaction Boundary (Password-Reset Race Protected):**

    1. _Initial Read (Outside Transaction):_ Fetch `(id, status, password_hash, token_version)` for the normalized identifier.

    2. _Password Verification (Outside Transaction):_ Verify Argon2id/bcrypt hash against `password_hash`. On failure, record failure state and return `401 INVALID_CREDENTIALS`.

    3. _Final Atomic Transaction:_
    BEGIN;
  -- Lock user row to serialize against concurrent password resets or suspensions
  SELECT status, password_hash, token_version
  FROM public.users
  WHERE id = $1
  FOR UPDATE;

  -- Mandatory invariant check against initial read:
  -- 1. status = 'ACTIVE'
  -- 2. password_hash = initial_password_hash
  -- 3. token_version = initial_token_version
  -- If ANY value changed: ROLLBACK and return 401 INVALID_CREDENTIALS.

  -- Insert public.refresh_token_families (status = 'ACTIVE', id = sid)
  -- Insert public.refresh_tokens (referencing family_id)
  -- Insert security_audit_logs (AUTH_LOGIN_SUCCESS)
COMMIT;
- **Idempotency:** Not idempotent (each call creates a new session family).

- **Concurrency:** Serialized against concurrent suspension or password reset via `FOR UPDATE` on `public.users`.

- **Side Effects:** Rotates pre-auth CSRF nonce; writes `AUTH_LOGIN_SUCCESS` audit record.

### 2. `POST /api/v1/auth/refresh`

- **Purpose:** Rotate an opaque refresh token and issue a fresh access JWT.

- **Actors:** All Authenticated Clients (Web & Flutter).

- **Authentication:** Valid refresh token (`__Host-rt` cookie for `WEB`; request body for `MOBILE`). `WEB` requires Authenticated CSRF + `Origin`/`Referer`.

- **Permissions:** None (token-bound).

- **Tenant Context:** Global (excludes `X-School-Id` and `UnitOfWorkInterceptor`).

- **Request DTO:**
{
  "refreshOperationId": "01946a2b-2222-7000-8000-000000000002",
  "refreshToken": "opaque-256bit-token-required-for-MOBILE-only",
  "clientFingerprint": "optional-client-risk-signal"
}
- **Response DTO (200 OK):** Same schema as `/auth/login` (`accessToken`, `tokenType: "Bearer"`, `expiresInSeconds: 900`, `issuedAt`, `user`, plus `refreshToken` for `MOBILE`). Always issues a new `accessToken`, new `jti`, new `iat`, new `exp` (max 15m), same `sid`, and a new rotated opaque refresh token.

    - _Duplicate Recovery (R7):_ Returns the original response from the AES-256-GCM encrypted `refresh_operations` record (60s TTL). If the recovered `accessToken` has expired, the client inspects `issuedAt`/`expiresInSeconds` and initiates a new refresh.

- **Authorization:** Bound to `(old_token_id, refresh_operation_id, family_id)`. Server-derived fingerprint mismatch is logged as a risk signal and rejects R7 recovery.

- **Error Responses:** `400`, `401` (`REFRESH_TOKEN_EXPIRED`, `REFRESH_TOKEN_REVOKED`, `REFRESH_TOKEN_REUSE_DETECTED`), `403` (`ACCOUNT_SUSPENDED`, `CSRF_INVALID`), `503` (during `AUTH_MAINTENANCE_MODE`).

- **Transaction Boundary:** Lock `refresh_tokens` row (`FOR UPDATE`) and parent `refresh_token_families` row (`FOR SHARE`). Verify `family.status = 'ACTIVE'`. If unconsumed: mark old token consumed (`replaced_by_id`, leaving `revoked_at IS NULL`), insert new `refresh_tokens` row with same `family_id`, store encrypted `refresh_operations` record, commit. If consumed and exact R7 match within 60s TTL: decrypt and return original result. On reuse detection: escalate to `FOR UPDATE` on `refresh_token_families`, set `status = 'REVOKED'` and `revoked_at = NOW()`, insert `security_events` (`REFRESH_TOKEN_REUSE_DETECTED`) + `outbox_events`, commit, return `401`.

- **Idempotency:** Scoped to `(old_token_id, refresh_operation_id, family_id)` for 60 seconds.

- **Concurrency:** Serialized per token via `FOR UPDATE` + client Web Locks / Flutter single-flight.

- **Side Effects:** On reuse detection, revokes family, writes `REFRESH_TOKEN_REUSE_DETECTED` security event, and publishes outbox alert.

### 3. `POST /api/v1/auth/logout`

- **Purpose:** Revoke the current session family (`sid`) or all active sessions for the user.

- **Actors:** All Authenticated Users.

- **Authentication:** `JwtAuthGuard`. `WEB` requires Authenticated CSRF + `Origin`/`Referer`.

- **Permissions:** None (self-service).

- **Tenant Context:** Global (excludes `X-School-Id` and `UnitOfWorkInterceptor`).

- **Request DTO:**
{
  "revokeAllSessions": false
}
- **Response DTO (204 No Content):** Empty body. For `WEB`, clears `__Host-rt` and `__Host-csrf` using `Path=/; Secure; SameSite=Lax; Max-Age=0`.

- **Authorization:** Extracts `sub` and `sid` from verified access JWT.

- **Error Responses:** `401`, `403` (`CSRF_INVALID`), `503` (during `AUTH_MAINTENANCE_MODE`).

- **Transaction Boundary:** Executes the `FOR UPDATE` serialization transaction defined in Section 2.2 (`revokeAllSessions = false` locks and revokes the single `refresh_token_families` row; `revokeAllSessions = true` locks `users`, increments `token_version`, and revokes all `ACTIVE` families for `user_id`) and inserts the corresponding `outbox_events` (`auth.session.revoked.v1` or `auth.all_sessions.revoked.v1`).

- **Idempotency:** Idempotent (revoking an already-revoked session returns `204`).

- **Concurrency:** Row-level `FOR UPDATE` locks on `refresh_token_families` / `users` serialize against concurrent high-risk mutations.

- **Side Effects:** Outbox consumer disconnects active Socket.IO connections for the revoked session or user.

### 4. `GET /api/v1/auth/me/memberships`

- **Purpose:** List the authenticated user's platform roles and school memberships.

- **Actors:** All Authenticated Users.

- **Authentication:** `JwtAuthGuard`.

- **Permissions:** None (self-service).

- **Tenant Context:** Global (excludes `X-School-Id` and `UnitOfWorkInterceptor`). Uses a dedicated, narrowly scoped membership-listing service (`auth_lookup_owner` read boundary per R9) querying only the authenticated `sub`'s memberships, school metadata, and assigned `tenant_roles` without weakening RLS.

- **Request DTO:** Optional query `?limit=50&cursor=<opaque>` (bounded max 100 items per response).

- **Response DTO (200 OK):**
{
  "platformRoles": [],
  "memberships": [
    {
      "membershipId": "01946a2b-3333-7000-8000-000000000003",
      "schoolId": "01946a2b-4444-7000-8000-000000000004",
      "schoolName": "Addis Abeba Model Academy",
      "schoolSlug": "addis-model-academy",
      "membershipStatus": "ACTIVE",
      "tenantStatus": "ACTIVE",
      "roles": ["SCHOOL_ADMIN"]
    }
  ],
  "nextCursor": null
}
- _Inactive Statuses:_ Explicitly returns `ACTIVE`, `SUSPENDED`, `REVOKED`, and `PROVISIONING` memberships with their exact statuses so clients can explain why a school is inaccessible.

- **Authorization:** Scoped strictly to JWT `sub`.

- **Error Responses:** `400` (`INVALID_CURSOR`), `401`.

- **Transaction Boundary / Idempotency / Concurrency / Side Effects:** Single short read-only query; no side effects.

### 5. `PUT /api/v1/iam/memberships/:membershipId/roles`

- **Purpose:** Replace the tenant roles assigned to a specific `TenantMembership`.

- **Actors:** School Owner, School Director, School Admin.

- **Authentication:** `JwtAuthGuard` + `TenantResolutionGuard`.

- **Permissions:** `iam.roles.assign` (High-risk: authoritative PostgreSQL permission check per R10 + `FOR SHARE OF u, f` per Section 2.2).

- **Tenant Context:** Tenant-scoped (`X-School-Id` + `UnitOfWorkInterceptor`).

- **Request DTO:** Header `If-Match: "membership-roles-v3"` required.
{
  "tenantRoleIds": [
    "01946a2b-5555-7000-8000-000000000005",
    "01946a2b-6666-7000-8000-000000000006"
  ],
  "reason": "Delegated Academic Coordinator duty for 2026/27"
}
- **Response DTO (200 OK):** Returns `ETag: "membership-roles-v4"` header and `{ "membershipId": "...", "version": 4, "assignedRoles": [ ... ], "updatedAt": "..." }`.

- **Authorization & Grantability Policy:**

    - Caller cannot modify their own roles (`SELF_ROLE_MODIFICATION_DENIED`).

    - Each role added or removed must be in the caller's explicit grantable role set (non-hierarchical capability matrix; e.g., School Admin cannot grant/revoke `SCHOOL_OWNER` or platform-protected roles).

    - Removing `SCHOOL_OWNER` from the last active School Owner in the tenant is blocked (`LAST_OWNER_REMOVAL_DENIED`).

- **Error Responses:** `400`, `401`, `403` (`ROLE_NOT_GRANTABLE`, `SELF_ROLE_MODIFICATION_DENIED`), `404` (`MEMBERSHIP_NOT_FOUND`), `409` (`ROLE_ASSIGNMENT_VERSION_CONFLICT`), `422` (`LAST_OWNER_REMOVAL_DENIED`, `INVALID_TENANT_ROLE`), `428` (`PRECONDITION_REQUIRED`).

- **Transaction Boundary:** Acquire `FOR SHARE OF u, f` (Section 2.2) → lock `tenant_memberships` row → verify `If-Match` version → verify grantability & last-owner invariant → replace `user_role_assignments` (scoped to `membership_id`) → increment `membership_permission_version` → insert `security_audit_logs` → insert `outbox_events` (`iam.membership.roles_changed.v1`) → commit.

- **Idempotency & Concurrency:** Optimistic concurrency (`If-Match` + `membership_permission_version`) + row lock.

- **Side Effects:** Outbox updates versioned permission cache and triggers Socket.IO permission re-evaluation.

### 6. `PATCH /api/v1/iam/memberships/:membershipId/status`

- **Purpose:** Transition a tenant membership's lifecycle status.

- **Actors:** School Owner, School Director, School Admin.

- **Authentication:** `JwtAuthGuard` + `TenantResolutionGuard`.

- **Permissions:** `iam.memberships.manage` (High-risk: authoritative PostgreSQL permission check per R10 + `FOR SHARE OF u, f` per Section 2.2).

- **Tenant Context:** Tenant-scoped (`X-School-Id` + `UnitOfWorkInterceptor`).

- **Request DTO:**
{
  "status": "SUSPENDED",
  "reason": "Staff member left school"
}
- **Response DTO (200 OK):** `{ "membershipId": "...", "status": "SUSPENDED", "updatedAt": "..." }`.

- **Authorization & State-Transition Policy:**

    - Allowed: `ACTIVE → SUSPENDED | REVOKED`, `SUSPENDED → ACTIVE | REVOKED`, `ACTIVE → ACTIVE` (no-op `200`).

    - Disallowed: `REVOKED → ACTIVE | SUSPENDED` (`422 INVALID_STATUS_TRANSITION`; rejoining requires a new invitation/enrollment flow).

    - Caller cannot suspend/revoke their own membership or the last active `SCHOOL_OWNER`.

- **Error Responses:** `400`, `401`, `403`, `404`, `422` (`INVALID_STATUS_TRANSITION`, `LAST_OWNER_SUSPENSION_DENIED`).

- **Transaction Boundary:** Acquire `FOR SHARE OF u, f` (Section 2.2) → lock `tenant_memberships` (`FOR UPDATE`) → validate transition & invariants → update status → insert `security_audit_logs` → insert `outbox_events` (`iam.membership.status_changed.v1`) → commit.

- **Idempotency & Concurrency:** Idempotent for identical target status; row lock (`FOR UPDATE`) on `tenant_memberships`.

- **Side Effects:** Evicts `tenant-membership:{userId}:{schoolId}`, disconnects active WebSocket rooms for `(userId, schoolId)`, and blocks pending approval actions by that membership.

## 5. 3.3.3.2 — Tenant Management & School Settings Endpoints (Module 17)

### 1. `POST /api/v1/platform/tenants`

- **Purpose:** Asynchronously provision and seed a new school tenant.

- **Actors:** Platform Super Admin.

- **Authentication:** `JwtAuthGuard` + `PlatformRoleGuard` + `PlatformPermissionGuard`.

- **Permissions:** `platform.tenants.provision`.

- **Tenant Context:** Platform-level (excludes `X-School-Id`).

- **Request DTO:** Header `Idempotency-Key: <uuid>` required.
{
  "name": "Addis Abeba Model Academy",
  "slug": "addis-model-academy",
  "subscriptionTier": "PILOT_V1",
  "curriculumTemplate": "ETHIOPIA_6_2_4",
  "calendarMode": "BOTH",
  "initialAdmin": {
    "fullName": "Tigist Alemu",
    "email": "tigist@addismodel.et",
    "phone": "+251911000001"
  }
}
Response DTO (202 Accepted):
{
  "jobId": "01946a2b-7777-7000-8000-000000000007",
  "tenantId": "01946a2b-4444-7000-8000-000000000004",
  "status": "QUEUED",
  "statusUrl": "/api/v1/platform/jobs/01946a2b-7777-7000-8000-000000000007"
}

(_Dependency:_ `_GET /api/v1/platform/jobs/:jobId_` _is formally specified in 3.3.3.10 with platform-only authorization.)_

- **Authorization:** Platform operator only.

- **Error Responses:** `400`, `401`, `403`, `409` (`TENANT_SLUG_ALREADY_EXISTS`, `IDEMPOTENCY_KEY_PAYLOAD_MISMATCH`), `422`.

- **Transaction Boundary:** Reserve `Idempotency-Key` → insert `school_tenants` (`status = 'PROVISIONING'`, PostgreSQL `UNIQUE(slug)`) → insert `background_jobs` (`QUEUED`) → insert `outbox_events` (`platform.tenant.provision_requested.v1`) → store idempotency response → commit.

- **Idempotency & Concurrency:** Scoped to `(operator_user_id, 'TENANT_PROVISION', idempotency_key)`. Worker seeding uses deterministic natural keys and `INSERT ... ON CONFLICT DO NOTHING` with R4 worker lease/fencing.

- **Provisioning Lifecycle & Initial Administrator Policy (Option A — No Active Tenant Without an Active** `SCHOOL_OWNER`**):**

    - **States:** `PROVISIONING → ACTIVE` (existing global user), `PROVISIONING → PENDING_OWNER_ACTIVATION → ACTIVE` (new user), or `PROVISIONING → PROVISIONING_FAILED` (terminal failure).

    - **Worker Sequence:**

        1. Seed `school_settings`, default `tenant_roles` (including immutable `SCHOOL_OWNER`), `tenant_role_permissions`, and curriculum templates (`ETHIOPIA_6_2_4`).

        2. Resolve `initialAdmin` by normalized email/phone:

            - _Existing Global User:_ Create `ACTIVE` `TenantMembership`, assign `SCHOOL_OWNER`, verify invariants, write `security_audit_logs` (`INITIAL_ADMIN_PROVISIONED`), and transition `school_tenants.status` to `ACTIVE`.

            - _New User:_ Create a pending `UserInvitation` bound to `SCHOOL_OWNER` (never generates or logs a temporary password), write `security_audit_logs`, and transition `school_tenants.status` to `PENDING_OWNER_ACTIVATION`.

        3. While in `PENDING_OWNER_ACTIVATION`, all ordinary tenant API endpoints, WebSockets, and tenant-originated business jobs remain blocked (`403 TENANT_PENDING_ACTIVATION`).

        4. When the initial administrator registers and accepts the invitation, the acceptance transaction atomically creates the `ACTIVE` `TenantMembership`, assigns `SCHOOL_OWNER`, writes `security_audit_logs` (`INITIAL_OWNER_ACTIVATED`), and transitions `school_tenants.status` from `PENDING_OWNER_ACTIVATION → ACTIVE`.

    - **Existing Membership Safeguard:** On retry, if a `TenantMembership` already exists for the same `initialAdmin` from an earlier attempt, the worker verifies it matches the provisioning record and idempotently ensures `SCHOOL_OWNER` is assigned; it never silently modifies an unrelated membership.

### 2. `POST /api/v1/platform/tenants/:tenantId/retry-provisioning`

- **Purpose:** Recover and retry a tenant stuck in `PROVISIONING_FAILED`.

- **Actors:** Platform Super Admin.

- **Authentication:** `JwtAuthGuard` + `PlatformRoleGuard` + `PlatformPermissionGuard`.

- **Permissions:** `platform.tenants.provision`.

- **Tenant Context:** Platform-level (excludes `X-School-Id`).

- **Response DTO (202 Accepted):** Returns the new `jobId`, `tenantId`, `status: "QUEUED"`, and `statusUrl`.

- **Error Responses:** `401`, `403`, `404` (`TENANT_NOT_FOUND`), `422` (`INVALID_STATUS_TRANSITION` if not in `PROVISIONING_FAILED`).

- **Transaction Boundary:** Inside a single PostgreSQL transaction: lock `school_tenants` (`FOR UPDATE`) → verify `status = 'PROVISIONING_FAILED'` → transition `school_tenants.status` to `PROVISIONING` → insert a new `background_jobs` record (`QUEUED`, preserving the failed job's history/error metadata) + `outbox_events` + `security_audit_logs` (`TENANT_PROVISIONING_RETRIED`) → commit.

- **Idempotency & Concurrency:** Worker seeding steps use `INSERT ... ON CONFLICT DO NOTHING` to resume idempotently without duplicates. Tenant remains inaccessible (`403 TENANT_PROVISIONING`) throughout the retry. On repeated terminal failure, the worker marks the new job `FAILED`, reverts `school_tenants.status` to `PROVISIONING_FAILED`, stores a safe error code, and emits an operational alert.

### 3. `PATCH /api/v1/platform/tenants/:tenantId/status`

- **Purpose:** Suspend or reactivate a school tenant.

- **Actors:** Platform Super Admin, Platform Billing Admin.

- **Authentication:** `JwtAuthGuard` + `PlatformRoleGuard` + `PlatformPermissionGuard`.

- **Permissions (Split):** `platform.tenants.suspend` (for `SUSPENDED`); `platform.tenants.reactivate` (for `ACTIVE`).

- **Tenant Context:** Platform-level (excludes `X-School-Id`).

- **Request DTO:**
{
  "status": "SUSPENDED",
  "reason": "Compliance review hold"
}
- **Response DTO (200 OK):** `{ "tenantId": "...", "status": "SUSPENDED", "updatedAt": "..." }`.

- **Authorization & Transition Policy:**

    - Allowed: `ACTIVE → SUSPENDED`, `SUSPENDED → ACTIVE` (subject to billing/compliance checks), `SUSPENDED → SUSPENDED` (no-op `200`).

    - Disallowed: `PROVISIONING → ACTIVE`, `PROVISIONING_FAILED → ACTIVE` (`422 INVALID_STATUS_TRANSITION`).

- **Error Responses:** `400`, `401`, `403`, `404` (`TENANT_NOT_FOUND`), `422` (`INVALID_STATUS_TRANSITION`).

- **Transaction Boundary & Lock Serialization (**`FOR UPDATE` **vs. Worker** `FOR SHARE`**):**

    - **Suspension Transaction (`FOR UPDATE`):**

    BEGIN;
  SELECT status FROM public.school_tenants WHERE id = $1 FOR UPDATE;
  -- Validate transition (ACTIVE -> SUSPENDED)
  UPDATE public.school_tenants SET status = 'SUSPENDED', updated_at = NOW() WHERE id = $1;
  -- Insert security_audit_logs + outbox_events (platform.tenant.status_changed.v1)
COMMIT;

**Worker Pre-Commit Gate (**`FOR SHARE` **in Same Transaction):**

BEGIN;
  SELECT status FROM public.school_tenants WHERE id = $1 FOR SHARE;
  -- If status <> 'ACTIVE': ROLLBACK immediately and transition job (via R4 lease)
  -- to PAUSED_TENANT_SUSPENDED or CANCELLED.
  -- Otherwise: execute final business mutation and COMMIT.
COMMIT;
- **Background-Job Classification & Running-Job Checkpoints:**

|**Job Category**|**Examples**|**Behavior When Tenant Is `SUSPENDED`**|
|---|---|---|
|**1. Tenant-Originated Business Jobs**|Attendance processing, absence/Telegram alerts, parent payment verification, announcements, OCR/AI queries, scheduled school reports|**Blocked / Paused:** New submissions rejected (`403 TENANT_SUSPENDED`). Running jobs check `school_tenants.status = 'ACTIVE'` at job start, processing checkpoints (before each batch chunk or external adapter call), and the `FOR SHARE` pre-commit gate. On suspension, roll back uncommitted mutations and transition via R4 lease to `PAUSED_TENANT_SUSPENDED` (resumable) or `CANCELLED` (time-sensitive alerts).|
|**2. Platform Operational Jobs**|Subscription billing, payment reconciliation, tenant suspension/reactivation administration|**Continue:** Execute normally under platform authorization.|
|**3. Security, Compliance & Maintenance Jobs**|Security monitoring, audit-log archival, data retention/cleanup, backup verification, legal/ECA compliance exports|**Continue:** Execute normally to preserve regulatory and operational integrity.|

### 4. `GET /api/v1/school/settings`

- **Purpose:** Retrieve tenant configuration.

- **Actors:** School Admin, Director, Academic Coordinator, Teachers (read-only).

- **Authentication:** `JwtAuthGuard` + `TenantResolutionGuard`.

- **Permissions:** `school.settings.read`.

- **Tenant Context:** Tenant-scoped (`X-School-Id` + `UnitOfWorkInterceptor`).

- **Response DTO (200 OK):** Returns `ETag: "settings-v12"` header.
{
  "schoolId": "01946a2b-4444-7000-8000-000000000004",
  "version": 12,
  "calendarMode": "BOTH",
  "defaultPassMark": 50,
  "honorsThreshold": 80,
  "attendanceEditWindowHours": 24,
  "absenceAlertPolicy": {
    "notifyOnAbsent": true,
    "notifyOnLate": true,
    "repeatedAbsenceRule": {
      "enabled": true,
      "thresholdCount": 3,
      "windowDays": 14
    }
  },
  "updatedAt": "2026-12-15T07:30:00Z"
}
- **Error Responses:** `401`, `403`.

- **Transaction Boundary:** Short RLS-scoped read transaction.

### 5. `PATCH /api/v1/school/settings`

- **Purpose:** Partially update tenant configuration with optimistic concurrency.

- **Actors:** School Director, School Admin.

- **Authentication:** `JwtAuthGuard` + `TenantResolutionGuard`.

- **Permissions:** `school.settings.write` (High-risk: authoritative PostgreSQL check per R10 + `FOR SHARE OF u, f` per Section 2.2).

- **Tenant Context:** Tenant-scoped (`X-School-Id` + `UnitOfWorkInterceptor`).

- **Request DTO:** Header `If-Match: "settings-v12"` required. Recursive merge for `absenceAlertPolicy` and `repeatedAbsenceRule`. Omitted fields remain unchanged; unknown fields rejected (`400`); explicit `null` rejected (`422`).

- **Response DTO (200 OK):** Updated `SchoolSettings` object with new `ETag: "settings-v13"` header.

- **Error Responses:** `400` (`UNKNOWN_FIELD`), `401`, `403`, `409` (`SETTINGS_VERSION_CONFLICT`), `422` (`HONORS_BELOW_PASS_MARK`, `INVALID_RULE_WINDOW`), `428` (`PRECONDITION_REQUIRED`).

- **Transaction Boundary:** Acquire `FOR SHARE OF u, f` (Section 2.2) → lock `school_settings` row (`FOR UPDATE`) → verify `If-Match` version → compute merged object → validate complete merged state (`honorsThreshold >= defaultPassMark`, `thresholdCount >= 1`, `windowDays >= 1`, `attendanceEditWindowHours` 0–168) → update row & increment `version` → insert `security_audit_logs` (before/after diff) → insert `outbox_events` (`school.settings.updated.v1`) → commit.

- **Concurrency & Side Effects:** Optimistic locking (`If-Match` + `version`); emits `school.settings.updated.v1` and writes audit diff.

## 8. Financial API Idempotency

Financial POST operations require an idempotency key.

The documented endpoints include:

- `/finance/payment-submissions`

- `/finance/allocations`

- `/finance/payments/manual`

- `/finance/refunds`

- `/finance/reversals`

The request hash uses:

- RFC 8785 JCS canonical JSON.

- HTTP method.

- Normalized path.

- Operation type.

- SHA-256.

The transaction reserves the idempotency key using:

```sql
INSERT ... ON CONFLICT DO NOTHING
```

Conflicting requests wait using row locking.

### 8.1 Error Semantics

Lock timeout:

```text
409 IDEMPOTENCY_REQUEST_IN_PROGRESS
```

with Retry-After 2.

Payload mismatch:

```text
409 IDEMPOTENCY_KEY_PAYLOAD_MISMATCH
```

The financial mutation and response persistence must be atomic.

Response JSON is pruned after 90 days.

Key/hash tombstones remain according to financial audit retention policy.

## 9. Asynchronous Job API

Asynchronous submission commits the domain job and outbox event atomically.

The response is:

```text
202 Accepted
```

The response includes:

- `jobId`

- `status`

- `statusUrl`

The documented target for the submission path is no more than 300 ms p95.

Workers use leases, heartbeat and fenced updates.

A stale RUNNING job is eligible for reclamation after five minutes under the documented worker rules.

## 10. Integration Adapters

External systems are isolated behind provider-specific adapters.

The application must not directly embed provider-specific behavior inside business modules.

### 10.1 Telegram Integration

Telegram integration is provided through an adapter interface:

```text
ITelegramAdapter
```

The documented design includes:

- Link tokens with a ten-minute lifetime.

- Webhook authentication using `X-Telegram-Bot-Api-Secret-Token`.

- Outbound messages dispatched through BullMQ.

- Provider failures isolated from core school operations.

### 10.2 Transaction Verification

The transaction-verification adapter uses:

- Ten-second timeout.

- Circuit breaker.

- Manual-review fallback.

When the provider is unavailable, the submission moves to:

```text
MANUAL_REVIEW_REQUIRED
```

The external provider must not be called while holding the main PostgreSQL business transaction open.

### 10.3 Object Storage

Object storage uses an S3-compatible abstraction.

Supported provider possibilities include:

- R2.

- S3.

- MinIO.

Provider selection is governed by ADR-010.

Files must use tenant isolation and short-lived presigned access URLs.

## 11. AI and OCR Integration

AI and OCR adapters enforce the established privacy tiers and authorization requirements.

The integration design includes:

- Provider-agnostic interfaces.

- English and Amharic Ge'ez OCR.

- PII pseudonymization.

- Token and cost quotas.

- Two-stage authorization.

- Permission revalidation before retrieval or response.

External AI processing must not receive prohibited sensitive student information.

AI retrieval must filter by document, role, department or membership ACL before returning results.

## 12. Real-Time Messaging

Socket.IO provides real-time message delivery.

PostgreSQL remains the persistent store for:

- Threads.

- Messages.

- Unread state.

The Redis adapter supports cross-instance delivery.

The handshake validates JWT and school membership.

Rooms include:

```text
school:user
school:thread
```

The REST API persists a message before broadcasting it.

Reconnection uses the last known message ID:

```text
after=lastMessageId
```

The client must synchronize missed messages from the authoritative persistent store.

> **Part 2 Endpoint Specifications:** Detailed Student Admissions & Enrollment (`3.3.3.3`) and Finance (`3.3.3.6`) endpoint contracts, 5-stage financial lifecycle, and 7-step lock hierarchy live in [admissions-and-finance-api-spec.md](admissions-and-finance-api-spec.md).

## 13. MVP API Surface

The submitted MVP surface includes these logical module areas:

|Module|Main API Responsibilities|
|---|---|
|Students|Admission, enrollment, external identifiers and controlled unmasking|
|Academics|Assessments, marks, roster approval and publishing|
|Attendance|Sessions, attendance recording and corrections|
|Finance|Payment submissions, allocations, manual payments, refunds and reversals|
|Collaboration|Communication books, threads, messages and announcements|
|Workflow|Approval operations|
|Knowledge|OCR ingestion and document publishing|
|AI Assistant|Permission-filtered AI interactions|
|Reporting|NSID/EMIS exports and reporting|
|Jobs|Asynchronous job submission and status|

The exact detailed endpoint contracts remain governed by the corresponding activity-level API specifications and OpenAPI document.

## 14. OpenAPI and Client SDK Generation

OpenAPI 3.1.0 is the canonical API contract.

CI generates:

- TypeScript clients for Next.js.

- Dart clients for Flutter using Dio.

The generated clients must pass the relevant type-checking and integration gates.

The client applications must not independently redefine backend API contracts.

## 15. Verification Timelines & Acceptance-Test Matrix

### 15.1 MVCC Concurrency Timelines

- **Timeline A (Normal Revocation):** Logout commits `REVOKED` (or increments `token_version`) on PostgreSQL primary → subsequent request `R2` enters `JwtAuthGuard`, queries primary after commit, observes `REVOKED`, and is rejected immediately (`401`).

- **Timeline B (Delayed Read Concurrent with Revocation):** Request `R1` reads `ACTIVE` from primary → logout commits `REVOKED` → `R1` completes (or aborts if high-risk R10) without writing to Redis → subsequent request `R2` queries primary, observes `REVOKED`, and is rejected (`401`).

- **Timeline C (Outbox Delay or Redis Outage):** Logout commits `REVOKED` on primary while Redis is down or outbox is delayed → `R2` queries primary directly, observes `REVOKED`, and is rejected (`401`).

### 15.2 Acceptance-Test Scenarios

|**Test Scenario**|**Setup / Execution**|**Expected Result**|
|---|---|---|
|**1. Normal active session**|Valid non-expired JWT (`sub`, `sid`, matching `tokenVersion`) with `ACTIVE` user and family on primary.|Request accepted (`200`).|
|**2. Revoked session (single logout)**|`POST /auth/logout` (`revokeAllSessions: false`) commits; subsequent request presents same JWT.|Rejected immediately (`401`).|
|**3. Revoked session with Redis unavailable**|Stop/disconnect Redis; present JWT for a revoked session.|PostgreSQL primary detects revocation; rejected (`401`).|
|**4. Delayed** `ACTIVE` **read after revocation**|Pause Request A after primary read of `ACTIVE`; commit revocation; resume Request A; send Request B.|Request A cannot publish stale state; Request B is rejected (`401`).|
|**5. Delayed outbox event**|Pause Outbox Publisher; commit revocation; send new request with old JWT.|Rejected immediately (`401`); outbox delay does not extend authorization.|
|**6. Global logout (**`token_version` **increment)**|`POST /auth/logout` (`revokeAllSessions: true`) commits; send requests from 2 different sessions using old JWTs.|Both sessions rejected immediately (`401`).|
|**7. High-risk in-flight revocation (R10)**|Request A passes `JwtAuthGuard` for a financial allocation; revocation commits before A's write transaction acquires `FOR SHARE OF u, f`.|Write transaction re-check fails; transaction rolls back and returns `401`.|
|**8. Expired access token**|Present JWT with `exp` in the past (with Redis up or down).|Rejected (`401`) at cryptographic validation before querying PostgreSQL.|

## 16. API and Integration Baseline Status

Activity 3.3.3 Part 1 v1.4.7 is recorded as the consolidated final IAM and Tenancy API baseline in the submitted Phase 3 source.

The API and integration design is implementation-ready according to that source.

This status does not independently prove that:

- All endpoints have been implemented.

- All generated SDKs compile.

- All integration adapters work against real providers.

- All concurrency and failure tests pass.

- Gate 2 has been approved.

Those outcomes require implementation and archived verification evidence.

---

## 17. Related Documents

- [admissions-and-finance-api-spec.md](admissions-and-finance-api-spec.md) — Activity 3.3.3 Part 2 (`3.3.3.3` Admissions & Enrollment, `3.3.3.6` Finance)
- [phase-3-architecture-baseline.md](../../03-system-architecture/phase-3-architecture-baseline.md) — Stack, modular layout, `ADR-001`–`ADR-014`
- [physical-database-design-and-migration.md](../database/physical-database-design-and-migration.md) — `DB-CHG-002`, RLS, composite FKs, outbox
- [client-and-realtime-integration-design.md](../frontend/client-and-realtime-integration-design.md) — Web/mobile auth storage, Socket.IO reconnect
- [external-integrations-and-operations.md](../infrastructure/external-integrations-and-operations.md) — Adapter contracts (Telegram, Verification, AI/OCR)
- [coding-standards-and-contract-generation.md](../../05-implementation/coding-standards-and-contract-generation.md) — OpenAPI 3.1.0 SDK codegen workflow
