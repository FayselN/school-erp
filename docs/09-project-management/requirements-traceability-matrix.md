# Requirements Traceability Matrix (RTM)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Cross-Phase Traceability (Phases 1–4)  
**Version:** 1.0  
**Status:** APPROVED — BASELINE TRACEABILITY  
**Last Updated:** 2026-12-23

---

## 1. Phase 1 Validation Audit

All 6 Phase 1 validation criteria passed:

1. **Completeness** *(2 open inputs tracked: `STK-OPEN-004`, `STK-OPEN-006`)*
2. **Consistency**
3. **Feasibility** *(3-dev + AI-agent capacity)*
4. **Testability** *(measurable `NFR-001`–`010`)*
5. **Regulatory Alignment** *(Proclamation No. 1321/2024; formal ECA check pre-launch)*
6. **Traceability**

## 2. Stakeholder Decisions → Requirements

| Stakeholder Decisions | Mapped Requirements & Constraints |
| --- | --- |
| `STK-DEC-001`–`003` | `FR-ERP-002`, `FR-ERP-005` |
| `STK-DEC-004` | `FR-ERP-001`, `TC-002` |
| `STK-DEC-006`–`007` | `FR-COL-003`, `FR-WF-002`, `FR-WF-003` |
| `STK-DEC-008` | `FR-ERP-008`, `NFR-002`, `NFR-008` |
| `STK-DEC-009` | `FR-ERP-006`, `FR-ERP-010`, `FR-WF-001` |
| `STK-DEC-010` | `FR-ERP-003`, `FR-ERP-004`, `FR-ERP-007` |
| `STK-DEC-013`–`015` | `FR-WF-001`–`006`, `FR-AI-001`–`009` |
| `STK-DEC-016` | Library Management deferred to v2 |

## 3. Use Case → Requirement Traceability (Summary)

Full per-use-case traceability tables (`UC-OPS`, `UC-ERP`, `UC-STU`, `UC-COL`, `UC-WF`, `UC-AI`) are maintained authoritatively in [phase-2-system-analysis-baseline.md](../02-domain-analysis/phase-2-system-analysis-baseline.md#4-activity-21-actor-model-and-use-case-catalogue-v10-mvp).

| Use Case Group | Primary Requirements | Phase 3 Design SSOT |
| --- | --- | --- |
| `UC-OPS-01`–`02` | `FR-ERP-001`, `FR-AI-008`, `NFR-004`, `NFR-010`, `TC-002` | [api-and-integration-specifications.md](../04-system-design/backend/api-and-integration-specifications.md) |
| `UC-ERP-01`–`03` | `FR-ERP-002`–`005` | [api-and-integration-specifications.md](../04-system-design/backend/api-and-integration-specifications.md), [physical-database-design-and-migration.md](../04-system-design/database/physical-database-design-and-migration.md) |
| `UC-ERP-04` | `FR-ERP-006`, `FR-WF-001` | [admissions-and-finance-api-spec.md](../04-system-design/backend/admissions-and-finance-api-spec.md), [DB-CHG-003-admissions-finance-schema.md](../04-system-design/database/DB-CHG-003-admissions-finance-schema.md) |
| `UC-ERP-05`–`06` | `FR-ERP-007`, `FR-WF-002` | [physical-database-design-and-migration.md](../04-system-design/database/physical-database-design-and-migration.md) |
| `UC-ERP-07`–`09` | `FR-ERP-008`, `FR-WF-003` | [admissions-and-finance-api-spec.md](../04-system-design/backend/admissions-and-finance-api-spec.md), [DB-CHG-007-v1.4.8-migration-specification.md](../04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md) |
| `UC-ERP-10`–`13` | `FR-ERP-009`–`010`, `FR-WF-006` | [phase-3-architecture-baseline.md](../03-system-architecture/phase-3-architecture-baseline.md) |
| `UC-STU-01`–`02` | `FR-ERP-003`–`004`, `FR-WF-005` | [client-and-realtime-integration-design.md](../04-system-design/frontend/client-and-realtime-integration-design.md) |
| `UC-COL-01`–`04` | `FR-COL-001`–`005` | [client-and-realtime-integration-design.md](../04-system-design/frontend/client-and-realtime-integration-design.md) |
| `UC-WF-01`–`02` | `FR-WF-004`–`005` | [business-process-flows.md](../02-domain-analysis/business-process-flows.md) |
| `UC-AI-01`–`03` | `FR-AI-001`–`004`, `FR-AI-008`–`009` | [external-integrations-and-operations.md](../04-system-design/infrastructure/external-integrations-and-operations.md) |

## 4. Bidirectional Test Traceability

Automated CI Stage 3 and the Gate 2 manifest generator enforce bidirectional traceability between frozen requirement/change IDs and tagged test suites. See [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md) and [evidence-archival-and-gate-2-closure.md](../06-testing/evidence-archival-and-gate-2-closure.md).
