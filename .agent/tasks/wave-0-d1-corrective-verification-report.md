# Wave 0 Deliverable 1 — Corrective Verification & Evidence Consolidation Report

- **Task ID / Scope:** `W0-D1` — authorized corrective documentation/evidence consolidation for the Monorepo & Docker/Redis Infrastructure Scaffold (`CR-W0D1-001`–`003` user-approved 2026-12-24; latest digest/source pin, real Ed25519 verification assertions, failure-path overrides, and MinIO/KMS documentation recorded as pending/final evidence).
- **Report Date:** 2026-12-25
- **Environment:** Ubuntu Linux x86_64; Docker Engine 29.1.3; Docker Compose 2.40.3; Node.js v22.24.0; npm 10.9.9; pnpm 9.15.0; psql 18.7; redis-cli 8.0.5; git 2.53.0; Docker daemon accessible to `faysel` via `docker` group.
- **Overall Acceptance Status:** **`BLOCKED`** — independent checks listed below passed, but W0-D1 overall runtime acceptance is not achieved because full Compose boot is `DEFERRED`/`NOT RUN` (`kms-local` deferred/proposed-only; MinIO images unavailable) and PgBouncer pool health is `BLOCKED` on W0-D2 role bootstrap. **Final Gate 2 remains `PENDING`.**
- **Status Vocabulary Used:** `PASSED`, `FAILED`, `BLOCKED`, `DEFERRED`, `NOT RUN`, `PROPOSED`, `NOT APPROVED`, `PENDING`, `PENDING APPROVAL`.

| Area | Status | Evidence / Note |
| --- | --- | --- |
| Host secret isolation preserving `.secrets/` `0700` / files `0600` (`CR-W0D1-001`) | **PASSED** | PG18 isolation re-verified 2026-12-25; Redis/PgBouncer isolation and host perms observed 2026-12-24 |
| PG18 Compose volume `/var/lib/postgresql` (`CR-W0D1-002`) | **PASSED** | Previously observed 2026-12-24; unchanged in consolidation |
| Bounded verification script (`CR-W0D1-003`) + real Ed25519 checks | **PASSED** | 2026-12-25 durable evidence in `.agent/tasks/evidence/w0-d1/` |
| Disposable failure-path tests | **PASSED** (expected negative behavior) | Both failure cases exit 1 with diagnostics; 0 leftovers |
| MinIO image pull / runtime availability | Pull **FAILED**; dependency **BLOCKED**; runtime **NOT RUN** | Primary upstream repository/image availability; see §6 |
| `kms-local` stub / specification | **DEFERRED** (`W0-D1-DEF-001`); spec **PROPOSED — NOT APPROVED — NOT IMPLEMENTED** (`W0-D1-PROP-001`) | No Dockerfile/service/tokens/credentials created |
| PgBouncer Compose pool health | **BLOCKED** on W0-D2 roles | Historical startup/admin SCRAM auth `PASSED`; healthcheck unchanged |
| Full Docker Compose boot | **DEFERRED** / **`NOT RUN`** | Blocked by `kms-local` and MinIO dependencies |
| W0-D2 roles/bootstrap, Stage A/B migrations, database audits, Wave 1 | **`NOT RUN`** | Explicitly out of authorized scope |
| W0-D1 overall runtime acceptance | **`BLOCKED`** | Not self-approved; requires independent review/acceptance |
| Final Gate 2 | **`PENDING`** | Closes at Wave 4 only (`4.1-01`) |

---

## 1. Scope & Authorization

**Authorized scope:** Complete W0-D1 corrective work (`CR-W0D1-001`–`003`, user-approved 2026-12-24), consolidate documentation/evidence into one internally consistent package, record exact reproducible image pins/source hashes, capture durable evidence for the PG18 verification script including real Ed25519 checks and failure paths, investigate MinIO image availability, and record a **specification-only** proposed local KMS stub. The D1 v1.3 corrective documentation sync is recorded as `CR-W0D1-004` (**PENDING APPROVAL**); the KMS proposal is `W0-D1-PROP-001` (**PROPOSED — NOT APPROVED — NOT IMPLEMENTED**). Neither is self-approved.

**Explicitly not authorized / not performed:**

- No start of W0-D2, no database role creation/bootstrap, no Stage A or Stage B migrations, no database/bootstrap/migration audits, and no Wave 1 work.
- No KMS service implementation, no `infra/docker/kms-local.Dockerfile`, no tokens/credentials, no Compose service change for `kms-local`, and no Redis/ACL changes.
- No alteration of frozen Phase 3/4 architecture, security boundaries, tenant isolation, financial invariants, API contracts, migration governance, acceptance criteria, or gate criteria.
- No weakening of healthchecks, RLS, secret isolation, or verification assertions.
- No commits, no pushes, and no branch operations.
- No modification of pre-existing user changes `AGENTS.md` or `.agent/instructions/phased-tooling-protocol.md`.
- No exposure of secret values; host `.secrets/` remains `0700` and files remain `0600`.

**Authority:** `AGENTS.md` authority order and ask-before-change protocol; approved baselines under `docs/`; `.agent/instructions/security-rules.md`, `change-control.md`, `testing-and-verification.md`, `database-rules.md`, `implementation-rules.md`.

---

## 2. Baselines Consulted

