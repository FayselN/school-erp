# Wave 0 Deliverable 1 — Remediation & Environment Verification Report

> **2026-12-24 Update:** Docker access was resolved and user-approved corrective work (`CR-W0D1-001`–`003`) plus independent runtime verification were completed; see [`wave-0-d1-corrective-verification-report.md`](wave-0-d1-corrective-verification-report.md). **2026-12-25 Update:** Durable evidence consolidated under [`evidence/w0-d1/`](evidence/w0-d1/); D1 v1.3 corrective revision (`CR-W0D1-004`) and proposed KMS spec (`W0-D1-PROP-001`) are pending approval/not implemented; overall W0-D1 remains `BLOCKED`. This document preserves the historical 2026-12-23 static-remediation record and its then-current `BLOCKED` runtime status.

- **Task ID / Scope:** `W0-D1` — Monorepo & Docker/Redis Infrastructure Scaffold remediation, local prerequisite setup, and environment verification only (no W0-D2, no migrations, no Wave 1 work).
- **Date:** 2026-12-23
- **Environment:** Ubuntu 26.04.1 LTS x86_64; Node.js `v22.24.0`; pnpm `9.15.0`; Docker `29.1.3`; Compose `v2.40.3`; PostgreSQL client `18.7`; Redis CLI `8.0.5`.
- **Overall W0-D1 Acceptance Status:** **`BLOCKED`** — static scaffold materialization and local tooling checks are **`PASSED`**, but required Docker/PG18 image/Compose runtime verification is **`BLOCKED`** (details below). Final Gate 2 remains **`PENDING`**.

**Acceptance status key:** `PASSED` | `FAILED` | `BLOCKED` | `NOT RUN` | `PENDING APPROVAL`

## 1. Executive Summary

Wave 0 Deliverable 1 scaffold/config gaps were remediated against the approved baselines. Local Node.js 22 LTS and pnpm 9.15.0 are installed and verified; workspace dependencies are installed and `pnpm-lock.yaml` is generated; all required D1 config/infrastructure/script files exist and pass static validation; local secrets were generated into `.gitignored`, restrictive-permission paths without printing values; broken `docs/AGENTS.md` references and stale `.agent/` statements were corrected; Stage 1–4 workflow structures were added with SHA-pinned actions and minimal permissions.

Docker runtime verification is **`BLOCKED`**: the current user (`faysel`) is not in the `docker` group and `docker info` returns `permission denied while trying to connect to the docker API at unix:///var/run/docker.sock`. Additionally, the approved Compose file references `infra/docker/kms-local.Dockerfile`, but the KMS local stub/interface specification and `packages/kms-adapter` implementation are absent; this artifact was deliberately not fabricated. No database migration, bootstrap, audit, or Wave 1 work was started. No commits or pushes were made.

## 2. Gaps Identified

1. **Missing/empty D1 scaffold artifacts:** several approved files were empty or missing (`.github/CODEOWNERS`, `.env.example`, `.gitignore`, `infra/` artifacts, helper scripts); placeholder content lived under `infrastructure/` with zero-byte `.gitkeep` files instead of approved target paths.
2. **Missing local configuration/tooling:** Node.js 22 LTS/pnpm 9.15.0 were not ready for workspace use; no local `.env`/`.secrets`; no lockfile; no local dependency install.
3. **Docker runtime prerequisite blocker:** Docker/Compose binaries present, but user lacks permission to access `/var/run/docker.sock`; no rootless helpers/`podman` present.
4. **Unresolved KMS local stub gap:** `infra/docker-compose.yml` requires `infra/docker/kms-local.Dockerfile`; no `packages/kms-adapter` code/interface exists and no stub implementation specification beyond Doc 4.3 requirements.
5. **Empty approved content gaps:** the D1 code fence for `postgres18-pgsodium.Dockerfile` is empty; `scripts/init-local-secrets.sh`, root `.env.example`, and root `.gitignore` bodies are not verbatim in D1. Derived implementations were kept strictly within approved requirements and reported here.
6. **Runtime risks observed in approved D1 Compose (not altered):**
   - `postgres` volume is mounted at `/var/lib/postgresql/data`, while official `postgres:18` uses `PGDATA=/var/lib/postgresql/18/docker`; persistence semantics need runtime confirmation/reconciliation.
   - Compose file secrets are bind-mounted; host `.secrets/pgsodium_root_key` is mode `0600` owned by `faysel`, while PostgreSQL runs as `postgres` (uid 999). Readability by the getkey script needs Docker runtime confirmation and likely permission/ownership reconciliation.
