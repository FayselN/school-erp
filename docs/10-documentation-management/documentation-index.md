# Documentation Index

**Project:** AI-Powered Multi-Tenant School Management, Collaboration, Knowledge Management & Intelligent Workflow Automation Platform  
**Phase:** Cross-Phase Documentation Governance  
**Version:** 1.0  
**Status:** APPROVED — MASTER INDEX  
**Last Updated:** 2026-12-23

---

## Governance

- [AGENTS.md](../../AGENTS.md) — Repository coding-agent governance (authoritative root file; derived `.agent/` workspace is present)

## `00-project-overview/`

- [project-overview.md](../00-project-overview/project-overview.md) — Vision, 4 pillars, 6-2-4 assessment weighting template, Proclamation 1321/2024 context, 3-dev track ownership

## `01-requirements/`

- [stakeholder-register.md](../01-requirements/stakeholder-register.md) — Platform ops, school users, external integrations, regulatory/deferred stakeholders
- [functional-requirements.md](../01-requirements/functional-requirements.md) — `FR-ERP`, `FR-COL`, `FR-WF`, `FR-AI`, 4-tier AI privacy model, MoSCoW prioritization
- [non-functional-requirements.md](../01-requirements/non-functional-requirements.md) — `NFR-001`–`010`, `TC-001`–`009`, verification expectations

## `02-domain-analysis/`

- [phase-2-system-analysis-baseline.md](../02-domain-analysis/phase-2-system-analysis-baseline.md) — Phase 2 master baseline v1.3, 3-tier scoping, actor model, use-case catalogue with traceability
- [business-process-flows.md](../02-domain-analysis/business-process-flows.md) — SSOT for `BP-001`–`BP-006`
- [conceptual-domain-model-and-business-rules.md](../02-domain-analysis/conceptual-domain-model-and-business-rules.md) — SSOT for 6 domains, 18 modules, entities, and `BR-001`–`BR-016`

## `03-system-architecture/`

- [phase-3-architecture-baseline.md](../03-system-architecture/phase-3-architecture-baseline.md) — SSOT for tech stack (`Node.js 22.12+ LTS`, `PG 18`), modular monolith layout, boundary rules, `ADR-001`–`014`

## `04-system-design/`

### Backend
- [api-and-integration-specifications.md](../04-system-design/backend/api-and-integration-specifications.md) — SSOT for API conventions, NestJS pipeline, IAM & Tenancy (`3.3.3` Part 1 v1.4.7), MVCC timelines & acceptance tests
- [admissions-and-finance-api-spec.md](../04-system-design/backend/admissions-and-finance-api-spec.md) — Activity `3.3.3` Part 2 (`3.3.3.3` Admissions & Enrollment, `3.3.3.6` Finance, 5-stage lifecycle, 7-step lock hierarchy)

### Database
- [physical-database-design-and-migration.md](../04-system-design/database/physical-database-design-and-migration.md) — SSOT for DB conventions, RLS, composite FKs, hardened patterns, `DB-CHG-002` DDL
- [DB-CHG-003-admissions-finance-schema.md](../04-system-design/database/DB-CHG-003-admissions-finance-schema.md) — Base dependency-ordered PostgreSQL 18 DDL for Admissions & Finance
- [DB-CHG-007-v1.4.8-migration-specification.md](../04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md) — SSOT for executable Stage A & Stage B SQL and review closure matrix

### Frontend
- [client-and-realtime-integration-design.md](../04-system-design/frontend/client-and-realtime-integration-design.md) — Next.js/Flutter architecture, OpenAPI codegen, `__Host-` cookies, Socket.IO reconnect

### Infrastructure
- [external-integrations-and-operations.md](../04-system-design/infrastructure/external-integrations-and-operations.md) — Telegram, verification adapter, AI/OCR, S3 storage, observability, backup/recovery

## `05-implementation/`

- [phase-4-implementation-strategy.md](../05-implementation/phase-4-implementation-strategy.md) — Doc 4.1 v1.1: Wave 0–4 delivery strategy & gate separation
- [repository-and-service-architecture.md](../05-implementation/repository-and-service-architecture.md) — Doc 4.2 v1.1: monorepo layout, worker isolation, `CODEOWNERS`
- [local-and-ci-environment-blueprint.md](../05-implementation/local-and-ci-environment-blueprint.md) — Doc 4.3 v1.6: Docker Compose, `pgaudit`, Redis 7 ACLs, KMS protocol, CI, quick-start
- [database-bootstrap-and-migration-runbook.md](../05-implementation/database-bootstrap-and-migration-runbook.md) — Doc 4.4 v1.8: 9 DB login roles, Stage A/B, manifest chain, 7 post-lock checks, Legacy Baseline Adoption, PITR
- [coding-standards-and-contract-generation.md](../05-implementation/coding-standards-and-contract-generation.md) — Doc 4.6 v1.2: TS/SQL/client standards, OpenAPI parity workflow, CI merge gates & PR checklist
- [wave-0-deliverable-1-scaffold.md](../05-implementation/wave-0-deliverable-1-scaffold.md) — Wave 0 Deliverable 1 v1.1: workspace, `CODEOWNERS`, PG18 image, PgBouncer, Redis ACL, Compose configs

## `06-testing/`

- [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md) — Doc 4.5 v1.1: harness layout, wave matrix, negative security/concurrency tests, determinism
- [evidence-archival-and-gate-2-closure.md](../06-testing/evidence-archival-and-gate-2-closure.md) — SSOT for pending Gate 2 runtime suites, `release-baseline-manifest.json`, signing & closure contract

## `09-project-management/`

- [decision-log.md](../09-project-management/decision-log.md) — `STK-DEC` decisions, governance & locked runtime baseline
- [risk-register.md](../09-project-management/risk-register.md) — Phase 1–4 risks
- [open-questions.md](../09-project-management/open-questions.md) — `STK-OPEN-001`–`012`, `P4-C01`–`C06`, reconciled baseline notes
- [requirements-traceability-matrix.md](../09-project-management/requirements-traceability-matrix.md) — Traceability across stakeholders, FR/NFR, use cases, designs & tests
- [change-log.md](../09-project-management/change-log.md) — Chronological change record

## `10-documentation-management/`

- [documentation-index.md](documentation-index.md) — This file
- [document-status-register.md](document-status-register.md) — Master baseline & Gate 2 status
- [approval-register.md](approval-register.md) — Recorded approval states
- [technical-review-history.md](technical-review-history.md) — Consolidated review finding closure log
- [version-history.md](version-history.md) — Version lineage & supersession table
