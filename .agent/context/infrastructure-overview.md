# Context: Infrastructure Overview

**SSOT:** [`docs/05-implementation/local-and-ci-environment-blueprint.md`](../../docs/05-implementation/local-and-ci-environment-blueprint.md) (Doc 4.3 v1.6), [`docs/05-implementation/wave-0-deliverable-1-scaffold.md`](../../docs/05-implementation/wave-0-deliverable-1-scaffold.md)  
**Last Updated:** 2026-12-23

- **Localhost-Only Docker Compose (`infra/docker-compose.yml`):** All local ports bind to `127.0.0.1` over internal bridge `sp-net`:
  - `postgres` (custom PG 18 image with `pgsodium` + `pgaudit`, direct `5432`)
  - `pgbouncer` (`edoburu/pgbouncer`, `SCRAM-SHA-256`, transaction pooling `6432` for `svc_api_login` & `svc_worker_login` only)
  - `redis` (Redis 7 with `infra/redis/users.acl` per-service users)
  - `minio` (local S3/Object Lock simulation — NOT production proof, `P4-C06`)
  - `kms-local` (local KMS stub — NOT production proof, `P4-C06`)
  - Isolated worker containers (`worker`, `maintenance-worker`, `outbox-relay`, `kms-worker`)
- **CI Stages:** Stage 1 (unit/static), Stage 2 (OpenAPI/TS/Dart drift + JCS parity), Stage 3 (disposable PG 18 + Redis 7 + MinIO + `kms-local` integration & PR E2E subsets), Stage 4 (main/release/staging real KMS, Object Lock, PITR drills, `OPS-ST6`).
- **Portability (`NFR-009`):** Deployable on any standard Linux host (including Ethiopian data centers) in <= 2 hours.
