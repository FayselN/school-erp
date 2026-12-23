# Active Constraints

**SSOT:** [`docs/01-requirements/non-functional-requirements.md`](../../docs/01-requirements/non-functional-requirements.md), [`docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md`](../../docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md)  
**Last Updated:** 2026-12-23

- **Technical Constraints:** `TC-001` (Modular Monolith), `TC-002` (CLI operator tooling v1), `TC-003` (UTC timestamps; EC/GC in UI/reports), `TC-004` (Argon2id/bcrypt, TLS 1.3, Docker), `TC-005` (lean v1 infra + AI caps), `TC-006` (spec-driven dev), `TC-007` (machine-readable docs), `TC-008` (CI boundary/isolation/migration gates), `TC-009` (ADRs before structural changes).
- **Domain Invariants (`BR-001`–`BR-016`):** Forced multi-tenant RLS, composite FKs, encrypted/masked `StudentExternalId`, separated guardian consent flags, 100% weight-sum only for weighted numeric Grades 1–12, separated roster ownership (Module 3 vs. 14), attendance uniqueness (`NULLS NOT DISTINCT`), ETB-only `BIGINT` minor units, immutable approval versions, read-only reporting (Module 18), two-stage AI ACL revalidation, external failure isolation.
- **Migration & Security Constraints:** File-owned transactions; Stage A committed before Stage B; 7 post-lock checks inside locked Stage B tx (`P4-C02`); merged migrations immutable (`Rec. D`); `pgaudit.log_parameter = off`; `svc_kms_worker` has no DB login.
- **Wave/Gate Separation (`4.1-01`):** Wave 0 ≠ Gate 2 closure; Gate 2 closes at Wave 4 only.
