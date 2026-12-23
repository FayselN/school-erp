# Prompt `W0-D1`: Monorepo & Docker/Redis Infrastructure Scaffold

**Prerequisites:** Phase 4 Docs 4.1–4.6 approved & frozen; Wave 0 Deliverable 1 v1.1 APPROVED — FINAL.  
**Required Reading:** [`docs/05-implementation/wave-0-deliverable-1-scaffold.md`](../../../docs/05-implementation/wave-0-deliverable-1-scaffold.md), [`docs/05-implementation/repository-and-service-architecture.md`](../../../docs/05-implementation/repository-and-service-architecture.md), [`../../instructions/architecture-rules.md`](../../instructions/architecture-rules.md)  
**Last Updated:** 2026-12-23

## Task

1. Inspect the repository first; confirm you are implementing **only** Deliverable 1 (`W0-D1`).
2. Scaffold the approved Deliverable 1 artifacts verbatim (do not weaken security settings or expose ports outside `127.0.0.1`):
   - `pnpm-workspace.yaml` & root TS/lint configs (`packages/tsconfig/`, `eslint-plugin-boundaries`, `docs/lock-order-inventory.yaml`)
   - `.github/CODEOWNERS` (note `@org/*` placeholders pending real GitHub teams)
   - `infra/docker/postgres18-pgsodium.Dockerfile` (`pgsodium`, `pgaudit`, `pgaudit.log_parameter = off`)
   - `scripts/verify-pg18-image.sh`
   - `infra/pgbouncer/pgbouncer.ini` (`SCRAM-SHA-256`, transaction pooling, `svc_api_login` & `svc_worker_login` only)
   - `infra/redis/users.acl.template` (BullMQ 5-compatible namespace ACLs, no Pub/Sub on workers, publish-only for `redis_outbox`)
   - `infra/docker-compose.yml` (localhost-bound `127.0.0.1`, internal `sp-net`)
3. Run `scripts/verify-pg18-image.sh` and Docker Compose config/boot checks if Docker is available; otherwise mark runtime checks `BLOCKED` (with exact reason) and never claim `PASSED`.

## Required Output

Use [`../../templates/verification-report-template.md`](../../templates/verification-report-template.md). Record files created, commands run, raw results, unresolved risks, and `W0-D1` acceptance status (`NOT RUN` / `BLOCKED` / `FAILED` / `PASSED`).
