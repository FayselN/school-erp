# Project Decision Log

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Cross-Phase Governance (Phase 1–4)  
**Version:** 1.1  
**Status:** APPROVED — ACTIVE REGISTER  
**Last Updated:** 2026-12-23

---

## 1. Locked Stakeholder Decisions (`STK-DEC`)

| Decision ID | Decision | Status | Source Note |
| --- | --- | --- | --- |
| `STK-DEC-001` | Unified teacher identity supporting homeroom and subject assignments. | Approved | Phase 1 Baseline |
| `STK-DEC-002` | Multiple duties can be assigned to one account. | Approved | Preserved from reconstructed register |
| `STK-DEC-003` | Academic Coordinator and IT Support are dynamically enabled optional roles. | Approved | Preserved from reconstructed register |
| `STK-DEC-004` | Platform Operator and School Admin must remain separate. | Approved | Phase 1 Baseline |
| `STK-DEC-006` | In-App notifications are included in v1. | Approved | Phase 1 Baseline |
| `STK-DEC-007` | Telegram Bot API is the primary external notification channel in v1. | Approved | Preserved from reconstructed register |
| `STK-DEC-008` | Transaction verification uses an interchangeable adapter with manual fallback. | Approved | Phase 1 Baseline |
| `STK-DEC-009` | Internal Student ID is separate from optional Fayda FAN. | Approved | Phase 1 Baseline |
| `STK-DEC-010` | Ethiopian 6-2-4 curriculum and grade access must be data-driven. | Approved | Phase 1 Baseline |
| `STK-DEC-013` | AI must remain human-in-the-loop; automated profiling of minors under 16 is prohibited. | Approved | Phase 1 Baseline |
| `STK-DEC-014` | Deterministic workflow automation must remain separate from generative AI. | Approved | Phase 1 Baseline |
| `STK-DEC-015` | AI/OCR integration must use provider-agnostic adapters with mandatory PII protection. | Approved | Phase 1 Baseline |
| `STK-DEC-016` | Library Management is deferred to v2. | Approved | Phase 1 Baseline |

> **Note:** Decision IDs not present in the supplied baselines (`STK-DEC-005`, `011`, `012`) have not been invented. `STK-DEC-002`, `003`, and `007` are explicitly preserved from the approved reconstructed register.

## 2. Architecture Decision Records (`ADR-001`–`ADR-014`)

All Phase 3 architectural decisions, statuses, and mandatory acceptance conditions (`ADR-001`–`ADR-014`) are maintained authoritatively in [phase-3-architecture-baseline.md](../03-system-architecture/phase-3-architecture-baseline.md#8-architecture-decision-record-adr-register-docsadr-tc-009).

## 3. Additional Locked Architectural and Governance Constraints

1. Modular Monolith architecture (`TC-001`).
2. Asynchronous background jobs with PostgreSQL transactional outbox (`ADR-003`, `ADR-006`).
3. Event-driven deterministic workflow handlers (`STK-DEC-014`).
4. Explicit module service interfaces (`*.facade.ts`, `TC-008`).
5. Specification-driven implementation (`TC-006`).
6. Automated CI architectural guardrails (`TC-008`).
7. Architecture Decision Records for major structural decisions (`TC-009`).
8. **Locked Runtime Baseline:** `Node.js 22.12+ LTS` (reconciled 2026-12-23; stray `Node.js 26 LTS` text in raw `revision-3.3-part2` logged in [open-questions.md](open-questions.md)).
9. **Locked Database Login Principals:** 9 `LOGIN NOINHERIT` roles per Doc 4.4 v1.8 (including `svc_compliance_auditor_login`).

## 4. Release Decisions

- **v1.0 MVP:** Core ERP, essential collaboration, deterministic workflows, and foundational AI.
- **v1.1:** Selected advanced collaboration and AI capabilities (`FR-COL-008`, `FR-AI-005`, `FR-AI-007`).
- **v2.0:** Additional collaboration and AI capabilities (`FR-COL-006`, `007`, `009`, `FR-AI-006`).
- Biometric devices, paid SMS, and full payment gateways are deferred.
- Automated minor profiling is permanently prohibited.

## 5. Decision Governance

Future changes to approved decisions must record: Decision ID, original decision, proposed change, reason for change, architectural impact, approval status, affected documents/requirements, and effective version.