7. **Documentation health gaps:** broken `docs/AGENTS.md` references and stale `.agent/` absence claims; ambiguous `archive/raw-sources/` location claim left untouched.
8. **Module mapping gap:** 18 existing `apps/api/src/modules/*` directories do not match the documented module names (`comms`, `ai`, `exports` are absent; `.agent/modules` contains only 8 notes). No renames made.
9. **Per-app env templates:** Doc 4.3 §6 describes per-app `.env.example` files, but exact per-service variable schemas are not defined in Wave 0; only the root `.env.example` and local Compose `.env` were materialized to avoid inventing service schemas.

## 3. Changes Made

### 3.1 Baselines Consulted

- Root `AGENTS.md`; `.agent/README.md`; `.agent/instructions/*`; `.agent/decisions/*`; `.agent/references/*`; `.agent/templates/verification-report-template.md`.
- `docs/05-implementation/wave-0-deliverable-1-scaffold.md` (v1.1).
- `docs/05-implementation/local-and-ci-environment-blueprint.md` (Doc 4.3 v1.6).
- `docs/05-implementation/repository-and-service-architecture.md` (Doc 4.2 v1.1).
- `docs/05-implementation/coding-standards-and-contract-generation.md` (Doc 4.6 v1.2).
- `docs/05-implementation/database-bootstrap-and-migration-runbook.md` (Doc 4.4 v1.8) and `docs/06-testing/verification-and-test-harness-plan.md` (Doc 4.5 v1.1).
- `.agent/prompts/wave-0/01-monorepo-and-infrastructure.md`.
- `docs/10-documentation-management/documentation-index.md`, `document-status-register.md`, `docs/09-project-management/open-questions.md`.

### 3.2 Complete Created / Modified / Moved / Deleted File List

**Created or populated scaffold/config files:**

- `package.json`
- `pnpm-workspace.yaml`
- `turbo.json`
- `packages/tsconfig/base.json`
- `eslint.config.mjs`
- `docs/lock-order-inventory.yaml`
- `.env.example`
- `.gitignore`
- `.github/CODEOWNERS`
- `.github/workflows/stage-1.yml`
- `.github/workflows/stage-2.yml`
- `.github/workflows/stage-3.yml`
- `.github/workflows/stage-4.yml`
- `README.md`
- `infra/docker/postgres18-pgsodium.Dockerfile`
- `infra/docker-compose.yml`
- `infra/pgbouncer/pgbouncer.ini`
- `infra/redis/users.acl.template`
- `scripts/verify-pg18-image.sh`
- `scripts/init-local-secrets.sh`
- `scripts/verify-stage1-static.mjs` (derived static Stage 1 validation helper)
- `pnpm-lock.yaml` (generated by `pnpm install`)
- Workspace manifests (minimal `name`/`version`/`private` only, no fabricated scripts/functionality):
  - `apps/api/package.json`
  - `apps/worker/package.json`
  - `apps/maintenance-worker/package.json`
  - `apps/outbox-relay/package.json`
  - `apps/kms-worker/package.json`
  - `apps/web/package.json`
  - `packages/contracts/package.json`
  - `packages/shared-types/package.json`
  - `packages/eslint-config/package.json`
  - `packages/tsconfig/package.json`
  - `packages/jcs-vectors/package.json`
  - `packages/kms-adapter/package.json`
  - `packages/i18n/package.json`
  - `tests/db-verification/package.json`
  - `tests/integration/package.json`
  - `tests/ops-dr/package.json`
  - `tests/lint-boundaries/package.json`

**Modified documentation/status files:**

