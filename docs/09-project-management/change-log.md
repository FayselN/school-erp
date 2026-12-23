# Project & Baseline Change Log

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Cross-Phase Governance  
**Version:** 1.0  
**Status:** ACTIVE LOG  
**Last Updated:** 2026-12-23

---

## Chronological Change Record

| Change / Artifact ID | Phase / Scope | Version | Summary of Change | Reference |
| --- | --- | --- | --- | --- |
| Phase 1 Baseline | Phase 1 (1.1–1.6) | 1.1 / 1.5 | Final approved requirements baseline updated for 3-dev + AI-agent model. | [project-overview.md](../00-project-overview/project-overview.md) |
| Phase 2 Baseline | Phase 2 (2.1–2.3) | 1.3 | Consolidated & reconciled actor model, BP-001–006, 6 domains / 18 modules, BR-001–016. | [phase-2-system-analysis-baseline.md](../02-domain-analysis/phase-2-system-analysis-baseline.md) |
| `DOM-CHG-001` | Phase 3 / Activity 3.2 | 1.4.1 | Formally registered `section_subjects` table in domain/composite FK model. | [physical-database-design-and-migration.md](../04-system-design/database/physical-database-design-and-migration.md) |
| `DB-CHG-002` | Phase 3 / Activity 3.2 | 1.4.1 | Added `refresh_token_families`, hardened `auth.resolve_tenant_membership`, and 4-phase concurrency-safe migration. | [physical-database-design-and-migration.md](../04-system-design/database/physical-database-design-and-migration.md) |
| `DB-CHG-003` | Phase 3 / Activity 3.3.3 Pt 2 | 1.3.2 | Base dependency-ordered PostgreSQL 18 DDL for Admissions, External IDs & Finance. | [DB-CHG-003-admissions-finance-schema.md](../04-system-design/database/DB-CHG-003-admissions-finance-schema.md) |
| Activity 3.3.3 Pt 1 | Phase 3 / IAM & Tenancy | 1.4.7 | Retired Redis from session revocation; PostgreSQL-authoritative validation, R7/R10 serialization, `__Host-` cookies. | [api-and-integration-specifications.md](../04-system-design/backend/api-and-integration-specifications.md) |
| `DB-CHG-007` | Phase 3 → Phase 4 | 1.4.8 | Supersedes v1.4.2–v1.4.7; split Stage A (`svc_sec_anchor_login`) & Stage B (`svc_migrator_login`), 6-variant catalog fingerprint, allocation batches, R1-A–R1-H closure. | [DB-CHG-007-v1.4.8-migration-specification.md](../04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md) |
| Phase 4 Doc 4.1 | Implementation Strategy | 1.1 | Supersedes v1.0; closes 4.1-01 and 4.1-02 (gate separation & CI guardrails). | [phase-4-implementation-strategy.md](../05-implementation/phase-4-implementation-strategy.md) |
| Phase 4 Doc 4.2 | Repository Architecture | 1.1 | Supersedes v1.0; closes 4.2-01 (worker & service-identity isolation). | [repository-and-service-architecture.md](../05-implementation/repository-and-service-architecture.md) |
| Phase 4 Doc 4.3 | Local & CI Blueprint | 1.6 | Supersedes v1.0–v1.5; closes 4.3-01–08 (`pgaudit`, Redis 7 ACLs, KMS envelopes, CI filters). Aligned 2026-12-23 to 9 DB login roles per Doc 4.4 v1.8. | [local-and-ci-environment-blueprint.md](../05-implementation/local-and-ci-environment-blueprint.md) |
| Phase 4 Doc 4.4 | DB Bootstrap Runbook | 1.8 | Supersedes v1.7; closes 4.4-10 (post-lock revalidation, Legacy Baseline Adoption, PITR). | [database-bootstrap-and-migration-runbook.md](../05-implementation/database-bootstrap-and-migration-runbook.md) |
| Phase 4 Doc 4.5 | Verification & Test Harness | 1.1 | Supersedes v1.0; incorporates technical review fixes & Gate 2 closure contract. | [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md) |
| Phase 4 Doc 4.6 | Coding Standards & PR Gates | 1.2 | Supersedes v1.1; closes 4.6-04 (7 post-lock checks aligned with Doc 4.4 v1.8) & freezes Phase 4. | [coding-standards-and-contract-generation.md](../05-implementation/coding-standards-and-contract-generation.md) |
| Wave 0 Deliv. 1 | Infra Scaffold | 1.1 | Closes W0-1–W0-6 (`pnpm-workspace.yaml`, `CODEOWNERS`, PG18 image, PgBouncer, Redis ACL, Compose). | [wave-0-deliverable-1-scaffold.md](../05-implementation/wave-0-deliverable-1-scaffold.md) |
| Docs Architecture Reorganization | Repository Documentation | 1.0 | Consolidated `whole documnet/`, `phase3-documentation/`, and `phase4-documentation/` into canonical `docs/` SSOT hierarchy; removed duplicates & `.md.md` extensions; added relative cross-links; reconciled Node.js 22.12+ LTS & 9 DB login roles; archived raw sources to `archive/raw-sources/`. | [documentation-index.md](../10-documentation-management/documentation-index.md) |
