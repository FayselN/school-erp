# Wave 0 — Deliverable 1: Monorepo & Docker/Redis Infrastructure Scaffold (v1.3 Corrective Record; v1.2 Historical Approval)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Wave 0 — Foundation & Database Verification (Deliverable 1 of 4)  
**Version:** 1.3 (corrective record aligned under `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01`; `CR-W0D1-004` superseded by `W0-D1-PROP-001` R1 and `PLAN-W0-KMS-S3-001`)  
**Last Updated:** 2026-12-26

**Baseline Alignment:** Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), Phase 4 (4.1 v1.1, **4.2 v1.3, 4.3 v1.8, 4.4 v1.10, 4.5 v1.3, 4.6 v1.4 — APPROVED — FROZEN under `APR-FRZ-01` corrective revision**)

**Status:** **v1.2 APPROVED — FINAL** (historical; closes W0-1 through W0-6 and Implementation Notes; supersedes v1.1 with user-approved corrective changes `CR-W0D1-001`–`CR-W0D1-003` dated 2026-12-24); **v1.3 corrective implementation-of-record record applied**; `CR-W0D1-004` **SUPERSEDED** by `W0-D1-PROP-001` Revision R1 and `PLAN-W0-KMS-S3-001`; corrective works `WP-01`–`WP-05`/`WP-07` statically checked only under `PLAN-W0-KMS-S3-REMEDIATION-001`. Document/corrective record status is separate from Stage 3 acceptance: Stage 3 implementation remains **NOT ACCEPTED**, runtime re-verification is **NOT RUN/BLOCKED** (`WP-06` not authorized; stops at `W0-D2-baseline`), independent re-review is required, W0-D1 acceptance is **BLOCKED**, and Final Gate 2 is **PENDING**.

**Corrective Record Note (2026-12-26):** `CR-W0D1-004` (2026-12-25) recorded corrective documentation/evidence consolidation for work already implemented and verified in the workspace: exact PostgreSQL 18 base-image digest pin, `pgsodium` source URL/tag/SHA-256, real Ed25519 sign/verify assertions in `scripts/verify-pg18-image.sh`, and disposable failure-path override variables. It was subsequently **SUPERSEDED** by `W0-D1-PROP-001` Revision R1 and `PLAN-W0-KMS-S3-001`/`PLAN-W0-KMS-S3-REMEDIATION-001`; its historical content is preserved. The local KMS stub specification ([kms-local-service-specification.proposed.md](kms-local-service-specification.proposed.md)) was implemented local-dev-only under Stage 3 authorization and reconciled under corrective scope; it is not a production parity claim. This record does not self-approve W0-D1 runtime acceptance or Gate 2. Evidence: [wave-0-d1-corrective-verification-report.md](../../.agent/tasks/wave-0-d1-corrective-verification-report.md) and `.agent/tasks/evidence/w0-kms-stage3/`.

**Corrective Approval Note (2026-12-24, historical):** `CR-W0D1-001` preserves host `.secrets/` `0700` / secret files `0600` while introducing a root-only container startup wrapper that copies required secrets into ephemeral service-owned tmpfs; `CR-W0D1-002` corrects the PG18 volume mount to `/var/lib/postgresql`; `CR-W0D1-003` bounds health-aware verification and cleanup in `scripts/verify-pg18-image.sh`. The `kms-local` stub was subsequently implemented only under separate Stage 3 authorization; full Compose boot is not claimed complete. See `docs/09-project-management/change-log.md`.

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
`package.json` (Root — implementation of record)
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
    "test:kms-local": "node --test tests/integration/kms-local/auth-public-key.test.mjs tests/integration/kms-local/operations-lifecycle.test.mjs tests/integration/kms-local/envelopes-jcs.test.mjs tests/integration/kms-local/startup-config.test.mjs tests/integration/kms-local/worker-replay.test.mjs",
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
    "@typescript-eslint/parser": "8.18.2",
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

