# Wave 0 — Deliverable 1: Monorepo & Docker/Redis Infrastructure Scaffold (Final Approved v1.1)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Wave 0 — Foundation & Database Verification (Deliverable 1 of 4)  
**Version:** 1.1  
**Last Updated:** 2026-12-23

**Baseline Alignment:** Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), Phase 4 (4.1 v1.1, 4.2 v1.1, 4.3 v1.6, 4.4 v1.8, 4.5 v1.1, **4.6 v1.2 — APPROVED & FROZEN**)

**Status:** **APPROVED — FINAL** (Closes W0-1 through W0-6 and Implementation Notes)

## 1. Monorepo Root & Workspace Configuration

### `pnpm-workspace.yaml`

```yaml

packages:
  - "apps/api"
  - "apps/worker"
  - "apps/maintenance-worker"
  - "apps/outbox-relay"
  - "apps/kms-worker"
  - "apps/web"
  - "packages/*"
  - "tests/*"
  # apps/mobile (Flutter) is strictly excluded; managed independently via flutter pub get / pubspec.lock

```
`package.json` (Root)
```yaml
{
  "name": "school-platform-monorepo",
  "private": true,
  "packageManager": "pnpm@9.15.0",
  "engines": {
    "node": ">=22.0.0 <23.0.0"
  },
  "scripts": {
    "dev": "turbo run dev --parallel",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "typecheck": "turbo run typecheck",
    "test:unit": "turbo run test:unit",
    "env:init": "bash scripts/init-local-secrets.sh",
    "contracts:generate": "pnpm --filter @platform/api openapi:extract && pnpm --filter @platform/contracts generate:ts && pnpm --filter @platform/contracts generate:dart",
    "db:migrate:stage-a": "node db/runner/migrate-stage-a.mjs",
    "db:migrate:stage-b": "node db/runner/migrate-stage-b.mjs",
    "db:adopt-legacy": "node db/runner/adopt-legacy-baseline.mjs",
    "db:audit": "node db/audits/run-audits.mjs",
    "release:verify-gate2": "node scripts/verify-gate2-manifest.mjs"
  },
  "devDependencies": {
    "@openapitools/openapi-generator-cli": "2.15.3",
    "eslint": "9.17.0",
    "eslint-plugin-boundaries": "5.0.1",
    "turbo": "2.3.3",
    "typescript": "5.7.2"
  }
}

```
`turbo.json`
```yaml
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**", ".next/**", "!.next/cache/**"]
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "typecheck": {
      "dependsOn": ["^build"]
    },
    "test:unit": {
      "dependsOn": ["^build"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    }
  }
}

```
`packages/tsconfig/base.json`
```yaml
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "declaration": true,
    "sourceMap": true
  }
}

```
## 2. Governance, Module Boundaries & Lock-Order Inventory

### `.github/CODEOWNERS`

# NOTE: Replace @org/* placeholders with verified GitHub team handles before enabling
# branch protection on `main`. CI Stage 1 validates path coverage and team existence.

# Security & Database Engineering (Stage A, Bootstrap, KMS, Maintenance, Redis ACLs)
/db/bootstrap/                          @org/security-eng @org/db-eng
/db/migrations/stage-a-security/        @org/security-eng @org/db-eng
/apps/kms-worker/                       @org/security-eng
/apps/maintenance-worker/               @org/security-eng @org/db-eng
/packages/kms-adapter/                  @org/security-eng
/infra/redis/users.acl.template         @org/security-eng

# Database Engineering (Stage B, Manifest, Lock-Order Inventory)
/db/migrations/stage-b-app/             @org/db-eng
/docs/lock-order-inventory.yaml         @org/db-eng

# Backend + Client Contract Owners
/packages/contracts/openapi.json        @org/backend-eng @org/web-eng @org/mobile-eng
/apps/web/src/generated/api/            @org/backend-eng @org/web-eng
/apps/mobile/lib/generated/api/         @org/backend-eng @org/mobile-eng

