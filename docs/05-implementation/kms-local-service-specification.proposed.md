# Specification: Local KMS Development Stub (`kms-local`) — Implemented Local-Dev-Only Specification (Corrective Record)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration, Knowledge Management & Intelligent Workflow Automation Platform

**Phase:** Wave 0 — Foundation & Database Verification (W0-D1 follow-up)

**Proposal ID:** `W0-D1-PROP-001` · **Revision:** R1 (Stage 1 findings revision, 2026-12-25; **approved documentation-only 2026-12-25**) + Stage 3 implementation record (§21) + corrective record (§22, 2026-12-26 under `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01`) *(recorded in `.agent/decisions/proposed-changes.md`; related to `W0-D1-OPEN-001` / `W0-D1-DEF-001`)*

**Status:** **APPROVED — FROZEN as corrective documentation under `APR-FRZ-01`; implemented under `PLAN-W0-KMS-S3-001`; corrective implementation (`WP-01`–`WP-05`) statically checked only; Stage 3 implementation NOT ACCEPTED; runtime re-verification NOT RUN/BLOCKED; Stage B runtime `BLOCKED` on prerequisite P1; independent re-review required** (see §21–§22; historical §17–§20 preserved unchanged). Document approval/freeze is separate from Stage 3 acceptance.

**Date:** 2026-12-25 · **Stage 2 Approval Date:** 2026-12-25 · **Corrective Approval Date:** 2026-12-26 · **Last Updated:** 2026-12-26