```dockerfile
# PostgreSQL 18 image with pgsodium and pgaudit for local/CI verification.
# Requirements source: docs/05-implementation/local-and-ci-environment-blueprint.md
# (Doc 4.3 v1.8) and docs/05-implementation/wave-0-deliverable-1-scaffold.md (v1.3 corrective record).
# Note: the approved D1 document leaves this Dockerfile's code block empty; the
# implementation below derives strictly from the approved requirements.

# Exact PostgreSQL 18 base-image manifest digest recorded 2026-12-24 from the
# verified local image RepoDigests (postgres@sha256:5bf055c7...fae579).
FROM postgres:18@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579

ARG LIBSODIUM_VERSION=1.0.22
ARG LIBSODIUM_SHA256=adbdd8f16149e81ac6078a03aca6fc03b592b89ef7b5ed83841c086191be3349
# pgsodium source reference: https://github.com/michelp/pgsodium/archive/refs/tags/v3.1.11.tar.gz
# (tag v3.1.11; SHA-256 ad613056d046294ead6bc4873cf9dfa6f0e3ad5a4f30094621464e3582dde090)
ARG PGSODIUM_VERSION=3.1.11
ARG PGAUDIT_VERSION=18.0
ARG PGSODIUM_SHA256=ad613056d046294ead6bc4873cf9dfa6f0e3ad5a4f30094621464e3582dde090
ARG PGAUDIT_SHA256=988e8afeda320ebe0a3e632ef6b6bce5d3a08346c2e100a173a585c9521d1fa5

# Build libsodium 1.0.22 first: pgsodium 3.1.11's crypto_ipcrypt_* bindings
# require libsodium >= 1.0.22, which is newer than Debian bookworm's system package.
# Then build and install pgsodium and the PostgreSQL 18-compatible pgaudit extension.
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        build-essential \
        ca-certificates \
        curl \
        libkrb5-dev \
        postgresql-server-dev-18; \
    rm -rf /var/lib/apt/lists/*; \
    mkdir -p /tmp/pg-ext-build; \
    cd /tmp/pg-ext-build; \
    curl -fsSL -o libsodium.tar.gz \
        "https://github.com/jedisct1/libsodium/releases/download/${LIBSODIUM_VERSION}-RELEASE/libsodium-${LIBSODIUM_VERSION}.tar.gz"; \
    echo "${LIBSODIUM_SHA256}  libsodium.tar.gz" | sha256sum -c -; \
    tar -xzf libsodium.tar.gz; \
    cd "libsodium-${LIBSODIUM_VERSION}"; \
    ./configure --prefix=/usr/local --disable-static; \
    make -j"$(nproc)"; \
    make install; \
    ldconfig; \
    cd /tmp/pg-ext-build; \
    curl -fsSL -o pgsodium.tar.gz \
        "https://github.com/michelp/pgsodium/archive/refs/tags/v${PGSODIUM_VERSION}.tar.gz"; \
    echo "${PGSODIUM_SHA256}  pgsodium.tar.gz" | sha256sum -c -; \
    tar -xzf pgsodium.tar.gz; \
    CPATH=/usr/local/include LIBRARY_PATH=/usr/local/lib \
        make -C "pgsodium-${PGSODIUM_VERSION}" -j"$(nproc)" \
        PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config; \
    CPATH=/usr/local/include LIBRARY_PATH=/usr/local/lib \
        make -C "pgsodium-${PGSODIUM_VERSION}" install \
        PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config; \
    curl -fsSL -o pgaudit.tar.gz \
        "https://github.com/pgaudit/pgaudit/archive/refs/tags/${PGAUDIT_VERSION}.tar.gz"; \
    echo "${PGAUDIT_SHA256}  pgaudit.tar.gz" | sha256sum -c -; \
    tar -xzf pgaudit.tar.gz; \
    make -C "pgaudit-${PGAUDIT_VERSION}" -j"$(nproc)" USE_PGXS=1 \
        PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config; \
    make -C "pgaudit-${PGAUDIT_VERSION}" install USE_PGXS=1 \
        PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config; \
    ldconfig; \
    rm -rf /tmp/pg-ext-build

# pgsodium getkey script: returns the 64-hex-char root key copied by the
# container entrypoint into ephemeral tmpfs at /run/sp-secrets/pgsodium_root_key.
# The host .secrets/ file remains 0600 and is never baked into the image.
RUN set -eux; \
    printf '%s\n' \
        '#!/bin/sh' \
        'set -eu' \
        'cat /run/sp-secrets/pgsodium_root_key' \
        > /usr/local/bin/pgsodium_getkey.sh; \
    chmod 0755 /usr/local/bin/pgsodium_getkey.sh

# Apply required PostgreSQL and extension settings to the image's config template
# so newly initialized clusters start with them.
RUN set -eux; \
    printf '%s\n' \
        "" \
        "# school-erp approved local/CI settings" \
        "shared_preload_libraries = 'pgsodium,pgaudit'" \
        "pgaudit.log_parameter = off" \
        "pgsodium.getkey_script = '/usr/local/bin/pgsodium_getkey.sh'" \
        "log_statement = 'none'" \
        "max_connections = 200" \
        >> /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "shared_preload_libraries = 'pgsodium,pgaudit'" /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "pgaudit.log_parameter = off" /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "pgsodium.getkey_script = '/usr/local/bin/pgsodium_getkey.sh'" /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "log_statement = 'none'" /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "max_connections = 200" /usr/share/postgresql/postgresql.conf.sample
```

**Image Supply-Chain Pin (corrective record; historical `CR-W0D1-004` pending framing superseded by `W0-D1-PROP-001` R1 and `PLAN-W0-KMS-S3-001`):**