`docs/lock-order-inventory.yaml`
```text
version: "1.0.0"
gate_ref: "G2-04"
description: "Authoritative lock acquisition hierarchy (Levels 1-9) to prevent deadlocks across all PostgreSQL 18 transactions."
levels:
  - level: 1
    scope: "database_scoped_migration"
    locks:
      - "pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0))"
  - level: 2
    scope: "tenant_root"
    tables: ["public.schools"]
  - level: 3
    scope: "academic_calendar"
    tables: ["public.academic_years", "public.academic_terms"]
  - level: 4
    scope: "identity_and_enrollment"
    tables: ["public.users", "public.students", "public.enrollments"]
  - level: 5
    scope: "financial_idempotency_and_batches"
    tables: ["public.financial_operation_idempotency", "public.payment_allocation_batches"]
  - level: 6
    scope: "financial_ledger_and_allocations"
    tables: ["public.invoices", "public.payments", "public.payment_allocations"]
  - level: 7
    scope: "academics_and_assessment"
    tables: ["public.sections", "public.assessments", "public.grade_entries"]
  - level: 8
    scope: "attendance"
    tables: ["public.attendance_sessions", "public.attendance_records"]
  - level: 9
    scope: "outbox_and_disposition"
    tables: ["public.outbox_events", "auth.tenant_closure_peppers", "auth.tenant_closure_disposition_events"]

```
`eslint.config.mjs`
```text
import boundaries from "eslint-plugin-boundaries";

export default [
  {
    files: ["apps/**/*.ts", "packages/**/*.ts"],
    plugins: { boundaries },
    settings: {
      "boundaries/include": ["apps/**/*.ts", "packages/**/*.ts"],
      "boundaries/elements": [
        { type: "kernel", pattern: "apps/api/src/kernel/**", mode: "file" },
        // Explicit public facade entry points per domain module
        { type: "domain-facade", pattern: "apps/api/src/modules/*/index.ts", capture: ["module"], mode: "file" },
        // Internal domain files (controllers, services, repositories, sql)
        { type: "domain-internal", pattern: "apps/api/src/modules/*/**", capture: ["module"], mode: "file" },
        { type: "api-entry", pattern: "apps/api/src/*.ts", mode: "file" },
        { type: "worker", pattern: "apps/{worker,maintenance-worker,outbox-relay}/src/**", mode: "file" },
        { type: "kms-worker", pattern: "apps/kms-worker/src/**", mode: "file" },
        { type: "web", pattern: "apps/web/src/**", mode: "file" },
        { type: "pkg-kms", pattern: "packages/kms-adapter/**", mode: "file" },
        { type: "pkg-jcs", pattern: "packages/jcs-vectors/**", mode: "file" },
        { type: "pkg-shared", pattern: "packages/{contracts,i18n}/**", mode: "file" }
      ]
    },
    rules: {
      // Enforce that every TS file in apps/ and packages/ is classified
      "boundaries/no-unknown-files": "error",
      "boundaries/no-unknown": "error",
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            // Kernel may import shared packages only
            { from: "kernel", allow: ["kernel", "pkg-jcs", "pkg-shared"] },
            // Domain facades and internals may import kernel, own module, or ANOTHER module's facade ONLY
            {
              from: ["domain-facade", "domain-internal"],
              allow: [
                "kernel",
                "pkg-jcs",
                "pkg-shared",
                ["domain-internal", { module: "${from.module}" }],
                "domain-facade"
              ]
            },
            // API root entry may wire kernel and domain facades
            { from: "api-entry", allow: ["kernel", "domain-facade", "pkg-shared"] },
            // Non-KMS workers
            { from: "worker", allow: ["worker", "pkg-kms", "pkg-jcs", "pkg-shared"] },
            // KMS worker: strictly kms-adapter + jcs-vectors only (zero domain modules)
            { from: "kms-worker", allow: ["kms-worker", "pkg-kms", "pkg-jcs"] },
            // Web frontend
            { from: "web", allow: ["web", "pkg-jcs", "pkg-shared"] }
          ]
        }
      ]
    }
  },
  // Ban PostgreSQL drivers strictly inside apps/kms-worker (not in apps/api or maintenance-worker)
  {
    files: ["apps/kms-worker/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["pg", "pg-*", "postgres", "drizzle-orm*", "prisma*"],
              message: "PostgreSQL drivers are strictly banned in apps/kms-worker."
            }
          ]
        }
      ]
    }
  }
];

```
```dockerfile
**Mandatory Boundary Verification Tests (`tests/lint-boundaries/`):**

- **Positive:** `apps/api/src/modules/finance/services/invoice.service.ts` importing `apps/api/src/modules/iam/index.ts` (`domain-facade`) → **PASS**.

- **Negative:** `apps/api/src/modules/finance/services/invoice.service.ts` importing `apps/api/src/modules/iam/repositories/user.repo.ts` (`domain-internal` of another module) → **FAIL**.

- **Negative:** Unclassified file created under `apps/api/src/untracked/foo.ts` → **FAIL** (`boundaries/no-unknown-files`).

- **Negative:** `apps/kms-worker/src/handler.ts` importing `pg` or `apps/api/src/modules/finance/index.ts` → **FAIL**.

## 3. PostgreSQL 18 Image, Runtime-Mounted Root Key & Verification Script

### `infra/docker/postgres18-pgsodium.Dockerfile`
```
**Local Key Lifecycle:**