- `AGENTS.md` — governance authority and ask-before-change protocol *(pre-existing user edit preserved untouched)*.
- `docs/03-system-architecture/phase-3-architecture-baseline.md` v1.2 — Phase 3 architecture, `ADR-001`–`ADR-014`, PostgreSQL 18 authority, isolated workers, Redis/BullMQ/outbox boundaries.
- `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` v1.4.8 — frozen `auth.kms_evidence_verification_keys`, `auth.verify_kms_evidence_live(...)`, `auth.verify_kms_evidence_historical(...)`, `internal_maintenance.*` transition contracts and disposition/evidence rules.
- `docs/05-implementation/phase-4-implementation-strategy.md` (Doc 4.1) v1.1 — `4.1-01` wave/gate separation, `4.1-02` frozen contract preservation.
- `docs/05-implementation/repository-and-service-architecture.md` (Doc 4.2) v1.1 — monorepo boundaries, isolated `apps/kms-worker`/`apps/maintenance-worker`, `packages/kms-adapter`, `packages/jcs-vectors`.
- `docs/05-implementation/local-and-ci-environment-blueprint.md` (Doc 4.3) v1.6 — local-only ports, `pgaudit`, Redis 7 ACLs/BullMQ, KMS/worker response protocols, §5.2–5.3 canonical request/envelope and freshness/replay rules, CI stages, `P4-C06`.
- `docs/05-implementation/database-bootstrap-and-migration-runbook.md` (Doc 4.4) v1.8 — 9 DB login roles, Stage A/B separation, post-lock checks; read-only context only, not executed.
- `docs/06-testing/verification-and-test-harness-plan.md` (Doc 4.5) v1.1 — wave test matrix, negative assertions, Gate 2 evidence requirements.
- `docs/05-implementation/coding-standards-and-contract-generation.md` (Doc 4.6) v1.2 — canonicalization/generated-client and PR-gate constraints.
- `docs/05-implementation/wave-0-deliverable-1-scaffold.md` — v1.2 **APPROVED — FINAL** (approved baseline); v1.3 corrective revision **PENDING APPROVAL** (`CR-W0D1-004`).
- `.agent/instructions/security-rules.md`, `change-control.md`, `testing-and-verification.md`; `.agent/decisions/*`; `.agent/tasks/*`.
- Governance registers: `docs/09-project-management/{change-log.md, decision-log.md, open-questions.md}`; `docs/10-documentation-management/{version-history.md, technical-review-history.md, approval-register.md, document-status-register.md, documentation-index.md}`.

---

## 3. Changed Files (All)

### 3.1 Infrastructure and scripts (corrective implementation)

- `infra/docker-compose.yml` — read-only host `.secrets/` mount at `/run/sp-host-secrets`; root wrapper copies only required secrets into ephemeral tmpfs `/run/sp-secrets` with service ownership/mode; PG18 volume mount corrected to `/var/lib/postgresql`; PgBouncer explicit auth file, root wrapper/drop-user entrypoint and command; Redis runtime ACL path; removed top-level Docker `secrets:` block.
- `infra/docker/container-secret-init.sh` *(new, mode `0755`)* — POSIX root startup wrapper; copies only requested host secret into tmpfs with service ownership/mode (`0400` default), restores umask, optionally drops user, never prints contents.
- `infra/docker/postgres18-pgsodium.Dockerfile` — pinned `FROM postgres:18@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579`; exact `libsodium` 1.0.22, `pgsodium` v3.1.11 (source URL/tag/SHA-256 recorded), `pgaudit` 18.0 pins; `libkrb5-dev` build dependency; getkey script reads `/run/sp-secrets/pgsodium_root_key`; approved PostgreSQL extension/config settings.
- `infra/pgbouncer/pgbouncer.ini` — `auth_file = /run/sp-secrets/userlist.txt`; transaction pooling; SCRAM-SHA-256; admin user `pgbouncer_health`.
- `scripts/init-local-secrets.sh` — local secret materialization; strips Redis ACL comments/blank lines; validates emitted ACL lines; writes host secret modes `0600` in `.secrets/` `0700`.
- `scripts/verify-pg18-image.sh` — bounded health/termination-aware verification, diagnostics, non-zero failure exit, trap cleanup; verifies secret isolation before/after restart; **real Ed25519 sign/verify assertions** (keypair 32/64, 64-byte detached signature, positive verify, rejection of modified message/wrong public key/modified signature, persisted/fresh signature checks post-restart); disposable failure-path override variables (`PG18_VERIFY_DOCKERFILE`, `PG18_VERIFY_IMAGE_TAG`, `PG18_VERIFY_CONTAINER_NAME`, `PG18_VERIFY_READY_TIMEOUT`, `PG18_VERIFY_STABLE_PROBES`); normal run uses defaults.

### 3.2 Proposed and evidence artifacts (new / rewritten)

- `docs/05-implementation/kms-local-service-specification.proposed.md` *(new)* — **PROPOSED — NOT APPROVED — NOT IMPLEMENTED** local-dev-only KMS stub specification (`W0-D1-PROP-001`), 17 sections.
- `.agent/tasks/wave-0-d1-corrective-verification-report.md` — this consolidated 12-section report (rewritten 2026-12-25).
- `.agent/tasks/evidence/w0-d1/` *(new durable sanitized evidence, 9 files)*:
  - `pg18-normal-verify.log` (66 lines, 5239 bytes) and `pg18-normal-verify.meta.txt`
  - `pg18-failure-init.log` and `pg18-failure-init.meta.txt`
  - `pg18-failure-hang.log` and `pg18-failure-hang.meta.txt`
  - `pg18-failure-cleanup.log`
  - `minio-investigation.log` (89 lines, 5167 bytes)
  - `final-static-checks.log`

### 3.3 Authoritative documentation and governance records (updated)