- Base image is pinned to the exact verified PostgreSQL 18 manifest digest `postgres:18@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579` (recorded from `docker image inspect` RepoDigests).
- `pgsodium` source URL: `https://github.com/michelp/pgsodium/archive/refs/tags/v3.1.11.tar.gz`, tag `v3.1.11`, SHA-256 `ad613056d046294ead6bc4873cf9dfa6f0e3ad5a4f30094621464e3582dde090` (verified against the downloaded tarball).
- `libsodium` `1.0.22` SHA-256 `adbdd8f16149e81ac6078a03aca6fc03b592b89ef7b5ed83841c086191be3349`; `pgaudit` `18.0` SHA-256 `988e8afeda320ebe0a3e632ef6b6bce5d3a08346c2e100a173a585c9521d1fa5`.
- The `libkrb5-dev` build dependency is required to compile `pgaudit` against PostgreSQL 18 headers.

**Local Key Lifecycle:**

- **Generation:** `scripts/init-local-secrets.sh` generates a unique 32-byte key (`openssl rand -hex 32`) into `.secrets/pgsodium_root_key` (`chmod 600`, `.gitignored`); `.secrets/` stays `0700`.
- **Mounting:** Host `.secrets/` remains `0700` and secret files remain `0600`; Compose never exposes host secrets as directly readable by service UIDs. The host directory is bind-mounted read-only at `/run/sp-host-secrets`. A short root startup wrapper (`infra/docker/container-secret-init.sh`) copies only the requested secret into an ephemeral container tmpfs at `/run/sp-secrets/<name>`, sets service-user ownership and mode `0400`, restores the image umask, and then execs the original entrypoint (which drops privileges to the service user; PgBouncer is explicitly dropped via `su`). The pgsodium getkey script reads `/run/sp-secrets/pgsodium_root_key`; the runtime copy disappears when the container stops.
- **Rotation / Destruction:** Destroy local dev keys via `rm -rf .secrets/ && docker compose down -v` (or stop the container first; tmpfs copies vanish on restart). Staging/production keys are supplied exclusively via KMS/Vault-backed runtime secret mounts.

### `infra/docker/container-secret-init.sh` (Container-Side Secret Bootstrap)

Minimal POSIX `/bin/sh` root startup wrapper shared by `postgres`, `redis`, and `pgbouncer`. File mode `0755`.

- **Interface:** `--source PATH --dest PATH --owner USER:GROUP [--mode OCTAL] [--drop-user USER] -- COMMAND [ARG...]`.
- **Behavior:** Requires UID 0; verifies the read-only host source (`/run/sp-host-secrets/...`) is readable and the tmpfs destination directory (`/run/sp-secrets`) exists; writes the requested secret to a temporary file under `umask 077`, sets destination ownership/mode (`0400` by default), atomically renames it into place, removes stale temp files via trap, restores the original image umask, then execs either the original entrypoint or (with `--drop-user`) `su -s /bin/sh <user> -c 'exec "$0" "$@"' ...`.
- **Guarantees:** Secret contents are never printed; only the explicitly requested host secret is copied, into ephemeral tmpfs owned by the service user; host `.secrets/` stays `0700` / files `0600`.

### `scripts/verify-pg18-image.sh`

