# School ERP Platform

Monorepo scaffold for the AI-powered multi-tenant school management, collaboration, and intelligent workflow platform.

## Authoritative Documentation

Approved project baselines under [`docs/`](docs/10-documentation-management/documentation-index.md) are the single source of truth. Repository coding-agent governance is defined in [`AGENTS.md`](AGENTS.md); `.agent/` contains derived operational summaries and prompts only.

- Implementation architecture: [`docs/05-implementation/repository-and-service-architecture.md`](docs/05-implementation/repository-and-service-architecture.md)
- Local/CI environment blueprint: [`docs/05-implementation/local-and-ci-environment-blueprint.md`](docs/05-implementation/local-and-ci-environment-blueprint.md)
- Wave 0 Deliverable 1 scaffold: [`docs/05-implementation/wave-0-deliverable-1-scaffold.md`](docs/05-implementation/wave-0-deliverable-1-scaffold.md)

## Layout

- `apps/` — NestJS API, Next.js web, Flutter mobile (managed separately via `pubspec.lock`), and isolated worker processes (`worker`, `maintenance-worker`, `outbox-relay`, `kms-worker`)
- `packages/` — shared contracts, types, lint/TS configs, JCS vectors, KMS adapter, and i18n catalogs
- `db/` — PostgreSQL 18 bootstrap, Stage A/B migrations, audits, runner, and seeds
- `infra/` — localhost-bound Docker Compose topology, PostgreSQL 18 image, PgBouncer, and Redis ACL template
- `tests/` — database verification, integration, and ops/DR harnesses
- `docs/` — approved project documentation

## Local Development Quick Start (from Approved Blueprint)

Prerequisites: Node.js 22.12+ LTS, pnpm 9.15.0 (`packageManager` pinned), Docker Engine with Compose v2.29+, PostgreSQL 18 client tools, and Redis CLI.

1. Initialize local-only secrets and environment files (values are never printed):
   `pnpm env:init`
2. Start required backing services (Docker daemon access required):
   `docker compose -f infra/docker-compose.yml up -d postgres pgbouncer redis minio kms-local`
3. Run migrations in strict two-stage order only after explicit database authorization in Wave 0:
   `pnpm db:migrate:stage-a` then `pnpm db:migrate:stage-b`
4. Install dependencies: `pnpm install` (JS/TS) and, once the Flutter workspace is provisioned,
   `cd apps/mobile && flutter pub get`
5. Verify local database baseline: `pnpm db:audit`

Generated `.env`, `infra/.env`, and `.secrets/` files are local-only, restrictive-permission, and excluded from Git. Never commit secrets or connect local development to production services.