- `docs/05-implementation/wave-0-deliverable-1-scaffold.md` — v1.3 corrective revision **PENDING APPROVAL** (`CR-W0D1-004`); embeds current pinned Dockerfile + real-crypto verification script, digest/source notes, failure-path override behavior, proposed KMS spec link/status; explicitly states v1.2 remains approved baseline and no self-approval.
- `docs/09-project-management/change-log.md` — added `CR-W0D1-004`, `W0-D1-PROP-001`, `W0-D1-EVID-002`.
- `docs/09-project-management/decision-log.md` — added §7 (`CR-W0D1-004` pending; `W0-D1-PROP-001` proposed/not approved/not implemented; `W0-D1-DEC-006` governance status).
- `docs/09-project-management/open-questions.md` — updated `W0-D1-OPEN-001`; detailed MinIO findings/classification/uncertainty in `W0-D1-OPEN-003`; added `W0-D1-OPEN-004` (D1 v1.3 pending approval) and `W0-D1-OPEN-005` (independent review pending); status note updated.
- `docs/10-documentation-management/version-history.md` — D1 v1.3 pending lineage + proposed KMS spec row.
- `docs/10-documentation-management/technical-review-history.md` — added §5 2026-12-25 evidence consolidation summary.
- `docs/10-documentation-management/approval-register.md` — added D1 v1.3 **PENDING APPROVAL** and proposed KMS spec **PROPOSED — NOT APPROVED — NOT IMPLEMENTED** entries; v1.2 approval preserved.
- `docs/10-documentation-management/document-status-register.md` — updated Wave 0 D1 row (v1.2 approved / v1.3 pending; overall `BLOCKED`), added proposed KMS row; Final Gate 2 `PENDING`.
- `docs/10-documentation-management/documentation-index.md` — updated D1 entry and added proposed KMS spec entry.
- `.agent/README.md`, `.agent/context/infrastructure-overview.md`, `.agent/references/wave-0-reference.md` — synchronized current status, evidence links, proposed spec status, MinIO classification.
- `.agent/decisions/proposed-changes.md` — added `CR-W0D1-004` and `W0-D1-PROP-001` as pending/not approved; preserved `W0-D1-DEF-001`.
- `.agent/decisions/active-constraints.md`, `approved-decisions.md`, `deferred-decisions.md` — synchronized constraints, explicit no-approval clarification, deferred/blocker details.
- `.agent/tasks/current-deliverable.md`, `current-wave.md`, `implementation-status.md`, `task-registry.yaml` — synchronized D1 v1.3 pending, evidence dir, proposed spec, MinIO/KMS/PgBouncer blockers, overall `BLOCKED`, Gate 2 `PENDING`.
- `.agent/tasks/wave-0-d1-remediation-report.md` — historical record preserved; added 2026-12-25 update pointer only.

### 3.4 Pre-existing user changes and ignored local artifacts (not modified/committed)

- `AGENTS.md` — pre-existing user edits preserved untouched by this consolidation.
- `.agent/instructions/phased-tooling-protocol.md` — pre-existing user-untracked file preserved untouched.
- `.env`, `infra/.env` (symlink), `.secrets/*` — gitignored local-only generated secrets; values never printed or committed.

---

## 4. Exact PostgreSQL 18 Cryptographic Evidence

### 4.1 Reproducible Supply-Chain Pins

- **Base image:** `postgres:18@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579` (exact digest recorded from verified local image RepoDigests; build log `Step 1/10 : FROM postgres:18@sha256:5bf055c7...fae579` → layer `5bf055c7e002`).
- **pgsodium source:** `https://github.com/michelp/pgsodium/archive/refs/tags/v3.1.11.tar.gz`; tag `v3.1.11`; SHA-256 `ad613056d046294ead6bc4873cf9dfa6f0e3ad5a4f30094621464e3582dde090` (tarball hash matched `sha256sum -c` during build; recorded earlier and unchanged).
- **libsodium:** `1.0.22`, SHA-256 `adbdd8f16149e81ac6078a03aca6fc03b592b89ef7b5ed83841c086191be3349`.
- **pgaudit:** `18.0`, SHA-256 `988e8afeda320ebe0a3e632ef6b6bce5d3a08346c2e100a173a585c9521d1fa5`.
- Image build completed with all three source SHA checks enforced; image `sp-pg18:verify` ID `b3caac965c2d` retained locally for verification (no container left running).

### 4.2 Normal Verification Run (2026-12-25)

- **Exact command:** `bash scripts/verify-pg18-image.sh` (defaults; no failure overrides).
- **Metadata:** started `2026-12-25T04:47:09Z`, ended `2026-12-25T04:47:32Z`, exit code `0`, elapsed `23s`; leftover PG18 containers `0`; leftover PG18 temp dirs `0`.
- **Durable log:** `.agent/tasks/evidence/w0-d1/pg18-normal-verify.log`; metadata `.agent/tasks/evidence/w0-d1/pg18-normal-verify.meta.txt`.
- **Observed assertions from the log:**
  - `Step 1/10 : FROM postgres:18@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579`; `Successfully built b3caac965c2d`; `Successfully tagged sp-pg18:verify`.
  - Container-side secret isolation verified on initial startup and again after restart: `/run/sp-secrets` `700 postgres:postgres`, `/run/sp-secrets/pgsodium_root_key` `400 postgres:postgres`, `postgres` service user reads runtime tmpfs copy, direct host mount `/run/sp-host-secrets` read denied, host temp dir `700` / key `600` preserved.
  - Extensions/parameters: `CREATE EXTENSION pgsodium`; `CREATE EXTENSION pgaudit`; `SHOW pgaudit.log_parameter` → `off`; `SELECT uuidv7()` → `01a2ab86-7ca2-7df1-8c00-ed64595c5c46` (synthetic runtime value); restart recheck `pgaudit.log_parameter` → `off`.
  - **Real Ed25519 checks (not function-existence/key-generation substitutes):**
    - Initial `DO` block: generated keypair shape `public=32` / `secret=64` bytes; `crypto_sign_detached` signature length `64` bytes; original message/signature verification `TRUE`; modified message rejected (`IS TRUE` false); wrong public key rejected; bit-flipped modified signature rejected. Notice: `cryptographic checks passed: generated keypair, signed message, verified original, rejected modified message/wrong public key/modified signature`.
    - After `docker restart`: persisted row signature verified against persisted message/public key; modified persisted message/wrong public key/modified signature rejected; fresh post-restart signature verified; modified fresh message/wrong public key/modified signature rejected. Notice: `post-restart cryptographic checks passed: persisted signature verified, fresh signature verified, modified message/wrong public key/modified signature rejected`.
  - Final line: `PASSED: PostgreSQL 18 image, pgsodium/pgaudit runtime checks, real Ed25519 cryptographic verification, and container-side secret isolation verified.`
