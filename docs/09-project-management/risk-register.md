# Project Risk Register

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Cross-Phase Governance (Phases 1–4)  
**Version:** 1.1  
**Status:** ACTIVE REGISTER  
**Last Updated:** 2026-12-23

---

## 1. Phase 1 Identified Risks and Dependencies

| ID | Risk / Issue | Status | Required Action |
| --- | --- | --- | --- |
| `RISK-001` | Unconfirmed EMIS export formats could cause implementation incompatibility. | Open | Obtain sample EMIS forms from pilot schools (`STK-OPEN-006`). |
| `RISK-002` | Final transaction verification provider selection remains unresolved. | Partially resolved | Complete provider selection (`STK-OPEN-004`). |
| `RISK-003` | Guardian consent and minor-data processing require formal regulatory validation. | Partially resolved | Obtain formal ECA/legal review before launch (`STK-OPEN-007`). |
| `RISK-004` | Long-term student transcript persistence is mission-critical. | Architectural requirement | Validate backup, restore, and PITR recovery mechanisms (`NFR-010`). |
| `RISK-005` | External AI processing could expose sensitive information. | Mitigated by requirements | Enforce 4-tier AI privacy rules and PII protection (`FR-AI-009`). |
| `RISK-006` | External notification and payment services may become unavailable. | Mitigated by requirements | Preserve core ERP writes; async retries + DLQ (`NFR-002`, `BR-016`). |
| `RISK-007` | AI usage costs could exceed the lean infrastructure budget. | Mitigated by requirements | Enforce tenant/user usage monitoring and budget caps (`FR-AI-008`). |
| `RISK-008` | Multi-tenant data leakage could expose school information. | Critical security risk | Enforce RLS + composite FKs + cross-tenant tests (`BR-001`, `NFR-005`). |
| `RISK-009` | Ethiopian curriculum and grading differences could cause incorrect calculations. | Design requirement | Validate configurable 6-2-4 templates and promotion rules (`BR-009`). |
| `RISK-010` | Local hosting requirements could affect deployment infrastructure. | Mitigated by portability | Validate deployment on a standard Linux host (`NFR-009`). |

## 2. Phase 4 Implementation-Stage Risks

Carried forward from Phase 4 approved preparation documents (Docs 4.1–4.6):

- PostgreSQL 18 / `pgsodium` bootstrap drift across environments.
- Trigger / foreign-key lock-order inversion under concurrent financial writes.
- Flutter offline queue, RFC 8785 JCS parity, and crash recovery divergence from Node.
- Staging KMS provider divergence from local `kms-local` stub (`P4-C06`).
- Shared Redis maintenance/KMS queue DoS exposure (`P4-C05`).
- Legal-counsel / ECA sign-off delays blocking production launch.
- CI concurrency flakiness under CPU contention.
- Test-tag drift from frozen Phase 3/4 requirement IDs.
- False-positive negative tests checking only HTTP status codes without DB/queue/audit state assertions.
- Local MinIO Object Lock / `kms-local` passing while real staging services fail.

Detailed mitigations for each technical risk live in their owning Phase 4 docs ([phase-4-implementation-strategy.md](../05-implementation/phase-4-implementation-strategy.md), [local-and-ci-environment-blueprint.md](../05-implementation/local-and-ci-environment-blueprint.md), [database-bootstrap-and-migration-runbook.md](../05-implementation/database-bootstrap-and-migration-runbook.md), [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md)).

## 3. Open Questions & Consistency Clarifications

All open questions (`STK-OPEN-001`–`012`) and cross-document clarifications (`P4-C01`–`C06`) are tracked authoritatively in [open-questions.md](open-questions.md).

## 4. Risk Management Rules

- Open issues must not silently become approved requirements.
- Regulatory dependencies must be resolved before production launch where applicable.
- Security and tenant-isolation risks require explicit runtime verification.
- Risks must be reviewed when affected architectural or technical specifications change.
- Each unresolved risk must eventually have an owner, mitigation, and validation approach.

> **Disclaimer:** Reconstructed Phase 1 risk entries do not imply formally assigned owners or numeric severity ratings beyond what the source baseline records.