- `.agent/README.md`
- `.agent/instructions/implementation-rules.md`
- `.agent/instructions/coding-agent-role.md`
- `.agent/instructions/change-control.md`
- `.agent/references/documentation-index.md`
- `.agent/references/skill-governance.md`
- `.agent/templates/implementation-task-template.md`
- `docs/10-documentation-management/documentation-index.md`
- `docs/10-documentation-management/document-status-register.md`
- `docs/09-project-management/open-questions.md`
- `.agent/tasks/implementation-status.md`
- `.agent/tasks/current-deliverable.md`
- `.agent/tasks/current-wave.md`
- `.agent/tasks/task-registry.yaml`
- `.agent/tasks/wave-0-d1-remediation-report.md` (this report)

**Directories created / placeholder moves:**

- Created approved target directories containing `.gitkeep` placeholders: `apps/worker/src`, `apps/worker/test`, `apps/maintenance-worker/src`, `apps/maintenance-worker/test`, `apps/outbox-relay/src`, `apps/outbox-relay/test`, `apps/mobile/lib/generated/api`, `apps/mobile/test`, `apps/api/src/kernel`, `apps/api/src/generated`, `apps/web/src/generated/api`, `packages/tsconfig`, `packages/jcs-vectors`, `packages/kms-adapter`, `packages/i18n`, `db/bootstrap`, `db/migrations/stage-a-security`, `db/migrations/stage-b-app`, `db/audits`, `db/runner`, `db/seeds`, `infra/docker`, `infra/pgbouncer`, `infra/redis`, `tests/lint-boundaries`.
- Replaced/moved the empty `infrastructure/` placeholder tree (contained only zero-byte `.gitkeep` files) into the approved target tree above. **Deleted:** `infrastructure/` directory and its zero-byte `.gitkeep` placeholder paths. No non-empty data files were deleted.

**Local generated ignored artifacts (not repository-tracked, not listed as secret values):**

- `.env` (mode `0600`)
- `infra/.env` symlink → `../.env` (required because `docker compose -f infra/docker-compose.yml` resolves its default `.env` in `infra/`)
- `.secrets/` (mode `0700`)
- `.secrets/pgsodium_root_key` (mode `0600`, validated 64 hex chars)
- `.secrets/pgbouncer_userlist.txt` (mode `0600`, 3 SCRAM-SHA-256 verifier lines)
- `.secrets/redis.acl` (mode `0600`, materialized from checked-in template)
- `node_modules/` (ignored)

### 3.3 Derived Implementation Details (Reported, Not Baseline Changes)

- `infra/docker/postgres18-pgsodium.Dockerfile`: D1's Dockerfile fence is empty; implementation derived from Doc 4.3 v1.6 §4.1 and D1's script requirements: `postgres:18`, pgsodium `3.1.11`, pgaudit `18.0`, `shared_preload_libraries = 'pgsodium,pgaudit'`, `pgaudit.log_parameter = off`, `log_statement = 'none'`, `max_connections = 200`, getkey script reading `/run/secrets/pgsodium_root_key`, no embedded key. Builds libsodium `1.0.22` from source (SHA-256 verified) because pgsodium `3.1.11` `crypto_ipcrypt_*` bindings require libsodium >= 1.0.22 beyond Debian bookworm's system package. Upstream tarball hashes were verified locally for pgsodium, pgaudit, and libsodium. Image build was **not executed** (Docker blocked).
- `scripts/init-local-secrets.sh`: derived from D1 behavior; `set -euo pipefail`, `umask 077`, reuses existing values idempotently, never prints secrets, generates root key/Redis ACL/PgBouncer SCRAM verifier, writes root `.env` and `infra/.env` symlink.
- `scripts/verify-stage1-static.mjs`: real local static checks for D1 files/configs used by Stage 1 workflow; does not fabricate missing migration manifest validation (warns until W0-D2 exists).
- Root `.env.example` / `.gitignore`: minimal safe derived configuration matching Compose-required variable names and secret ignore rules.

## 4. Installed Tools / Versions