- **Note:** No private keys, seeds, or host secret values are printed in the log; only synthetic test data and pass/fail notices.

---

## 5. Failure-Path Evidence

Failure-path tests use disposable derived images/Dockerfiles under `/tmp` with overrides, never altering the normal verification defaults. Both tests were executed on 2026-12-25; derived tags/Dockerfiles were removed afterward.

### 5.1 Simulated Init Failure (container exits non-zero)

- **Disposable Dockerfile:** `/tmp/pg18-fail-init.Dockerfile` — `FROM sp-pg18:verify`, replaces entrypoint with script printing `simulated init failure marker` to stderr and `exit 42`. Removed after test.
- **Exact command:** `PG18_VERIFY_DOCKERFILE=/tmp/pg18-fail-init.Dockerfile PG18_VERIFY_IMAGE_TAG=sp-pg18:verify-fail-init PG18_VERIFY_CONTAINER_NAME=pg18-verify-fail-init-test bash scripts/verify-pg18-image.sh`
- **Result:** **PASSED** as expected failure-path behavior — exit code `1`; started `2026-12-25T04:47:40Z`, ended `2026-12-25T04:48:00Z`, elapsed `20s`; leftover failure containers `0`; leftover temp dirs `0`.
- **Observed diagnostics:** `ERROR: initial startup: container state is 'exited' (expected 'running')`; `container: status=exited running=false exit=42 oom=false error=`; logs captured marker `simulated init failure marker`.
- **Durable evidence:** `.agent/tasks/evidence/w0-d1/pg18-failure-init.log`, `.agent/tasks/evidence/w0-d1/pg18-failure-init.meta.txt`.

### 5.2 Simulated Hung Startup (bounded timeout)

- **Disposable Dockerfile:** `/tmp/pg18-fail-hang.Dockerfile` — `FROM sp-pg18:verify`, replaces entrypoint with script printing `simulated hung initialization marker` to stderr then `sleep 600`. Removed after test.
- **Exact command:** `PG18_VERIFY_DOCKERFILE=/tmp/pg18-fail-hang.Dockerfile PG18_VERIFY_IMAGE_TAG=sp-pg18:verify-fail-hang PG18_VERIFY_CONTAINER_NAME=pg18-verify-fail-hang-test PG18_VERIFY_READY_TIMEOUT=5 bash scripts/verify-pg18-image.sh`
- **Result:** **PASSED** as expected failure-path behavior — exit code `1`; started `2026-12-25T04:48:00Z`, ended `2026-12-25T04:48:27Z`, elapsed `27s`; leftover failure containers `0`; leftover temp dirs `0`.
- **Observed diagnostics:** `ERROR: initial startup: timed out after 5s waiting for stable PostgreSQL readiness (state=running/0)`; `container: status=running running=true exit=0 oom=false error=`; logs captured marker `simulated hung initialization marker`.
- **Durable evidence:** `.agent/tasks/evidence/w0-d1/pg18-failure-hang.log`, `.agent/tasks/evidence/w0-d1/pg18-failure-hang.meta.txt`.

### 5.3 Disposable Cleanup

- **Command:** `docker rmi sp-pg18:verify-fail-init sp-pg18:verify-fail-hang` → exit code `0`; untagged both derived tags and deleted derived image IDs `885cede58d6d` / `80f2674e2089`.
- **Post-cleanup assertions:** remaining failure tags `0`; remaining failure containers `0`; remaining PG18 temp dirs `0`; disposable Dockerfiles removed. **PASSED.**
- **Evidence:** `.agent/tasks/evidence/w0-d1/pg18-failure-cleanup.log`.

---

## 6. MinIO Findings (Exact Registry/HTTP Evidence & Classification)

Investigation date `2026-12-25`; durable sanitized log `.agent/tasks/evidence/w0-d1/minio-investigation.log` (no credentials used/printed).

### 6.1 Exact Image References Tested

- `minio/minio:RELEASE.2025-02-07T23-21-09Z`
- `minio/mc:RELEASE.2025-02-04T04-57-56Z`
- `quay.io/minio/minio:RELEASE.2025-02-07T23-21-09Z`

### 6.2 Docker Daemon Registry/Proxy Configuration (Safe Fields)

- `HTTPProxy=` (empty), `HTTPSProxy=` (empty), `NoProxy=` (empty).
- `Mirrors=[]`; `InsecureRegistryCIDRs=["::1/128","127.0.0.0/8"]`.
- `IndexConfigs={"docker.io":{"Name":"docker.io","Mirrors":[],"Secure":true,"Official":true}}`.
- Conclusion: no configured HTTP(S) proxy, no registry mirror, standard docker.io index config; excludes local proxy/mirror misconfiguration as primary cause.

### 6.3 Exact Pull / Manifest Attempts

| Attempt | Result |
| --- | --- |
| `docker pull minio/minio:RELEASE.2025-02-07T23-21-09Z` | exit `1`: `pull access denied for minio/minio, repository does not exist or may require 'docker login'` |
| `docker pull minio/mc:RELEASE.2025-02-04T04-57-56Z` | exit `1`: `pull access denied for minio/mc, repository does not exist or may require 'docker login'` |
| `docker pull quay.io/minio/minio:RELEASE.2025-02-07T23-21-09Z` | exit `1`: HEAD request to `https://quay.io/v2/minio/minio/manifests/...` returned `401 Unauthorized` |
| `docker manifest inspect minio/minio:...` and `minio/mc:...` | exit `1`: `denied: requested access to the resource is denied` / `unauthorized: authentication required` (both) |

### 6.4 Exact HTTP/Registry Endpoint Evidence (No Credentials)

