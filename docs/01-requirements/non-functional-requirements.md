# Non-Functional Requirements and Technical Constraints

**Project:** AI-Powered Multi-Tenant School Management, Collaboration, Knowledge Management & Intelligent Workflow Automation Platform  
**Phase:** Phase 1 — Requirements Engineering (Activities 1.3 & 1.4)  
**Version:** 1.1  
**Status:** APPROVED — FROZEN  
**Last Updated:** 2026-12-23

---

## 1. Measurable Non-Functional Requirements (`NFR-001`–`010`)

| ID | Attribute | Measurable Requirement & Verification Method |
| --- | --- | --- |
| `NFR-001` | Maintainability | Explicit internal module service interfaces; cross-module DB joins or direct repository imports prohibited and verified via CI static lint checks. |
| `NFR-002` | Reliability | Core ERP and Collaboration writes succeed with **0% dependency** on external APIs (Telegram, AI, Transaction Verification); failed async jobs retry 3x with exponential backoff + DLQ. |
| `NFR-003` | Scalability | Sustain **500 concurrent active users** and **50 req/s** across up to 50,000 stored student records at p95 <= 500 ms, verified via pre-pilot load testing. |
| `NFR-004` | Availability | **99.5% monthly availability** (<= 3.6h unscheduled downtime/month), probed every 5 minutes via `/health`, excluding announced Sunday 00:00–04:00 EAT maintenance windows. |
| `NFR-005` | Security | 100% of school-scoped endpoints enforce auth, RBAC, and tenant isolation, verified via automated cross-tenant integration tests (`403`/`404`). |
| `NFR-006` | Performance | Standard CRUD requests <= **500 ms (p95)**; bulk PDF report cards and EMIS exports execute asynchronously in <= **60 seconds** for a 1,000-student school. |
| `NFR-007` | Usability | English & Amharic UI (Afaan Oromo-ready i18n); Teacher marks a 45-student attendance sheet in <= **60 seconds**. |
| `NFR-008` | Interoperability | External integrations isolated behind interchangeable adapters; government exports validate cleanly in Excel and LibreOffice (`.xlsx`/`.csv`). |
| `NFR-009` | Portability | Deployable to any standard Linux host (cloud or local Ethiopian data center) in <= **2 hours** with zero source-code changes. |
| `NFR-010` | Data Integrity & Recovery | Enforced DB foreign keys and unique constraints; daily encrypted backups retained **30 days**, **RPO <= 24h**, **RTO <= 4h**, with documented **monthly staging restore tests**. |

## 2. Technical and Governance Constraints (`TC-001`–`009`)

| ID | Constraint | Requirement |
| --- | --- | --- |
| `TC-001` | Architecture Style | Modular Monolith with asynchronous background job queues and event-driven workflow handlers. |
| `TC-002` | Initial Operator Tooling | Tenant provisioning in v1 executed via CLI/scripts or minimal internal interface. |
| `TC-003` | Date and Time Storage | All database timestamps stored in UTC / ISO-8601; EC/GC conversion handled at presentation/reporting layers. |
| `TC-004` | Security Standards | Argon2id/bcrypt password hashing, TLS 1.3 in transit, Docker container packaging. |
| `TC-005` | Budget Constraint | Near-$0 / lean v1 infrastructure with strict AI token/request caps (`FR-AI-008`). |
| `TC-006` | Spec-Driven Development | No developer or AI coding agent implements a feature without an approved specification. |
| `TC-007` | Machine-Readable Guidelines | Root-level `ARCHITECTURE.md`, `CONVENTIONS.md`, and module `README.md` contracts govern human and AI-agent output. |
| `TC-008` | Automated CI Guardrails | CI enforces static import-boundary linting, cross-tenant isolation tests, and Lead Architect schema migration review gates. |
| `TC-009` | Architecture Decision Records | All major structural choices logged in `/docs/adr/` before implementation. |

## 3. Verification Expectations

- Static analysis and import-boundary checks.
- Cross-tenant integration tests.
- Performance and load testing.
- Availability monitoring (`/health` every 5 min).
- Automated backup validation and monthly staging restore testing.
- Export validation using Excel and LibreOffice.
- Deployment portability testing.
- Human approval and authorization checks for AI-assisted operations.

For the full automated verification matrix and Gate 2 evidence contract, see [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md) and [evidence-archival-and-gate-2-closure.md](../06-testing/evidence-archival-and-gate-2-closure.md).

## 4. Important Architectural Implications

- **Module Isolation:** Modules communicate through explicit service interfaces rather than directly accessing another module's repositories.
- **External Dependency Isolation:** Core ERP and Collaboration operations remain available when external services are unavailable.
- **Background Processing:** Long-running operations execute asynchronously via transactional outbox and job queues.
- **Tenant Isolation:** Tenant boundaries are enforced consistently across school-scoped endpoints and persisted data (RLS + composite FKs).
- **AI Isolation:** AI capabilities must not bypass authorization, privacy, or human-approval boundaries.
- **Deployment Portability:** No lock-in to a particular cloud provider or geographically fixed hosting infrastructure.

## 5. Related Documents

- [functional-requirements.md](functional-requirements.md)
- [phase-3-architecture-baseline.md](../03-system-architecture/phase-3-architecture-baseline.md)
- [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md)