| Tool | Version / Location | Status |
| --- | --- | --- |
| Node.js | `v22.24.0` official Linux x64 tarball (SHA-256 verified), `/home/faysel/.local/opt/node-v22.24.0-linux-x64`, symlink `/home/faysel/.local/opt/node`, user-local `~/.local/bin` | `PASSED` |
| npm | `10.9.9` (bundled with Node) | `PASSED` |
| corepack | `0.37.0` | `PASSED` |
| pnpm | `9.15.0` (Corepack-prepared, matches `packageManager`) | `PASSED` |
| TypeScript | `5.7.2` (workspace devDependency) | `PASSED` |
| ESLint | `9.17.0` (workspace devDependency; npm deprecation warning only) | `PASSED` |
| Turborepo | `2.3.3` (workspace devDependency) | `PASSED` |
| Docker Engine CLI | `29.1.3` (`/usr/bin/docker`) | Client `PASSED`; daemon `BLOCKED` |
| Docker Compose | `v2.40.3+ds1-0ubuntu1` | `PASSED` (client/config) |
| PostgreSQL client (`psql`, `pg_isready`) | `18.7` | `PASSED` |
| Redis CLI | `8.0.5` | `PASSED` |
| git | `2.53.0` | `PASSED` |
| OpenSSL | `3.5.5` | `PASSED` |
| jq | `1.8.1` | `PASSED` |

Workspace install evidence: `pnpm install` resolved 18 workspace projects and installed 242 packages; `pnpm install --frozen-lockfile` subsequently returned `Lockfile is up to date ... Already up to date` (`rc=0`).

## 5. Install Failures / Blockers

- **Docker daemon access — `BLOCKED`:** `docker info` exits `1` with `permission denied while trying to connect to the docker API at unix:///var/run/docker.sock`; user `faysel` is not in `docker` group and `/var/run/docker.sock` is `root:docker` mode `0660`. No privileged group/system change or `sudo` action was performed without user approval.
- **Deferred/not installed tools — `NOT RUN`:** `podman`, `redis-server`, Flutter/Dart, `make`, Java, rootless Docker helpers (`rootlesskit`, `slirp4netns`, `newuidmap`, `fuse-overlayfs`) were absent and are not required to remediate static D1 scaffold; no replacement technologies installed.
- **KMS local Dockerfile — `PENDING APPROVAL` / unresolved:** `infra/docker/kms-local.Dockerfile` remains absent because the required ephemeral Ed25519 KMS stub implementing `packages/kms-adapter` has no code/interface/spec available; not fabricated.
- **No package install failure:** `pnpm install` / frozen install succeeded; only warning was `eslint@9.17.0` deprecated upstream and one deprecated transitive `glob@9.3.5`.

## 6. Docker / Infrastructure Verification

| Check | Command | Result | Evidence |
| --- | --- | --- | --- |
| Compose interpolation/config | `docker compose -f infra/docker-compose.yml config --quiet` | `PASSED` | `rc=0`; services: `kms-local`, `minio`, `minio-init`, `postgres`, `pgbouncer`, `redis` |
| Compose static topology | Python YAML check on `infra/docker-compose.yml` | `PASSED` | All 6 published ports start `127.0.0.1:`; network `sp-net`; volumes `pg18_data`, `redis_data`, `minio_data`; no `:latest` tags |
| Docker daemon | `docker info` | `BLOCKED` | `rc=1`; permission denied connecting to `/var/run/docker.sock` |
| PG18 image build/run verify script | `bash scripts/verify-pg18-image.sh` | `BLOCKED` | `rc=1`; failed at Docker build due socket permission denied; image/container assertions not executed |
| Compose boot | `docker compose -f infra/docker-compose.yml up ...` | `NOT RUN` | Blocked by Docker socket permission and missing `infra/docker/kms-local.Dockerfile` |
| PgBouncer config static parse | Python `configparser` on `infra/pgbouncer/pgbouncer.ini` | `PASSED` | `auth_type=scram-sha-256`, `pool_mode=transaction`, `listen_port=5432`, `admin_users=pgbouncer_health` |
| Redis ACL static parse | Python check on `.secrets/redis.acl` | `PASSED` | `default off`; users `redis_maintenance`, `redis_kms`, `redis_worker`, `redis_api`, `redis_outbox`; no unresolved `${...}` placeholders |
| Dockerfile static requirements | Python/grep checks on `infra/docker/postgres18-pgsodium.Dockerfile` | `PASSED` | Required settings present; build not executed |
| Secret initialization | `bash scripts/init-local-secrets.sh` twice / `pnpm env:init` | `PASSED` | Idempotent; outputs paths only, no secret values |
| JSON/YAML validation | Python parse of `package.json`, `turbo.json`, `base.json`, `openapi.json`, workspace YAML/JSON, compose and all 4 workflows | `PASSED` | All parsed; lock-order levels 1–9; workflow actions all 40-char SHA pinned |
| Stage 1 static helper | `node scripts/verify-stage1-static.mjs` | `PASSED` | `rc=0`; warnings for `@org/*` placeholders and pending W0-D2 manifest |
| Root turbo scripts | `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm build` | `NOT RUN` (no-op `PASSED` scaffold check) | Each exits `0` reporting `No tasks were executed` because workspace manifests intentionally have no scripts in D1; these are not claims of test/build coverage |
| Shell syntax | `bash -n scripts/init-local-secrets.sh`; `bash -n scripts/verify-pg18-image.sh` | `PASSED` | Both syntax-valid |