| Endpoint | HTTP status / observed response |
| --- | --- |
| `https://hub.docker.com/v2/repositories/minio/minio/` | `404` — `{"message":"object not found","errinfo":{}}` |
| `https://hub.docker.com/v2/repositories/minio/mc/` | `404` — `{"message":"object not found","errinfo":{}}` |
| `https://hub.docker.com/v2/repositories/minio/minio/tags/RELEASE.2025-02-07T23-21-09Z` | `404` — `{"message":"object not found","errinfo":{}}` |
| `https://hub.docker.com/v2/repositories/minio/mc/tags/RELEASE.2025-02-04T04-57-56Z` | `404` — `{"message":"object not found","errinfo":{}}` |
| `https://quay.io/api/v1/repository/minio/minio` | `401` — `Requires authentication` (`invalid_token`) |
| `https://quay.io/api/v1/repository/minio/mc` | `401` — `Requires authentication` (`invalid_token`) |
| `https://auth.docker.io/token?service=registry.docker.io&scope=repository:minio/minio:pull` | HTTP `200`; token present; decoded JWT `access=[]` (empty scope) |
| `https://auth.docker.io/token?service=registry.docker.io&scope=repository:minio/mc:pull` | HTTP `200`; token present; decoded JWT `access=[]` (empty scope) |
| `https://registry-1.docker.io/v2/minio/minio/manifests/RELEASE.2025-02-07T23-21-09Z` (anonymous token) | `401` — `UNAUTHORIZED`, message `authentication required`, detail `Action: pull`; `www-authenticate: Bearer ... error="insufficient_scope"` |
| `https://registry-1.docker.io/v2/minio/mc/manifests/RELEASE.2025-02-04T04-57-56Z` (anonymous token) | `401` — `UNAUTHORIZED`, message `authentication required`, detail `Action: pull`; `www-authenticate: ... error="insufficient_scope"` |
| `https://raw.githubusercontent.com/minio/minio/master/README.md` | `200` — contains `## Source-Only Distribution`: community edition distributed as source code only; no pre-compiled binary releases; instructions to build a Docker image from provided `Dockerfile`; historical binary releases reference-only/no longer maintained |

**Upstream source/tag availability:** `git ls-remote --tags https://github.com/minio/minio.git 'RELEASE.2025-02-07T23-21-09Z'` → exit `0`, `9755857e406f8d4cbd739d70eeeaaad8e01a5ee6 refs/tags/RELEASE.2025-02-07T23-21-09Z`.

### 6.5 Classification, Uncertainty & Constraints

- **Classification:** Primary cause is **upstream repository/image availability** — MinIO community edition is distributed as source code only, and the published Docker Hub/Quay image references are unavailable anonymously (`pull access denied` / `404` / `401` / empty token scope). No evidence of local Docker daemon, proxy, mirror, or network failure; daemon reports empty proxy and no mirrors.
- **Residual uncertainty:** Authenticated registry access, a third-party/private mirror, or building images from the upstream pinned commit/SHA was **not attempted** and could alter availability. Because this is a dependency-resolution decision affecting approved image references, no image reference or source change and no credentials were introduced under this authorized scope; this requires explicit approval if pursued.
- **Runtime status:** MinIO/MinIO-init runtime checks are **`NOT RUN`**; full Compose boot was not executed/claimed; MinIO image pull is **`FAILED`** and dependency remains **`BLOCKED`** (`W0-D1-OPEN-003`). No runtime acceptance is claimed for MinIO.

---

## 7. Proposed Local KMS Specification — Reference & Status