```bash
#!/usr/bin/env bash
set -euo pipefail

# Verify the PostgreSQL 18 + pgsodium/pgaudit image, container-side secret
# access, and real pgsodium Ed25519 sign/verify behavior. Host secrets remain
# 0600/0700; the container copies the key into a root-owned-init tmpfs file
# owned/readable only by postgres.
#
# Bounded readiness checks detect container termination and capture diagnostic
# logs; temporary container/key resources are always cleaned up.
#
# Defaults define the approved verification run. The PG18_VERIFY_* overrides
# exist only for disposable failure-path testing against throwaway images/tags;
# normal verification runs must use the defaults.

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

IMAGE_TAG="${PG18_VERIFY_IMAGE_TAG:-sp-pg18:verify}"
DOCKERFILE="${PG18_VERIFY_DOCKERFILE:-infra/docker/postgres18-pgsodium.Dockerfile}"
READY_TIMEOUT_SECONDS="${PG18_VERIFY_READY_TIMEOUT:-120}"
READY_STABLE_PROBES="${PG18_VERIFY_STABLE_PROBES:-3}"

case "${READY_TIMEOUT_SECONDS}" in
  ''|*[!0-9]*) printf 'ERROR: PG18_VERIFY_READY_TIMEOUT must be a positive integer\n' >&2; exit 2 ;;
esac
case "${READY_STABLE_PROBES}" in
  ''|*[!0-9]*) printf 'ERROR: PG18_VERIFY_STABLE_PROBES must be a positive integer\n' >&2; exit 2 ;;
esac
[ "${READY_TIMEOUT_SECONDS}" -gt 0 ] || { printf 'ERROR: PG18_VERIFY_READY_TIMEOUT must be > 0\n' >&2; exit 2; }
[ "${READY_STABLE_PROBES}" -gt 0 ] || { printf 'ERROR: PG18_VERIFY_STABLE_PROBES must be > 0\n' >&2; exit 2; }

CONTAINER_NAME="${PG18_VERIFY_CONTAINER_NAME:-pg18-verify-test-$$}"
TMP_SECRETS_DIR="$(mktemp -d "${TMPDIR:-/tmp}/pg18-verify-secrets.XXXXXX")"
TMP_KEY="${TMP_SECRETS_DIR}/pgsodium_root_key"

chmod 700 "${TMP_SECRETS_DIR}"

cleanup() {
  docker rm -f "${CONTAINER_NAME}" >/dev/null 2>&1 || true
  rm -rf -- "${TMP_SECRETS_DIR}"
}
trap cleanup EXIT

diagnose() {
  printf 'ERROR: verification failed for container %s\n' "${CONTAINER_NAME}" >&2 || true
  if docker inspect "${CONTAINER_NAME}" >/dev/null 2>&1; then
    docker inspect -f 'container: status={{.State.Status}} running={{.State.Running}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} error={{.State.Error}}' "${CONTAINER_NAME}" >&2 || true
    printf '%s\n' "--- container logs (tail -n 120) ---" >&2 || true
    (docker logs "${CONTAINER_NAME}" 2>&1 || true) | tail -n 120 >&2 || true
  else
    printf '%s\n' "container ${CONTAINER_NAME} does not exist or was removed" >&2 || true
  fi
}

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  diagnose || true
  exit 1
}

on_error() {
  local rc="$1" line="$2"
  trap - ERR
  printf 'ERROR: verification failed at line %s (rc=%s)\n' "${line}" "${rc}" >&2 || true
  diagnose || true
  exit "${rc}"
}
trap 'on_error "$?" "$LINENO"' ERR

wait_for_postgres() {
  local phase="$1"
  local deadline=$((SECONDS + READY_TIMEOUT_SECONDS))
  local stable=0
  local status query_ok

  while [ "${SECONDS}" -lt "${deadline}" ]; do
    status="$(docker inspect -f '{{.State.Status}}' "${CONTAINER_NAME}" 2>/dev/null || printf 'missing')"
    if [ "${status}" != "running" ]; then
      fail "${phase}: container state is '${status}' (expected 'running')"
    fi

    if docker exec "${CONTAINER_NAME}" psql -U postgres -d verify_db -X -q -t -A -c 'SELECT 1' >/dev/null 2>&1; then
      stable=$((stable + 1))
      if [ "${stable}" -ge "${READY_STABLE_PROBES}" ]; then
        return 0
      fi
    else
      stable=0
    fi
    sleep 1
  done

  query_ok="$(docker inspect -f '{{.State.Status}}/{{.State.ExitCode}}' "${CONTAINER_NAME}" 2>/dev/null || printf 'missing')"
  fail "${phase}: timed out after ${READY_TIMEOUT_SECONDS}s waiting for stable PostgreSQL readiness (state=${query_ok})"
}

verify_secret_isolation() {
  local phase="$1"
  echo "Verifying container-side secret isolation (${phase})..."
  [ "$(docker exec "${CONTAINER_NAME}" stat -c '%a %U:%G' /run/sp-secrets)" = "700 postgres:postgres" ] \
    || fail "${phase}: runtime secret directory ownership/mode is not 700 postgres:postgres"
  [ "$(docker exec "${CONTAINER_NAME}" stat -c '%a %U:%G' /run/sp-secrets/pgsodium_root_key)" = "400 postgres:postgres" ] \
    || fail "${phase}: runtime secret file ownership/mode is not 400 postgres:postgres"
  docker exec --user postgres "${CONTAINER_NAME}" sh -c 'test -r /run/sp-secrets/pgsodium_root_key && cat /run/sp-secrets/pgsodium_root_key >/dev/null' \
    || fail "${phase}: postgres service user cannot read runtime tmpfs secret"
  if docker exec --user postgres "${CONTAINER_NAME}" sh -c 'cat /run/sp-host-secrets/pgsodium_root_key >/dev/null 2>&1'; then
    fail "${phase}: postgres service user can read the host secret mount"
  fi
  [ "$(stat -c '%a' "${TMP_SECRETS_DIR}")" = "700" ] || fail "${phase}: host secret directory permissions changed"
  [ "$(stat -c '%a' "${TMP_KEY}")" = "600" ] || fail "${phase}: host secret key permissions changed"
}

# 1. Generate ephemeral test key (never committed) with strict host permissions.
openssl rand -hex 32 > "${TMP_KEY}"
chmod 600 "${TMP_KEY}"
[ "$(stat -c '%a' "${TMP_SECRETS_DIR}")" = "700" ] || fail "temporary host secret directory is not mode 700"
[ "$(stat -c '%a' "${TMP_KEY}")" = "600" ] || fail "temporary host secret key is not mode 600"

# 2. Build image.
echo "Building PostgreSQL 18 + pgsodium/pgaudit verification image..."
docker build -f "${DOCKERFILE}" -t "${IMAGE_TAG}" .

# 3. Boot container with root-only host secret directory mounted read-only and
#    an ephemeral tmpfs destination for the service-readable copy.
echo "Starting verification container..."
docker run -d --name "${CONTAINER_NAME}" \
  -e POSTGRES_PASSWORD=verify_only_pass \
  -e POSTGRES_DB=verify_db \
  --tmpfs /run/sp-secrets:rw,noexec,nosuid,nodev,size=1m,mode=0700,uid=0,gid=0 \
  -v "${TMP_SECRETS_DIR}:/run/sp-host-secrets:ro" \
  -v "${ROOT_DIR}/infra/docker/container-secret-init.sh:/usr/local/bin/container-secret-init.sh:ro" \
  --entrypoint /bin/sh \
  "${IMAGE_TAG}" \
  /usr/local/bin/container-secret-init.sh \
    --source /run/sp-host-secrets/pgsodium_root_key \
    --dest /run/sp-secrets/pgsodium_root_key \
    --owner postgres:postgres \
    --mode 0400 \
    -- \
    /usr/local/bin/docker-entrypoint.sh \
    postgres >/dev/null

wait_for_postgres "initial startup"

# 4. Verify secret access security properties.
verify_secret_isolation "initial startup"

# 5. Verify extensions, pgaudit parameter, and real pgsodium Ed25519
#    sign/verify behavior (not merely function existence/key generation).
echo "Running PostgreSQL 18 extension and cryptographic sign/verify checks..."
docker exec -i "${CONTAINER_NAME}" psql -U postgres -d verify_db -v ON_ERROR_STOP=1 <<'SQL'
CREATE EXTENSION pgsodium;
CREATE EXTENSION pgaudit;
SHOW pgaudit.log_parameter;
SELECT uuidv7();

CREATE TABLE verify_crypto_state (
  id               integer PRIMARY KEY,
  public_key       bytea NOT NULL,
  secret_key       bytea NOT NULL,
  message          bytea NOT NULL,
  signature        bytea NOT NULL,
  other_public_key bytea NOT NULL
);

DO $$
DECLARE
  v_public             bytea;
  v_secret             bytea;
  v_other_public       bytea;
  v_message            bytea := convert_to('school-erp-pgsodium-signing-verification-v1', 'UTF8');
  v_tampered_message   bytea := convert_to('school-erp-pgsodium-signing-verification-v2', 'UTF8');
  v_signature          bytea;
  v_tampered_signature bytea;
BEGIN
  SELECT public, secret INTO v_public, v_secret FROM pgsodium.crypto_sign_new_keypair();
  IF v_public IS NULL OR v_secret IS NULL
     OR octet_length(v_public) <> 32 OR octet_length(v_secret) <> 64 THEN
    RAISE EXCEPTION 'unexpected Ed25519 keypair shape (public=% secret=% bytes)',
      octet_length(v_public), octet_length(v_secret);
  END IF;

  SELECT public INTO v_other_public FROM pgsodium.crypto_sign_new_keypair();

  v_signature := pgsodium.crypto_sign_detached(v_message, v_secret);
  IF octet_length(v_signature) <> 64 THEN
    RAISE EXCEPTION 'unexpected Ed25519 detached signature length: %', octet_length(v_signature);
  END IF;

  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message, v_public) IS NOT TRUE THEN
    RAISE EXCEPTION 'original message/signature verification failed';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_tampered_message, v_public) IS TRUE THEN
    RAISE EXCEPTION 'modified message was accepted';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message, v_other_public) IS TRUE THEN
    RAISE EXCEPTION 'incorrect public key was accepted';
  END IF;

  v_tampered_signature := set_byte(v_signature, 0, get_byte(v_signature, 0) # 1);
  IF v_tampered_signature = v_signature THEN
    RAISE EXCEPTION 'failed to mutate signature for negative test';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_tampered_signature, v_message, v_public) IS TRUE THEN
    RAISE EXCEPTION 'modified signature was accepted';
  END IF;

  INSERT INTO verify_crypto_state(id, public_key, secret_key, message, signature, other_public_key)
  VALUES (1, v_public, v_secret, v_message, v_signature, v_other_public);

  RAISE NOTICE 'cryptographic checks passed: generated keypair, signed message, verified original, rejected modified message/wrong public key/modified signature';
END $$;
SQL

PGAUDIT_PARAM="$(docker exec "${CONTAINER_NAME}" psql -U postgres -d verify_db -X -q -t -A -c "SHOW pgaudit.log_parameter")"
[ "${PGAUDIT_PARAM}" = "off" ] || fail "pgaudit.log_parameter is '${PGAUDIT_PARAM}', expected 'off'"

# 6. Restart container and re-verify secret isolation, extension stability, and
#    persisted/fresh cryptographic checks.
echo "Restarting verification container..."
docker restart "${CONTAINER_NAME}" >/dev/null
wait_for_postgres "post-restart startup"
verify_secret_isolation "post-restart startup"

echo "Running post-restart cryptographic checks..."
docker exec -i "${CONTAINER_NAME}" psql -U postgres -d verify_db -v ON_ERROR_STOP=1 <<'SQL'
SHOW pgaudit.log_parameter;

DO $$
DECLARE
  v_state             verify_crypto_state%ROWTYPE;
  v_message           bytea := convert_to('school-erp-pgsodium-post-restart-message-v1', 'UTF8');
  v_signature         bytea;
  v_tampered_signature bytea;
BEGIN
  SELECT * INTO STRICT v_state FROM verify_crypto_state WHERE id = 1;

  IF pgsodium.crypto_sign_verify_detached(v_state.signature, v_state.message, v_state.public_key) IS NOT TRUE THEN
    RAISE EXCEPTION 'post-restart persisted original message/signature verification failed';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_state.signature, v_state.message || convert_to('-tampered', 'UTF8'), v_state.public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart modified message was accepted';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_state.signature, v_state.message, v_state.other_public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart incorrect public key was accepted';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(set_byte(v_state.signature, 0, get_byte(v_state.signature, 0) # 1), v_state.message, v_state.public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart modified signature was accepted';
  END IF;

  v_signature := pgsodium.crypto_sign_detached(v_message, v_state.secret_key);
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message, v_state.public_key) IS NOT TRUE THEN
    RAISE EXCEPTION 'post-restart fresh signature verification failed';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message || convert_to('-tampered', 'UTF8'), v_state.public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart fresh signature accepted modified message';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message, v_state.other_public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart fresh signature accepted incorrect public key';
  END IF;
  v_tampered_signature := set_byte(v_signature, 0, get_byte(v_signature, 0) # 1);
  IF v_tampered_signature = v_signature THEN
    RAISE EXCEPTION 'failed to mutate fresh signature for negative test';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_tampered_signature, v_message, v_state.public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart fresh signature accepted modified signature';
  END IF;

  RAISE NOTICE 'post-restart cryptographic checks passed: persisted signature verified, fresh signature verified, modified message/wrong public key/modified signature rejected';
END $$;
SQL

PGAUDIT_PARAM="$(docker exec "${CONTAINER_NAME}" psql -U postgres -d verify_db -X -q -t -A -c "SHOW pgaudit.log_parameter")"
[ "${PGAUDIT_PARAM}" = "off" ] || fail "post-restart pgaudit.log_parameter is '${PGAUDIT_PARAM}', expected 'off'"

echo "PASSED: PostgreSQL 18 image, pgsodium/pgaudit runtime checks, real Ed25519 cryptographic verification, and container-side secret isolation verified."
```