- **Generation:** `scripts/init-local-secrets.sh` generates a unique 32-byte key (`openssl rand -hex 32`) into `.secrets/pgsodium_root_key` (`chmod 600`, `.gitignored`).

- **Mounting:** Mounted read-only into `postgres` as Docker secret `/run/secrets/pgsodium_root_key`.

- **Rotation / Destruction:** Destroy local dev keys via `rm -rf .secrets/ && docker compose down -v`. Staging/production keys are supplied exclusively via KMS/Vault-backed runtime secret mounts.

### `scripts/verify-pg18-image.sh`
```bash
#!/usr/bin/env bash
set -euo pipefail

# 1. Generate ephemeral test key (never committed)
TMP_KEY="$(mktemp)"
trap 'rm -f "${TMP_KEY}"; docker rm -f pg18-verify-test >/dev/null 2>&1 || true' EXIT
openssl rand -hex 32 > "${TMP_KEY}"
chmod 600 "${TMP_KEY}"

# 2. Build image
docker build -f infra/docker/postgres18-pgsodium.Dockerfile -t sp-pg18:verify .

# 3. Boot container with runtime-mounted secret (no host port exposure required)
docker run -d --name pg18-verify-test \
  -e POSTGRES_PASSWORD=verify_only_pass \
  -e POSTGRES_DB=verify_db \
  -v "${TMP_KEY}:/run/secrets/pgsodium_root_key:ro" \
  sp-pg18:verify

until docker exec pg18-verify-test pg_isready -U postgres -d verify_db >/dev/null 2>&1; do sleep 1; done

# 4. Verify extensions, required functions, and pgaudit parameter
docker exec -i pg18-verify-test psql -U postgres -d verify_db -v ON_ERROR_STOP=1 <<'SQL'
CREATE EXTENSION pgsodium;
CREATE EXTENSION pgaudit;
SHOW pgaudit.log_parameter;
SELECT uuidv7();
SELECT to_regprocedure('pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea)') IS NOT NULL AS has_verify_fn;
SELECT pgsodium.crypto_sign_new_keypair() IS NOT NULL AS keypair_ok;
SQL

# 5. Restart container and re-verify key management & extension stability
docker restart pg18-verify-test
until docker exec pg18-verify-test pg_isready -U postgres -d verify_db >/dev/null 2>&1; do sleep 1; done

docker exec -i pg18-verify-test psql -U postgres -d verify_db -v ON_ERROR_STOP=1 <<'SQL'
SHOW pgaudit.log_parameter;
SELECT pgsodium.crypto_sign_new_keypair() IS NOT NULL AS post_restart_ok;
SQL

```
## 4. PgBouncer SCRAM-SHA-256 Configuration
`infra/pgbouncer/pgbouncer.ini`
```ini
[databases]
; Pooled runtime database entry (only runtime identities authenticate through PgBouncer)
school_platform = host=postgres port=5432 dbname=school_platform

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = 5432
auth_type = scram-sha-256
auth_file = /etc/pgbouncer/userlist.txt

; Transaction pooling aligned with NestJS UnitOfWorkInterceptor (SET LOCAL inside BEGIN..COMMIT)
pool_mode = transaction
server_reset_query = DISCARD ALL
max_client_conn = 200
default_pool_size = 25
ignore_startup_parameters = extra_float_digits

; Suppress credential/parameter logging
log_connections = 0
log_disconnections = 0
admin_users = pgbouncer_health

```
**Identity Separation & Transaction-Pooling Rules:**