- **Document:** `docs/05-implementation/kms-local-service-specification.proposed.md` (514 lines, ~54.9 KB, 17 sections).
- **Proposal ID:** `W0-D1-PROP-001` (recorded in `.agent/decisions/proposed-changes.md` as pending/not approved; related to `W0-D1-OPEN-001` / `W0-D1-DEF-001`).
- **Status label:** **`PROPOSED — NOT APPROVED — NOT IMPLEMENTED`** (appears in document header, approval section, and governance registers).
- **Required coverage included in the proposal:**
  1. Purpose, scope, in-scope local-dev behavior, explicit non-goals (§1).
  2. Architecture and component boundaries: `kms-local`, `apps/maintenance-worker`, `apps/kms-worker`, Redis/BullMQ, PostgreSQL authority; local flow and deployment contract (§2).
  3. Interface and request/response contracts: transport rules, operations (`Sign`, `DescribeKey`, `ScheduleKeyDeletion`, `CancelKeyDeletion`, local-only `GetPublicKey`), JSON schemas, errors (§3, §9).
  4. Authentication and authorization: distinct per-workload local bearer tokens, deny-by-default purpose matrix, fail-closed 401/403, no shared admin token, no DB credentials (§4).
  5. Canonical request construction: JCS binding of `operationType` (`SCHEDULE_KEY_DELETION`, `CANCEL_KEY_DELETION`, `CONFIRM_KEY_DESTROYED`, `CANCEL_FAILED_KEY_DESTROYED`), `schoolId`, `pepperVersion`, `kmsKeyArn`, `dispositionOperationId`, UUIDv7 `requestId`, `issuedAt`, `expiresAt`; `kmsreq.v1.<kid>.<payload_b64>.<sig_hex>` domain separation; frozen `v2.<kid>.<payload_b64>.<sig_hex>` evidence envelope; binding fields including `awsRequestId`/`observedKeyState`/`effectiveAt` (§5.1–5.2).
  6. Signing and verification operations by component: provider-neutral `Sign`; maintenance request signing; kms-worker request verification; evidence/failure response signing/verification; PostgreSQL `auth.verify_kms_evidence_live(...)` and `auth.verify_kms_evidence_historical(...)`; state-machine authorization; no provider `Verify` endpoint (§5.3).
  7. Key identifiers, lifecycle, creation, rotation, retirement, destruction, revocation/compromise; separation of request-signing, evidence-signing, simulated target keys, and API JWT keys; no private-key export/escrow/backup (§6).
  8. Request freshness and validation: max 5-minute request lifetime, ±5s skew, UUID/schema/enum bounds, live 15-minute freshness/retired-key rules, historical verification rules, strict local validation; independent enforcement at each trust boundary (§7).
  9. Replay protection and idempotency: `SET kms-worker:seen-requests:<requestId> 1 NX EX <ttl>`, `maint-worker:seen-failures:<requestId>` atomic claims, PostgreSQL one-time state-machine transitions, cross-protocol domain separation, local operation semantics (§8).
  10. Error responses and failure handling: stable error envelope/codes/HTTP statuses, fail-closed auth/validation/crypto failure, forged/expired/replayed requests rejected without KMS call or signed failure, legitimate failure envelope path, local-only disabled-by-default fault injection (§9).
  11. Retry and reconciliation: retryable vs. non-retryable classification, fresh UUIDv7 `requestId`/fresh signature per retry, outcome-unknown handling, scheduled reconciliation sweep using fresh authenticated `DescribeKey`, local restart limitation, alert/dead-letter hygiene (§10).
  12. Redis queue/cache responsibilities: transport/replay-cache-only role, exact queue/cache namespaces and ACL users, no private keys/PII/tokens in Redis, no directional-auth claims on shared queues, public keys never via Redis (§11).
  13. PostgreSQL evidence verification responsibilities: frozen `DB-CHG-007 v1.4.8` registry/verifier/transition function contracts for all four operations, independent signature/freshness/binding/state checks, zero DB credentials for `kms-local` (§12).
  14. Local development key isolation: process/container isolation, loopback-only exposure, three key purposes, no private-key export, local token handling, ephemeral restart behavior, redacted logging (§13).
  15. Separation from staging/production KMS credentials: `KMS_ENV=local-dev-only` fail-closed guard, ephemeral local keys vs. external provider keys, no local tokens/endpoints/ARNs outside local, verification-key provisioning, synthetic vs. real identifiers, parity evidence required in Stage 4 (`P4-C06`) (§14).
  16. Compatibility with approved Phase 3/4 architecture: Phase 3 baseline/`ADR-001`–`014`, Doc 4.1 `4.1-01`/`4.1-02`, Doc 4.2 isolation, Doc 4.3 v1.6, Doc 4.4 v1.8, Doc 4.5 v1.1, Doc 4.6 v1.2, `DB-CHG-007 v1.4.8`, `P4-C05`, `P4-C06`; divergence/approval note for local-only helpers/serialization (§15).
  17. Proposed acceptance criteria for any future separately authorized implementation + approval status (§16–17).
- **Implementation/authorization status:** **NOT IMPLEMENTED / NOT APPROVED / NOT GRANTED.** No `infra/docker/kms-local.Dockerfile`, local KMS service code, tokens, Compose changes, or credentials exist. `W0-D1-DEF-001` remains in force. Any implementation requires explicit approval of the proposal and separate implementation authorization under change control.

---

## 8. Runtime Results

| Check / Suite | Status | Exact Result / Evidence |
| --- | --- | --- |
| Shell syntax (`bash -n scripts/verify-pg18-image.sh scripts/init-local-secrets.sh`; `sh -n infra/docker/container-secret-init.sh`) | **PASSED** | exit `0` for all three; `.agent/tasks/evidence/w0-d1/final-static-checks.log` |
| Compose config validation (`docker compose -f infra/docker-compose.yml config --quiet`) | **PASSED** | exit `0`; interpolated secret output intentionally not printed; `final-static-checks.log` |
| Host secret permissions / cleanup static check | **PASSED** | `.secrets/` `700 faysel:faysel`; `.secrets/pgsodium_root_key`, `.secrets/pgbouncer_userlist.txt`, `.secrets/redis.acl`, `.env` all `600`; 0 containers, 0 failure tags, 0 minio images, 0 PG18 temp dirs; `final-static-checks.log` |
| PG18 image + `pgsodium`/`pgaudit` + real Ed25519 + secret isolation (`bash scripts/verify-pg18-image.sh`) | **PASSED** | 2026-12-25 rerun: exit `0`, 23s, image ID `b3caac965c2d`; full assertions in §4; durable log `pg18-normal-verify.log` |
| PG18 failure-path init exit (derived disposable image) | **PASSED** (expected negative test) | exit `1`, `state=exited`, container exit `42`, diagnostics/marker captured, 0 leftovers; `pg18-failure-init.log` |
| PG18 failure-path hung startup (timeout 5s) | **PASSED** (expected negative test) | exit `1`, `timed out after 5s ... (state=running/0)`, diagnostics/marker captured, 0 leftovers; `pg18-failure-hang.log` |
| Failure-image cleanup | **PASSED** | `docker rmi` exit `0`; failure tags removed; 0 leftover containers/temp dirs; `pg18-failure-cleanup.log` |
| MinIO/MinIO-init image pull | **FAILED** | all tested refs unavailable; see §6; `minio-investigation.log` |
| MinIO/MinIO-init runtime checks | **NOT RUN** | Blocked by image availability; no acceptance claimed |
| Full Docker Compose boot | **DEFERRED / NOT RUN** | Blocked by `kms-local` (`W0-D1-DEF-001`, proposed spec only) and MinIO image availability (`W0-D1-OPEN-003`) |
| Redis 7 runtime ACL positive/negative checks (21/21) | **PASSED** *(historical observation 2026-12-24; not rerun in 2026-12-25 consolidation)* | Observed earlier: 21 passed, 0 failed; `sp-redis7` healthy; no ACL parser errors. Earlier logs were in ephemeral `/tmp/opencode` and are not claimed as durable here; recommend re-run if reviewer requires fresh durable evidence. |
| PgBouncer container startup, admin SCRAM auth, secret isolation | **PASSED** *(historical observation 2026-12-24; not rerun in 2026-12-25 consolidation)* | Observed `PgBouncer 1.23.1`, UID 70 (`postgres`), admin auth success, runtime secret isolation; see caveat above. |
| PgBouncer Compose pool health / `svc_api_login` auth | **BLOCKED** | `password authentication failed for user "svc_api_login"`; `db/bootstrap/` contains only `.gitkeep`; role creation deferred to W0-D2 (`W0-D1-OPEN-002`). Healthcheck not weakened. |
| PgBouncer explicit non-actions (no roles created) | **PASSED** | No DB roles/bootstrap/migrations executed; `db/bootstrap/` unchanged (only `.gitkeep`). |
| `pnpm env:init` idempotence / materialized secret modes | **PASSED** *(historical observation 2026-12-24; not rerun in 2026-12-25 consolidation)* | Earlier two runs exit `0`; modes `.env` 600, `.secrets/` 700, secret files 600; current stat confirms modes preserved. |
| W0-D2 database roles/bootstrap, Stage A/B migrations, database audits | **`NOT RUN`** | Out of authorized scope; no DB role or migration executed |
| Wave 1 | **`NOT RUN`** | Not started; W0-D1 not accepted |
| Final Gate 2 | **`PENDING`** | Closes only at Wave 4 (`4.1-01`) |

