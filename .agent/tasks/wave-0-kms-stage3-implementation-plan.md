# Wave 0 KMS Stage 3 Implementation Plan

- **Plan ID:** `PLAN-W0-KMS-S3-001`
- **Date:** 2026-12-26
- **Status:** **PLAN ONLY — STAGE 3 EXECUTION NOT AUTHORIZED — NOT IMPLEMENTED**
- **Authority:** Approved Stage 2 decisions (`W0-D1-PROP-001` R1 documentation-only; `CR-KMS-001` Option A1; `CR-KMS-002` Option A; `CR-KMS-003` Option E1b; `CR-KMS-004` Option F1; `CR-KMS-005` Option A; `CR-KMS-006` Option D1 — explicit user approval 2026-12-25, session messages #342/#353).
- **Stage 3 Approval Dependency:** No code, migration, SQL/DDL, bootstrap, runner, manifest, Compose/Dockerfile, token/credential, Redis, container, commit, or baseline/document change listed in this plan may be created or executed until the user grants **separate explicit Stage 3 execution authorization** for the exact scope in this plan.
- **Related records:** `.agent/decisions/proposed-changes.md`; `.agent/decisions/change-requests/CR-KMS-001.md`–`CR-KMS-006.md`; `.agent/tasks/wave-0-kms-stage1-findings-analysis.md`; `docs/05-implementation/kms-local-service-specification.proposed.md` (Revision R1); `.agent/tasks/wave-0-d1-corrective-verification-report.md`.
- **Preservation rule:** Frozen `DB-CHG-007 v1.4.8` (`docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md`, SHA-256 `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb` at plan date) must remain byte-for-byte untouched. Pre-existing merged migrations and historical evidence under `.agent/tasks/evidence/` are immutable. Pre-existing user files (`AGENTS.md`, `.agent/instructions/phased-tooling-protocol.md`) must not be overwritten. No commits or pushes are authorized.

---

## 1. Scope, Prerequisites & Explicit Non-Goals

### 1.1 Authorized-if-approved implementation scope

This plan implements only the Stage 2-approved KMS corrections and local KMS stub:

1. New versioned migrations after `007_db_chg_007_stage_a.sql` and `007_db_chg_007_stage_b.sql` implementing `CR-KMS-001` (Option A1), `CR-KMS-002` (Option A), and `CR-KMS-003` (Option E1b).
2. Baseline-required repository scaffolding that currently consists only of `.gitkeep`: `db/bootstrap/`, `db/migrations/`, `db/runner/`, `db/audits/`, Stage B `manifest.json` support. Existing frozen SQL may be materialized **verbatim** from authoritative baselines; missing baseline SQL must not be fabricated.
3. Local-dev-only `kms-local` service (`infra/kms-local/`), `infra/docker/kms-local.Dockerfile`, required `infra/docker-compose.yml` `kms-local` wiring, local token init additions, and local registry provisioning script.
4. Provider-neutral KMS adapter contract and local HTTP client (`packages/kms-adapter/`), RFC 8785 JCS implementation/vectors (`packages/jcs-vectors/`), `apps/kms-worker`, `apps/maintenance-worker` implementation required by `CR-KMS-004`/`CR-KMS-005` and the approved protocol.
5. Tests for DB verification, KMS protocol, security/negative paths, TTL/Redis fail-closed, rotation/provisioning, and authority boundaries.
6. Documentation alignment in Docs 4.2/4.3/4.4/4.5/4.6 via versioned updates, new `DB-CHG-007` addendum (never editing v1.4.8), and governance/evidence records **after** implementation and verification evidence exist.

### 1.2 Prerequisites and stop conditions

- **Prerequisite P1 — W0-D2 baseline migration materialization:** Stage B `001_activity_3_2_base.sql` through `007_db_chg_007_stage_b.sql` and Stage A `007_db_chg_007_stage_a.sql` must exist as raw `.sql` extracted verbatim from approved frozen baselines before the Stage B runner/manifest chain can validate or execute. If exact SQL for `001`–`006` is not available in approved repository baselines, do not invent or reconstruct it; stop and report `BLOCKED` (W0-D2 prerequisite unresolved), while unexecuted static KMS work may proceed only if separately authorized in parts.
- **Prerequisite P2 — Cluster bootstrap:** `db/bootstrap/` must provision extensions/schemas/roles including the new E1b principal before Stage A `008` can validate its preflight. Existing local cluster upgrades require the versioned bootstrap maintenance path; do not drop/recreate an existing cluster.
- **Prerequisite P3 — Stage A → Stage B order:** Stage A (`svc_sec_anchor_login` direct `5432`, `SET LOCAL ROLE sec_trust_anchor_owner`) must commit cleanly before Stage B (`svc_migrator_login` direct `5432`, `SET LOCAL ROLE app_owner`). During the interval after Stage A `008` and before Stage B `008`, old 5-argument transition functions calling the removed old verifier signature fail closed (functions unavailable); no insecure fallback is permitted.
- **Out of scope / not authorized by this plan:** editing `DB-CHG-007 v1.4.8` or merged `007` files; any Redis ACL/template/namespace change (`infra/redis/users.acl.template` remains unchanged); splitting `kms-local` into multiple processes (`CR-KMS-006` D2 rejected); staging/production KMS provider implementation or credentials; full Compose platform boot claim; MinIO image work (`W0-D1-OPEN-003` unchanged); closing `P4-C06` or Final Gate 2; W0-D2 row/role execution outside these KMS migrations; Wave 1 work; commits/pushes.

### 1.3 Approved decision traceability

| Approved item | Approved option | Implementation component in this plan |
| --- | --- | --- |
| `CR-KMS-001` | Option A1 | `008` Stage A verifier migration (`auth._verify_kms_evidence_core`, `verify_kms_evidence_live`, `verify_kms_evidence_historical`) + `008` Stage B transition migration + tests/assertions |
| `CR-KMS-002` | Option A | Same `008` Stage B transition migration: strict `kms_deletion_effective_at` guards, preserve `ALREADY_CANCELLED` |
| `CR-KMS-003` | Option E1b | `008` Stage A provisioning migration (3 hardened `SECURITY DEFINER` functions owned by `sec_trust_anchor_owner`), bootstrap role `kms_registry_provisioner` / login `svc_kms_registry_login`, provisioning script, Doc 4.4 updates |
| `CR-KMS-004` | Option F1 | `kms-local` authenticated `GetPublicKey` with strict per-workload allowlists; worker `kid` cache; never Redis/private keys |
| `CR-KMS-005` | Option A | TTL floors `305s`/`905s`, defaults `600s`/`1200s`, startup validation; fail-closed Redis claim; separated worker failure envelope vs PostgreSQL evidence in adapters/workers/DB |
| `CR-KMS-006` | Option D1 | `kms-local` fail-closed `KMS_ENV=local-dev-only`, ban staging/production config, explicit local co-location risk documentation; no process split; `P4-C06` open |

---

## 2. Exact Files to Create / Update (Stage 3 execution only)

### 2.1 Database bootstrap, migrations, manifest, runner & audits

| Action | Exact path | Content requirement |
| --- | --- | --- |
| Create | `db/bootstrap/001_extensions_and_schemas.sql` | Superuser bootstrap: enable `pgsodium`/`pgaudit`, verify `pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea)` and `uuidv7()`, create `auth`, `internal_migrations`, `internal_maintenance`, `app_writes`, harden `public` per Doc 4.4. |
| Create | `db/bootstrap/002_roles_and_privileges.sql` | All baseline `NOLOGIN` roles and `LOGIN NOINHERIT` service principals (existing 9 logins), schema grants per Doc 4.4; fail closed on duplicate/misconfigured bootstrap. |
| Create | `db/bootstrap/003_kms_registry_provisioner.sql` | E1b role `kms_registry_provisioner` (`NOLOGIN`, no table ownership) + `USAGE` only on schema `auth`; no runtime/worker memberships. |
| Create | `db/bootstrap/004_kms_registry_provisioner_login.sh` | Idempotent bootstrap helper (run under superuser, no secret printing) creating `svc_kms_registry_login` (`LOGIN NOINHERIT`, direct `5432`, member only of `kms_registry_provisioner`) using local hidden secret env `KMS_REGISTRY_DB_PASSWORD`; refuses existing inconsistent role; generated by `scripts/init-local-secrets.sh`. For existing clusters, same audited versioned bootstrap maintenance path. |
| Create | `db/migrations/stage-a-security/007_db_chg_007_stage_a.sql` | **Verbatim** frozen Stage A SQL from `DB-CHG-007 v1.4.8`; no edits. |
| Create | `db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql` | New `CR-KMS-003` Option E1b migration (detailed §3.1). Own transaction `BEGIN; SET LOCAL ROLE sec_trust_anchor_owner; ... COMMIT;`, no `--single-transaction`. |
| Create | `db/migrations/stage-b-app/001_activity_3_2_base.sql` … `006_db_chg_006.sql` | Frozen baseline migrations verbatim per Doc 4.4 v1.8 manifest table; prerequisite P1; do not fabricate missing SQL. |
| Create | `db/migrations/stage-b-app/007_db_chg_007_stage_b.sql` | **Verbatim** frozen Stage B SQL from `DB-CHG-007 v1.4.8`; no edits. |
| Create | `db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql` | New combined `CR-KMS-001` Option A1 + `CR-KMS-002` Option A migration (detailed §3.2); own transaction with `SET LOCAL ROLE app_owner`, lock/timeouts, advisory lock, post-lock revalidation checks, audit row insert. |
| Create | `db/migrations/stage-b-app/manifest.json` | Manifest schema with contiguous entries `001`–`008`; entry 8: `file: 008_db_chg_007_stage_b_kms_contract.sql`, `migration_id: DB-CHG-007-KMS`, `migration_version: 1.0.0`, `predecessor: {migration_id: DB-CHG-007, migration_version: 1.4.8}`, `pre_fingerprint: FP_DB_CHG_007_V1_4_8`, `post_fingerprint: FP_DB_CHG_007_KMS_V1_0_0`, exact SHA-256 digest computed at implementation time (never placeholders), `applies_after: 007_db_chg_007_stage_b.sql`. Keep frozen `001`–`007` identities/digests unchanged once recorded. |
| Create | `db/runner/migrate-stage-a.mjs` | Stage A runner: ordered Stage A files `007…` then `008…`; direct psql via `SEC_ANCHOR_DB_URL`, `-v ON_ERROR_STOP=1`, no outer transaction; fails closed if Stage B attempt precedes Stage A commit. |
| Create | `db/runner/migrate-stage-b.mjs` | Manifest/audit contract per Doc 4.4 v1.8: SHA-256 verification, `EMPTY_BOOTSTRAPPED` bootstrap, contiguous prefix, pre/post fingerprints, `pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0))`, 7 post-lock revalidation checks, competing-runner safe exit, never rewrites manifest digests. |
| Create | `db/runner/adopt-legacy-baseline.mjs` | Legacy adoption procedure per Doc 4.4 §5.3.B; not a bypass for missing `001`–`006` on fresh installs; includes new manifest version validation. |
| Create | `db/audits/run-audits.mjs` + `db/audits/sql/*.sql` | Baseline audits plus new E1b/CR-KMS assertions: provisioning role/ACL/owner checks, function `SECURITY DEFINER`/`search_path`/grants, zero runtime table/function privileges, old signature absence, verifier/transition contract checks. |
| Create | `db/migrations/stage-b-app/.manifest-lock.json` (optional only if needed by runner) | Do not create unless runner contract requires a separate lock digest; manifest remains SSOT. |
| Update | `docs/lock-order-inventory.yaml` | Register new lock paths for `auth.kms_evidence_verification_keys` provisioning row updates and transition function `FOR UPDATE` paths if not already inventoried, preserving existing levels/format. |

### 2.2 `kms-local` service, Docker, Compose & local scripts

| Action | Exact path | Content requirement |
| --- | --- | --- |
| Create | `infra/kms-local/server.mjs` | Node 22 ESM HTTP service (built-in `node:http`, `node:crypto` only; no runtime npm/network dependency). Strict request size/method/content-type handling; routes `GET /healthz`, `POST /v1/keys/{keyId}/describe`, `POST /v1/keys/{keyId}/sign`, `POST /v1/keys/{keyId}/schedule-deletion`, `POST /v1/keys/{keyId}/cancel-deletion`, `GET /v1/keys/{keyId}/public-key`. |
| Create | `infra/kms-local/config.mjs` | Fail-closed config: require `KMS_ENV === 'local-dev-only'` exact; `PORT === 8088` valid; token file paths mode `0400`/readable; reject any DB/Redis/AWS/Vault/provider env (`DATABASE_URL`, `PG*`, `POSTGRES_*`, `MAINTENANCE_DB_URL`, `REDIS_*`, `AWS_*`, `VAULT_*`, etc.); reject equal/weak tokens; fault mode only allowed local disabled-by-default. No secret logging. |
| Create | `infra/kms-local/auth.mjs` | Bearer auth with constant-time comparison; distinct tokens for `maintenance-worker` and `kms-worker`; exact allowlist matrix per proposal §4; unauthorized/unknown tokens `401 KMS_ACCESS_DENIED`; wrong-purpose key access fail closed without existence disclosure (`403 KMS_ACCESS_DENIED`; authorized caller + unknown key `404 KMS_KEY_NOT_FOUND`). |
| Create | `infra/kms-local/keys.mjs` | CSPRNG Ed25519 key generation in memory; purposes `maintenance-request-signing`, `kms-evidence-signing`, `tenant-closure-target`; keyId `local-<uuidv7>`, synthetic ARN `arn:local-kms:local-dev-only:key/<keyId>`, `kid = keyId`; optional rotation simulation by process restart; zeroization best effort; private material never serialized/logged/returned. |
| Create | `infra/kms-local/lifecycle.mjs` | In-memory target lifecycle `ENABLED → PENDING_DELETION → ENABLED/DESTROYED`; lazy effective-time destruction; duplicate/invalid schedules/cancels rejected `409 KMS_INVALID_KEY_STATE`; destroyed operations `410 KMS_KEY_ALREADY_DELETED`; `DescribeKey` metadata/timestamps only; simulated local operation IDs for `awsRequestId`. |
| Create | `infra/kms-local/errors.mjs` | Stable error envelope `{ errorCode, message, retryable, requestId? }`; mapping table from proposal §9.1; no stack traces/secrets. |
| Create | `infra/kms-local/faults.mjs` | Local-dev-only explicit fault injection disabled by default (`KMS_LOCAL_FAULT_MODE=none`; allow only documented test modes mapping to `429 KMS_THROTTLED` / `503 KMS_UNAVAILABLE` / already-deleted); rejected outside exact local mode. |
| Create | `infra/kms-local/logger.mjs` | Structured non-secret logging (key ID/purpose/op/state/error/correlation only); redact authorization/token/private key fields; never log request bodies by default. |
| Create | `infra/docker/kms-local.Dockerfile` | Node 22 base image pinned by digest (record exact digest when authorized/verified), non-root runtime user, copy only `infra/kms-local/` minimal files, `EXPOSE 8088`, healthcheck `GET /healthz`, read-only root filesystem compatible (no writes), no package installs/network needed at runtime. |
| Update | `infra/docker-compose.yml` | Update only `kms-local` service (and Postgres bootstrap env only as needed for `KMS_REGISTRY_DB_PASSWORD` redacted from logs): mount `.secrets` read-only + `container-secret-init.sh`, root temp init entrypoint dropping to non-root service user, tmpfs `/run/sp-secrets` `0400` token files, distinct token file env paths, healthcheck; preserve `127.0.0.1:8088:8088`, `KMS_ENV: local-dev-only`, internal `sp-net`, never `0.0.0.0` host binding. Do not add Redis/DB access to `kms-local`. |
| Update | `scripts/init-local-secrets.sh` | Generate hidden local files in `.secrets/` mode `0600` (directory `0700`, never print values): `kms_local_maintenance_worker_token`, `kms_local_kms_worker_token` (distinct CSPRNG ≥32 bytes), and `kms_registry_db_password`; preserve existing generated values on rerun and existing pgsodium/PgBouncer/Redis behavior; no Redis ACL changes. |
| Update | `.env.example` | Add safe placeholder only for `KMS_REGISTRY_DB_PASSWORD=replace-with-local-generated-value` and local KMS token config notes (no real values); keep existing placeholders unchanged. |
| Create | `scripts/provision-local-kms-verification-keys.mjs` | Local orchestration: after `kms-local` health, fetch only `kms-evidence-signing` public key via authorized local `GetPublicKey` (`kms-worker` token), invoke `auth.register_kms_evidence_verification_key`/retire/revoke through `svc_kms_registry_login` → `SET LOCAL ROLE kms_registry_provisioner` direct `5432` using `psql` stdin/PGPASSWORD (never argv/logs). Supports `--register`, `--retire-old <kid>`, `--revoke <kid> --reason`, dry-run validation/idempotent no-op refusal; never passes private keys to DB/SQL/logs. |
| Create | `scripts/verify-kms-stage3-static.mjs` | Static verification for Stage 3: no DB drivers/credentials in `apps/kms-worker`/`infra/kms-local`, no private-key persistence/API fields, no Redis public-key path, `KMS_ENV` guard, manifest chain/digests consistency, old function signatures absent checks in SQL text, frozen v1.4.8 hash unchanged, TTL floor constants/defaults present. |
| No change | `infra/redis/users.acl.template` | Must remain unchanged; namespaces `bull:kms-*`, `kms-worker:seen-requests:*`, `maint-worker:seen-failures:*` already exist. If implementation discovers a necessary ACL change, STOP and request separate approval. |

### 2.3 Shared packages and workers

| Action | Exact path | Content requirement |
| --- | --- | --- |
| Update | `packages/kms-adapter/package.json` | Add build/typecheck/test scripts and pinned deps as needed (no floating/latest; update `pnpm-lock.yaml`). |
| Create | `packages/kms-adapter/src/types.ts` | Strict provider-neutral interfaces/types for `Sign`, `DescribeKey`, `ScheduleKeyDeletion`, `CancelKeyDeletion`, `GetPublicKey` (local-only helper typed clearly not production provider op), synthetic ARN/local IDs, error codes, result envelopes. |
| Create | `packages/kms-adapter/src/local-http-client.ts` | Authenticated local HTTP client with bounded timeouts/response-size/schema validation; bearer token from file/memory; never logs tokens/payloads; no DB/Redis imports. |
| Create | `packages/kms-adapter/src/errors.ts` | Stable error-code mapping/retryability classification; distinct failure-response vs DB-evidence types. |
| Create | `packages/kms-adapter/src/index.ts` | Public facade; kms-worker allowed import boundary. |
| Update | `packages/jcs-vectors/package.json` | Add scripts/deps if needed; no floating versions; update lockfile. |
| Create | `packages/jcs-vectors/src/jcs.ts` | Deterministic RFC 8785 JSON Canonicalization Scheme implementation for approved envelopes (`kmsreq.v1` request payload and `v2.` evidence/failure payload); strict integer/UUID/timestamp-safe serialization. |
| Create | `packages/jcs-vectors/vectors/kms-envelopes.json` | Fixed synthetic canonicalization/vector fixtures for request/evidence/failure payloads, including unicode/escaping/key-order/number edges, used by Node/Flutter contract tests later. |
| Create | `packages/jcs-vectors/src/envelope.ts` | Deterministic envelope builder/parser helpers for `kmsreq.v1.<kid>.<payload_b64>.<sig_hex>` and frozen `v2.<kid>.<payload_b64>.<sig_hex>`; exact transmitted base64 verified, no re-canonicalization on verify; domain prefix separation. |
| Create | `packages/jcs-vectors/test/jcs.test.ts` | Unit/vector tests. |
| Update | `apps/kms-worker/package.json` | Scripts + pinned deps (`bullmq`, Redis client, `zod`, `pino`, TypeScript build/test tooling as needed; pinned in `pnpm-lock.yaml`); no PostgreSQL driver dependency. |
| Update | `apps/kms-worker/.env.example` | Safe placeholders for Redis URL/user/password ref, KMS local endpoint, token file path, KMS signing key ID/purpose, verification public-key bootstrap URL, TTL config defaults `600`; explicit no DB env. |
| Create | `apps/kms-worker/src/config.ts` | Strict Zod startup schema: fail closed if any DB driver/URL/credential (`DATABASE_URL`, `PG*`, `svc_*_login` secret) or maintenance private key present; validate KMS endpoint/token/key ID; request TTL integer ≥ **305s** default **600s**, failure TTL integer ≥ **905s** default **1200s**; fail closed missing/invalid config. |
| Create | `apps/kms-worker/src/logger.ts` | Pino structured logger redacting `authorization`, `token`, `privateKey`, `cookie`, `password`; no raw message logging by default. |
| Create | `apps/kms-worker/src/redis.ts` | BullMQ/Redis connection using `redis_kms` namespace only (`bull:kms-*`, `kms-worker:seen-requests:*`), no pub/sub; bounded timeouts. |
| Create | `apps/kms-worker/src/public-key-cache.ts` | Fetch only maintenance request-verification public keys via local authenticated `GetPublicKey` (F1) in local dev; `kid`-indexed memory cache; refresh on unknown `kid`/startup; fail closed missing/invalid; never fetch public keys from Redis; staging/production config uses read-only deployment/Vault bundle only. |
| Create | `apps/kms-worker/src/request-verifier.ts` | Verify `kmsreq.v1` signature/schema/operation enum/freshness (`issuedAt <= now+5s`, `expiresAt > now`, lifetime ≤ 300s, UUIDv7 canonical `requestId`), reject unknown/altered/wrong-purpose before KMS. |
| Create | `apps/kms-worker/src/replay-cache.ts` | Atomic `SET kms-worker:seen-requests:<requestId> 1 NX EX <requestTtl>` only after verification and before KMS; any Redis error/timeout/ACL denial fails closed (dead-letter/reject, no KMS call, no DB mutation, no memory fallback); duplicate rejected. |
| Create | `apps/kms-worker/src/envelope-signer.ts` | Build JCS payloads and sign via adapter; emit PostgreSQL-verifiable `v2.` success/reconciliation evidence with `requestId`, `responseStatus='SUCCEEDED'`, common fields + operation-specific `effectiveAt`/`observedKeyState`; emit worker-facing failure envelope `responseStatus='FAILED'` with `errorCode`/`retryable` only for valid requests; never pass failure envelopes to DB. |
| Create | `apps/kms-worker/src/processor.ts` | BullMQ `kms-results` producer consumer for `bull:kms-requests`; map request operation to provider-neutral adapter call (`Sign`/`ScheduleKeyDeletion`/`CancelKeyDeletion`/`DescribeKey`), handle outcomes, enqueue signed result to `bull:kms-results`; dead-letter malformed/unauthorized/replayed requests without KMS call or signed failure; bounded timeouts/shutdown. |
| Create | `apps/kms-worker/src/main.ts` | Entrypoint wiring config/logger/key cache/worker; graceful shutdown; no DB connections. |
| Update | `apps/maintenance-worker/package.json` | Scripts + pinned deps (`bullmq`, Redis client, `pg`, `zod`, `pino`, TypeScript build/test tooling; pinned in `pnpm-lock.yaml`). |
| Update | `apps/maintenance-worker/.env.example` | Safe placeholders for DB URL (maintenance login), Redis `redis_maintenance`, local KMS endpoint/token file, verification key bootstrap, TTL request/failure defaults `600`/`1200`, reconciliation settings; never KMS private key. |
| Create | `apps/maintenance-worker/src/config.ts` | Strict Zod startup schema: DB login/role check target, `pgaudit` verification hook, KMS response-verification public key loaded, request TTL ≥ **305s** default **600s**, failure TTL ≥ **905s** default **1200s**; fail closed invalid/below-floor/missing/cross-service credentials. |
| Create | `apps/maintenance-worker/src/logger.ts` | Pino redaction per Doc 4.6; no secret/PII logs. |
| Create | `apps/maintenance-worker/src/request-producer.ts` | Build canonical `kmsreq.v1` request payload with unique UUIDv7 `requestId`, `issuedAt`/`expiresAt` ≤5m, sign via `Sign` with maintenance request-signing key/token, enqueue `bull:kms-requests`; never use same `requestId` on retry/reconciliation. |
| Create | `apps/maintenance-worker/src/response-verifier.ts` | Verify KMS response/failure signature via local `GetPublicKey` response-verification key cache (never Redis), schema/freshness/bindings (`requestId`, `dispositionOperationId`, `operationType`, status); enforce strict separation: failure envelope fields never accepted as DB evidence; evidence requires full common + operation-specific fields. |
| Create | `apps/maintenance-worker/src/failure-cache.ts` | Verify failure first, then atomic `SET maint-worker:seen-failures:<requestId> 1 NX EX <failureTtl>` with floor **905s** default **1200s**; Redis error/timeout/ACL denial fails closed with zero DB mutation/retry/reconciliation; no fallback. |
| Create | `apps/maintenance-worker/src/db-transitions.ts` | Call updated `internal_maintenance.*` functions with new `p_request_id` argument and only PostgreSQL-verifiable evidence; map DB errors/return `ALREADY_CANCELLED`; ensure failure envelope schema cannot be passed; no direct table writes. |
| Create | `apps/maintenance-worker/src/reconciliation.ts` | Scheduled sweep for timed-out pending operations/queue tamper; fresh signed request with new `requestId` (`DescribeKey` → `CONFIRM_KEY_DESTROYED`/`CANCEL_FAILED_KEY_DESTROYED` as applicable), produce new evidence; bounded retries/backoff/DLQ; never treat missing/unknown outcome as success/failure. |
| Create | `apps/maintenance-worker/src/main.ts` | Entrypoint wiring config/DB/Redis/KMS, startup checks, graceful shutdown. |

### 2.4 Tests to create

| Action | Exact path | Coverage |
| --- | --- | --- |
| Create | `tests/integration/kms-local/startup-config.test.mjs` | `KMS_ENV` exact/fail-closed, invalid config, DB/Redis/cloud env rejection, token file modes/missing/equal tokens, CSPRNG failure simulation, no outbound network, `/healthz` no secret fields, restart destroys state/keys. |
| Create | `tests/integration/kms-local/auth-public-key.test.mjs` | Missing/invalid/wrong token `401`/`403`; per-workload allowlist matrix (maintenance key vs evidence key vs target key); wrong-purpose `Sign`/lifecycle denied; `GetPublicKey` returns only allowed 32-byte public material, never private key/seed; unknown/wrong-purpose no existence leak; public keys never via Redis. |
| Create | `tests/integration/kms-local/operations-lifecycle.test.mjs` | Real Ed25519 sign/verify positive (64-byte sig, 32-byte pub), altered message/key/sig rejection; strict JSON/base64/size/`messageType=RAW`; oversized/malformed rejected; `DescribeKey`; `ENABLED↔PENDING_DELETION` schedule/cancel, effective-time expiry to `DESTROYED`, duplicate/invalid transitions, post-destroy failures; fault injection disabled by default/local-only; 429/503 mapping. |
| Create | `tests/integration/kms-local/envelopes-jcs.test.mjs` | Deterministic `kmsreq.v1` and `v2.` bytes vs JCS vectors; payload re-encoding invalidates signature; prefix/purpose confusion rejected; failure vs evidence schema separation; UUIDv7/timestamp validation. |
| Create | `tests/integration/kms-local/worker-replay.test.mjs` | Request/failure TTL startup rejection below `305s`/`905s`, defaults `600s`/`1200s`; atomic `SET NX EX`; concurrent duplicate one claim/one KMS call; replay at/after expiry behavior; Redis unreachable/timeout/ACL denial fails closed with zero KMS call/DB mutation/retry/reconciliation; no memory fallback; failure envelope never passed to DB. |
| Create | `tests/integration/kms-protocol/end-to-end.test.mjs` | Synthetic full workflow against disposable Postgres/Redis/kms-local: provision verification key via E1b principal, maintenance-worker request → kms-worker verify/claim → kms-local op/sign → maintenance-worker verify/claim → DB transition success; retryable/non-retryable failure handling; fresh reconciliation request for `KMS_KEY_ALREADY_DELETED`; queue tamper/deletion reconciliation; role/isolation checks (`kms-worker` no DB creds). |
| Create | `tests/db-verification/migrations/008-kms-contract.test.sql` | PG 18 SQL assertions: E1b roles/functions owners/`SECURITY DEFINER`/fixed `search_path`/ACL/execute grants only `kms_registry_provisioner`, zero runtime/worker table/function privileges, duplicate/wrong-length/empty/invalid register/retire/revoke, rotation overlap `retired_at`, terminal revoke, delete/truncate/update/TRUNCATE rejected; old 5-arg/6-arg function signatures absent; verifier rejects missing/malformed/mismatched `requestId`, non-`SUCCEEDED`/missing/non-string/contradictory `responseStatus`, binding mismatches, revoked/retired/stale/future; transitions reject before mutation/events; CR-KMS-002 boundary `<`, `=`, `>` effective time with zero mutation on reject, `ALREADY_CANCELLED` preserved; direct failure-envelope shapes rejected. |
| Create | `tests/db-verification/migrations/008-kms-contract.test.mjs` | Disposable PG 18 harness running bootstrap → Stage A `007`,`008` → Stage B `001`–`008` manifest runner; negative/tamper/competing-runner tests; applies `008-kms-contract.test.sql`; verifies audit rows/closure assertions; honors P1 blocker if baseline SQL missing. |
| Create | `tests/lint-boundaries/kms-isolation.test.mjs` | `eslint-plugin-boundaries` + static scan: `apps/kms-worker`/`infra/kms-local` no PG drivers/DB creds, no private-key export/file/env/Redis/DB paths, `kms-local` no Redis/DB/client imports, no Redis public-key distribution; no `latest` deps. |

### 2.5 Documentation & governance updates (only after implementation/verification under Stage 3 authorization)

| Action | Exact path | Required update |
| --- | --- | --- |
| Create | `docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md` | New versioned addendum documenting `008` Stage A/B migrations, signatures, grants/owners/assertions, closure/fingerprint matrix, CR-KMS-001/002/003 traceability; explicitly leaves `DB-CHG-007-v1.4.8-migration-specification.md` untouched. |
| Update | `docs/05-implementation/repository-and-service-architecture.md` | Version bump (v1.1 → v1.2) per approved CRs: local-dev-only `kms-local` co-location exception (`CR-KMS-006` D1), `infra/kms-local` location, adapter/worker isolation wording, `P4-C06` open. |
| Update | `docs/05-implementation/local-and-ci-environment-blueprint.md` | Version bump (v1.6 → v1.7): §5.1–5.2 local-only `GetPublicKey` F1 with per-workload allowlists, local key registration/rotation via E1b, TTL floors/defaults/fail-closed Redis, failure-envelope vs DB-evidence separation, D1 risk acceptance/non-parity; §7 Stage 3 tests; §9 `P4-C06`. |
| Update | `docs/05-implementation/database-bootstrap-and-migration-runbook.md` | Version bump (v1.8 → v1.9): role matrix adds `svc_kms_registry_login` → `kms_registry_provisioner` (10 logins), direct `5432`, bootstrap/role creation, Stage A execution `007` then `008`, effective provisioning operational step separate from DDL, Stage B manifest chain entry `008` (`DB-CHG-007-KMS`/`1.0.0`), post-migration audit checks. |
| Update | `docs/06-testing/verification-and-test-harness-plan.md` | Version bump (v1.1 → v1.2): KMS/DB/Redis tests per approved CRs (requestId/responseStatus rejection, effective-time boundary, provisioning/rotation/revocation, public-key matrix, TTL/fail-closed Redis, failure-vs-evidence separation, co-location local-only checks; Stage 4 parity still mandatory). |
| Update | `docs/05-implementation/coding-standards-and-contract-generation.md` | Version bump (v1.2 → v1.3): strict schema fields/startup TTL validation, local-only helper guard, failure/evidence schema separation, no private-key export. |
| Update | `docs/05-implementation/kms-local-service-specification.proposed.md` | Preserve history; update status/last-updated/implementation record only after authorized implementation/verification; do not rewrite historical §18/§19. |
| Update | `.agent/instructions/database-rules.md` | Derived summary update to 10-login hierarchy/E1b provisioning principal after Doc 4.4 approval/update. |
| Update | Governance/log records | After execution evidence exists: `.agent/decisions/{approved-decisions,active-constraints,proposed-changes}.md`, `.agent/tasks/{current-deliverable,implementation-status,current-wave,task-registry.yaml,wave-0-d1-corrective-verification-report}.md`, `.agent/README.md`, `.agent/context/infrastructure-overview.md`, `.agent/references/wave-0-reference.md`, `docs/09-project-management/{change-log,decision-log,open-questions}.md`, `docs/10-documentation-management/{approval-register,document-status-register,technical-review-history,version-history,documentation-index}.md`. Historical evidence logs untouched. |

---

## 3. Migration Design (Exact SQL Contracts)

### 3.1 Stage A `008_db_chg_007_stage_a_kms_provisioning.sql` (`CR-KMS-003` Option E1b)

**Transaction header/principal:**

```sql
BEGIN;
SET LOCAL ROLE sec_trust_anchor_owner;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '5min';
```

**Preflight (fail closed):**
- Verify `session_user`/role chain is `svc_sec_anchor_login` → `sec_trust_anchor_owner` (or expected migration principal) and schema `auth` exists.
- Verify `auth.kms_evidence_verification_keys` and triggers exist from `007`; verify roles `kms_registry_provisioner` and `svc_kms_registry_login` exist (created by bootstrap P2), with expected `NOLOGIN`/`LOGIN NOINHERIT` attributes and membership; abort `23514` if missing/misconfigured.
- Verify `pgsodium.crypto_sign_verify_detached` exists.

**Hardened provisioning functions (all `SECURITY DEFINER`, `LANGUAGE plpgsql`, `SET search_path = pg_catalog, pg_temp`, owner `sec_trust_anchor_owner`):**

```sql
CREATE OR REPLACE FUNCTION auth.register_kms_evidence_verification_key(
  p_kid TEXT,
  p_public_key_bytes BYTEA
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$ ... $$;

CREATE OR REPLACE FUNCTION auth.retire_kms_evidence_verification_key(
  p_kid TEXT
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$ ... $$;

CREATE OR REPLACE FUNCTION auth.revoke_kms_evidence_verification_key(
  p_kid TEXT,
  p_reason TEXT
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$ ... $$;
```

**Exact behavior:**
1. **Register:** reject NULL/empty/whitespace/overlong `p_kid` (bounded length ≤128, canonical allowlist `^[A-Za-z0-9._:-]{1,128}$`), reject NULL or `octet_length(p_public_key_bytes) IS DISTINCT FROM 32`; insert only `(kid, algorithm, public_key_bytes, key_state, created_at)` values `(p_kid, 'Ed25519', p_public_key_bytes, 'ACTIVE_SIGNING', NOW())`; duplicate `kid` abort `23505`/`23514` with no overwrite/update; never accept private keys/other columns.
2. **Retire:** require `p_kid` valid/existing; only row with `key_state = 'ACTIVE_SIGNING'` may transition to `RETIRED_VERIFY_ONLY` setting `retired_at = NOW()`; reject missing, already retired, revoked, NULL/empty invalid; trigger preserves immutability.
3. **Revoke:** require valid non-empty trimmed bounded `p_reason` (length ≤512); for existing row with `key_state <> 'REVOKED_COMPROMISED'` (either `ACTIVE_SIGNING` or `RETIRED_VERIFY_ONLY`) set `key_state = 'REVOKED_COMPROMISED'`, `revoked_at = NOW()`, `revocation_reason = trim(p_reason)`; reject missing/already revoked (terminal, no reactivation, no silent success); never clear `retired_at`/key bytes.
4. Use only qualified catalog/table names; exception messages must not leak key bytes/secrets; enforce `SET search_path` and no dynamic SQL; use `NOW()` transaction timestamp consistently.

**Privileges/ownership/grants (exact):**
- Own all three functions and table remain `sec_trust_anchor_owner`.
- `REVOKE ALL ON FUNCTION ... FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor, svc_sec_anchor_login, svc_migrator_login, svc_compliance_auditor_login, svc_api_login, svc_worker_login, svc_maintenance_login, svc_outbox_relay_login, svc_platform_login, svc_checkpoint_repl_login`.
- `GRANT EXECUTE ON FUNCTION ... TO kms_registry_provisioner` only (login invokes via `SET LOCAL ROLE kms_registry_provisioner`; no direct grant to login unless explicit approved change; no table grants to anyone other than owner/`sec_trust_anchor_owner`, existing table `REVOKE ALL` preserved).
- Ensure `kms_registry_provisioner` has `USAGE` only on schema `auth` (no `CREATE`).
- Include `DO $$` assertions in migration verifying `prosecdef = true`, `proconfig` includes exact `search_path=pg_catalog, pg_temp`, function owners, ACL/grants, absence of unwanted role memberships/privileges, and trigger existence. Any failed assertion aborts transaction with `23514`/`42501`.

**Stage A documentation/runner impact:** Stage A runner order is `007_db_chg_007_stage_a.sql` → `008_db_chg_007_stage_a_kms_provisioning.sql`; both commit independently (each own `BEGIN...COMMIT`), Stage B only starts after both succeed. Existing clusters that already ran `007` only run `008` via versioned Stage A runner (never re-edit `007`).

### 3.2 Stage B `008_db_chg_007_stage_b_kms_contract.sql` (`CR-KMS-001` Option A1 + `CR-KMS-002` Option A)

**Transaction header/principal:**

```sql
BEGIN;
SET LOCAL ROLE app_owner;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '5min';
SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));
-- all 7 post-lock revalidation checks before DDL
```

**Preflight:**
- Verify Stage A `008` committed (new verifier signatures exist, provisioning functions/grants exist) and starting fingerprint is `FP_DB_CHG_007_V1_4_8`; abort `23514` otherwise.
- Verify target migration is next eligible manifest entry and predecessor/audit history per Doc 4.4 v1.8.

**Verifier replacement (owned by `sec_trust_anchor_owner` is impossible from Stage B `app_owner`; therefore new verifier functions/signature changes are installed in Stage A `008`; see ordering note below).**

> **Critical ownership ordering:** `auth._verify_kms_evidence_core`, `verify_kms_evidence_live`, `verify_kms_evidence_historical` are owned by `sec_trust_anchor_owner` and created in Stage A. Therefore **Stage A `008_db_chg_007_stage_a_kms_provisioning.sql` also contains the `CR-KMS-001` verifier signature update** (owner `sec_trust_anchor_owner`), and Stage B `008` updates/drops/recreates transition functions and effective-time guards (owner `app_owner`) only. Stage B cannot alter security-owner-owned verifier functions. Stage A `008` thus covers both `CR-KMS-003` provisioning functions and `CR-KMS-001` verifier contracts; Stage B `008` covers transition contracts + `CR-KMS-002`. Both migrations retain separate versioned files and are approved as one Stage 3 change set.

**Stage A `008` verifier exact signatures (owned by `sec_trust_anchor_owner`, hardened):**

```sql
CREATE OR REPLACE FUNCTION auth._verify_kms_evidence_core(
  p_signed_envelope          TEXT,
  p_expected_school_id       UUID,
  p_expected_pepper_version  SMALLINT,
  p_expected_operation_id    UUID,
  p_expected_request_id      UUID,
  p_expected_kms_key_arn     TEXT,
  p_expected_operation_type  TEXT,
  p_expected_response_status TEXT,
  p_enforce_live_freshness   BOOLEAN
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$ ... $$;

CREATE OR REPLACE FUNCTION auth.verify_kms_evidence_live(
  p_signed_envelope          TEXT,
  p_expected_school_id       UUID,
  p_expected_pepper_version  SMALLINT,
  p_expected_operation_id    UUID,
  p_expected_request_id      UUID,
  p_expected_kms_key_arn     TEXT,
  p_expected_operation_type  TEXT,
  p_expected_response_status TEXT
) RETURNS JSONB
LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$ SELECT auth._verify_kms_evidence_core(..., TRUE); $$;

CREATE OR REPLACE FUNCTION auth.verify_kms_evidence_historical(
  p_signed_envelope          TEXT,
  p_expected_school_id       UUID,
  p_expected_pepper_version  SMALLINT,
  p_expected_operation_id    UUID,
  p_expected_request_id      UUID,
  p_expected_kms_key_arn     TEXT,
  p_expected_operation_type  TEXT,
  p_expected_response_status TEXT
) RETURNS JSONB
LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$ SELECT auth._verify_kms_evidence_core(..., FALSE); $$;
```

- First `DROP FUNCTION IF EXISTS` old signatures (core 7-arg, live/historical 6-arg) and old `auth.verify_kms_evidence_envelope` if present, then create new signatures with `REVOKE ALL FROM PUBLIC`/all roles and exact grants: live `GRANT EXECUTE ... TO app_owner` only; historical `GRANT EXECUTE ... TO sec_compliance_auditor` only; core no caller grants.
- Core preserves all frozen checks (envelope shape `v2`, base64/hex, 64-byte sig, key lookup/state/retired/revoked, live freshness 15m/5s, exact `v2.<kid>.<payload_b64>` signature, existing six binding fields) and adds **before returning / before any mutation use**:
  - `p_expected_request_id` non-null; envelope `requestId` must be a JSON string matching canonical lowercase UUIDv7 regex `^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`, cast/equality must equal `p_expected_request_id::text`; reject missing/null/non-string/uppercase/braced/URN/alternate forms/mismatch with `23514` (or `23514` binding error before mutation).
  - `p_expected_response_status` must be non-null and exactly `'SUCCEEDED'` (wrappers/contract restrict DB-verifiable evidence to success/reconciliation; failure envelopes are never DB evidence); envelope `responseStatus` must be JSON string exactly equal `'SUCCEEDED'`; reject missing/non-string/contradictory/`FAILED`/other before mutation.
  - Reject unexpected failure-only fields? At minimum ensure failure envelopes lacking required common fields fail existing checks; do not accept `responseStatus='FAILED'` in DB verifier. No failure metadata (`errorCode`/`retryable`) is accepted as DB evidence.

**Stage B `008` transition functions exact signatures (owned by `app_owner`, `SECURITY DEFINER`, `SET search_path = pg_catalog, pg_temp`, `GRANT EXECUTE TO app_maintenance` only):**

```sql
DROP FUNCTION IF EXISTS internal_maintenance.record_kms_deletion_scheduled(UUID, SMALLINT, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS internal_maintenance.cancel_kms_deletion_for_legal_hold(UUID, SMALLINT, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS internal_maintenance.confirm_kms_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS internal_maintenance.record_kms_cancellation_failed_key_destroyed(UUID, SMALLINT, UUID, TEXT, TEXT);

internal_maintenance.record_kms_deletion_scheduled(
  p_school_id UUID,
  p_pepper_version SMALLINT,
  p_disposition_operation_id UUID,
  p_request_id UUID,
  p_kms_key_arn TEXT,
  p_signed_kms_evidence TEXT
) RETURNS VOID;

internal_maintenance.cancel_kms_deletion_for_legal_hold(
  p_school_id UUID,
  p_pepper_version SMALLINT,
  p_disposition_operation_id UUID,
  p_request_id UUID,
  p_kms_key_arn TEXT,
  p_signed_kms_evidence TEXT
) RETURNS TEXT;

internal_maintenance.confirm_kms_key_destroyed(
  p_school_id UUID,
  p_pepper_version SMALLINT,
  p_disposition_operation_id UUID,
  p_request_id UUID,
  p_kms_key_arn TEXT,
  p_signed_kms_evidence TEXT
) RETURNS VOID;

internal_maintenance.record_kms_cancellation_failed_key_destroyed(
  p_school_id UUID,
  p_pepper_version SMALLINT,
  p_disposition_operation_id UUID,
  p_request_id UUID,
  p_kms_key_arn TEXT,
  p_signed_kms_evidence TEXT
) RETURNS VOID;
```

- Every function calls `auth.verify_kms_evidence_live(p_signed_kms_evidence, p_school_id, p_pepper_version, p_disposition_operation_id, p_request_id, p_kms_key_arn, '<operationType>', 'SUCCEEDED')`; reject null/missing `p_request_id` before state mutation; existing binding/state checks remain (row `FOR UPDATE`, operation/key/legal-hold, observedKeyState/effectiveAt, events/outbox).
- `record_kms_deletion_scheduled`: preserve future `effectiveAt` requirement; all frozen behavior unchanged except requestId+SUCCEEDED binding.
- `cancel_kms_deletion_for_legal_hold` (`CR-KMS-002` Option A): after evidence verification/row lock/ARN check, **first** preserve existing `ALREADY_CANCELLED` branch (returns `'ALREADY_CANCELLED'` when `disposition_state='ACTIVE'` and matching `KMS_DELETION_CANCELLED` event exists, no mutation); then existing state/legal-hold/operation checks; then require `v_row.kms_deletion_effective_at IS NOT NULL AND NOW() < v_row.kms_deletion_effective_at`; if NULL or `NOW() >= effective_at` raise `23514` (`Cancellation rejected at/after kms_deletion_effective_at`) with **zero UPDATE/event insert**; equality rejects. Only then clear scheduling fields/active update + event.
- `confirm_kms_key_destroyed`: preserve existing `NOW() >= kms_deletion_effective_at` check and all other behavior; new requestId/status verification only.
- `record_kms_cancellation_failed_key_destroyed` (`CR-KMS-002` Option A): after evidence/observedKeyState/row lock/state/legal-hold checks and before any UPDATE/event/outbox insert, require `v_row.kms_deletion_effective_at IS NOT NULL AND NOW() >= v_row.kms_deletion_effective_at`; if not, raise `23514` (`Reconciliation rejected prior to kms_deletion_effective_at`) with **zero UPDATE/event/outbox insert**; equality accepts. Then preserve state update, `KMS_CANCELLATION_FAILED_KEY_ALREADY_DESTROYED` event, and outbox insert.
- Grants/owner assertions: all four owned by `app_owner`; `REVOKE ALL` from PUBLIC and all runtime/other roles; `GRANT EXECUTE` only `app_maintenance`; old 5-arg overloads must be absent; update `migration_audit_logs` row inside same transaction with `migration_id='DB-CHG-007-KMS'`, `migration_version='1.0.0'`, post fingerprint `FP_DB_CHG_007_KMS_V1_0_0`; update contract assertions/closure matrix in migration addendum.

### 3.3 Manifest, audit & fingerprint rules

- `db/migrations/stage-b-app/manifest.json` must be valid JSON, immutable entries `001`–`008`, exact SHA-256 digests of raw `.sql` files. Runner refuses digest mismatch and never auto-updates digests.
- New Stage B migration inserts own audit record atomically inside transaction (no post-commit audit write). New `FP_DB_CHG_007_KMS_V1_0_0` computed by runner from asserted catalog contract; must match manifest pre/post validation; no silent skip.
- Stage A has no Stage B manifest row; its execution order/digest checks recorded by Stage A runner and documented in Doc 4.4 v1.9. If existing approved runner contract requires Stage A digest tracking, add versioned metadata without altering 007 file.

---

## 4. Local KMS Service, Token, Provisioning & Protocol Details

### 4.1 `kms-local` startup/isolation (CR-KMS-006 D1)

- Compose: service/container names unchanged (`kms-local` / `sp-kms-local`), Dockerfile path unchanged, `PORT=8088`, `KMS_ENV=local-dev-only`, host mapping `127.0.0.1:8088:8088`, internal `sp-net` only; non-root runtime user, no DB/Redis driver/client dependency, no outbound network calls, no persistence/volumes for key material.
- Process binds loopback `127.0.0.1` for direct local node tests; container listens on container interface `0.0.0.0:8088` reachable only over `sp-net` with host loopback publish (no public interface exposure); must fail startup if `KMS_ENV` missing/not exactly `local-dev-only`, invalid port/config/token files, token files not secure/readable, CSPRNG/keygen failure, or any DB/Redis/AWS/Vault/provider env present.
- Single process holds both maintenance-request-signing and kms-evidence-signing private keys + simulated target keys in memory; explicit local-dev-only accepted risk (`CR-KMS-006` D1); no claim of production trust-boundary parity; `P4-C06` remains open; staging/production must never call/reuse local tokens/ARNs/endpoints.

### 4.2 Auth/public-key matrix (CR-KMS-004 F1)

- Distinct per-workload bearer tokens (`maintenance-worker`, `kms-worker`) stored only in memory/`0400` tmpfs from host `.secrets/` `0600` via `container-secret-init.sh`; missing/malformed/unknown `401 KMS_ACCESS_DENIED` no metadata/state change; wrong purpose/key `403 KMS_ACCESS_DENIED` fail closed without existence disclosure; never accept shared/admin token.
- `maintenance-worker` token: `Sign` only key purpose `maintenance-request-signing`; `GetPublicKey` only `kms-evidence-signing` verification public key(s); no `DescribeKey`/lifecycle on evidence/target keys; no private key.
- `kms-worker` token: `Sign` only `kms-evidence-signing`; `GetPublicKey` only `maintenance-request-signing` verification keys (and own `kms-evidence-signing` public key only if needed for bootstrap); `DescribeKey`/`ScheduleKeyDeletion`/`CancelKeyDeletion` allowed only simulated target keys (+ evidence-signing metadata as approved); no maintenance request-signing private key.
- `api`/`worker`/`outbox-relay`: none of these endpoints (no tokens).
- Public keys returned only as `kid`, `algorithm='Ed25519'`, raw 32-byte base64 and SPKI PEM, state metadata; private key/seed never returned/logged/written/put in Redis/DB; public keys fetched only by authenticated local HTTP in local dev, never over Redis; workers cache `kid` in memory and fail closed on unknown/invalid/retired/revoked; staging/production retain read-only deployment configuration/Vault bundle (not implemented in Stage 3).

### 4.3 Envelope/failure contracts (CR-KMS-001/005)

- Request envelope: canonical JCS JSON with exact fields (`operationType` enum 4 values, `schoolId`, `pepperVersion`, `kmsKeyArn`, `dispositionOperationId`, UUIDv7 `requestId`, `issuedAt`, `expiresAt`), serialized as `kmsreq.v1.<kid>.<payload_b64>.<sig_hex>`, signature over UTF-8 bytes `kmsreq.v1.<kid>.<payload_b64>` by `maintenance-request-signing`; max lifetime 300s ±5s skew; strict schema reject unknown fields/malformed/size>64 KiB.
- Frozen `v2.` success/reconciliation evidence: `v2.<kid>.<payload_b64>.<sig_hex>` signed by `kms-evidence-signing` over exact UTF-8 `v2.<kid>.<payload_b64>`; payload includes `requestId`, `dispositionOperationId`, `operationType`, `responseStatus='SUCCEEDED'`, `schoolId`, `pepperVersion`, `kmsKeyArn`, non-empty local `awsRequestId`, `issuedAt`, plus `effectiveAt` (schedule, future) or `observedKeyState` (`Deleted`/`NotFoundAfterScheduledEffectiveDate` for confirm/cancellation-failed); generated via JCS; verifiers verify exact transmitted base64.
- Worker-facing failure envelope: fields `requestId`, `dispositionOperationId`, `operationType`, `responseStatus='FAILED'`, stable `errorCode` (`KMS_THROTTLED`, `KMS_KEY_ALREADY_DELETED`, `KMS_ACCESS_DENIED`, `KMS_INVALID_REQUEST`, `KMS_INVALID_KEY_STATE`, `KMS_KEY_NOT_FOUND`, `KMS_UNAVAILABLE`, `KMS_INTERNAL_ERROR`), `retryable` boolean, `issuedAt` (±5s skew/max 15m freshness); signed with `kms-evidence-signing`; verified only by maintenance-worker; never passed to PostgreSQL functions; non-retryable failure triggers fresh signed reconciliation request (`requestId` new UUIDv7) producing PostgreSQL-verifiable evidence.

### 4.4 TTL, Redis & fail-closed (CR-KMS-005 Option A)

- Startup config validation: request replay TTL integer ≥ **305s**, default **600s**; failure replay TTL integer ≥ **905s**, default **1200s**; reject below-floor/zero/negative/non-integer/missing; constants centralized in adapter/worker config and covered by tests.
- Request claim exact command: `SET kms-worker:seen-requests:<requestId> 1 NX EX <requestTtl>` after signature/schema/freshness/binding verification and before any KMS call.
- Failure claim exact command: `SET maint-worker:seen-failures:<requestId> 1 NX EX <failureTtl>` after signature/schema/freshness/binding to active pending operation and before processing failure.
- Any Redis error/timeout/connection loss/ACL denial on claim -> reject/dead-letter/alert, zero KMS call, zero DB mutation, zero retry/reconciliation trigger, no in-memory/disk fallback. Replayed/duplicate/expired/mismatched responses rejected fail-closed. Namespaces/ACL template unchanged.

---

## 5. Verification Steps (Commands)

Status vocabulary: `PASSED`, `FAILED`, `BLOCKED`, `NOT RUN`. **All implementation/runtime commands below are `NOT RUN` at plan creation and must not run until explicit Stage 3 authorization.**

### 5.1 Pre-execution static/plan checks (run only if authorized; plan-only checks already performed for this plan are recorded in §6)

```bash
# Prove frozen baseline and historical evidence untouched
sha256sum docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md
git diff --exit-code -- docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md

# Existing repo static gate
node scripts/verify-stage1-static.mjs

# After Stage 3 files exist (static only)
node scripts/verify-kms-stage3-static.mjs
node --check infra/kms-local/server.mjs
node --check scripts/provision-local-kms-verification-keys.mjs
docker compose -f infra/docker-compose.yml config --quiet
git diff --exit-code -- infra/redis/users.acl.template
```

### 5.2 Build/type/lint/unit (after permitted file creation)

```bash
pnpm install --frozen-lockfile   # after reviewed lockfile update; network dependency only for local install
pnpm lint
pnpm typecheck
pnpm test:unit
node --test tests/integration/kms-local/*.test.mjs
node --test tests/lint-boundaries/kms-isolation.test.mjs
```

### 5.3 DB verification (requires disposable/local PG 18 and separate authorization; never against real data)

```bash
# Bootstrap fresh disposable PG 18; verify pgaudit/extensions/roles incl. E1b principal
# Stage A as svc_sec_anchor_login direct 5432 (007 then 008), each own transaction:
psql "$SEC_ANCHOR_DB_URL" -v ON_ERROR_STOP=1 -f db/migrations/stage-a-security/007_db_chg_007_stage_a.sql
psql "$SEC_ANCHOR_DB_URL" -v ON_ERROR_STOP=1 -f db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql

# Stage B as svc_migrator_login direct 5432 via manifest runner (requires P1 001-007 files):
node db/runner/migrate-stage-b.mjs

# Audits and negative/contract SQL tests
node db/audits/run-audits.mjs
node --test tests/db-verification/migrations/008-kms-contract.test.mjs
psql "$MIGRATOR_DB_URL" -v ON_ERROR_STOP=1 -f tests/db-verification/migrations/008-kms-contract.test.sql
```

Required DB assertions: Stage A/B order & audit rows; E1b owner/`SECURITY DEFINER`/fixed `search_path`/ACL/execute-only grants; zero runtime/worker table/function privileges; provisioning register/duplicate/retire/revoke/rotation/terminal behavior; verifier requestId/responseStatus/binding/key-state/signature negative tests with zero mutations; transition effective-time `<`/`=`/`>` boundaries with zero row/event/outbox mutation on rejection; `ALREADY_CANCELLED` preserved; old overloads absent; failure envelopes rejected by PostgreSQL; product of `008` fingerprint matches manifest.

### 5.4 Local service/protocol/integration (scoped services only; no full Compose/MinIO claim)

```bash
# Authorization required before generating local secrets or booting containers:
pnpm env:init   # updates local .secrets/.env hidden values only; never prints secrets
docker compose -f infra/docker-compose.yml up -d postgres redis kms-local
# Health/auth/key endpoints; public keys retrieved only via local authenticated GetPublicKey
curl -fsS http://127.0.0.1:8088/healthz
node scripts/provision-local-kms-verification-keys.mjs --register
node --test tests/integration/kms-protocol/end-to-end.test.mjs
```

Verify: `KMS_ENV` wrong/missing fails startup; DB/Redis/cloud env fails startup; token cross-purpose/lifecycle negative; public-key matrix; no private key in logs/API/files/DB/Redis; Ed25519 sign/verify vectors; strict schemas/freshness/replay; TTL below-floor startup rejection; Redis down/ACL denial fail closed with zero KMS call/DB mutation; fresh reconciliation flow; lifecycle states/effective destruction; rotation/retirement/revocation via E1b principal; `kms-worker` has no DB credentials; `kms-local` has no DB/Redis access; container non-root/loopback-only host publish. Scoped tests do not claim full Compose boot (MinIO still `W0-D1-OPEN-003`), W0-D1 acceptance, or `P4-C06` closure.

### 5.5 Documentation/governance verification after implementation

- Update docs/governance per §2.5 only after evidence; write evidence logs under `.agent/tasks/evidence/` without modifying historical Stage 1/D1 logs; verify links/statuses consistent, approval register/version history updated, no forbidden secret values in logs, no frozen baseline diff, no unintended code/Redis ACL changes, no commits/pushes unless separately authorized.

---

## 6. Current Task Evidence (Plan Creation Only)

- **Plan file created:** `.agent/tasks/wave-0-kms-stage3-implementation-plan.md` (this file).
- **No execution:** No migration, SQL/DDL, bootstrap/runner, manifest, Dockerfile, Compose, Redis ACL, token/credential generation, container boot, code file, or frozen baseline was created/modified/executed for Stage 3. `db/`, `apps/`, `packages/`, `tests/`, `infra/docker/` remain as before; only `.agent/` governance/plan docs and prior authorized Stage 2 updates are modified.
- **Static checks performed at plan creation:** `node scripts/verify-stage1-static.mjs` → `PASSED` (warnings: CODEOWNERS `@org/*` placeholders; Stage B `manifest.json` not present yet/W0-D2 pending). Frozen baseline hash recorded above. `git status` confirms pre-existing uncommitted W0-D1/Stage 1/Stage 2 work plus new plan file only; `AGENTS.md` and `.agent/instructions/phased-tooling-protocol.md` preserved.
- **Runtime/Gate status:** migrations/DB/audits/Compose boot/Stage 3 tests **NOT RUN**; W0-D1 acceptance **BLOCKED**; W0-D2/migrations/audits/Wave 1 **NOT RUN**; `CR-W0D1-004` **PENDING APPROVAL**; `P4-C06` open; Final Gate 2 **PENDING**.

---

## 7. Explicit Stop Point & Authorization Request

**STOP — Stage 3 execution is NOT authorized.** This plan is presented for review and explicit user decision. Implementation may begin only after the user explicitly authorizes the exact Stage 3 scope in this plan (including separate attention to: creating/mutating infrastructure/code/migrations, booting scoped containers, generating local tokens/secrets, and applying baseline/document updates under approved CRs). Until then, do not execute any command in §5.2–§5.5, create any listed Stage 3 file, modify any code/migration/Dockerfile/Compose/Redis/baseline file, generate tokens/credentials, or run migrations/containers.

On explicit Stage 3 authorization: implement in order (static files → unit/static tests → disposable PostgreSQL migrations/audits → scoped Redis/kms-local integration → docs/evidence), stop immediately on any failure/approval conflict/security invariant risk, and report actual command evidence with `PASSED`/`FAILED`/`BLOCKED`/`NOT RUN` accurately. `W0-D1-DEF-001` remains in force as to implementation until that authorization.