**Unresolved infrastructure risks (not silently changed):**

1. Compose `postgres` volume path `/var/lib/postgresql/data` vs official `postgres:18` `PGDATA=/var/lib/postgresql/18/docker` (approved D1 Compose; runtime persistence needs confirmation/reconciliation).
2. Compose file secret mount preserves host file mode/owner; `.secrets/pgsodium_root_key` is `0600 faysel:faysel`, while PostgreSQL runs as uid 999. Getkey readability must be verified at runtime; if it fails, an approved Compose/permission change is required.
3. Full Compose boot and Stage 3 CI cannot succeed until `infra/docker/kms-local.Dockerfile` is specified/implemented.
4. pgsodium 3.1.11 upstream base SQL is provided via `pgsodium--1.0.0.sql` plus update scripts; `CREATE EXTENSION pgsodium` runtime behavior remains unverified without Docker build/run.

## 7. Security / Secret Hygiene

- `.gitignore` ignores `.env`, `infra/.env`, and `.secrets/**`; `git check-ignore -v` confirmed `.env`, `infra/.env`, `.secrets/pgsodium_root_key`, `.secrets/pgbouncer_userlist.txt`, and `.secrets/redis.acl` ignored. `.env.example` is not ignored (`?? .env.example`).
- Modes verified: `.env` `0600`, `.secrets/` `0700`, `.secrets/pgsodium_root_key` `0600`, `.secrets/pgbouncer_userlist.txt` `0600`, `.secrets/redis.acl` `0600`.
- Root key validated as 64 hex chars; PgBouncer userlist has exactly 3 SCRAM-SHA-256 verifiers (`svc_api_login`, `svc_worker_login`, `pgbouncer_health`); Redis ACL has 5 restricted users and no unresolved password placeholders.
- No secret values were printed in command output, logs, report, or config files; `.env.example` contains safe placeholders only.
- No production/staging system accessed; synthetic/local-only values generated; no real student/guardian/staff/FAN data; no commits/pushes or secret publication.
- Only local `kms-local` stub is permitted; stub itself remains unresolved and was not replaced with an unapproved implementation.

## 8. Documentation Corrections

- Replaced broken `docs/AGENTS.md` references with root `AGENTS.md` in:
  - `.agent/README.md` (2 references)
  - `.agent/instructions/implementation-rules.md`
  - `.agent/instructions/coding-agent-role.md`
  - `.agent/instructions/change-control.md`
  - `.agent/references/documentation-index.md`
  - `.agent/references/skill-governance.md`
  - `.agent/templates/implementation-task-template.md`