---

## 9. Security & Cleanup Assertions

- **Host secret permissions preserved:** `.secrets/` = `0700 faysel:faysel`; `.secrets/pgsodium_root_key`, `.secrets/pgbouncer_userlist.txt`, `.secrets/redis.acl`, `.env` = `0600 faysel:faysel` (verified 2026-12-25, `final-static-checks.log`).
- **Container-side secret isolation:** PG18 verification confirms `/run/sp-secrets` (`700 postgres:postgres`), `/run/sp-secrets/pgsodium_root_key` (`400 postgres:postgres`), service user can read tmpfs copy, direct host secret mount read denied; temp host key `600`/dir `700` unchanged; re-verified after container restart (2026-12-25 log). Redis/PgBouncer isolation previously observed 2026-12-24 with the same wrapper semantics.
- **No secret values in artifacts:** exact value-based scan (reading generated secret files internally, never printing values) checked `14` secret values across `104` candidate changed docs/evidence/scripts/config files → `leak_matches=0`. Values were never printed in commands, logs, reports, docs, or conversation output.
- **Markdown link integrity:** `152` relative links checked across changed/new docs → `0` broken (`final-static-checks.log`).
- **Cleanup confirmed:** `docker ps -a` has `0` containers; failure test tags count `0`; MinIO images count `0`; PG18 temp directories count `0`; no leftover `school-platform`/`sp-net`/W0 volumes or networks observed. Local image `sp-pg18:verify` remains intentionally cached for verification; no run containers or disposable artifacts remain.
- **Preserved user changes:** `AGENTS.md` and `.agent/instructions/phased-tooling-protocol.md` were not edited by this consolidation; `.env`, `infra/.env`, and `.secrets/*` remain gitignored and uncommitted.
- **Whitespace note:** `git diff --check` reports only intentional Markdown hard-break trailing spaces (`10` lines flagged); no code/script whitespace errors or secrets.
- **No commits/pushes:** repository remains uncommitted; no `git commit`, `git push`, or branch operations performed.

---

## 10. Blockers, Risks & Approval Requests

### 10.1 Blockers / Pending Approvals

1. **Independent review and `CR-W0D1-004` approval pending:** D1 v1.3 corrective documentation/evidence sync (`Pending Approval`) is not self-approved; v1.2 remains last approved baseline. Independent technical review must accept or reject the package and decide `CR-W0D1-004`.
2. **`W0-D1-DEF-001` / `W0-D1-PROP-001`:** `kms-local` remains absent/deferred; proposed specification is **PROPOSED — NOT APPROVED — NOT IMPLEMENTED**. Full Compose boot cannot be claimed or completed until proposal/interface is approved and implementation separately authorized.
3. **`W0-D1-OPEN-003` MinIO image availability:** public registry pulls denied; community edition source-only distribution; residual uncertainty remains around authenticated registry, mirror, or from-source build. This blocks MinIO/MinIO-init runtime verification and full Compose boot. No image-reference or credential changes made.
4. **`W0-D1-OPEN-002` PgBouncer pool health:** Compose healthcheck expects `svc_api_login` connectivity but role does not exist until W0-D2 role bootstrap (`db/bootstrap/` empty). Healthcheck was not weakened; no roles created.
5. **Durable evidence gap for earlier Redis/PgBouncer runtime checks:** those checks were observed on 2026-12-24 but their logs were in ephemeral `/tmp/opencode`; only 2026-12-25 PG18/MinIO/static logs are durable in this package. Re-run if independent review requires fresh durable logs.
6. **`P4-C06` residual risk:** local stub/MinIO simulations do not prove staging/production KMS/Object Lock parity; Stage 4 real-provider tests remain mandatory.
7. **Historical documentation traceability items:** prior module-mapping and `archive/raw-sources/` claims noted in `.agent/tasks/wave-0-d1-remediation-report.md` remain unchanged/unresolved and were not silently altered.
8. **Overall W0-D1 runtime acceptance:** **`BLOCKED`** until applicable runtime/Compose criteria pass and independent acceptance is granted.

### 10.2 Explicit Approval Requests (None Started)

- Decide `CR-W0D1-004` (D1 v1.3 corrective documentation/evidence sync) after independent review.
- Decide `W0-D1-PROP-001` (proposed local `kms-local` specification); if approved, separately authorize implementation before creating Dockerfile/service/tokens/Compose changes.
- Provide direction on MinIO image availability (e.g., authenticated registry/mirror or approved source build/image change) before MinIO runtime checks/full Compose boot.
- Authorize W0-D2 database bootstrap/role creation/migrations only after W0-D1 prerequisites are reviewed/accepted; do not start now.