**Verification Behavior (corrective record; historical `CR-W0D1-004` pending framing superseded by `W0-D1-PROP-001` R1 and `PLAN-W0-KMS-S3-001`):**

- Default normal run is `bash scripts/verify-pg18-image.sh`: builds `sp-pg18:verify` from the pinned Dockerfile, boots a disposable container, verifies container-side secret isolation before and after restart, verifies extensions (`pgsodium` 3.1.11, `pgaudit` 18.0), `SHOW pgaudit.log_parameter = off`, `uuidv7()`, and performs **real Ed25519 cryptographic assertions** using pgsodium (`crypto_sign_new_keypair`, `crypto_sign_detached`, `crypto_sign_verify_detached`): keypair shape (32-byte public / 64-byte secret), 64-byte detached signature, original verification true, and rejection of modified message / wrong public key / modified signature before and after container restart, including persisted-signature and fresh-signature checks.
- Readiness remains bounded (`PG18_VERIFY_READY_TIMEOUT` default `120`, `PG18_VERIFY_STABLE_PROBES` default `3`), detects container termination, captures container inspect/log diagnostics to stderr, exits non-zero on failure, and cleans up the container and temporary host secret directory via traps.
- Disposable failure-path testing may override `PG18_VERIFY_DOCKERFILE`, `PG18_VERIFY_IMAGE_TAG`, `PG18_VERIFY_CONTAINER_NAME`, `PG18_VERIFY_READY_TIMEOUT`, or `PG18_VERIFY_STABLE_PROBES`; normal verification uses the defaults. Override images/tags are throwaway and removed after testing.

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
auth_file = /run/sp-secrets/userlist.txt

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