- Updated stale `.agent/` absence statement in `docs/10-documentation-management/documentation-index.md` and `document-status-register.md`; updated `DOC-NOTE-003` in `docs/09-project-management/open-questions.md` preserving historical wording and recording resolution.
- Markdown local-link check: **86 Markdown files, 384 local links checked, 0 broken**.
- Left ambiguous `archive/raw-sources/` claim untouched in `docs/09-project-management/change-log.md`, `document-status-register.md`, and `.agent/tasks/completed-tasks.md` for user clarification.
- Updated `.agent` status files to record static scaffold completion and W0-D1 `BLOCKED` runtime state without marking any unexecuted gate passed.

## 9. Remaining Module-Mapping Questions

Existing `apps/api/src/modules/` contains 18 directories: `academics`, `admissions`, `assessment`, `attendance`, `audit`, `communication`, `documents`, `finance`, `health`, `iam`, `inventory`, `notifications`, `reporting`, `staff`, `students`, `tenancy`, `timetable`, `transport`.

Documented module names include `iam`, `admissions`, `finance`, `academics`, `attendance`, `comms`, `ai`, `exports`, plus operational/other modules. `.agent/modules/` currently has only 8 notes (`academics`, `admissions`, `attendance`, `communication`, `finance`, `iam`, `students`, `tenancy`).

Questions requiring explicit user decision before any rename/scaffold change:

1. What is the canonical mapping between existing 18 directories and the 18 documented logical modules (especially `communication` vs `comms`, and ownership of `ai`, `exports`, `notifications`, `documents`, `audit`, `health`, etc.)?
2. Should existing directories be renamed (e.g., `communication` → `comms`) or should canonical module names be mapped through configuration without renaming?
3. Which modules need `.agent/modules/*.md` notes added to reach the 18-module coverage?
4. Does `apps/api/src/modules` remain the authoritative physical layout for the 18 modules, or are some modules expected outside `apps/api`?

No module directories were renamed or created beyond target scaffolding; proposal only.

## 10. Wave 0 Readiness

| Item | Status |
| --- | --- |
| W0-D1 static scaffold/config materialization | **`PASSED`** |
| W0-D1 local prerequisites/workspace install | **`PASSED`** |
| W0-D1 Docker/PG18 image & Compose runtime verification | **`BLOCKED`** |
| `kms-local` stub Dockerfile/spec | **`PENDING APPROVAL`** |
| W0-D2 database foundation/role bootstrap/migrations | **`NOT RUN`** |
| Database audits/verification suites | **`NOT RUN`** |
| Wave 1 | **`NOT RUN`** — not started |
| Final Gate 2 | **`PENDING`** — not closed |

**Status boundary:** W0-D1 is not accepted as `PASSED`; its runtime verification remains blocked. Wave 0 exit criteria are not met; do not advance to W0-D2, migrations, or Wave 1.

## 11. Exact Next Task & Approval Requests

**Exact next task:** Complete W0-D1 runtime verification (not W0-D2):

1. Obtain explicit user decision on Docker daemon access (e.g., approved addition of `faysel` to `docker` group or approved rootless setup), and resolve the missing `infra/docker/kms-local.Dockerfile` / `packages/kms-adapter` interface specification; alternatively explicitly approve deferring kms-local runtime boot while keeping its referenced artifact status documented.
2. Obtain explicit approval for any reconciliation of the two observed D1 Compose risks (PG18 `PGDATA` volume path and `.secrets/pgsodium_root_key` container readability) before changing approved baselines.
3. Once unblocked, execute and capture evidence for:
   - `bash scripts/verify-pg18-image.sh` (build, extension creation, `SHOW pgaudit.log_parameter`, `uuidv7()`, keypair create/restart checks)
   - `docker compose -f infra/docker-compose.yml up -d postgres pgbouncer redis minio minio-init kms-local` and health/auth/ACL checks
4. Only after W0-D1 runtime evidence passes, request authorization to begin W0-D2. Do not execute migrations or start Wave 1 now.

**Approval requests pending:** Docker group/daemon access; `kms-local` stub specification/implementation; Compose volume/secret-permission reconciliation if runtime confirmation shows failure; canonical module-directory mapping; clarification of `archive/raw-sources/` location claim.

**Final Gate 2 remains `PENDING`; no gate closure is claimed.**