- **Allowed via PgBouncer (`127.0.0.1:6432`):** Only `svc_api_login` and `svc_worker_login` (plus minimal `pgbouncer_health`). SCRAM-SHA-256 hashes are written to `.secrets/pgbouncer_userlist.txt` (`.gitignored`, mounted read-only at `/etc/pgbouncer/userlist.txt`) by `scripts/init-local-secrets.sh`.

- **Excluded from PgBouncer (Direct PostgreSQL** `127.0.0.1:5432` **only):** `svc_sec_anchor_login`, `svc_migrator_login`, `svc_maintenance_login`, `svc_outbox_relay_login`, `svc_compliance_auditor_login`, and `svc_checkpoint_repl_login`.

- **Transaction-Pooling Compatibility:** `UnitOfWorkInterceptor` executes `SET LOCAL app.current_tenant_id`, `SET LOCAL app.context_proof`, and `SET LOCAL ROLE` strictly inside `BEGIN ... COMMIT` blocks; no session-level prepared statements or advisory locks are used over PgBouncer.

## 5. Redis 7 BullMQ-Compatible ACL Template

### `infra/redis/users.acl.template`

```text
user default off

# 1. Maintenance Worker: maintenance + shared KMS BullMQ queues + exclusive failure replay cache; NO Pub/Sub
user redis_maintenance on >${REDIS_MAINTENANCE_PASS} resetkeys ~bull:maintenance:* ~bull:kms-requests:* ~bull:kms-results:* ~maint-worker:seen-failures:* resetchannels -@all +@read +@write +@scripting +@stream +@list +@hash +@set +@sortedset +@string +@keyspace +info +client +ping -@admin -@dangerous -@pubsub

# 2. KMS Worker: shared KMS BullMQ queues + exclusive request replay cache; NO Pub/Sub
user redis_kms on >${REDIS_KMS_PASS} resetkeys ~bull:kms-requests:* ~bull:kms-results:* ~kms-worker:seen-requests:* resetchannels -@all +@read +@write +@scripting +@stream +@list +@hash +@set +@sortedset +@string +@keyspace +info +client +ping -@admin -@dangerous -@pubsub

# 3. Ordinary Worker: ordinary BullMQ queues only; NO Pub/Sub, ZERO access to maintenance or KMS namespaces
user redis_worker on >${REDIS_WORKER_PASS} resetkeys ~bull:ordinary:* resetchannels -@all +@read +@write +@scripting +@stream +@list +@hash +@set +@sortedset +@string +@keyspace +info +client +ping -@admin -@dangerous -@pubsub

# 4. API: ordinary BullMQ queues + Socket.IO adapter (full Pub/Sub on socketio:* only)
user redis_api on >${REDIS_API_PASS} resetkeys ~bull:ordinary:* ~socketio:* resetchannels &socketio:* -@all +@read +@write +@scripting +@stream +@list +@hash +@set +@sortedset +@string +@keyspace +info +client +ping +publish +subscribe +psubscribe +unsubscribe +punsubscribe -@admin -@dangerous

# 5. Outbox Relay: ordinary BullMQ queues + directional PUBLISH-ONLY on socketio:*
user redis_outbox on >${REDIS_OUTBOX_PASS} resetkeys ~bull:ordinary:* ~socketio:* resetchannels &socketio:* -@all +@read +@write +@scripting +@stream +@list +@hash +@set +@sortedset +@string +@keyspace +info +client +ping +publish -subscribe -psubscribe -@admin -@dangerous

```
## 6. Localhost-Bound Docker Compose Topology