- **Allowed via PgBouncer (`127.0.0.1:6432`):** Only `svc_api_login` and `svc_worker_login` (plus minimal `pgbouncer_health`). SCRAM-SHA-256 hashes are written to `.secrets/pgbouncer_userlist.txt` (`.gitignored`, host file mode `0600` in a `0700` directory) by `scripts/init-local-secrets.sh`; the container root startup wrapper copies it into ephemeral tmpfs `/run/sp-secrets/userlist.txt` owned by `postgres` (mode `0400`), and PgBouncer runs as `postgres` (uid 70) with `auth_file = /run/sp-secrets/userlist.txt`.

- **Excluded from PgBouncer (Direct PostgreSQL** `127.0.0.1:5432` **only):** `svc_sec_anchor_login`, `svc_migrator_login`, `svc_maintenance_login`, `svc_outbox_relay_login`, `svc_compliance_auditor_login`, `svc_checkpoint_repl_login`, and `svc_kms_registry_login`.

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
**Materialization Note:** `scripts/init-local-secrets.sh` substitutes the local-only passwords and strips template comment/blank lines when writing `.secrets/redis.acl` (mode `0600` in `.secrets/` mode `0700`), because the Redis 7 ACL parser accepts only `user` directives and blank lines. The container root startup wrapper copies the generated ACL into ephemeral tmpfs `/run/sp-secrets/redis.acl` owned by `redis` (mode `0400`), and `redis-server` loads it with `--aclfile /run/sp-secrets/redis.acl`.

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
      # Consumed only by db/bootstrap/004 for the E1b provisioning login; never logged.
      # Secret value is mounted per-file, not injected into service environment.
      KMS_REGISTRY_DB_PASSWORD_FILE: /run/sp-secrets/kms_registry_db_password
    ports:
      - "127.0.0.1:5432:5432"
    # Host .secrets/ stays 0700/0600. This root entrypoint copies only the
    # pgsodium key and E1b registry bootstrap password into container tmpfs
    # owned by postgres (mode 0400), then execs the official entrypoint, which
    # drops to the postgres user.
    entrypoint:
      - /bin/sh
      - /usr/local/bin/container-secret-init.sh
      - --source
      - /run/sp-host-secrets/pgsodium_root_key
      - --dest
      - /run/sp-secrets/pgsodium_root_key
      - --owner
      - "postgres:postgres"
      - --mode
      - "0400"
      - --extra-source
      - /run/sp-host-secrets/kms_registry_db_password
      - --extra-dest
      - /run/sp-secrets/kms_registry_db_password
      - --extra-owner
      - "postgres:postgres"
      - --extra-mode
      - "0400"
      - --
      - /usr/local/bin/docker-entrypoint.sh
    command: ["postgres"]
    volumes:
      - pg18_data:/var/lib/postgresql
      - ../db/bootstrap:/docker-entrypoint-initdb.d:ro
      - ../.secrets/pgsodium_root_key:/run/sp-host-secrets/pgsodium_root_key:ro
      - ../.secrets/kms_registry_db_password:/run/sp-host-secrets/kms_registry_db_password:ro
      - ./docker/container-secret-init.sh:/usr/local/bin/container-secret-init.sh:ro
    tmpfs:
      - /run/sp-secrets:rw,noexec,nosuid,nodev,size=1m,mode=0700,uid=0,gid=0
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
    # Root only for the short secret-bootstrap entrypoint; it drops to the
    # postgres user before exec'ing the image entrypoint/pgbouncer process.
    user: "0:0"
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      PGPASSWORD: ${SVC_API_DB_PASSWORD:?Run scripts/init-local-secrets.sh first}
      AUTH_FILE: /run/sp-secrets/userlist.txt
    entrypoint:
      - /bin/sh
      - /usr/local/bin/container-secret-init.sh
      - --source
      - /run/sp-host-secrets/pgbouncer_userlist.txt
      - --dest
      - /run/sp-secrets/userlist.txt
      - --owner
      - "postgres:postgres"
      - --mode
      - "0400"
      - --drop-user
      - postgres
      - --
      - /entrypoint.sh
    command: ["/usr/bin/pgbouncer", "/etc/pgbouncer/pgbouncer.ini"]
    ports:
      - "127.0.0.1:6432:5432"
    volumes:
      - ./pgbouncer/pgbouncer.ini:/etc/pgbouncer/pgbouncer.ini:ro
      - ../.secrets/pgbouncer_userlist.txt:/run/sp-host-secrets/pgbouncer_userlist.txt:ro
      - ./docker/container-secret-init.sh:/usr/local/bin/container-secret-init.sh:ro
    tmpfs:
      - /run/sp-secrets:rw,noexec,nosuid,nodev,size=1m,mode=0700,uid=0,gid=0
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
    command: ["redis-server", "--appendonly", "yes", "--aclfile", "/run/sp-secrets/redis.acl"]
    environment:
      REDIS_API_PASS: ${REDIS_API_PASS:?Run scripts/init-local-secrets.sh first}
    entrypoint:
      - /bin/sh
      - /usr/local/bin/container-secret-init.sh
      - --source
      - /run/sp-host-secrets/redis.acl
      - --dest
      - /run/sp-secrets/redis.acl
      - --owner
      - "redis:redis"
      - --mode
      - "0400"
      - --
      - /usr/local/bin/docker-entrypoint.sh
    ports:
      - "127.0.0.1:6379:6379"
    volumes:
      - ../.secrets/redis.acl:/run/sp-host-secrets/redis.acl:ro
      - ./docker/container-secret-init.sh:/usr/local/bin/container-secret-init.sh:ro
      - redis_data:/data
    tmpfs:
      - /run/sp-secrets:rw,noexec,nosuid,nodev,size=1m,mode=0700,uid=0,gid=0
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
    # Root only for the short tmpfs secret-copy entrypoint; drops to node (uid 1000) before exec.
    user: "0:0"
    read_only: true
    environment:
      PORT: 8088
      KMS_ENV: local-dev-only
      KMS_LOCAL_BIND_HOST: 0.0.0.0
      KMS_LOCAL_DELETION_DELAY_SECONDS: 604800
      KMS_LOCAL_FAULT_MODE: none
      KMS_LOCAL_MAINTENANCE_TOKEN_FILE: /run/sp-secrets/maintenance-worker-token
      KMS_LOCAL_KMS_WORKER_TOKEN_FILE: /run/sp-secrets/kms-worker-token
    entrypoint:
      - /bin/sh
      - /usr/local/bin/container-secret-init.sh
      - --source
      - /run/sp-host-secrets/kms_local_maintenance_worker_token
      - --dest
      - /run/sp-secrets/maintenance-worker-token
      - --owner
      - "1000:1000"
      - --mode
      - "0400"
      - --extra-source
      - /run/sp-host-secrets/kms_local_kms_worker_token
      - --extra-dest
      - /run/sp-secrets/kms-worker-token
      - --extra-owner
      - "1000:1000"
      - --extra-mode
      - "0400"
      - --drop-user
      - node
      - --
      - node
      - /app/server.mjs
    ports:
      - "127.0.0.1:8088:8088"
    volumes:
      - ../.secrets/kms_local_maintenance_worker_token:/run/sp-host-secrets/kms_local_maintenance_worker_token:ro
      - ../.secrets/kms_local_kms_worker_token:/run/sp-host-secrets/kms_local_kms_worker_token:ro
      - ./docker/container-secret-init.sh:/usr/local/bin/container-secret-init.sh:ro
    tmpfs:
      - /run/sp-secrets:rw,noexec,nosuid,nodev,size=1m,mode=0700,uid=0,gid=0
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:8088/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
      interval: 5s
      timeout: 5s
      retries: 10
    networks:
      - sp-net