**Authority note (historical Stage 2, preserved):** Revision R1 was **APPROVED as documentation only** by explicit user decision on 2026-12-25 (session messages #342/#353), together with `CR-KMS-001` Option A1, `CR-KMS-002` Option A, `CR-KMS-003` Option E1b, `CR-KMS-004` Option F1, `CR-KMS-005` Option A, and `CR-KMS-006` Option D1. That approval did not itself authorize implementation; implementation followed under separate explicit Stage 3 authorization (`PLAN-W0-KMS-S3-001`, 2026-12-26). Frozen `DB-CHG-007 v1.4.8` is not modified in place. The exact Stage 3 Implementation Plan is in `.agent/tasks/wave-0-kms-stage3-implementation-plan.md`. **Corrective authority (2026-12-26):** the user approved `PLAN-W0-KMS-S3-REMEDIATION-001` scope items `APR-CODE-01`–`03`, `APR-SQL-01`–`04` (including narrowly scoped Stage B `009` durable maintenance state), `APR-INFRA-01`, `APR-DOC-01`–`02`, `APR-FRZ-01`–`02`, and `APR-USER-01`, with `DEC-01`–`DEC-07` as recorded in `.agent/tasks/evidence/w0-kms-stage3/corrective-approval-request.md` and the corrective status note. This specification's corrective revision is approved/frozen under `APR-FRZ-01`; that freezes the document only and does not accept Stage 3 implementation (which remains **NOT ACCEPTED**), does not authorize runtime verification (`APR-RUN-01`/`WP-06` not authorized; **NOT RUN/BLOCKED**), and does not authorize baseline `001`–`006` recovery/materialization (`APR-W0D2-01` deferred). Work stops at `W0-D2-baseline` before `WP-06`.

**Stage 1 Revision Note (2026-12-25):** Independent validation of findings `F-01a`, `F-01b`, `F-01c`, `F-02`, `F-03`, `F-04`, `F-05`, and `F-06` corrected overclaims in this draft and recorded unresolved gaps for explicit change-control approval. In particular: (a) `infra/docker-compose.yml` already defines the `kms-local` service (lines 172–183); only `infra/docker/kms-local.Dockerfile` is absent (§2.3); (b) frozen `auth._verify_kms_evidence_core(...)` in `DB-CHG-007 v1.4.8` does **not** check `requestId`, `responseStatus`, `errorCode`, or `retryable`, the live/historical verifier interfaces lack `requestId`, and `cancel_kms_deletion_for_legal_hold` / `record_kms_cancellation_failed_key_destroyed` lack effective-time guards (§5.2, §7, §12, §18); (c) there is no approved registration/provisioning/rotation/retirement/revocation path for `auth.kms_evidence_verification_keys`, whose privileges are revoked from all runtime roles and which rejects unknown `kid` (§6.3, §12, §18); (d) public-key retrieval for each worker was mis-specified in the earlier draft and the "read-only local bundle" was undefined (§4, §18); (e) replay-cache TTL floors and fail-closed Redis error behavior were missing (§7, §8, §11, §18); (f) failure-response and PostgreSQL-verifiable success/reconciliation contracts were conflated (§5.2, §9, §18); and (g) one local process holding both signing keys is a local-only co-location risk requiring explicit risk acceptance or a split-process design (§4, §13, §18). At Stage 1 these correction scopes were recorded as **PROPOSED — NOT APPROVED**; on 2026-12-25 the user approved this proposal documentation-only and `CR-KMS-001`–`CR-KMS-006` with the options recorded in §17/§20 (implementation remains pending separate Stage 3 authorization). Stage 1 history is preserved in §18, `.agent/decisions/change-requests/`, and `.agent/tasks/wave-0-kms-stage1-findings-analysis.md`.

---

## 1. Purpose, Scope & Non-Goals

### 1.1 Purpose

Define a **local-development/CI-only KMS stub** (`kms-local`) specification (approved documentation-only 2026-12-25; implemented local-dev-only under Stage 3 authorization `PLAN-W0-KMS-S3-001` and reconciled under corrective scope `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01`, 2026-12-26) that conforms to the approved provider-independent contract and enables the approved local KMS disposition request/success/failure workflow to run end-to-end without staging/production credentials or exported worker private keys.

Approved source requirements consulted (current versions after corrective reconciliation):

- `docs/05-implementation/local-and-ci-environment-blueprint.md` (Doc 4.3 v1.8): §3 (`kms-local` port `8088`, local-only dev stub); §5.1 (runtime identity matrix); §5.2 (local vs. staging/production key handling); §5.3 (§4.3-07 request signing/atomic replay protection and §4.3-08 authenticated success/failure protocol); §9 (`P4-C06` local/staging divergence risk).
- `docs/05-implementation/repository-and-service-architecture.md` (Doc 4.2 v1.3): isolated `apps/kms-worker` (`svc_kms_worker`, no direct DB login) and worker/service identity separation.
- `docs/05-implementation/phase-4-implementation-strategy.md` (Doc 4.1 v1.1): `4.1-01` gate separation and `4.1-02` frozen KMS contract preservation/staging provider parity.
- `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` (v1.4.8, frozen): `auth.kms_evidence_verification_keys`, `auth.verify_kms_evidence_live(...)`, `auth.verify_kms_evidence_historical(...)`, and `internal_maintenance.*` KMS transition functions; corrections live in versioned Stage A `008` and Stage B `008`/`009` under `DB-CHG-007-v1.4.9-kms-addendum.md` (v1.4.10).
- `.agent/instructions/security-rules.md` rules 1, 7, 8, 9 (synthetic data, log/secret hygiene, KMS/worker isolation, Redis trust boundary).

### 1.2 In-Scope Behavior for the Local Stub (Implemented Local-Dev-Only)

- Local-only HTTP service at `kms-local:8088` on `sp-net` and host loopback `127.0.0.1:8088` only (`PORT=8088`, `KMS_ENV=local-dev-only`).
- Ephemeral CSPRNG-backed Ed25519 (RFC 8032) development keypairs generated inside `kms-local` at startup, covering separate key purposes:
  1. `maintenance-request-signing` key for the maintenance-worker request envelope;
  2. `kms-evidence-signing` key(s) for KMS success/failure disposition response envelopes;
  3. simulated target keys used only to exercise `ScheduleKeyDeletion`, `CancelKeyDeletion`, and `DescribeKey` state transitions.
- Implemented provider-neutral operations `Sign`, `DescribeKey`, `ScheduleKeyDeletion`, and `CancelKeyDeletion`; local-only public-key retrieval (`GetPublicKey`) for ephemeral development verification bootstrap; no private-key export.
- In-memory simulated key lifecycle and deletion state; no persistence, no database driver, no database credentials, and no outbound network dependency.
- Local-only failure responses/error mapping consistent with the authenticated request/success/failure protocol; the worker-only failure response vs PostgreSQL-verifiable success/reconciliation evidence separation (`F-06`; §5.2, §18) is implemented and statically checked only (runtime `NOT RUN/BLOCKED`).

**Prerequisite notes (Stage 1 history; resolved in scope by approved contracts, implementation static-checked only):** (1) Registration/provisioning/rotation/retirement/revocation of local verification keys in `auth.kms_evidence_verification_keys` was **not available** under frozen `DB-CHG-007 v1.4.8`; the approved provisioning contract (`F-03`; `CR-KMS-003` Option E1b) is implemented in Stage A `008` (versioned) with `DB-CHG-007 v1.4.8` untouched, and corrective hardening is recorded in §22. (2) One local process holding both `maintenance-request-signing` and `kms-evidence-signing` private keys provides token-level API separation only, not memory/process trust-boundary separation (`F-02`; §4, §13, §18); this local-dev-only risk is accepted under `CR-KMS-006` Option D1 with `P4-C06` open. (3) Public-key distribution to each worker was approved under `CR-KMS-004` Option F1 and implemented as authenticated local-only `GetPublicKey` with bounded allowlist-gated caches (§22).

### 1.3 Explicit Non-Goals

- **Not** a staging/production KMS, HSM, vault, AWS KMS emulator, or production assurance proof. `P4-C06` remains open; Stage 4 real-provider tests remain mandatory.
- **Not** a change to `packages/kms-adapter` provider interface, staging adapter behavior, worker responsibilities, or frozen Phase 3/4 architecture.
- **Not** a database client or authorization authority: `kms-local` must not connect to PostgreSQL, verify/authorize database state transitions, or replace `auth.verify_kms_evidence_live(...)` or PostgreSQL state-machine checks.
- **Not** a key escrow, backup, export, or import service: private key/seed bytes never leave process memory.
- **Not** an envelope field-encryption/AES-256-GCM service unless explicitly approved later; unsupported operations fail closed.
- **Not** production IAM, Object Lock, multi-tenant isolation, or KMS audit logging; those remain provider/application responsibilities.
- **Not** an online key-rotation/provisioning API for production; staging/production rotation stays with the external provider and approved deployment/Vault provisioning. The frozen DB baseline contains no `auth.kms_evidence_verification_keys` registration/rotation procedure; a security-owner provisioning contract was approved on 2026-12-25 under `CR-KMS-003` Option E1b and implemented in versioned Stage A `008` under Stage 3 authorization (corrective hardening recorded in §22; frozen v1.4.8 untouched).
- **Not** a database migration, schema change, or function change authored by this document. All baseline corrections identified in §18 were approved on 2026-12-25 (see §17/§20); the corrective SQL/environment implementation is recorded in §22 and Stage B `009` (`APR-SQL-04`), statically checked only pending `WP-06` runtime authorization.

---

## 2. Architecture & Component Boundaries

### 2.1 Component Responsibilities (Implemented Corrective Record)

| Component | Responsibility (Implemented Corrective Record) | Must Not Do |
| --- | --- | --- |
| `kms-local` (Compose service `kms-local` / container `sp-kms-local`; `infra/kms-local/` + `infra/docker/kms-local.Dockerfile`) | Hold ephemeral local Ed25519 keys in process memory; perform authorized `Sign`, `DescribeKey`, `ScheduleKeyDeletion`, `CancelKeyDeletion`; serve authenticated local-only `GetPublicKey`. | Connect to PostgreSQL, mount private keys into workers, call external KMS/Vault, persist key material, print secrets, or authorize DB transitions. |
| `apps/maintenance-worker` | Verify KMS response signatures; enqueue signed requests; verify failures/results binding; call approved PostgreSQL functions; run scheduled reconciliation with fresh requests. | Hold KMS evidence-signing private key or bypass PostgreSQL verification/state-machine authorization. |
| `apps/kms-worker` | Verify maintenance request signatures/freshness and atomically claim `requestId`; call local stub operations via provider-neutral adapter; sign canonical success/failure envelopes; enqueue to `bull:kms-results:*`. | Hold PostgreSQL drivers/credentials; use maintenance request-signing private key; trust Redis metadata as authorization. |
| Redis 7 / BullMQ | Transport-only queues and atomic replay caches (`bull:kms-requests:*`, `bull:kms-results:*`, `kms-worker:seen-requests:*`, `maint-worker:seen-failures:*`). | Be durable authority, carry private keys/PII, or enforce directional producer/consumer authorization on shared KMS queues. |
| PostgreSQL 18 (`DB-CHG-007 v1.4.8` + versioned Stage A `008` / Stage B `008`/`009`) | Independent Ed25519 evidence verification, live/historical key-state enforcement, binding checks, and one-time/state-machine transitions plus durable pending/retry state (`APR-SQL-04`). | Be modified in place at frozen v1.4.8 or executed without explicit runtime authorization. |

### 2.2 Local Data Flow (Implemented)

```text
maintenance-worker ──(local bearer auth; Sign maintenance request bytes)──> kms-local
maintenance-worker ──(signed request envelope)──> Redis bull:kms-requests:* ──> kms-worker
kms-worker ──(verify request signature + freshness + atomic requestId claim)
kms-worker ──(local bearer auth; provider-neutral KMS ops + Sign evidence)──> kms-local
kms-worker ──(signed success/failure envelope)──> Redis bull:kms-results:* ──> maintenance-worker
maintenance-worker ──(verify signature/binding; atomic failure cache; call internal_maintenance.*)
internal_maintenance.* ──> auth.verify_kms_evidence_live(...) ──> PostgreSQL state-machine transition
```

- The local flow preserves the Doc 4.3 §5.3 trust boundaries. A valid signature alone is never authorization for a database transition; PostgreSQL independently verifies and binds evidence before mutating state. The Stage 1 verifier/timing gaps (`F-01a/b/c`, `F-06`) were approved for correction (`CR-KMS-001` A1, `CR-KMS-002` A, `CR-KMS-005` A) and are implemented via versioned Stage A `008` / Stage B `008` (and Stage B `009` durable pending state under `APR-SQL-04`), statically checked only; runtime re-verification is `NOT RUN/BLOCKED` (`WP-06`).
- `maintenance-worker` and `kms-worker` authenticate separately to `kms-local` with distinct workload credentials and distinct private-key signing permissions. No shared bearer token or unauthenticated key endpoint exists. Distinct tokens do **not** isolate process memory when both private keys live in one `kms-local` process (`F-02`; §13, §18).
- Key registration/provisioning (`F-03`) and public-key distribution (`F-04`) are resolved in scope by approved `CR-KMS-003` Option E1b and `CR-KMS-004` Option F1 (implemented local-dev-only; corrective hardening in §22); `kms-local` itself remains DB-less while the separate provisioning script/principal registers public keys.
- In staging/production, `kms-local` is replaced by the external KMS/Vault provider implementation of the approved adapter contract; no local HTTP endpoint, synthetic ARN, local token, or local key is used.

### 2.3 Deployment Contract

| Property | Implemented Local Requirement |
| --- | --- |
| Compose service / container | `infra/docker-compose.yml` defines service `kms-local` with per-file secret mounts; `infra/docker/kms-local.Dockerfile` is implemented (Node 22 pinned by exact digest, `USER node`, no package install/network fetch), and `infra/kms-local/` contains the local service modules. Compose sets `PORT=8088`, `KMS_ENV=local-dev-only`, `KMS_LOCAL_BIND_HOST=0.0.0.0` (container bind override; host publish remains loopback), `KMS_LOCAL_DELETION_DELAY_SECONDS=604800`, `KMS_LOCAL_FAULT_MODE=none`, token file paths, read-only root filesystem, tmpfs secret files, and healthcheck. |
| Network exposure | `sp-net` internal bridge; host port mapping `127.0.0.1:8088:8088` only, never `0.0.0.0`; server default bind `127.0.0.1` with Compose override `KMS_LOCAL_BIND_HOST=0.0.0.0`. |
| Required env | `PORT=8088`; `KMS_ENV=local-dev-only`; strict validation of all supported local settings (`KMS_LOCAL_BIND_HOST`, `KMS_LOCAL_DELETION_DELAY_SECONDS` bounds `1..2592000`, token file paths, fault mode). |
| Fail-closed startup | Abort non-zero if `KMS_ENV` is missing/not exactly `local-dev-only`, port/config invalid, auth tokens missing/malformed, CSPRNG/key generation fails, or any DB credential/URL/driver configuration is present. |
| Runtime user / secrets | Non-root service process (`USER node` in image); local workload tokens are per-file host secret mounts copied by `container-secret-init.sh` into ephemeral `0400` tmpfs files owned by `node`; host `.secrets/` stays `0700` / files `0600`. Private keys are generated in memory, not mounted as files. |
| Persistence | None: keys and simulated lifecycle state are process-memory only; restart destroys private keys and lifecycle state. Verification-key registration/provisioning/retirement/revocation uses the approved `CR-KMS-003` Option E1b Stage A `008` provisioning functions via the separate provisioning principal/script (not `kms-local` itself; runtime via provisioning script). |
| Outbound calls | None required; no external provider calls, proxy fallback, or staging/production KMS fallback. |
| Logging | Structured non-secret fields only (key ID, purpose, operation, state, error code/correlation ID). Never log private keys, seeds, raw request messages by default, bearer tokens, or full env/config dumps. |

---

## 3. Interface & Request/Response Contracts

### 3.1 Transport & General Rules

- HTTP/1.1 over loopback/internal `sp-net`; JSON UTF-8 request/response bodies only; `Content-Type: application/json` required for requests with bodies.
- Unknown fields, wrong content types, malformed JSON/base64, invalid enum/state values, and oversized bodies are rejected fail-closed.
- All timestamps are UTC RFC 3339 strings (millisecond precision, e.g. `2026-12-25T04:00:00.000Z`); all UUIDs are canonical lowercase UUID strings; `pepperVersion` is a positive small integer.
- `keyId` is an opaque local key-version identifier (`local-<uuidv7>`); `keyArn` is a synthetic local-only reference (`arn:local-kms:local-dev-only:key/<keyId>`); `kid` is the unique verification key identifier carried in signed envelopes (equal to `keyId` for local keys), aligned with `packages/kms-adapter` types. Synthetic local ARNs must never be accepted or emitted in staging/production.

### 3.2 Operations (Implemented)

| Operation | Method & Path | Purpose | Provider-Contract Status |
| --- | --- | --- | --- |
| Health/liveness | `GET /healthz` | `200 {"status":"ok","mode":"local-dev-only"}` after keys/auth initialization; no key or secret data. | Local operational endpoint only. |
| `DescribeKey` | `POST /v1/keys/{keyId}/describe` | Return key metadata/state/timestamps, never private material. | Approved provider-neutral operation name. |
| `Sign` | `POST /v1/keys/{keyId}/sign` | Sign exact raw message bytes with an authorized local signing key purpose. | Approved provider-neutral operation name. |
| `ScheduleKeyDeletion` | `POST /v1/keys/{keyId}/schedule-deletion` | Move an enabled simulated target key to `PENDING_DELETION` with scheduled/effective timestamps. | Approved provider-neutral operation name. |
| `CancelKeyDeletion` | `POST /v1/keys/{keyId}/cancel-deletion` | Cancel a pending deletion before effective time and return to `ENABLED`. | Approved provider-neutral operation name. |
| `GetPublicKey` | `GET /v1/keys/{keyId}/public-key` | Local-only helper returning Ed25519 public key + `kid`/algorithm/state for ephemeral dev verification bootstrap; never private key. | **Local-only helper approved under `CR-KMS-004` Option F1 (2026-12-25; implemented under Stage 3); not part of frozen staging/production provider operation set; never Redis, never private keys; per-workload allowlists and bounded worker caches (`5..3600s`, default `300s`, max entries).** |

No `Verify`, `CreateKey`, `RotateKey`, `Encrypt`, `Decrypt`, or `GenerateDataKey` provider endpoint is implemented or proposed. Verification is performed by consumers/PostgreSQL with public keys (see §5). Local key creation occurs at startup; local rotation is modeled through restart/re-provisioning and public-key overlap rather than a production rotation API (see §6).

### 3.3 JSON Contracts

**`Sign` request**
```json
{
  "messageBase64": "<standard RFC 4648 base64 of exact bytes to sign, no whitespace>",
  "messageType": "RAW"
}
```
- `messageType` must be `RAW`; `DIGEST` is rejected because the approved Ed25519 protocol signs the exact canonical envelope bytes.
- Decoded message bounds: non-empty and ≤ 64 KiB. No message content is logged by default.

**`Sign` response (`200`)**
```json
{
  "keyId": "local-...",
  "keyArn": "arn:local-kms:local-dev-only:key/local-...",
  "kid": "local-...",
  "algorithm": "Ed25519",
  "signatureBase64": "<64-byte detached Ed25519 signature in standard base64>",
  "signedAt": "2026-12-25T04:00:00.000Z"
}
```

**`DescribeKey` response (`200`)**
```json
{
  "keyId": "local-...",
  "keyArn": "arn:local-kms:local-dev-only:key/local-...",
  "kid": "local-...",
  "keyPurpose": "tenant-closure-target",
  "algorithm": "Ed25519",
  "state": "ENABLED",
  "keyUsage": "SIMULATED_LIFECYCLE_ONLY",
  "createdAt": "2026-12-25T04:00:00.000Z",
  "deletionScheduledAt": null,
  "deletionEffectiveAt": null
}
```
- `DescribeKey` must omit private key material and must not reveal keys/purposes to unauthorized callers.
- Local state naming is implemented; adapter/worker mapping to PostgreSQL `observedKeyState` values (`Deleted`, `NotFoundAfterScheduledEffectiveDate`) is implemented and statically checked only (runtime `NOT RUN/BLOCKED`).

**`ScheduleKeyDeletion` request**
```json
{
  "deletionDelaySeconds": 604800
}
```
- Under approved `DEC-02` (corrective `WP-04`), client-supplied `scheduledAt` is **rejected with `400`** (`scheduledAt is not accepted; deletion scheduling is server-authoritative`). Deletion scheduling uses server-authoritative UTC (`scheduledAt = server now`) with a configurable deletion delay; `deletionDelaySeconds` is optional in local-dev mode with bounds `1..2592000` and default `604800`, also configurable via `KMS_LOCAL_DELETION_DELAY_SECONDS` (Compose `604800`). `validateScheduleBody` accepts only `deletionDelaySeconds`.
- Response (`200`): `{ "keyId", "keyArn", "state": "PENDING_DELETION", "deletionScheduledAt", "deletionEffectiveAt" }` with `deletionEffectiveAt > deletionScheduledAt`.
- Allowed only from `ENABLED` for authorized lifecycle callers and permitted key purpose.

**`CancelKeyDeletion` request**
```json
{ "cancelledAt": "2026-12-25T04:05:00.000Z" }
```
- Allowed only while `PENDING_DELETION` and before `deletionEffectiveAt`; response (`200`) returns `{ "keyId", "keyArn", "state": "ENABLED", "deletionScheduledAt": null, "deletionEffectiveAt": null }`.

**`GetPublicKey` response (`200`)**
```json
{
  "keyId": "local-...",
  "kid": "local-...",
  "algorithm": "Ed25519",
  "publicKeyBase64": "<32-byte raw Ed25519 public key>",
  "publicKeyPem": "-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----\n",
  "state": "ENABLED"
}
```
- Public-key encoding (raw 32-byte base64 and/or SPKI PEM) and key-purpose authorization use the approved `CR-KMS-004` Option F1 authenticated local-only `GetPublicKey` helper (approved 2026-12-25; implemented under Stage 3) with strict per-workload allowlists. Each worker verifies the other party's envelopes with the corresponding public keys: `kms-worker` needs `maintenance-request-signing` verification public keys; `maintenance-worker` needs KMS evidence/response-verification public keys. Public keys are never fetched from Redis and never include private material. Worker public-key caches (`public-key-cache.ts`/`response-verifier.ts`) are allowlist-gated memory caches bounded to TTL `5..3600s` (default `300s`) and a maximum entry count (`≤64`), fail closed for `maxEntries > 64`/invalid TTL, and contain no Redis references.

**`GET /healthz` response (`200`)**
```json
{ "status": "ok", "mode": "local-dev-only" }
```

---

## 4. Authentication & Authorization

- Every endpoint except `GET /healthz` requires `Authorization: Bearer <token>`. Missing, malformed, unknown, or revoked tokens return `401 KMS_ACCESS_DENIED` with the stable error envelope and no key metadata/signature/state change.
- Tokens are **distinct per-workload local development credentials** at minimum for `maintenance-worker` and `kms-worker`. They are local-only synthetic secrets generated/provisioned by the implemented init flow, never committed, never logged, never placed in Redis/queue payloads, and stored only in memory or a `0400` tmpfs copy per the approved per-file container-secret pattern. Rotation occurs by restart/re-provisioning the disposable local stack.
- No shared admin token, unauthenticated lifecycle operation, or wildcard key-purpose access is implemented or proposed.
- **Corrected authorization matrix (approved under `CR-KMS-004` Option F1 on 2026-12-25; implemented under Stage 3; corrective hardening under `DEC-03` — fixes `F-04`):** private signing permissions remain strictly separated per workload; public verification keys are non-secret and each worker is allowed to read only the public verification keys it needs to verify incoming envelopes (never another workload's private key or unrelated key metadata).

| Caller | `Sign` allowed purposes | `GetPublicKey` allowed verification keys | `DescribeKey` / lifecycle allowed purposes |
| --- | --- | --- | --- |
| `maintenance-worker` | `maintenance-request-signing` only | KMS evidence/response-verification keys (`kms-evidence-signing`) required to verify KMS success/failure responses | None on KMS evidence-signing or target keys |
| `kms-worker` | `kms-evidence-signing` only | `maintenance-request-signing` verification keys required to verify signed requests (and its own evidence-signing public key if needed for bootstrap) | KMS evidence-signing metadata + simulated target keys only |
| `api` / `worker` / `outbox-relay` | None | None | None |

- Public-key access does not authorize signing or private-key access; wrong-purpose signing/lifecycle attempts return uniform `403 KMS_ACCESS_DENIED`; unknown/disallowed key lookups return uniform `403` denial (`accessDenied("KMS access denied")`) without revealing whether a key exists; malformed keyId percent-encoding returns `400 KMS_INVALID_REQUEST` (`Invalid keyId percent-encoding`). The local-only authenticated `GetPublicKey` helper (Option F1) was approved by `CR-KMS-004` on 2026-12-25 and is implemented under Stage 3; `WP-04` hardened key existence non-disclosure under `DEC-03`.
- **Trust-boundary caveat (`F-02`):** if one `kms-local` process holds both `maintenance-request-signing` and `kms-evidence-signing` private keys, the matrix limits API-level signing permissions but does not isolate process memory. This local co-location risk was accepted as local-dev-only under **CR-KMS-006 Option D1** on 2026-12-25 (implemented local-dev-only; `P4-C06` remains open); it must not be represented as equivalent to production trust-boundary separation.
- `apps/api` JWT signing keys remain outside `kms-local` and outside `apps/kms-worker`; no JWT signing key is implemented or proposed here.
- `kms-local` accepts no database credentials and must reject startup if database/credential-bearing configuration is supplied.

---

## 5. Canonical Request Construction & Signing/Verification Operations

### 5.1 Canonical Request Envelope (Maintenance → KMS Worker)

The approved Doc 4.3 §5.3 protocol requires `maintenance-worker` to sign a canonical request envelope binding:

`operationType` ∈ {`SCHEDULE_KEY_DELETION`, `CANCEL_KEY_DELETION`, `CONFIRM_KEY_DESTROYED`, `CANCEL_FAILED_KEY_DESTROYED`}, `schoolId`, `pepperVersion`, `kmsKeyArn`, `dispositionOperationId`, unique `requestId` (UUIDv7), `issuedAt`, and `expiresAt`.

**Implemented encoding (approved for implementation under separate Stage 3 authorization; implemented local-dev-only under `PLAN-W0-KMS-S3-001`, statically checked only):**

1. Construct a JSON object with exactly the approved binding fields and no unknown fields:
   ```json
   {
     "dispositionOperationId": "<uuid>",
     "expiresAt": "2026-12-25T04:05:00.000Z",
     "issuedAt": "2026-12-25T04:00:00.000Z",
     "kmsKeyArn": "arn:local-kms:local-dev-only:key/...",
     "operationType": "SCHEDULE_KEY_DELETION",
     "pepperVersion": 1,
     "requestId": "<uuidv7>",
     "schoolId": "<uuid>"
   }
   ```
2. Canonicalize with **RFC 8785 JSON Canonicalization Scheme (JCS)** UTF-8 bytes (consistent with the approved JCS canonicalization discipline in Docs 4.2/4.5/4.6), encode the canonical bytes as standard RFC 4648 base64 with no whitespace, and represent the envelope as:
   ```text
   kmsreq.v1.<kid>.<payload_b64>.<sig_hex>
   ```
   where `<sig_hex>` is the 128-character lowercase hex encoding of the 64-byte Ed25519 signature over the UTF-8 bytes `kmsreq.v1.<kid>.<payload_b64>`.
3. The domain-separated prefix `kmsreq.v1.` prevents cross-protocol signature reuse with the frozen `v2.` KMS evidence envelope. Exact request-envelope serialization is a proposal only and does not modify the approved `v2.` evidence format.
4. `maintenance-worker` obtains the signature by calling `kms-local` `Sign` on the exact signing input bytes using its `maintenance-request-signing` key and workload token. The private key never leaves `kms-local`.
5. `kms-worker` verifies using the approved `kid`-indexed maintenance verification public key set (distribution under approved `CR-KMS-004` Option F1; implemented local-dev-only; bounded allowlist-gated memory cache; never Redis), rejects unknown/retired/invalid keys, validates schema/allowed `operationType`, enforces freshness/skew, and atomically claims `requestId` before any KMS operation or failure response.

### 5.2 Frozen `v2.` KMS Evidence Envelope (KMS Worker → Maintenance Worker / PostgreSQL)

The approved envelope *wire format* is fixed by Doc 4.3 §5.3 and `DB-CHG-007 v1.4.8`; implementation must not alter it:

```text
v2.<kid>.<payload_b64>.<sig_hex>
```

- `<payload_b64>` is the standard base64 encoding of the UTF-8 JSON payload bytes; `<sig_hex>` is the 128-character lowercase hex encoding of the 64-byte Ed25519 signature over exact UTF-8 bytes `v2.<kid>.<payload_b64>`.
- The implemented generator canonicalizes payload JSON with RFC 8785 JCS before base64 encoding; however, verifiers (including PostgreSQL) verify the exact transmitted base64 payload string, **not** a re-canonicalized form. Re-encoding/reformatting invalidates verification.

**Stage 1 contract separation (`F-06`; approved under `CR-KMS-005` Option A; implemented under Stage 3 and corrective-hardened in `WP-04`):** the earlier draft conflated the worker-facing failure response with PostgreSQL-verifiable success/reconciliation evidence. This revision separates them:

1. **Worker-facing failure response (Doc 4.3 §5.3 line 130):** fields are `requestId`, `dispositionOperationId`, `operationType`, `responseStatus = "FAILED"`, stable `errorCode` (e.g. `KMS_THROTTLED`, `KMS_KEY_ALREADY_DELETED`, `KMS_ACCESS_DENIED`), `retryable` boolean, and `issuedAt`. It is verified by `maintenance-worker` (signature, freshness, binding to active pending operation) and **must not be submitted directly to PostgreSQL transition functions**: it omits `schoolId`, `pepperVersion`, `kmsKeyArn`, and `awsRequestId`, all of which frozen `auth._verify_kms_evidence_core(...)` requires, and it carries no operation-specific evidence field. A non-retryable failure triggers a fresh signed reconciliation request (`CONFIRM_KEY_DESTROYED` / `CANCEL_FAILED_KEY_DESTROYED` / etc.), whose resulting evidence envelope is a separately signed `v2.` evidence payload.
2. **PostgreSQL-verifiable evidence payload (Doc 4.3 §5.3 lines 129, 131):** structurally must carry the common fields (`schoolId`, `pepperVersion`, `dispositionOperationId`, `kmsKeyArn`, `operationType`, non-empty `awsRequestId`, `requestId`, `responseStatus = "SUCCEEDED"`) plus `issuedAt`, plus operation-specific fields required by the transition function (`effectiveAt` future for schedule; allowed `observedKeyState` ∈ {`Deleted`, `NotFoundAfterScheduledEffectiveDate`} for destruction/reconciliation). The Stage 1 gaps (`F-01a`, `F-01b`) were approved under `CR-KMS-001` Option A1 / `CR-KMS-005` Option A and are implemented in versioned Stage A `008` / Stage B `008`; runtime re-verification of the corrective SQL is **NOT RUN/BLOCKED** pending `WP-06`/`APR-RUN-01` and W0-D2 baseline resolution. Frozen `DB-CHG-007 v1.4.8` remains untouched.
- Example KMS success/reconciliation evidence payload shape (illustrative only; field values synthetic):
  ```json
  {
    "requestId": "<uuidv7>",
    "dispositionOperationId": "<uuid>",
    "operationType": "SCHEDULE_KEY_DELETION",
    "responseStatus": "SUCCEEDED",
    "schoolId": "<uuid>",
    "pepperVersion": 1,
    "kmsKeyArn": "arn:local-kms:local-dev-only:key/...",
    "awsRequestId": "<local-request-id>",
    "effectiveAt": "2027-01-01T00:00:00.000Z",
    "issuedAt": "2026-12-25T04:00:01.000Z"
  }
  ```
- Example worker-facing failure payload shape (never passed directly to PostgreSQL; values synthetic):
  ```json
  {
    "requestId": "<uuidv7>",
    "dispositionOperationId": "<uuid>",
    "operationType": "CANCEL_KEY_DELETION",
    "responseStatus": "FAILED",
    "errorCode": "KMS_KEY_ALREADY_DELETED",
    "retryable": false,
    "issuedAt": "2026-12-25T04:00:01.000Z"
  }
  ```
- `awsRequestId` in local dev is a synthetic local operation identifier; it is clearly local-only and must never be mistaken for a cloud request ID. In staging/production it is the actual provider request ID. Frozen `record_kms_deletion_scheduled(...)` stores it in `kms_schedule_request_id` (SQL line 1147); the versioned Stage B `008` six-argument transition functions add `p_request_id UUID` and bind the protocol `requestId` (Stage B `009` adds durable pending/retry state under `APR-SQL-04`).

### 5.3 Signing and Verification Operations by Component

| Operation | Component | Implemented Behavior / Approved Control |
| --- | --- | --- |
| `Sign` primitive | `kms-local` | Ed25519 only; strict base64/size/type validation; authorized key purpose only; 64-byte deterministic signature returned; no private key or seed returned/logged. |
| Request signature creation | `maintenance-worker` (via local `Sign` in local dev; approved signing identity in staging) | Signs canonical request bytes with `maintenance-request-signing` purpose; builds `kmsreq.v1` proposal envelope. |
| Request signature verification | `kms-worker` | Verifies Ed25519 signature against `kid` verification public key (distribution under approved `CR-KMS-004` Option F1; implemented local-dev-only with bounded allowlist-gated cache); rejects forged, altered, expired, replayed, or wrong-purpose requests before calling KMS; dead-letters without KMS call. |
| Evidence/failure response signing | `kms-worker` (via local `Sign`/external provider in staging) | Signs exact `v2.` envelope bytes with KMS evidence/response-signing purpose; enqueues signed envelope to `bull:kms-results:*`. Emits worker-facing failure responses and PostgreSQL evidence per the separated schemas in §5.2 (`F-06`); `processor.ts` fails closed with `KMS_RESPONSE_INVALID` when `DescribeKey` response lacks `awsRequestId`. |
| Response signature verification | `maintenance-worker` | Verifies signature with KMS response-verification public key; matches active pending operation, signature binding, freshness, and protocol fields; atomic failure replay claim with TTL floor; then calls PostgreSQL only with a PostgreSQL-verifiable evidence envelope. Never submits a worker-only failure response directly to PostgreSQL (`F-06`). |
| Live evidence verification | PostgreSQL `auth.verify_kms_evidence_live(...)` → `auth._verify_kms_evidence_core(...)` | Independently parses `v2.` envelope, resolves `kid` public key/state, enforces live freshness/key retirement, verifies Ed25519 signature, and binds `schoolId`/`pepperVersion`/`dispositionOperationId`/`kmsKeyArn`/`operationType`/non-empty `awsRequestId` plus expected `requestId` and `responseStatus = 'SUCCEEDED'` (corrected in versioned Stage A `008`/`Stage B 008`; approved `CR-KMS-001` Option A1 / `CR-KMS-005` Option A under `DEC-05`). Grant restricted to `app_owner`/transition functions. Frozen v1.4.8 lacked these checks; historical record preserved. |
| Historical evidence verification | PostgreSQL `auth.verify_kms_evidence_historical(...)` | Same cryptographic/binding checks without live freshness window; enforces retired-key `issuedAt <= retired_at` and rejects `REVOKED_COMPROMISED`; granted only to `sec_compliance_auditor`. Corrected signature in Stage A `008`. |
| State-machine authorization | PostgreSQL `internal_maintenance.*` | Never trusts signature alone; locks expected pepper row `FOR UPDATE`, checks current disposition state/operation binding/legal-hold constraints, enforces one-time transitions, persists `evidence_jsonb` and disposition event. Versioned Stage B `008` adds 6-argument transition functions with `p_request_id` binding and `CR-KMS-002` effective-time guards (`ALREADY_CANCELLED` idempotency preserved; zero mutation on reject); Stage B `009` (`APR-SQL-04`) adds durable `kms_pending_operations` pending/retry/reconciliation state and 9 hardened `SECURITY DEFINER` functions owned by `app_owner`, execute-only to `app_maintenance`, fixed `search_path = pg_catalog, pg_temp`, RLS, zero direct table privileges. Stage B runtime is `BLOCKED` on P1; corrective edits statically checked only (`WP-06` `NOT RUN/BLOCKED`). |

No provider-side `Verify` endpoint is implemented or proposed. Consumers and PostgreSQL verify with approved provisioned public keys; verification keys are never fetched over Redis. Public-key distribution to workers is approved under `CR-KMS-004` Option F1 (authenticated local-only `GetPublicKey`; implemented under Stage 3, statically checked only).

---

## 6. Key Identifiers, Lifecycle, Creation, Rotation, Retirement & Destruction

### 6.1 Key Identifiers and Purposes

- `keyId`: opaque local key-version identifier, unique per generated key; `keyArn` binds synthetic local ARN (`arn:local-kms:local-dev-only:key/<keyId>`); `kid`: unique envelope verification key identifier, equal to `keyId` for local keys. Evidence verification keys that PostgreSQL must resolve must exist in `auth.kms_evidence_verification_keys`; frozen `DB-CHG-007 v1.4.8` provided no runtime registration/provisioning/rotation/retirement/revocation path (`F-03`), which was approved under `CR-KMS-003` Option E1b and implemented in versioned Stage A `008` via the separate `sec_trust_anchor_owner`-owned provisioning functions and `svc_kms_registry_login` → `kms_registry_provisioner` principal/script (frozen table privileges remain revoked from runtime/worker roles; corrective hardening in §22).
- Key purposes are independent and never derived from one another:
  1. `maintenance-request-signing` — private key usable only through maintenance-worker purpose authorization; public key provisioned to kms-worker for request verification.
  2. `kms-evidence-signing` — private key usable only through kms-worker purpose authorization; public key used by maintenance-worker and PostgreSQL for evidence verification.
  3. `tenant-closure-target` — simulated lifecycle-only keys; no worker signing authorization; used to exercise `ScheduleKeyDeletion`/`CancelKeyDeletion`/`DescribeKey`.
- `apps/api` JWT signing keys are never managed, imported, or exposed by `kms-local`.
- Public keys are non-secret and may be exported via an approved local-only mechanism or read-only deployment provisioning; the local mechanism is the approved `CR-KMS-004` Option F1 authenticated local-only `GetPublicKey` helper (implemented local-dev-only; worker caches bounded `5..3600s`, default `300s`, max entries). Private keys never appear in API responses, database rows, Redis, logs, backups, env files, or `.secrets/`.
- **Local co-location caveat (`F-02`):** holding both private-key purposes in one `kms-local` process gives API-level purpose separation, not process/memory isolation. This local-dev-only co-location risk was accepted under `CR-KMS-006` Option D1 on 2026-12-25 (implemented local-dev-only; `P4-C06` remains open).

### 6.2 Lifecycle State Machine (Implemented)

| State | Entry / Meaning | `Sign` | `DescribeKey` | `ScheduleKeyDeletion` | `CancelKeyDeletion` |
| --- | --- | --- | --- | --- | --- |
| `ENABLED` | Active key; target key may be scheduled; signing key may sign for authorized purpose | Allowed for authorized signing purpose | Returns metadata/state | Allowed for target lifecycle key | Rejected (`KMS_INVALID_KEY_STATE`, non-retryable) |
| `PENDING_DELETION` | Deletion scheduled; `deletionScheduledAt`/`deletionEffectiveAt` recorded; effective time in future | Rejected (`KMS_INVALID_KEY_STATE`, non-retryable) to avoid use of a key pending deletion | Returns metadata + timestamps | Rejected as duplicate (`KMS_INVALID_KEY_STATE`, non-retryable); no silent re-schedule | Allowed only before effective time → `ENABLED` |
| `DESTROYED` | Effective time reached; private key/seed zeroized and removed from memory | Rejected (`KMS_KEY_ALREADY_DELETED`, non-retryable) | Returns destroyed/terminal observation only (adapter maps for reconciliation; no key material) | Rejected (`KMS_KEY_ALREADY_DELETED`) | Rejected (`KMS_KEY_ALREADY_DELETED`) |

- Effective-time transition may be lazy on access or timer-driven; destroyed key material must never be usable after `deletionEffectiveAt`. Cancel after effective time fails closed locally. **Database enforcement gap (`F-01c`) corrected:** frozen `cancel_kms_deletion_for_legal_hold(...)` and `record_kms_cancellation_failed_key_destroyed(...)` lacked `NOW() < kms_deletion_effective_at` / `NOW() >= kms_deletion_effective_at` guards; `CR-KMS-002` Option A was approved and implemented in versioned Stage B `008` (6-argument functions with `p_request_id` and effective-time guards while preserving `ALREADY_CANCELLED`). Stage B runtime is `BLOCKED` on P1; corrective static checks only.
- Duplicate schedule/cancel operations are not provider-idempotent; protocol-level replay protection plus explicit reconciliation handles uncertain outcomes (see §8/§11).
- On process stop/restart, all in-memory keys and state are destroyed; no rehydration or persistence is proposed. Local tests treat restart as fresh ephemeral key material; registry provisioning runs separately through the `CR-KMS-003` E1b provisioning script/principal implemented in Stage A `008`.

### 6.3 Key Creation, Rotation, Retirement & Destruction (Implemented Local Record)

| Phase | Local Behavior | Staging/Production Boundary |
| --- | --- | --- |
| **Creation** | At startup `kms-local` generates required Ed25519 keypairs using CSPRNG within memory; startup aborts non-zero on entropy/generation failure. Each key gets unique `keyId`/`kid`, purpose, timestamps. Registration in the database registry is not automatic; it occurs via the separate approved `CR-KMS-003` E1b provisioning script/principal implemented in versioned Stage A `008` (public material only). | Created/imported by external KMS/Vault under IAM/Vault authorization; never generated/exported as worker-mounted private key files. Verification-key registration in `auth.kms_evidence_verification_keys` uses the approved provisioning procedure. |
| **Rotation** | Completed by restarting/re-provisioning the disposable local stack with fresh keypairs and new `kid`s; public verification keys may retain retired public keys for dual-key overlap. No online rotate endpoint. Registry rotation/retirement uses the implemented `CR-KMS-003` E1b provisioning functions. | Approved dual-key overlap (`ACTIVE_SIGNING` + `RETIRED_VERIFY_ONLY` until in-flight request expiry), managed through provider/IAM/Vault plus registry provisioning; no local-stub paths. |
| **Retirement** | Old `kid` remains verification-only in local verification material/database registry (`RETIRED_VERIFY_ONLY` with `retired_at`), not usable for new signing. Public verification key remains for historical checks until approved retention end; via implemented `CR-KMS-003` E1b provisioning functions. | `auth.kms_evidence_verification_keys` marks `RETIRED_VERIFY_ONLY` with `retired_at`; live/historical verifier enforces `issuedAt <= retired_at` for retired keys, via approved security-owner provisioning contract. |
| **Destruction** | Effective scheduled deletion or process stop destroys private key/seed buffers (best-effort zeroization) and removes material from memory; terminal state cannot be reversed. | External provider deletion scheduling/effective destruction and PostgreSQL/KMS audit evidence; no local destroy endpoint or export. |
| **Revocation/compromise** | Local verification registry state (`REVOKED_COMPROMISED`) rejects evidence; recovery requires re-provisioning, not local API; via implemented `CR-KMS-003` E1b provisioning functions. | `REVOKED_COMPROMISED` is terminal in `auth.kms_evidence_verification_keys` and rejected by verifier, via approved security-owner provisioning contract. |

- `auth.kms_evidence_verification_keys` allowed states in the frozen contract: `ACTIVE_SIGNING`, `RETIRED_VERIFY_ONLY`, `REVOKED_COMPROMISED`. Frozen schema/trigger behavior is not altered by this specification; the versioned provisioning functions implement register/retire/revoke/rotate behavior without granting runtime/worker table privileges. Corrective hardening (owner/ACL/grant assertions) is recorded in §22; runtime re-verification is `NOT RUN/BLOCKED`.
- No private-key backup/restore, escrow, export, or import operation is proposed.

---

## 7. Request Freshness & Validation

| Object | Validation (Corrective Implementation Record) |
| --- | --- |
| Signed request envelope | `requestId` unique UUIDv7; `operationType` in approved four-value enum; UUID fields well-formed; `kmsKeyArn` matches expected local/provider format and pending operation; `issuedAt` and `expiresAt` parseable UTC timestamps; `issuedAt < expiresAt`; lifetime `expiresAt - issuedAt` ≤ 5 minutes; clock skew ±5 seconds; reject if `issuedAt > now + 5s` or `expiresAt <= now`; reject unknown fields/invalid schema. |
| Replay claim | `kms-worker` atomically claims `kms-worker:seen-requests:<requestId>` with Redis `SET ... NX EX <ttl>` before calling KMS. **TTL floor (`F-05`, `CR-KMS-005` Option A, implemented):** at least max request lifetime (5 minutes = 300s) + clock skew (5s) = **305s**; configured default `600s` validated ≥ floor at startup (`REQUEST_TTL_FLOOR_SECONDS = 305`, `REQUEST_TTL_DEFAULT_SECONDS = 600`). Duplicate/replayed `requestId` rejected and dead-lettered without KMS call. Any Redis error/timeout/ACL denial during claim fails closed: no KMS call, no DB mutation, no fallback cache. |
| Success evidence envelope | Versioned Stage A `008` live verifier (`auth.verify_kms_evidence_live`/`_verify_kms_evidence_core`): `issuedAt` not older than 15 minutes and not more than 5 seconds in future; `kid` known Ed25519 key; key not `REVOKED_COMPROMISED`; if `RETIRED_VERIFY_ONLY`, `issuedAt <= retired_at`; validates signature over exact `v2.<kid>.<payload_b64>`; binds `schoolId`, `pepperVersion`, `dispositionOperationId`, `kmsKeyArn`, `operationType`, non-empty `awsRequestId`, and (approved `CR-KMS-001` A1) expected `requestId` plus `responseStatus = 'SUCCEEDED'`; failure-only metadata is not accepted as success evidence. Transition-specific fields: `effectiveAt` future required by `record_kms_deletion_scheduled`; `observedKeyState` allowed values required by `confirm_kms_key_destroyed` and `record_kms_cancellation_failed_key_destroyed`. Frozen v1.4.8 lacked the `requestId`/`responseStatus` checks (`F-01a/b`) and is untouched; Stage B runtime is `BLOCKED` on P1 and corrective runtime is `NOT RUN/BLOCKED`. |
| Failure response envelope (worker-facing only) | Doc 4.3 §5.3 line 130 Option A: `issuedAt` within ±5s skew and max 15 minutes freshness; signature valid against KMS response-verification public key; `requestId`, `dispositionOperationId`, `operationType` match an active pending operation; `responseStatus = FAILED`; stable `errorCode`/`retryable`; failure `requestId` atomically recorded in `maint-worker:seen-failures:<requestId>` (`SET NX EX`) before processing; replayed/mismatched/expired responses rejected with no DB mutation/retry/reconciliation trigger. **TTL floor (`F-05`, implemented):** at least max failure freshness (15 minutes = 900s) + clock skew (5s) = **905s** (also covers `issuedAt` up to 5s in the future at claim time); configured default `1200s` validated ≥ floor at startup (`FAILURE_TTL_FLOOR_SECONDS = 905`, `FAILURE_TTL_DEFAULT_SECONDS = 1200`). Redis errors fail closed. This envelope omits `schoolId`, `pepperVersion`, `kmsKeyArn`, `awsRequestId` and must **not** be passed directly to PostgreSQL transition functions (`F-06`; separated by `CR-KMS-005` and enforced by worker contract markers). |
| Historical evidence verification | Versioned Stage A `008` historical verifier omits live freshness window but enforces key state/retirement (`issuedAt <= retired_at` for `RETIRED_VERIFY_ONLY`, rejects `REVOKED_COMPROMISED`) and the same corrected cryptographic/binding checks as live; restricted to `sec_compliance_auditor`. |
| Database transition timing | Versioned Stage B `008` `record_kms_deletion_scheduled` requires future `effectiveAt`; `confirm_kms_key_destroyed` rejects `NOW() < kms_deletion_effective_at`; `cancel_kms_deletion_for_legal_hold` enforces `NOW() < kms_deletion_effective_at` (preserving idempotent `ALREADY_CANCELLED`); `record_kms_cancellation_failed_key_destroyed` enforces `NOW() >= kms_deletion_effective_at` (`CR-KMS-002` Option A / `F-01c`). Frozen v1.4.8 lacked two guards (historical); Stage B runtime is `BLOCKED` on P1; corrective static checks only. Stage B `009` (`APR-SQL-04`) adds durable `internal_maintenance.kms_pending_operations` pending/retry/reconciliation state and bounded state functions. |
| Local KMS API | Strict schema/Zod validation; UUID/timestamp/enum/size/content-type checks; `Sign` raw message ≤ 64 KiB; unsupported `messageType`/operations rejected fail-closed; no algorithm negotiation/downgrade (Ed25519 only). |

Freshness is enforced independently at each trust boundary (worker before KMS/DB action and PostgreSQL inside verification). No party may skip its own check because another component checked.

---

## 8. Replay Protection & Idempotency

- **Request replay:** `apps/kms-worker` verifies signature/schema/freshness first, then atomically `SET kms-worker:seen-requests:<requestId> 1 NX EX <ttl>` before any KMS operation. TTL floor is `305s` (5m lifetime + 5s skew; configured default `600s` under approved `CR-KMS-005` Option A, implemented). Redis ACL permits this cache only for `redis_kms` (maintenance-worker is denied `kms-worker:seen-requests:*`). On duplicate/replay or claim failure **including any Redis error/timeout/ACL denial**, reject fail-closed and dead-letter without calling KMS or mutating PostgreSQL; no in-memory fallback. If a worker crashes after claim before/during KMS call, redelivery is rejected fail-closed; reconciliation (§11) resolves the pending operation.
- **Failure-response replay:** `maintenance-worker` verifies signature/freshness/binding, then atomically claims `maint-worker:seen-failures:<requestId>` via `SET NX EX`; TTL floor is `905s` (15m failure freshness + 5s skew; configured default `1200s` under approved `CR-KMS-005` Option A, implemented). Replays/duplicates/expired responses and any Redis error are rejected fail-closed with no DB mutation or retry/reconciliation trigger. Only `redis_maintenance` may access this cache namespace.
- **Success-result replay/idempotency:** PostgreSQL enforces one-time/state-machine transitions inside locked transactions; the same evidence cannot apply an unauthorized second transition. Existing approved special case in `cancel_kms_deletion_for_legal_hold(...)` returns `ALREADY_CANCELLED` only when the matching cancellation event already exists (preserved by versioned Stage B `008`, which also enforces `NOW() < kms_deletion_effective_at`); no new Redis/idempotency namespace is proposed.
- **Business state idempotency:** PostgreSQL disposition fields and event rows remain authority. A valid signature by itself is never proof of authorization; `DB-CHG-007` checks `disposition_state`, `disposition_operation_id`, `kms_key_arn`, legal-hold state, and operation type. Versioned Stage A/B `008` bind expected protocol `requestId`/`responseStatus = 'SUCCEEDED'` (correcting frozen v1.4.8 gaps `F-01a/b`); Stage B `009` adds durable pending/retry/reconciliation state with retry claims rotating `request_id` to fresh UUIDs under due/status/attempt bounds.
- **Protocol domain separation:** `kmsreq.v1.` request signatures and `v2.` evidence envelopes use distinct prefixes and separate key purposes (`maintenance-request-signing` vs `kms-evidence-signing`), preventing cross-protocol/cross-purpose replay even if a signed string is observed.
- **Local stub operation semantics:** `Sign` is deterministic Ed25519 for a given key/message; `DescribeKey` is read-only; `ScheduleKeyDeletion`/`CancelKeyDeletion` reject invalid transitions. No provider-level idempotency token is proposed; uncertain outcomes are reconciled with a fresh signed `requestId` and `DescribeKey`, never by assuming a timed-out call succeeded or failed. Worker-facing failure envelopes are never passed directly to PostgreSQL; reconciliation evidence uses a fresh signed request and PostgreSQL-verifiable envelope (`F-06`).

---

## 9. Error Responses & Failure Handling

### 9.1 Local Error Envelope

All non-2xx JSON responses use a stable local envelope (internal service contract; not an API public contract):

```json
{
  "errorCode": "KMS_ACCESS_DENIED",
  "message": "non-secret diagnostic",
  "retryable": false,
  "requestId": "optional-correlation-id"
}
```

No stack traces, raw keys/seeds/tokens, internal memory details, or full request payloads are returned/logged. Stable error codes align with the approved failure vocabulary:

| Condition | HTTP | `errorCode` | `retryable` |
| --- | --- | --- | --- |
| Missing/malformed/invalid bearer token | 401 | `KMS_ACCESS_DENIED` | `false` |
| Valid token but wrong workload/key purpose, unknown key ID, or unknown `kid` (uniform non-disclosure under `DEC-03`) | 403 | `KMS_ACCESS_DENIED` | `false` |
| Malformed JSON/schema/base64, malformed keyId percent-encoding, empty/oversized message, unsupported `messageType`, client-supplied `scheduledAt` | 400 | `KMS_INVALID_REQUEST` | `false` |
| Invalid lifecycle transition/duplicate schedule or cancel | 409 | `KMS_INVALID_KEY_STATE` | `false` |
| Key deleted/destroyed | 410 | `KMS_KEY_ALREADY_DELETED` | `false` |
| Simulated transient throttling/unavailability (explicit local test fault mode only) | 429 / 503 | `KMS_THROTTLED` / `KMS_UNAVAILABLE` | `true` (per test mode config) |
| Unexpected internal failure | 500 | `KMS_INTERNAL_ERROR` | `false` |

### 9.2 Failure Handling & Closed Failure

- On auth, validation, lifecycle, or cryptographic failure, fail closed: return no signature/key/state mutation (except a completed valid transition). Signing must never fall back to weak PRNG, committed keys, or alternate algorithms.
- Malformed/forged/expired/replayed request envelopes are dead-lettered/rejected by `kms-worker` without calling KMS and without producing a signed failure envelope (no trusted request to bind).
- For valid authenticated requests where the KMS operation fails, `kms-worker` maps the stable error code/retryability into the worker-facing signed failure envelope (`responseStatus = FAILED`, fields per §5.2 item 1) and enqueues to `bull:kms-results:*`; it does not directly mutate PostgreSQL. This failure envelope is **not** PostgreSQL transition evidence (`F-06`).
- `maintenance-worker` rejects invalid/mismatched/replayed failure responses without DB mutation and without triggering retries/reconciliation from the response itself. Legitimate non-retryable failures use only approved failure-handling/reconciliation paths; `KMS_KEY_ALREADY_DELETED` outcomes trigger a fresh signed reconciliation request (`CANCEL_FAILED_KEY_DESTROYED` / `CONFIRM_KEY_DESTROYED` etc.) whose success produces a separately signed, PostgreSQL-verifiable evidence envelope with the common binding fields and `observedKeyState`, never direct submission of the failure envelope. Versioned Stage B `008` adds the `NOW() >= kms_deletion_effective_at` guard and `responseStatus`/`requestId` binding (`CR-KMS-002` Option A / `CR-KMS-001` Option A1); Stage B runtime is `BLOCKED` on P1 and corrective runtime is `NOT RUN/BLOCKED`.
- Simulated fault injection (for example `KMS_THROTTLED`, `KMS_UNAVAILABLE`, `KMS_ACCESS_DENIED`, already-deleted outcomes) is **local-dev-only** (`KMS_LOCAL_FAULT_MODE`, Compose `none`), disabled by default, rejected in any non-`local-dev-only` environment; no production fault path is enabled.
- No indefinite request hang: client timeouts are bounded; shutdown closes HTTP listeners fail-closed; unhandled exceptions are logged without secrets.

---

## 10. Retry & Reconciliation

- **Retry classification:** only failures explicitly marked `retryable: true` (`KMS_THROTTLED`, `KMS_UNAVAILABLE`, approved transient transport/timeouts) are eligible for bounded retries. `KMS_ACCESS_DENIED`, `KMS_INVALID_REQUEST`, `KMS_INVALID_KEY_STATE`, `KMS_KEY_ALREADY_DELETED` (for the same attempted operation), and validation/signature failures are non-retryable unless an approved reconciliation path applies.
- **Fresh request IDs:** each retry/reconciliation attempt uses a new UUIDv7 `requestId` and new `issuedAt`/`expiresAt` with a fresh signature and replay claim; a previously claimed `requestId` is never reused. Stage B `009` (`APR-SQL-04`) persists bounded retry/reconciliation attempts in `internal_maintenance.kms_pending_operations` and rotates `request_id` to a fresh UUID on retry/reconciliation claims; retries must not create duplicate database transitions or unbounded KMS calls. Failure retries are initiated from maintenance-worker handling; DB transitions require fresh PostgreSQL-verifiable evidence as per §5.2 (`F-06`).
- **Outcome-unknown handling:** if a KMS call times out or the local process restarts, the worker does not assume success/failure. The pending PostgreSQL row remains unresolved; reconciliation queries actual state with a fresh authenticated `DescribeKey` request (or equivalent provider-neutral read), signs verified evidence with the required common/operation-specific fields, and invokes the matching approved `internal_maintenance.*` function only when binding/state checks pass, otherwise raises an alert. The transition-function `responseStatus`/`requestId`/effective-time gaps were corrected in versioned Stage A/B `008` under `CR-KMS-001` Option A1 / `CR-KMS-002` Option A (implementation statically checked; runtime `NOT RUN/BLOCKED` on `WP-06`/P1).
- **Scheduled reconciliation sweep:** `apps/maintenance-worker` detects timed-out pending operations and shared queue record deletion/tampering (per Doc 4.3 §5.3 stage 6 and `P4-C05` residual risk), performs fresh signed checks, and safely reconciles or alerts using Stage B `009` durable pending/reconciliation state (`list_due_kms_pending_operations` emits `RETRY_DUE`/`RECONCILIATION_PENDING`/`REQUEST_TIMEOUT`; `retryable` failure accepts only `KMS_THROTTLED`/`KMS_UNAVAILABLE` with `next_attempt_at > NOW()` and dead-letters at `attempt_count >= max_attempts`). Queue/job deletion never directly mutates DB.
- **Local stub restart limitation:** because `kms-local` is stateless/in-memory, restart destroys simulated target/signing keys and lifecycle state. Local-dev in-flight operations may be unreconcilable after restart; tests reset/re-run local synthetic scenarios rather than treating restarts as production continuity. Verification-key registration/rotation/retirement on restart uses the implemented `CR-KMS-003` E1b provisioning script/principal (Stage A `008`). Staging/production provider durability/reconciliation is proven separately in Stage 4 (`OPS-ST*`), not by this stub.
- **Repeated/anomalous failures:** alerts/dead-letter handling must avoid leaking secrets and must not automatically trigger destructive/legal-hold transitions; non-retryable failures remain visible for operator/compliance handling.

---

## 11. Redis Queue / Cache Responsibilities

| Redis / BullMQ Object | ACL User | Responsibility (Implemented) |
| --- | --- | --- |
| `bull:kms-requests:*` | `redis_maintenance` (producer), `redis_kms` (consumer) | Signed maintenance request envelopes only; reference IDs/ARNs/evidence metadata; no private keys, tokens, PII, or raw student/guardian/staff data. |
| `bull:kms-results:*` | `redis_kms` (producer), `redis_maintenance` (consumer) | Signed success/failure evidence envelopes only; no private keys/tokens/PII; envelopes bind operation/request/evidence fields. |
| `kms-worker:seen-requests:*` | `redis_kms` only | Atomic `SET NX EX` replay claim for request IDs; TTL floor `305s` (max request lifetime 300s + skew 5s; configured default `600s` under approved `CR-KMS-005` Option A, implemented). `redis_maintenance` denied. |
| `maint-worker:seen-failures:*` | `redis_maintenance` only | Atomic `SET NX EX` replay claim for failure response IDs; TTL floor `905s` (max failure freshness 900s + skew 5s; configured default `1200s` under approved `CR-KMS-005` Option A, implemented). `redis_kms` and other workloads denied. |
| `bull:ordinary:*`, `socketio:*`, `bull:maintenance:*` | Per Doc 4.3/4.4 ACL matrix | No access from `redis_kms`/`redis_maintenance` beyond approved namespaces; `kms-local` itself does not use Redis. |

- Redis/BullMQ is **transport and short-lived replay cache only**, never authority for identity, authorization, key state, or durable evidence. Redis ACLs do not enforce directional producer/consumer authorization on shared `bull:kms-*` queues (`P4-C05`); cryptographic request/result/failure verification and PostgreSQL state-machine authorization are mandatory.
- **Fail-closed cache rule (F-05):** any Redis error, timeout, connection loss, or ACL denial when claiming a replay key must fail closed — reject/dead-letter without KMS call and without DB mutation; no memory/disk fallback and no processing on uncertain cache state.
- No new Redis keyspace, ACL permission, queue name, payload PII, or public-key distribution through Redis is implemented or proposed. Public verification keys come from an approved read-only deployment configuration/Vault bundle or the approved local-only `GetPublicKey` mechanism (`F-04`; `CR-KMS-004`), never Redis; `infra/redis/users.acl.template` remains untouched.
- Queue record tampering/deletion is handled by reconciliation (§10), not by trusting queue contents.

---

## 12. PostgreSQL Evidence Verification Responsibilities

The frozen `DB-CHG-007 v1.4.8` contract was the authoritative baseline and is **not changed**; the following preserves the Stage 1 record of what it actually did and the validated gaps requiring approved change requests. Under Stage 3 authorization, all approved SQL corrections were implemented in versioned Stage A `008` (verifier/provisioning) and Stage B `008` (transition guards/request binding) and `009` (`APR-SQL-04` durable maintenance state), leaving frozen `DB-CHG-007 v1.4.8` and `007` files untouched. Corrective edits are statically checked only until `WP-06` runtime authorization; Stage B runtime is `BLOCKED` on P1.

- **Registry / privileges / immutability:** `auth.kms_evidence_verification_keys` stores `kid`, `algorithm = 'Ed25519'`, immutable 32-byte `public_key_bytes`, `key_state` (`ACTIVE_SIGNING`, `RETIRED_VERIFY_ONLY`, `REVOKED_COMPROMISED`), `created_at`, `retired_at`, `revoked_at`, `revocation_reason`; append-only `BEFORE UPDATE OR DELETE` and `BEFORE TRUNCATE` triggers are installed (SQL lines 129–169); all privileges are revoked from `PUBLIC`, `app_owner`, and all runtime/worker roles (lines 171–172). The table is owned by `sec_trust_anchor_owner`; Stage A executes as `svc_sec_anchor_login` / `sec_trust_anchor_owner`. **Gap (F-03) corrected in versioned Stage A `008`:** frozen v1.4.8 had **no** INSERT/UPDATE provisioning path, seed row, registration function, rotation procedure, retirement procedure, or revocation procedure; Stage A `008` now provides `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions (fixed `search_path`, execute-only to `kms_registry_provisioner`, `PUBLIC`/runtime revoked, zero direct table privileges) invoked via the separate `svc_kms_registry_login` → `kms_registry_provisioner` principal/provisioning script (`scripts/provision-local-kms-verification-keys.mjs`, public material only). `kms-local` itself still never registers/rotates/retires keys in the table. See §21–§22 and audit `001`/`002`.
- **Private core verifier:** `auth._verify_kms_evidence_core(...)` (lines 178–273) validates exact `v2.` parts (4 parts, version `v2`, decode hex signature = 64 bytes, decode base64 JSON object), parses `issuedAt`, resolves known Ed25519 `kid`, rejects revoked keys, enforces retired-key `issuedAt <= retired_at`, enforces live freshness (`issuedAt >= NOW() - 15 minutes` and `issuedAt <= NOW() + 5 seconds`) when live, verifies Ed25519 signature over exact UTF-8 bytes `v2.<kid>.<payload_b64>` with pgsodium `crypto_sign_verify_detached`, then enforces payload binding only for `schoolId`, `pepperVersion`, `dispositionOperationId`, `kmsKeyArn`, `operationType`, and non-empty `awsRequestId` (lines 262–269).
  - **Gap F-01a (corrected in versioned Stage A `008`/Stage B `008`):** frozen v1.4.8 verifier did **not** check `responseStatus` and did not check failure metadata (`errorCode`, `retryable`); the versioned verifier enforces `responseStatus = 'SUCCEEDED'`/expected `requestId` binding per `CR-KMS-001` Option A1 and rejects failure-only metadata as success evidence. Corrective audit `002` asserts the four-function transition contract.
  - **Gap F-01b (corrected in versioned Stage A `008`/Stage B `008`):** frozen v1.4.8 verifier did **not** check `requestId`; the versioned verifier/transition functions add expected `requestId` (`p_request_id UUID` on the four 6-argument transition functions) and reject missing/mismatched `requestId` and non-canonical/invalid `responseStatus`. Frozen v1.4.8 is untouched; runtime re-verification is `NOT RUN/BLOCKED`.
- **Separated interfaces:** `auth.verify_kms_evidence_live(...)` (live freshness true; `GRANT EXECUTE` to `app_owner` only) and `auth.verify_kms_evidence_historical(...)` (freshness false; `GRANT EXECUTE` to `sec_compliance_auditor` only) preserve live-vs-historical separation; versioned Stage A `008` replaces the old signatures/semantics and adds the `requestId`/`responseStatus` checks while preserving least-privilege grants.
- **State-machine transitions (`internal_maintenance.*`, owned by `app_owner`, granted to `app_maintenance`) — frozen v1.4.8 historical gaps, all corrected in versioned Stage B `008`/`009`:**
  - `record_kms_deletion_scheduled(...)` (lines 1106–1157) expects `SCHEDULE_KEY_DELETION`, requires future `effectiveAt`, legal-hold absence, `DISPOSITION_ELIGIBLE` + matching operation/key, stores `v_env->>'awsRequestId'` in `kms_schedule_request_id`, and records `KMS_DELETION_SCHEDULED`. Stage B `008` 6-argument version adds `p_request_id` binding and `responseStatus` verification; Stage B `009` adds durable pending/retry state functions under `APR-SQL-04`.
  - `cancel_kms_deletion_for_legal_hold(...)` (lines 1164–1222) expects `CANCEL_KEY_DELETION`, matching pending legal-hold cancellation requirement/state/key, and records `KMS_DELETION_CANCELLED` (returning `ALREADY_CANCELLED` only for an existing matching event). **Gap F-01c corrected in Stage B `008`:** versioned function adds `NOW() < kms_deletion_effective_at` (rejecting equality/after `23514` with zero mutation) while preserving idempotent `ALREADY_CANCELLED`, plus `p_request_id`/`responseStatus` binding.
  - `confirm_kms_key_destroyed(...)` (lines 1229–1284) expects `CONFIRM_KEY_DESTROYED`, observed key state in (`Deleted`, `NotFoundAfterScheduledEffectiveDate`), rejects legal hold/pending cancellation, rejects `NOW() < kms_deletion_effective_at` (lines 1269–1271), and records `KMS_KEY_DESTROYED` plus evidence. Stage B `008` 6-argument version adds `p_request_id`/`responseStatus` binding (no new timing gap; existing guard preserved).
  - `record_kms_cancellation_failed_key_destroyed(...)` (lines 1291–1345) expects `CANCEL_FAILED_KEY_DESTROYED`, observed key state in allowed set, `KMS_DELETION_SCHEDULED` with `legal_hold_cancellation_required = TRUE`, sets `disposition_state = 'KMS_DESTROYED_UNDER_LEGAL_HOLD'`, records event `KMS_CANCELLATION_FAILED_KEY_ALREADY_DESTROYED` and `compliance.legal_hold.post_kms_destruction.v1` outbox event. **Gap F-01c corrected in Stage B `008`:** versioned function adds `NOW() >= kms_deletion_effective_at` guard (rejecting earlier `23514` with zero mutation), plus `p_request_id`/`responseStatus` binding.
- **Failure-response vs PostgreSQL evidence (`F-06`):** Doc 4.3 §5.3 line 130 failure envelope omits `schoolId`, `pepperVersion`, `kmsKeyArn`, `awsRequestId`; frozen verifier required those fields and transition functions require operation-specific fields (`effectiveAt`/`observedKeyState`), so a line-130 failure envelope could not satisfy the frozen transition contracts. Worker code/contracts now enforce the separation: PostgreSQL transition calls use separately signed success/reconciliation evidence as specified in §5.2; worker-facing failure responses never go directly to PostgreSQL (contract markers/static checks; runtime tests `NOT RUN/BLOCKED`).
- **Authority:** PostgreSQL independent verification/state-machine authorization remains mandatory; `kms-local` has zero DB credentials/drivers/login and cannot authorize transitions. Disposition evidence rows/events are persisted/append-protected by the frozen schema.
- **Correction status:** all SQL gaps above were approved on 2026-12-25 under `CR-KMS-001` Option A1 (F-01a/F-01b), `CR-KMS-002` Option A (F-01c), `CR-KMS-003` Option E1b (F-03), and `CR-KMS-005` Option A (F-06 contract separation); they are **IMPLEMENTED under Stage 3 authorization** in versioned Stage A `008` / Stage B `008` and corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001` (`WP-02`/`WP-03`/`APR-SQL-04` Stage B `009`). Frozen `DB-CHG-007 v1.4.8` is never edited in place. **Corrective static checks only; runtime re-verification (`WP-06`) is `NOT RUN/BLOCKED` and Stage B runtime remains `BLOCKED` on P1** (approved frozen baseline SQL `001`–`006` unavailable; never fabricated). Runtime verification remains Gate 2 `PENDING`.

---

## 13. Local Development Key Isolation

- **Process/container isolation:** `kms-local` runs as a separate non-root container/process (`USER node`, container bind override `0.0.0.0`) on `sp-net`, loopback-only host publish `127.0.0.1:8088` (server default bind `127.0.0.1`, Compose override `KMS_LOCAL_BIND_HOST=0.0.0.0`); workers interact only via authenticated local HTTP and Redis queues. No shared memory/filesystem private-key mounts.
- **Three key purposes (with local co-location caveat F-02):** maintenance request-signing, KMS evidence-signing, and simulated target keys are separate keypairs/records with independent API authorization; no cross-signing; API JWT keys remain separate. **However**, one `kms-local` process holds both private signing keys in memory; a process compromise or memory disclosure defeats the distinction. Distinct tokens/ACL permissions do not provide memory isolation. This local-only risk was explicitly accepted under `CR-KMS-006` Option D1 (2026-12-25; implemented local-dev-only; `P4-C06` remains open) and is **not** equivalent to production trust-boundary separation.
- **No private-key export:** private keys/seeds are generated in process memory via CSPRNG, never returned by API, written to disk, mounted, logged, put in Redis/queue payloads, committed, or placed in `.secrets/`. `GetPublicKey` exports public material only.
- **Local tokens:** distinct per-workload tokens, never committed/logged, stored only in process memory or approved `0400` tmpfs copy; per-file Compose secret mounts (no whole `.secrets/` directory mount), root startup wrapper copies into ephemeral tmpfs, and host `.secrets/` remains `0700` with host secret files `0600`; host secret mount is read-only and not directly readable by service users (approved `CR-W0D1-001`/`APR-INFRA-01` per-file pattern).
- **No DB/outbound access:** no PostgreSQL driver/URL/credentials/role; no external KMS/Vault network calls or fallback; no cross-service `.env` credentials.
- **Ephemeral state:** restart destroys all keys/lifecycle state; no backup/export/rehydration. Logs redact tokens/keys/secrets; raw messages not logged by default; synthetic data only.
- **Local-only fault injection:** disabled by default (`KMS_LOCAL_FAULT_MODE=none`), guarded by `KMS_ENV=local-dev-only` and rejected elsewhere; no production fault path.

---

## 14. Separation from Staging & Production KMS Credentials

| Control | Local Development Stub (Implemented Local-Dev-Only) | Staging / Production (Approved Boundary) |
| --- | --- | --- |
| Environment guard | `KMS_ENV` must equal `local-dev-only`; else abort startup. Compose service local/CI-only. | Never imports/calls `kms-local`; never uses local endpoints/tokens/synthetic ARNs. |
| Key material | Ephemeral Ed25519 keys generated inside local stub memory; workers never receive private key files. | External KMS/Vault provider-managed keys; `apps/kms-worker` (`svc_kms_worker`) receives provider authorization/identifiers only, never exported private key material mounted in container. |
| Credentials | Distinct local synthetic workload tokens; local-only scope; per-file secret mounts/tmpfs. | IAM/Vault/OIDC short-lived/provider credentials managed via deployment secrets; no local token reuse. |
| Key creation/rotation/destruction | Startup/restart ephemeral; local simulated lifecycle; no production rotation path. Key registration/rotation/retirement/revocation in `auth.kms_evidence_verification_keys` uses approved `CR-KMS-003` Option E1b provisioning functions/principal (implemented in versioned Stage A `008`; separate provisioning script, public material only). | Provider/IAM/Vault-managed key creation/rotation/retirement/deletion; dual-key overlap until in-flight expiry; provider audit/Object Lock evidence; registry provisioning contract approved under `CR-KMS-003` Option E1b. |
| Verification keys | Local public-key distribution via approved `CR-KMS-004` Option F1 authenticated local-only `GetPublicKey` helper with strict per-workload allowlists and bounded memory caches (`5..3600s`, default `300s`; max entries; never over Redis; corrected per F-04). | Read-only deployment configuration/Vault bundle for `kid`-indexed maintenance public keys and KMS response-verification public keys; never fetched over Redis. |
| Identifiers | Synthetic `arn:local-kms:local-dev-only:key/...`; must never be accepted in non-local env. | Real provider ARNs/key identifiers bound in evidence and PostgreSQL. |
| Parity evidence | Local success does not prove staging/production parity; local co-located keys and unregistered/missing provisioning are local simulation limitations (F-02/F-03). | Stage 4 real-provider contract tests (`OPS-ST*`, `4.1-02`, `P4-C06`) mandatory; local stub never closes `P4-C06` or Gate 2. |

No staging/production credential, endpoint, key, or configuration is introduced or modified by this proposal. Any implementation must reject mixed local/production configuration fail-closed.

---

## 15. Compatibility & Gap Assessment with Approved Phase 3 and Phase 4 Architecture

**Stage 1 correction:** the earlier draft claimed full compatibility including "no schema/function change" for `DB-CHG-007 v1.4.8`. That claim is **withdrawn**. Structural `v2.` wire compatibility is preserved, but the frozen PostgreSQL verifier/transition functions did not implement all protocol requirements in Doc 4.3/4.5 (`F-01a/b/c`, `F-03`, `F-06`), and the local stub could not be implemented end-to-end against the frozen baseline without approved corrections. The table below preserves the Stage 1 compatibility/gap status; all corrections were approved 2026-12-25 (`§20`), implemented in versioned Stage A/B `008`/`009` under Stage 3 authorization, and corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001` (`§21`–`§22`). Document approval/freeze is separate from Stage 3 acceptance (**NOT ACCEPTED**); corrective runtime re-verification is **NOT RUN/BLOCKED** (`WP-06`); Stage B runtime is `BLOCKED` on P1:

| Approved Baseline / Control | Compatibility / Gap Status |
| --- | --- |
| Phase 3 Architecture Baseline v1.2 (`ADR-001`–`ADR-014`) | Proposal does not itself alter modular monolith, NestJS 12, PostgreSQL 18 authority, BullMQ/outbox, RLS, EdDSA JWT (`ADR-008`), or API error/versioning contracts. It is a local dev provider stub only; JWT keys remain separate from KMS keys (`ADR-008`/`ADR-005`). `ADR-005` field-encryption keys remain external KMS/Vault managed; no AES/envelope encryption operation is claimed here. Any KMS baseline corrections preserve these decisions. |
| Phase 4 Doc 4.1 v1.1 `4.1-01` / `4.1-02` | Preserves gate separation (Wave 0 does not close Gate 2). `4.1-02` frozen KMS contract preservation requires the corrected verifier/protocol contract across Phase 3 SQL and Phase 4 docs; staging provider parity remains mandatory (`P4-C06`). |
| Phase 4 Doc 4.2 v1.3 | Preserves process/container isolation for `apps/kms-worker` (isolated, `packages/kms-adapter` + `packages/jcs-vectors` import boundary, zero DB drivers/credentials) and `apps/maintenance-worker`; no worker private key export. Local `kms-local` single-process key co-location is a local-only accepted risk under `CR-KMS-006` Option D1 (implemented local-dev-only; `P4-C06` open). |
| Phase 4 Doc 4.3 v1.8 (`4.3-03`–`4.3-08`, §5) | Doc 4.3 §5.3 requirements were not fully enforceable against frozen `DB-CHG-007 v1.4.8` (`F-01a/b/c`, `F-03`–`F-06`); corrections approved 2026-12-25 under `CR-KMS-001`–`CR-KMS-005` were implemented in versioned Stage A/B `008` and corrective-hardened (`§22`: per-file Compose mounts, `KMS_REGISTRY_DB_PASSWORD_FILE`, `DEC-01`–`DEC-05`). Frozen Redis ACL/queue names remain unchanged (`infra/redis/users.acl.template` untouched). Full Compose boot `NOT RUN`. |
| Phase 4 Doc 4.4 v1.10 | `CR-KMS-003` Option E1b implemented in versioned Stage A `008` + Doc 4.4 v1.10 (`DEC-01` Option 1 order, 10 logins, secret-file bootstrap, Stage B `009` `APR-SQL-04`); `svc_kms_worker` remains DB-less. Frozen role ownership/privileges for `auth.kms_evidence_verification_keys` remain intact; runtime migrations/audits after corrective edits are `NOT RUN/BLOCKED`. |
| `DB-CHG-007 v1.4.8` (`auth.kms_evidence_verification_keys`, `auth.verify_kms_evidence_live/historical`, `internal_maintenance.*`) | Structurally accepts `v2.<kid>.<payload_b64>.<sig_hex>` envelopes; verifier/transition gaps in §12/§18 are corrected in versioned migrations for F-01a/F-01b/F-01c/F-03/F-06 (`CR-KMS-001` A1 / `CR-KMS-002` A / `CR-KMS-003` E1b) plus Stage B `009` durable maintenance state (`APR-SQL-04`). **Frozen v1.4.8 and `007` files are untouched; editing them in place is prohibited.** Preserve frozen history via new versioned migration + manifest. |
| Phase 4 Doc 4.5 v1.3 / Doc 4.6 v1.4 | Corrected Stage 3 authenticated KMS protocol/negative tests and Stage 4 real-provider contract tests remain required; tests match the approved corrected contracts (TTL floors/fail-closed Redis, effective-time boundaries, key provisioning/rotation, worker-failure vs DB-evidence separation, `DEC-02`–`DEC-05` local KMS/adapter tests). Local stub does not bypass boundary/CI/test discipline. |
| `P4-C05` | Shared KMS queue DoS/directional-auth residual risk remains controlled by cryptographic verification + PostgreSQL state-machine authority + reconciliation; no new trust in Redis origin metadata. |
| `P4-C06` | Local `kms-local` is a simulation; co-located local keys and local provisioning do not establish production trust-boundary or Object Lock parity; remains open and must be proven in Stage 4. |

**Divergence/approval note:** The local-only `GetPublicKey` helper (Option F1), exact request-envelope serialization (`kmsreq.v1`), local token init flow, local lifecycle fake-key operations, key-ID/ARN format, local key provisioning/rotation procedure (Option E1b), TTL floors/defaults (Option A), trust-boundary risk acceptance (Option D1), and all `DB-CHG-007`/Doc 4.3/4.5/4.4 corrections (Options A1/A/E1b/F1/A/D1) were approved on 2026-12-25 for implementation under separate Stage 3 authorization; none is implemented as of 2026-12-26.

---

## 16. Acceptance Criteria (Implemented Scope; Runtime Verification Pending Authorization)

The proposal and referenced CRs were approved on 2026-12-25 and implemented under Stage 3 authorization (`PLAN-W0-KMS-S3-001`); corrective implementation (`PLAN-W0-KMS-S3-REMEDIATION-001`) is statically checked only. Runtime verification (`WP-06`/`APR-RUN-01`) is **NOT RUN/BLOCKED**; when authorized, verification must include at minimum:

1. **Startup/isolation:** rejects missing/wrong `KMS_ENV`, invalid config, DB env/drivers, auth misconfiguration, entropy/key-generation failure non-zero; server default bind loopback `127.0.0.1:8088` (Compose container override `KMS_LOCAL_BIND_HOST=0.0.0.0`, host publish loopback-only); has no outbound KMS calls; state gone after restart; no private key in responses/logs/env/volumes/Redis/DB. Compose service definition and Dockerfile are implemented; full Compose boot is `NOT RUN`.
2. **Auth/authz & public-key matrix (F-04):** missing/invalid/wrong-purpose tokens rejected `401/403` with no signature/state mutation; maintenance and kms-worker tokens cannot cross-sign purposes; `kms-worker` can retrieve/load maintenance request-verification public keys; `maintenance-worker` can retrieve/load KMS response-verification public keys; neither can read the other's private key; public keys are never fetched from Redis; wrong-purpose signing/lifecycle fails closed; unknown/disallowed key lookups return uniform `403 KMS_ACCESS_DENIED`; malformed keyId percent-encoding returns `400 KMS_INVALID_REQUEST` (`DEC-03`).
3. **Cryptography & contract binding (F-01a/F-01b):** Ed25519 real sign/verify positive tests (32-byte public key, 64-byte signature); reject modified message, wrong public key, modified signature; deterministic envelope bytes; cross-protocol prefix/purpose confusion rejected; PostgreSQL verifier/transition tests reject missing/invalid/mismatched `requestId` and non-`SUCCEEDED`/contradictory `responseStatus`, accept only correctly bound success/reconciliation evidence (`CR-KMS-001` Option A1 implemented in versioned Stage A/B `008`; runtime `NOT RUN/BLOCKED`).
4. **Canonicalization/freshness/TTL (F-05):** JCS request bytes and `v2.` envelope bytes match expected vectors; reject malformed base64/schema, unsupported `operationType`/`messageType`, invalid UUID/timestamps, expired/future/skew-violating envelopes, lifetime > 5 min, oversized messages; verify request replay cache TTL ≥ 305s and failure replay cache TTL ≥ 905s, replay rejected at/after boundary, duplicate accepted only before expiry, Redis error/timeout/ACL denial fails closed with no KMS call/DB mutation.
5. **Lifecycle & key registry (F-03):** `DescribeKey` transitions `ENABLED → PENDING_DELETION → ENABLED` via schedule/cancel; duplicate/invalid transitions rejected; effective-time expiry transitions to `DESTROYED`; post-destruction describe/sign/cancel/schedule fail closed appropriately; no private key material exposed; test registration/provisioning, dual-key rotation overlap, retirement (`RETIRED_VERIFY_ONLY` + `retired_at`), and terminal revocation (`REVOKED_COMPROMISED`) using the approved security-owner provisioning procedure (`CR-KMS-003` Option E1b implemented in versioned Stage A `008`) without granting runtime table write privileges; `ScheduleKeyDeletion` rejects client `scheduledAt` with `400` and uses server-authoritative UTC with configurable delay default `604800` (`DEC-02`).
6. **Replay/idempotency & effective-time guards (F-01c/F-05):** replayed/duplicate `requestId` rejected atomically via `SET NX EX` without KMS call; concurrent duplicate requests have exactly one KMS call/claim; replayed/mismatched/expired failure responses rejected without DB mutation or retry/reconciliation; valid success cannot apply duplicate unauthorized transitions; `cancel_kms_deletion_for_legal_hold` rejects cancellation at/after `kms_deletion_effective_at` and accepts strictly before it; `record_kms_cancellation_failed_key_destroyed` rejects before `kms_deletion_effective_at` and accepts at/after it (subject to other guards); queue tamper/deletion handled by reconciliation; Stage B `009` durable pending/retry state enforces bounded attempts and fresh `request_id` rotation (`APR-SQL-04`).
7. **Failure protocol & contract separation (F-06):** forged/unsigned/altered/expired failure responses rejected; legitimate retryable/non-retryable failures produce stable signed worker-facing failure envelopes with `errorCode`/`retryable`; failure envelopes are never accepted by PostgreSQL transition functions; non-retryable failure reconciliation uses a fresh signed request and produces a PostgreSQL-verifiable success/reconciliation evidence envelope with `observedKeyState`/binding fields; malformed requests never yield signatures; PostgreSQL verifies independently.
8. **PostgreSQL integration (future W0-D2+ authorized stage only):** `auth.verify_kms_evidence_live(...)` / historical verifier accept valid `v2.` envelopes and reject bad signature, revoked key, post-retirement issuance, stale/future issuance, binding mismatches, missing `awsRequestId`/`observedKeyState`/`effectiveAt` per approved updated baseline; all four `internal_maintenance.*` transitions enforce state/legal-hold/lock/effective-time rules; Stage B `009` state functions enforce owner/ACL/RLS/execute-only contract. Do not execute these in W0-D1 unless separately authorized.
9. **Staging parity:** same provider-neutral contract suite against real staging KMS provider in Stage 4 before parity claims; local stub results never close `P4-C06` or Gate 2.
10. **Trust-boundary decision (F-02):** under approved `CR-KMS-006` Option D1 (implemented local-dev-only), record explicit local-only co-location risk acceptance and verify token/purpose separation only (no production-parity claim); Option D2 is not approved. Verify that separate processes/containers are not claimed. Stage 4 must still prove production trust-boundary separation.

---

## 17. Approval Status (Historical Stage 2 Record)

> **Historical record (preserved):** This section records the Stage 2 approval status as of 2026-12-25. Current implementation/corrective status is recorded in §21–§22; document approval/freeze under `APR-FRZ-01` is separate from Stage 3 acceptance (**NOT ACCEPTED**).

- **Proposed by:** W0-D1 corrective follow-up documentation package (2026-12-25), authorized specification-only scope; Revision R1 (Stage 1 findings validation, 2026-12-25) revised this proposal only within authorized Stage 1 scope.
- **Status:** **APPROVED — DOCUMENTATION ONLY; IMPLEMENTATION PENDING SEPARATE AUTHORIZATION — NOT IMPLEMENTED** (explicit user approval 2026-12-25).
- **Proposal record:** `W0-D1-PROP-001` (Revision R1) in `.agent/decisions/proposed-changes.md` (approved documentation-only 2026-12-25; implementation pending); relates to `W0-D1-DEF-001` / `W0-D1-OPEN-001`. `W0-D1-DEF-001` remains in force as to implementation until separate Stage 3 authorization.
- **Change-request status (all APPROVED — PENDING IMPLEMENTATION, 2026-12-25):** `CR-KMS-001` — Option A1 (F-01a/F-01b DB binding/status verification via new versioned migration); `CR-KMS-002` — Option A (F-01c effective-time guards via new versioned migration); `CR-KMS-003` — Option E1b (F-03 `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions + dedicated provisioning principal); `CR-KMS-004` — Option F1 (F-04 authenticated local-only `GetPublicKey` with strict per-workload allowlists; never Redis, never private keys); `CR-KMS-005` — Option A (F-05/F-06 TTL floors `305s`/`905s`, defaults `600s`/`1200s`, startup validation, fail-closed Redis, worker failure-envelope vs DB evidence separation); `CR-KMS-006` — Option D1 (F-02 local-dev-only single-process co-location risk acceptance, `KMS_ENV=local-dev-only` fail-closed, staging/production banned, `P4-C06` open). Records live in `.agent/decisions/change-requests/`; Stage 1 analysis in `.agent/tasks/wave-0-kms-stage1-findings-analysis.md`.
- **Implementation authorization:** **NOT GRANTED for Stage 3** — do not create `infra/docker/kms-local.Dockerfile`, service code, tokens, Redis/Compose changes, credentials, migrations, or DB objects from this proposal or CRs until separate explicit Stage 3 execution authorization. The exact Stage 3 Implementation Plan is `.agent/tasks/wave-0-kms-stage3-implementation-plan.md`.
- **Review/acceptance:** project/user change-control approval for the proposal and CRs is recorded (2026-12-25); independent technical review of resulting implementation remains required before W0-D1 acceptance or any subsequent work. W0-D1 acceptance remains **BLOCKED**; Final Gate 2 remains **PENDING**.

---

## 18. Stage 1 Independent Validation Summary (`F-01a`–`F-06`)

All findings below were independently validated against the authoritative sources at Stage 1. The table preserves the Stage 1 findings record; every correction was subsequently **approved on 2026-12-25** under the final options (`A1`/`A`/`E1b`/`F1`/`A`/`D1`; see §17 and §20), implemented under Stage 3 authorization (`PLAN-W0-KMS-S3-001`), and corrective-hardened under `PLAN-W0-KMS-S3-REMEDIATION-001` (§22; statically checked only; runtime `NOT RUN/BLOCKED`). Detailed analysis and alternatives are in `.agent/tasks/wave-0-kms-stage1-findings-analysis.md` and `.agent/decisions/change-requests/CR-KMS-001.md`–`CR-KMS-006.md`.

| Finding | Priority | Validated defect & exact evidence | Affected baseline / artifacts | Approved correction (2026-12-25; pending implementation) |
| --- | --- | --- | --- | --- |
| **F-01a** Response status & failure metadata | P1 | Doc 4.3 §5.3 lines 129–131 require `responseStatus`/failure metadata; SQL `auth._verify_kms_evidence_core` lines 262–269 checks only `schoolId`, `pepperVersion`, `dispositionOperationId`, `kmsKeyArn`, `operationType`, non-empty `awsRequestId`; verifier interfaces lines 277–319 lack expected status; all four transition functions ignore `responseStatus`/`errorCode`/`retryable` (lines 1123–1125, 1180–1182, 1245–1247, 1307–1309). | `DB-CHG-007 v1.4.8` verifier/transition functions; Doc 4.3 §5.3; Doc 4.5 lines 90–94; proposal §5.2/§12. | CR-KMS-001: approve new versioned migration adding expected status/requestId binding or, alternative, narrow Doc 4.3/4.5 claims; CR-KMS-005 separates failure metadata to worker-only contract. |
| **F-01b** `requestId` binding | P1 | Doc 4.3 line 131 and Doc 4.5 line 92 claim PostgreSQL matches/rejects mismatched `requestId`; SQL verifier/transition signatures have no `requestId` parameter or check; `kms_schedule_request_id` stores `awsRequestId` (line 1147), not protocol `requestId`; no column stores protocol requestId. | `DB-CHG-007 v1.4.8`; Doc 4.3 §5.3; Doc 4.5 line 92; Doc 4.1/4.2 KMS contract references; proposal §5.1/§5.2. | CR-KMS-001: Option A new migration adds expected `requestId` binding + tests; Option B amend Doc 4.3/4.5 to worker-only `requestId` check and document DB limitation (weaker; requires explicit approval). |
| **F-01c** Cancellation effective-time guards | P1 | Frozen `cancel_kms_deletion_for_legal_hold` lines 1164–1222 lacks `NOW() < kms_deletion_effective_at`; `record_kms_cancellation_failed_key_destroyed` lines 1291–1345 lacks `NOW() >= kms_deletion_effective_at`; contrast schedule future check lines 1127–1130 and confirm check lines 1269–1271. | `DB-CHG-007 v1.4.8` transition functions; Doc 4.3 §5.3 stage 5; Doc 4.5 lines 90–96; proposal §6.2/§7/§8. | CR-KMS-002: new versioned migration adding explicit guards + boundary/negative tests; worker-only checks rejected as sole fix. |
| **F-02** Trust-boundary separation | P3 | Doc 4.3 §5.2 line 117 requires three completely separate keys/purposes/trust boundaries (lines 106/108); proposal one `kms-local` process holds maintenance request-signing and KMS evidence-signing private keys; tokens separate API authorization not memory compromise; `P4-C06` open. | Doc 4.3 §5.2 line 117, §9 risk; Doc 4.2 line 91; Doc 4.6 line 116; proposal §1.2/§4/§13. | CR-KMS-006: Option D1 explicit local-only risk acceptance + no production-parity claim; Option D2 split local processes/containers for key purposes; Stage 4 production proof remains mandatory. |
| **F-03** Key registration/provisioning/rotation | P2 | Proposal §1.2/§6.1/§6.3 claims local keys register/rotate/retire in `auth.kms_evidence_verification_keys`; SQL revokes all table privileges from `PUBLIC`, `app_owner`, runtime/worker roles (lines 171–172), append-only/terminal triggers (129–169), unknown `kid` rejected (235–242); no INSERT/seed/provisioning/rotation/revocation path; `kms-local` has no DB credentials; restart destroys ephemeral keys. | `DB-CHG-007 v1.4.8`; Doc 4.3 §5.2 lines 110–119; Doc 4.4 lines 33–39/102–110; proposal §6.3/§12; tests. | CR-KMS-003: approved security-owner provisioning contract (new versioned migration + runbook) preserving append-only/revocation/zero runtime privileges; decide `svc_sec_anchor_login` runbook reuse vs dedicated principal; local ephemeral key registration/rotation tests. |
| **F-04** Public-key distribution | P4 | Earlier proposal Revision R0 §4 matrix denied `maintenance-worker` access to KMS evidence-signing public key and `kms-worker` access to maintenance request-signing public key, yet each must verify the other's envelopes (Doc 4.3 lines 106, 108, 119; SQL verifier uses registry public key); "read-only local bundle" was undefined (earlier R0 §3.3/§6.1/§14; corrected in this R1). | Doc 4.3 §5.1–5.2/Stage 3 tests; Doc 4.2 line 91; Doc 4.6 lines 41/43/116; Doc 4.5; proposal §3.3/§4/§5.3/§14. | CR-KMS-004: corrected public-key matrix in this Revision R1; define local mechanism (authenticated local-only `GetPublicKey` recommended vs read-only bundle alternative), never Redis, plus verification tests. |
| **F-05** Failure replay protection & minimum TTL | P4 | Doc 4.3 §5.3 line 128 request cache TTL only "exceeding max request lifetime + skew" without floor; line 130 failure cache `SET ... NX EX` no TTL floor despite line 130 freshness ±5s/max 15m; proposal line 342 only e.g. 600s pending; fail-closed Redis error behavior unspecified. | Doc 4.3 §5.3 lines 128–130/test line 150; Doc 4.5 lines 90–94; Doc 4.6 line 41/116; `infra/redis/users.acl.template`; proposal §7/§8/§11. | CR-KMS-005: explicit floors request ≥305s (5m+5s), failure ≥905s (15m+5s), proposed configured defaults 600s/1200s pending approval; fail-closed Redis errors; boundary/expiry/Redis-failure tests. |
| **F-06** Failure response vs PostgreSQL evidence contracts | P4 | Doc 4.3 line 130 failure fields omit `schoolId`, `pepperVersion`, `kmsKeyArn`, `awsRequestId` and operation-specific fields; frozen verifier requires these common fields (SQL lines 262–269) and transitions require `effectiveAt`/`observedKeyState` (lines 1127–1130, 1249–1253, 1311–1314); line 131 mixes success/nonretryable failure reconciliation; proposal §5.2 claimed all fields required by `DB-CHG-007` in one envelope. | Doc 4.3 §5.3 lines 129–131; Doc 4.5 lines 92–96; Doc 4.6 line 41; `DB-CHG-007 v1.4.8` verifier/transitions; proposal §5.2/§9/§10. | CR-KMS-005: separate worker-facing failure envelope (never sent directly to PostgreSQL) from signed PostgreSQL-verifiable success/reconciliation evidence with fresh request/operation-specific fields; CR-KMS-001/002 align DB checks. |

---

## 19. Stage 2 Consolidated Approval Package — Stop Point (Historical)

> **Historical record (preserved):** This Stage 2 stop point was presented on 2026-12-25 and satisfied by the explicit user approval decision recorded in §20. The original stop-point text below is retained unchanged as history; current status is governed by §17 and §20.

Stage 1 ends here. The following decisions require explicit user approval before Stage 2 implementation work, baseline edits, migrations, code, or infrastructure changes:

1. `W0-D1-PROP-001` Revision R1 (this document) — **PROPOSED — NOT APPROVED — NOT IMPLEMENTED**; implementation requires separate explicit authorization after approval.
2. `CR-KMS-001` — F-01a/F-01b PostgreSQL `v2.` evidence binding/status verification (new versioned DB migration + tests/doc alignment; or approve document-only alternative with disclosed residual risk).
3. `CR-KMS-002` — F-01c effective-time guards on cancellation and cancellation-failed-key-destroyed transitions (new versioned DB migration + boundary tests).
4. `CR-KMS-003` — F-03 verification-key registration/provisioning/rotation/retirement/revocation contract (new versioned DB migration + Doc 4.4 runbook/role decision; recommended E1b dedicated provisioning principal or E1a `svc_sec_anchor_login` controlled runbook reuse; Doc 4.3 local lifecycle + tests).
5. `CR-KMS-004` — F-04 public-key distribution matrix and local mechanism definition (Doc 4.3/Doc 4.5/Doc 4.6 alignment + proposal/test scope; recommended F1 local-only `GetPublicKey` or F2 read-only local bundle).
6. `CR-KMS-005` — F-05/F-06 TTL floors/fail-closed Redis and separate failure-response vs PostgreSQL evidence contracts (Doc 4.3/Doc 4.5/Doc 4.6 + proposal/test scope).
7. `CR-KMS-006` — F-02 local trust-boundary co-location risk acceptance (Option D1) or split-process design (Option D2).

**No implementation, baseline modification, migration, DB/config change, token/credential creation, commit, or push has been performed beyond the authorized `.agent/` investigation/CR drafts and this proposed-spec revision.** `W0-D1-DEF-001` remains in force; full Compose boot `DEFERRED`/`NOT RUN`; W0-D1 acceptance `BLOCKED`; W0-D2/migrations/audits/Wave 1 `NOT RUN`; MinIO blocker `W0-D1-OPEN-003` unchanged; PgBouncer pool health `W0-D1-OPEN-002` blocked on W0-D2; Final Gate 2 `PENDING`.

---

## 20. Stage 2 Approval Outcome (2026-12-25) — Stage 3 Stop Point

**Explicit user decision (2026-12-25, session messages #342/#353):** The Stage 2 Consolidated Approval Package was approved as follows. Implementation was **not** authorized by that decision; all items were **APPROVED — PENDING IMPLEMENTATION** until separate explicit Stage 3 authorization. *(Historical record preserved; implementation followed under `PLAN-W0-KMS-S3-001` and corrective scope `PLAN-W0-KMS-S3-REMEDIATION-001` — see §21–§22.)*

| Scope | Approved Decision | Status |
| --- | --- | --- |
| `W0-D1-PROP-001` Revision R1 | **APPROVED (Documentation Only)** — implementation remains separately unauthorized | Documentation approved 2026-12-25; implementation pending |
| `CR-KMS-001` (F-01a/F-01b) | **Option A1** — new versioned migration binding expected `requestId` and `responseStatus = 'SUCCEEDED'` to PostgreSQL KMS evidence verification/transitions; never edit frozen `DB-CHG-007 v1.4.8` in place | Approved — pending implementation |
| `CR-KMS-002` (F-01c) | **Option A** — new versioned migration adding strict `kms_deletion_effective_at` guards while preserving `ALREADY_CANCELLED` idempotency | Approved — pending implementation |
| `CR-KMS-003` (F-03) | **Option E1b** — `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions + dedicated provisioning principal; preserve zero runtime/worker table privileges; update Doc 4.4/4.3/4.5 | Approved — pending implementation |
| `CR-KMS-004` (F-04) | **Option F1** — authenticated local-only `GetPublicKey` helper with strict per-workload allowlists; never Redis, never private keys | Approved — pending implementation |
| `CR-KMS-005` (F-05/F-06) | **Option A** — request/failure TTL floors `305s`/`905s`, defaults `600s`/`1200s`, startup validation, fail-closed Redis, strict separation of worker failure envelopes from DB-verifiable evidence | Approved — pending implementation |
| `CR-KMS-006` (F-02) | **Option D1** — accept local-dev-only single-process co-location risk; enforce `KMS_ENV=local-dev-only` fail-closed; ban staging/production use; keep `P4-C06` open for Stage 4 real-provider proof | Approved — pending implementation |

**Stage 3 stop point:** The Stage 3 Implementation Plan is recorded in `.agent/tasks/wave-0-kms-stage3-implementation-plan.md` (exact files to create/update, migration version order after `007_db_chg_007_stage_a.sql` / `007_db_chg_007_stage_b.sql`, and verification steps). **No migration, SQL/DDL execution, container boot, code/infra/baseline change, token/credential creation, commit, or push has been performed since approval.** `W0-D1-DEF-001` remains in force as to implementation; full Compose boot `DEFERRED`/`NOT RUN`; W0-D1 acceptance `BLOCKED`; W0-D2/migrations/audits/Wave 1 `NOT RUN`; MinIO blocker `W0-D1-OPEN-003` unchanged; PgBouncer pool health `W0-D1-OPEN-002` blocked on W0-D2; Final Gate 2 `PENDING`. Stage 3 execution requires separate explicit user authorization.


---

## 21. Stage 3 Implementation Record (2026-12-26)

**Authorization:** Explicit user authorization for the exact scope in `.agent/tasks/wave-0-kms-stage3-implementation-plan.md` (`PLAN-W0-KMS-S3-001`). Implementation occurred after Stage 2 approval of `W0-D1-PROP-001` Revision R1 (`CR-KMS-001` A1, `CR-KMS-002` A, `CR-KMS-003` E1b, `CR-KMS-004` F1, `CR-KMS-005` A, `CR-KMS-006` D1); §17–§20 above are preserved as historical records of the Stage 2 stop point.

**Implemented artifacts (local-dev-only):**
- `infra/kms-local/` service (auth matrix, envelope/JCS helpers, key registry/lifecycle, HTTP server; `KMS_ENV=local-dev-only` fail-closed; loopback `127.0.0.1:8088`; no DB/Redis/cloud dependencies, no private-key export, no outbound KMS calls).
- `infra/docker/kms-local.Dockerfile` on `node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e` plus `infra/docker/container-secret-init.sh` ephemeral `0400` tmpfs token wiring; `infra/docker-compose.yml` local scoped service wiring; `scripts/init-local-secrets.sh` hidden `.secrets/` (`0700`/`0600`); `.env.example` local placeholders.
- `packages/kms-adapter/` provider-neutral adapter contract + `infra/kms-local` implementation; `packages/jcs-vectors/` RFC 8785 JCS vectors and Node runner.
- `apps/kms-worker/` and `apps/maintenance-worker/` strict startup config, per-workload authenticated `GetPublicKey` memory `kid` caches, Ed25519 request/evidence/failure envelopes, request/failure replay TTL floors `305s`/`905s` (defaults `600s`/`1200s`) with fail-closed Redis, and strict worker failure-envelope vs PostgreSQL success/reconciliation evidence separation. `public-key-cache.ts` and `response-verifier.ts` contain no Redis references.
- Stage A `008_db_chg_007_stage_a_kms_provisioning.sql` and Stage B `008_db_chg_007_stage_b_kms_contract.sql` with bootstrap `003`/`004` and E1b operational provisioning script `scripts/provision-local-kms-verification-keys.mjs`; frozen `DB-CHG-007 v1.4.8` and `007` files untouched.
- Tests: `tests/integration/kms-local/` (37 tests: auth-public-key 5, operations-lifecycle 5, envelopes-jcs 8, startup-config 8, worker-replay 11), `tests/integration/kms-protocol/end-to-end.test.mjs` (7 tests), `tests/lint-boundaries/kms-isolation.test.mjs` (7 checks), `packages/jcs-vectors/test/jcs.test.ts` (6 tests), `db/audits/sql/001_kms_provisioner_contract.sql` + `002_kms_verifier_transition_contract.sql` + `003_kms_maintenance_state_contract.sql`, `tests/db-verification/migrations/008-kms-contract.test.{mjs,sql}`, `scripts/verify-kms-stage3-static.mjs` (61 required files).

**Scoped verification evidence (`.agent/tasks/evidence/w0-kms-stage3/`):** `PASSED` (historical Stage 3 evidence predating corrective edits) — static/Stage 1 gates (`static-checks.log`), install/build/lint/typecheck/unit/boundary/JCS/protocol fake-DB (`build-lint-unit.log`), real Redis 7.4 ACL protocol 7/7 (`redis-protocol-real.log`), disposable PG 18 bootstrap/Stage A `007`→`008`/audit `001`/contract SQL/DB harness/real E1b provisioning flow (`db-verification.log`, `provisioner-real-pg.log`). `BLOCKED` — Stage B runner fail-closed on P1, audit `002` relation error pre-Stage-B, Stage B `008` runtime/transition/tamper/competing-runner tests (prerequisite P1: approved frozen baseline SQL `001`–`006` unavailable; never fabricated). `NOT RUN` — full Compose/MinIO boot (`W0-D1-OPEN-003`; MinIO availability), full Stage B + PgBouncer pool health (`W0-D1-OPEN-002`), real PostgreSQL-driver end-to-end protocol worker path. `P4-C06` remains **OPEN**; Final Gate 2 **PENDING**; W0-D1 acceptance **BLOCKED**; independent review of Stage 3 implementation/evidence remains required.

---

## 22. Stage 3 Corrective Implementation Record (2026-12-26, `PLAN-W0-KMS-S3-REMEDIATION-001`)

**Authorization:** Explicit user approval of the corrective scope in `.agent/tasks/evidence/w0-kms-stage3/corrective-approval-request.md` (recorded in the corrective status note under `.agent/tasks/evidence/w0-kms-stage3/`): `APR-CODE-01`–`03`, `APR-SQL-01`–`04` (including narrowly scoped Stage B `009` `internal_maintenance` durable pending/retry state), `APR-INFRA-01`, `APR-DOC-01`–`02`, `APR-FRZ-01`–`02`, `APR-USER-01`, and decisions `DEC-01`–`DEC-07`. This corrective revision of the specification is approved/frozen under `APR-FRZ-01`; document approval/freeze is separate from Stage 3 acceptance (**NOT ACCEPTED**). `APR-W0D2-01` baseline SQL `001`–`006` recovery/materialization and `APR-RUN-01` runtime verification (`WP-06`) are **NOT AUTHORIZED/DEFERRED**; work stops at `W0-D2-baseline`.

**Corrective implementation (static checks only; runtime `NOT RUN/BLOCKED`):**
- **WP-01:** phase-aware migration sequencing/runner hardening in `db/runner/migrate-stage-a.mjs`, `migrate-stage-b.mjs`, `adopt-legacy-baseline.mjs`; `DEC-01` Option 1 order `Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`.
- **WP-02:** hardened bootstrap `004` (secret-file source, fail-closed both-set rejection, env fallback), adoption runner, Stage A `008` and Stage B `008` SQL strictness/owner/ACL fixes, rewritten audit `002` covering all four transition functions, updated `008-kms-contract.test.sql` grant/owner/strictness/negative probes, manifest entry 8 digest and addendum v1.4.10.
- **WP-03 (`APR-SQL-04`):** versioned Stage B `009_db_chg_007_stage_b_maintenance_state.sql` adds durable `internal_maintenance.kms_pending_operations` table, RLS, 9 hardened `SECURITY DEFINER` functions owned by `app_owner` with fixed `search_path = pg_catalog, pg_temp`, execute-only to `app_maintenance`, zero direct table DML/SELECT grants to `app_maintenance`/`app_runtime`/runtime roles, self-assertions, and atomic `1.1.0` audit row; manifest entry 9 digest; new audit `003_kms_maintenance_state_contract.sql`; `008-kms-contract.test.sql` section 5 extended; maintenance-worker `config.ts`/`db-transitions.ts`/`reconciliation.ts`/`main.ts` and worker tests updated. Frozen `DB-CHG-007 v1.4.8` and `007` files untouched.
- **WP-04:** `infra/kms-local/config.mjs` (`KMS_LOCAL_DELETION_DELAY_SECONDS` bounds `1..2592000`, default bind `127.0.0.1`, accepts Compose override `0.0.0.0`), `lifecycle.mjs` (rejects client `body.scheduledAt` `400`, server-authoritative UTC schedule, configurable delay default `604800`), `server.mjs` (malformed percent-encoding `400`, unknown key uniform `403 KMS_ACCESS_DENIED`, purpose auth before lifecycle refresh), `apps/kms-worker/src/processor.ts` (await `awsRequestId`, fail closed `KMS_RESPONSE_INVALID`), adapter `types.ts`/`local-http-client.ts` (removed `scheduledAt`, streaming cap, `keyUsage` validation, rejects `scheduledAt`/`privateKeyBase64`, forwards `cancelledAt`), allowlist-gated bounded public-key caches (`5..3600s`, default `300s`, max entries), provisioning duplicate warning `"Stored public-key equality was NOT verified"`, Compose `KMS_LOCAL_DELETION_DELAY_SECONDS: 604800`, `.env.example` updates, tests updated.
- **WP-05:** root `.dockerignore` exclusions; `.gitignore` excludes only untracked `session_history.json` (`DEC-07`); per-file Compose secret mounts; postgres `KMS_REGISTRY_DB_PASSWORD_FILE` tmpfs secret file; bootstrap `004` file source; deduplicated test invocation (worker-replay once, helper excluded, explicit root `test:kms-local`); static verifier section 13 and `tests/lint-boundaries/kms-isolation.test.mjs` hygiene assertions.
- **WP-07:** corrective reconciliation of Docs 4.2 v1.3, 4.3 v1.8, 4.4 v1.10, 4.5 v1.3, 4.6 v1.4, D1 scaffold v1.3, this specification, `CR-KMS-001`–`CR-KMS-006`, governance registers, and `.agent/tasks/` live status. `infra/docker-compose.yml`, root `package.json`, `infra/redis/users.acl.template`, frozen `DB-CHG-007 v1.4.8`, and frozen Stage A/B `007` SQL were not modified during WP-07.

**Corrective verification evidence:** `PASSED` — `node scripts/verify-kms-stage3-static.mjs` (static checks only), targeted `node --check` / `node --experimental-strip-types --check` syntax checks, SHA-256 digest recomputation for manifest entries 8/9, addendum, and audit/test artifacts. `NOT RUN` — all runtime migrations/audits/containers/builds/test suites after corrective edits (`APR-RUN-01`/`WP-06` not authorized); prior Stage 3 `PASSED` logs predate these edits and are historical only. `BLOCKED` — `APR-W0D2-01` baseline SQL `001`–`006` unavailable (manifest entries 1–6 remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; never reconstructed/fabricated); full Compose/MinIO boot (`W0-D1-OPEN-003`); PgBouncer pool health (`W0-D1-OPEN-002`/W0-D2). Stage 3 implementation remains **NOT ACCEPTED**; independent re-review required; `P4-C06` **OPEN**; Final Gate 2 **PENDING**; W0-D1 **BLOCKED**; W0-D2 **NOT AUTHORIZED**; Wave 1 **NOT AUTHORIZED**.