### `infra/docker-compose.yml`
```yaml
name: school-platform

# Network Exposure Policy:
# - All local host ports bind strictly to 127.0.0.1 (never 0.0.0.0).
# - Inter-service communication uses the internal Docker bridge network (sp-net).
# - Zero backing infrastructure services require external network access in local dev
#   or public internet exposure in production.

services:
  postgres:
    build:
      context: ..
      dockerfile: infra/docker/postgres18-pgsodium.Dockerfile
    container_name: sp-postgres18
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${POSTGRES_SUPERUSER_PASSWORD:?Run scripts/init-local-secrets.sh first}
      POSTGRES_DB: school_platform
    ports:
      - "127.0.0.1:5432:5432"
    secrets:
      - pgsodium_root_key
    volumes:
      - pg18_data:/var/lib/postgresql/data
      - ../db/bootstrap:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d school_platform"]
      interval: 5s
      timeout: 5s
      retries: 10
    networks:
      - sp-net

  pgbouncer:
    image: edoburu/pgbouncer:v1.23.1-p0
    container_name: sp-pgbouncer
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      PGPASSWORD: ${SVC_API_DB_PASSWORD:?Run scripts/init-local-secrets.sh first}
    ports:
      - "127.0.0.1:6432:5432"
    volumes:
      - ./pgbouncer/pgbouncer.ini:/etc/pgbouncer/pgbouncer.ini:ro
      - ../.secrets/pgbouncer_userlist.txt:/etc/pgbouncer/userlist.txt:ro
    healthcheck:
      # Verifies actual SCRAM-SHA-256 authenticated connectivity through PgBouncer
      test: ["CMD-SHELL", "psql -h 127.0.0.1 -p 5432 -U svc_api_login -d school_platform -c 'SELECT 1;' >/dev/null 2>&1"]
      interval: 5s
      timeout: 5s
      retries: 10
    networks:
      - sp-net

  redis:
    image: redis:7.4-alpine
    container_name: sp-redis7
    command: ["redis-server", "--appendonly", "yes", "--aclfile", "/usr/local/etc/redis/users.acl"]
    environment:
      REDIS_API_PASS: ${REDIS_API_PASS:?Run scripts/init-local-secrets.sh first}
    ports:
      - "127.0.0.1:6379:6379"
    volumes:
      - ../.secrets/redis.acl:/usr/local/etc/redis/users.acl:ro
      - redis_data:/data
    healthcheck:
      test: ["CMD-SHELL", "redis-cli --user redis_api --pass \"$REDIS_API_PASS\" ping | grep -q PONG"]
      interval: 5s
      timeout: 3s
      retries: 10
    networks:
      - sp-net

  minio:
    image: minio/minio:RELEASE.2025-02-07T23-21-09Z
    container_name: sp-minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_ROOT_USER:?Run scripts/init-local-secrets.sh first}
      MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD:?Run scripts/init-local-secrets.sh first}
    ports:
      - "127.0.0.1:9000:9000"
      - "127.0.0.1:9001:9001"
    volumes:
      - minio_data:/data
    healthcheck:
      test: ["CMD", "mc", "ready", "local"]
      interval: 5s
      timeout: 5s
      retries: 10
    networks:
      - sp-net

  minio-init:
    image: minio/mc:RELEASE.2025-02-04T04-57-56Z
    depends_on:
      minio:
        condition: service_healthy
    environment:
      MINIO_ROOT_USER: ${MINIO_ROOT_USER:?Run scripts/init-local-secrets.sh first}
      MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD:?Run scripts/init-local-secrets.sh first}
    entrypoint: >
      /bin/sh -c "
      mc alias set local http://minio:9000 \"$MINIO_ROOT_USER\" \"$MINIO_ROOT_PASSWORD\";
      mc mb --ignore-existing local/staging-uploads;
      mc mb --ignore-existing local/verified-documents;
      mc mb --ignore-existing --with-lock local/private-audit-archive;
      exit 0;
      "
    networks:
      - sp-net

  kms-local:
    build:
      context: ..
      dockerfile: infra/docker/kms-local.Dockerfile
    container_name: sp-kms-local
    environment:
      PORT: 8088
      KMS_ENV: local-dev-only
    ports:
      - "127.0.0.1:8088:8088"
    networks:
      - sp-net

secrets:
  pgsodium_root_key:
    file: ../.secrets/pgsodium_root_key

volumes:
  pg18_data:
  redis_data:
  minio_data:

networks:
  sp-net:
    driver: bridge

```

---

## Related Documents

- [repository-and-service-architecture.md](repository-and-service-architecture.md) (Doc 4.2 v1.1)
- [local-and-ci-environment-blueprint.md](local-and-ci-environment-blueprint.md) (Doc 4.3 v1.6)
- [database-bootstrap-and-migration-runbook.md](database-bootstrap-and-migration-runbook.md) (Doc 4.4 v1.8)
- [coding-standards-and-contract-generation.md](coding-standards-and-contract-generation.md) (Doc 4.6 v1.2)