volumes:
  pg18_data:
  redis_data:
  minio_data:

networks:
  sp-net:
    driver: bridge

```

## 7. Local KMS Stub (`kms-local`) — Implemented Corrective Record (Historical Deferral Superseded)

- [kms-local-service-specification.proposed.md](kms-local-service-specification.proposed.md) is the approved-implementation local-dev-only specification (`W0-D1-PROP-001` Revision R1, implemented under `PLAN-W0-KMS-S3-001` and corrected under `PLAN-W0-KMS-S3-REMEDIATION-001`) covering purpose/scope, architecture/component boundaries, request/response contracts, authentication/authorization, canonical request construction, signing/verification operations, key identifiers/lifecycle, creation/rotation/retirement/destruction, replay protection/idempotency, freshness/validation, error/failure handling, retry/reconciliation, Redis queue/cache responsibilities, PostgreSQL evidence verification responsibilities, local-dev key isolation, staging/production credential separation, and Phase 3/4 compatibility.
- Historical note: the earlier pending-proposal state and `W0-D1-DEF-001` deferral framing are preserved in the document history and change records; they are superseded by the approved `W0-D1-PROP-001` R1, `PLAN-W0-KMS-S3-001`, and corrective record. `infra/docker/kms-local.Dockerfile`, local KMS service code, scoped Compose wiring, and hidden `.secrets/` init exist as the implementation of record; Stage 3 corrective implementation is **statically checked only**, runtime re-verification is **NOT RUN/BLOCKED** (`WP-06` not authorized), Stage 3 remains **NOT ACCEPTED**, and full Compose/MinIO boot remains `NOT RUN`/`BLOCKED` (`W0-D1-OPEN-003`).

---

## Related Documents

- [repository-and-service-architecture.md](repository-and-service-architecture.md) (Doc 4.2 v1.3)
- [local-and-ci-environment-blueprint.md](local-and-ci-environment-blueprint.md) (Doc 4.3 v1.8)
- [database-bootstrap-and-migration-runbook.md](database-bootstrap-and-migration-runbook.md) (Doc 4.4 v1.10)
- [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md) (Doc 4.5 v1.3)
- [coding-standards-and-contract-generation.md](coding-standards-and-contract-generation.md) (Doc 4.6 v1.4)
- [kms-local-service-specification.proposed.md](kms-local-service-specification.proposed.md) — implemented local-dev-only specification with corrective record; historical `W0-D1-PROP-001` proposal state preserved
- [DB-CHG-007 v1.4.9 KMS Addendum](../04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md) (v1.4.10 corrective addendum)
