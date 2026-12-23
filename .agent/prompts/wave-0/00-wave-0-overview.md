# Wave 0 Overview — Foundation & Database Verification

**Task Scope:** `W0-D1` → `W0-D4`  
**Status:** AUTHORIZED (`NOT RUN`)  
**SSOTs:** [`docs/05-implementation/phase-4-implementation-strategy.md`](../../../docs/05-implementation/phase-4-implementation-strategy.md), [`docs/06-testing/verification-and-test-harness-plan.md`](../../../docs/06-testing/verification-and-test-harness-plan.md)  
**Last Updated:** 2026-12-23

## Objective

Prove the monorepo scaffold, PostgreSQL 18 (`pgsodium` + `pgaudit`) role hierarchy, Stage A → Stage B migration chain, security/privilege/RLS boundaries, Redis 7 ACLs, KMS envelope protocol, and NestJS core kernel **before** any Wave 1 domain features are built.

## Hard Rules

- Locked stack: `Node.js 22.12+ LTS`, `PostgreSQL 18`, `Redis 7`, `Flutter 3.50 / Dart 3.14` target (min `3.27+`, `P4-C01`).
- **9 `LOGIN NOINHERIT` DB roles** per Doc 4.4 v1.8 (+ DB-less `svc_kms_worker`).
- Real containerized services only for DB/RLS/Redis/KMS checks (zero SQLite/mock substitutes).
- Wave 0 passing **does not close Final Gate 2** (Wave 4 closes Gate 2).
- Stop and request approval if any frozen baseline conflicts or a gate fails.