---

## 11. Governance Updates

- **Proposal/change queue:** `.agent/decisions/proposed-changes.md` — added `CR-W0D1-004` **PENDING APPROVAL** and `W0-D1-PROP-001` **PROPOSED — NOT APPROVED — NOT IMPLEMENTED**; preserved `W0-D1-DEF-001`.
- **Change/decision logs:** `docs/09-project-management/change-log.md` (`CR-W0D1-004`, `W0-D1-PROP-001`, `W0-D1-EVID-002`); `docs/09-project-management/decision-log.md` §7 (`W0-D1-DEC-006` governance status; pending/proposed records).
- **Open questions:** `docs/09-project-management/open-questions.md` — `W0-D1-OPEN-001` updated with proposal link/status; `W0-D1-OPEN-003` expanded with exact MinIO registry/HTTP findings, classification, uncertainty, evidence path; added `W0-D1-OPEN-004` (pending D1 v1.3 approval), `W0-D1-OPEN-005` (independent review pending).
- **Documentation registers:** `docs/10-documentation-management/version-history.md`, `technical-review-history.md`, `approval-register.md`, `document-status-register.md`, `documentation-index.md` — recorded D1 v1.3 pending lineage, proposed KMS row, 2026-12-25 evidence consolidation, preserved v1.2 approval and `PENDING` Gate 2.
- **D1 baseline document:** `docs/05-implementation/wave-0-deliverable-1-scaffold.md` — v1.3 corrective revision **PENDING APPROVAL** with exact Dockerfile/script sync, supply-chain pins, failure overrides, proposed spec link, and explicit non-self-approval statement.
- **Derived `.agent` workspace:** `.agent/README.md`, `.agent/context/infrastructure-overview.md`, `.agent/references/wave-0-reference.md`, `.agent/decisions/{active-constraints.md, approved-decisions.md, deferred-decisions.md, proposed-changes.md}`, `.agent/tasks/{current-deliverable.md, current-wave.md, implementation-status.md, task-registry.yaml, wave-0-d1-remediation-report.md}` synchronized.
- **Evidence:** `.agent/tasks/evidence/w0-d1/` created with 9 sanitized durable files (PG18 normal/failure/cleanup, MinIO investigation, final static checks).

---

## 12. Phase & Gate Status

- **Wave 0 — Deliverable 1 (Infra Scaffold):** v1.2 **APPROVED — FINAL** (approved baseline); v1.3 corrective revision **PENDING APPROVAL** (`CR-W0D1-004`); overall W0-D1 runtime acceptance **`BLOCKED`** (not accepted as `PASSED`). Independent verification acceptance is **not granted** by this report.
- **Wave 0 — Foundation & Database Verification:** **AUTHORIZED**, but exit criteria not met; W0-D2, database roles/bootstrap, Stage A/B migrations, migrations audits, and Wave 1 remain **`NOT RUN`**.
- **Waves 1–4 Execution:** **NOT STARTED**.
- **Final Gate 2 — Runtime Verification:** **`PENDING`** (closes only at Wave 4 per `4.1-01`; no closure claimed).
- **No unauthorized work / repository integrity:** No W0-D2, DB role creation, Stage A/B migration execution, bootstrap/migration audits, Wave 1, KMS implementation, architecture/security baseline changes, healthcheck weakening, commits, or pushes were performed. Pre-existing user changes (`AGENTS.md`, `.agent/instructions/phased-tooling-protocol.md`) remain preserved untouched.
- **Stop point / next step:** Work stops here pending independent technical review and decisions on `CR-W0D1-004`, `W0-D1-PROP-001`, MinIO image availability direction, and W0-D2 authorization. Do not advance to W0-D2, migrations, KMS implementation, or Wave 1 without explicit approval.

## 13. Post-Report Stage 3 KMS Update (2026-12-26)

This report is historical (2026-12-25 consolidation) and is preserved unchanged above. Subsequent explicit Stage 3 authorization under `PLAN-W0-KMS-S3-001` implemented the KMS Stage 3 scope: **Stage 3 KMS Implementation (2026-12-26, `PLAN-W0-KMS-S3-001`):** implementation and scoped verification executed under explicit user authorization: Stage A `008` + Stage B `008` migrations, bootstrap `003`/`004` (`svc_kms_registry_login` → `kms_registry_provisioner`, 10 logins), local-dev-only `infra/kms-local/` + Dockerfile/secret wiring, `packages/kms-adapter`, `packages/jcs-vectors`, `apps/kms-worker`, `apps/maintenance-worker`, tests, audits, and versioned Docs 4.2 v1.2 / 4.3 v1.7 / 4.4 v1.9 / 4.5 v1.2 / 4.6 v1.3 + `DB-CHG-007-v1.4.9-kms-addendum.md`; frozen `DB-CHG-007 v1.4.8` and `007` files untouched. Scoped evidence in `.agent/tasks/evidence/w0-kms-stage3/`: static/Stage 1 gates, install/build/lint/typecheck/unit, real Redis 7.4 ACL protocol 7/7, disposable PG 18 bootstrap/Stage A `007`→`008`/audit `001`/contract SQL/DB harness, and real E1b provisioning flow `PASSED`. Stage B `001`–`006` manifest entries remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; runner fails closed exit 2 before DB connection; Stage B `008` runtime execution, audit `002`, transition SQL assertions, tamper/competing-runner tests, real PostgreSQL-driver worker path, and full Compose/MinIO boot remain `BLOCKED`/`NOT RUN`. `P4-C06` stays **OPEN**; Final Gate 2 remains **PENDING**; W0-D1 acceptance remains **BLOCKED**; independent review of Stage 3 remains required. No commits/pushes. See `.agent/tasks/evidence/w0-kms-stage3/` and `docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md`.
