# Project Overview

**Project:** AI-Powered Multi-Tenant School Management, Collaboration, Knowledge Management & Intelligent Workflow Automation Platform  
**Phase:** Phase 1 — Requirements Engineering  
**Version:** 1.1  
**Status:** APPROVED — FROZEN (Reconstructed from Phase 1 Final Approved Baseline)  
**Last Updated:** 2026-12-23  
**Target Market:** Ethiopia-first (v1 — Private Ethiopian-Curriculum KG–12 & KG–8 Schools), architected for international expansion  
**Execution Model:** 3-Developer Team + AI Coding Agents (Lead Architect & Specification-Driven Governance)

---

## 1. Project Vision

The project aims to develop a commercial, multi-tenant School Management, Collaboration, Knowledge Management and Intelligent Workflow Automation platform.

The platform initially targets private Ethiopian schools following the Ethiopian curriculum (KG–Grade 12 and KG–Grade 8 institutions), while remaining architected for future international expansion without fundamental architectural replacement.

## 2. Core Platform Pillars

| Platform Capability | Core Responsibility |
| --- | --- |
| **1. School ERP** | Authoritative operational records: admissions & enrollment, academic structures, attendance, grading, finance & payment verification, lightweight HR, transport, facilities, and government exports. |
| **2. Collaboration Platform** | Communication and coordination between administrators, teachers, parents/guardians, students, and academic departments (messaging, announcements, teaching-resource sharing, institutional doc collaboration, and task coordination). |
| **3. AI Intelligence Layer** | Permission-aware and role-aware AI assistance: institutional knowledge retrieval, photo-to-digital OCR digitization, English/Amharic content drafting, natural-language Q&A, controlled ERP data assistance, and analytical summaries. |
| **Workflow Automation** *(Connector)* | Deterministic, event-driven rules, approval state machines, and scheduled jobs connecting the three pillars without requiring generative AI calls. |

## 3. Target Market

### Initial Market

Private Ethiopian-curriculum schools across four configurable divisions:

- Pre-primary / Kindergarten (KG)
- Primary Grades 1–6
- Middle Grades 7–8
- Secondary Grades 9–12

### Future Market

International schools and institutions operating under different educational curricula. Curriculum structures and academic configurations must therefore remain data-driven rather than hardcoded.

## 4. Academic Context & Addis Ababa 6-2-4 Assessment Template

The initial academic configuration follows the Ethiopian **6-2-4** General Education Curriculum Framework on **2 semesters** with dual **Ethiopian Calendar (EC)** and **Gregorian Calendar (GC)** display, plus grade-level student portal access configuration.

> **Mission-Critical Transcript Persistence:** Because the Grade 10 national exam was abolished under the 6-2-4 reform, Grade 9–11 academic history exists solely in school-held records until the Grade 12 ESSLCE, making durable persistence and verified backups non-negotiable.

### Validated Addis Ababa 6-2-4 Assessment Weighting Template

| Grade Tier | Continuous Assessment (CA) | Midterm Exam | Final Exam | Reporting & Promotion Rules |
| --- | --- | --- | --- | --- |
| **KG** | Descriptive / Skill-based | — | — | Rubric/descriptive progress reports; daily Digital Communication Book. |
| **Grades 1–4** | 90% *(includes midterm)* | Included in CA | 10% | 0–100% + A–F letter grade. Pass >= 50% (D). Fail 1–2 = supplementary exam; Fail 3+ = retention. |
| **Grades 5–6** | 80% *(includes midterm)* | Included in CA | 20% | Same as above + **Grade 6 Regional Primary Leaving Exam**. |
| **Grades 7–8** | 40% | 20% | 40% | Same as above + **Grade 8 Regional Middle School Leaving Exam**. |
| **Grades 9–11** | 40%–50% | 10%–20% | 40% | 0–100% + Semester Average + **Class Rank**. Standard pass >= 50% (private configurable to 60–65%); Honors >= 80% with no fails. |
| **Grade 12** | 30% | 20% | 50% | Internal marks + independent **National Digital ESSLCE**. |

## 5. Regulatory and Privacy Context (Proclamation No. 1321/2024)

- **No Minor Profiling (`STK-DEC-013`):** Automated behavioral or academic profiling of minors (under age 16) is permanently prohibited.
- **Human-in-the-Loop Mandate:** All AI features are strictly assistive (drafting, summarizing, Q&A); never autonomous (no auto-grading final exams, auto-retention, or auto-suspension).
- **Minor Consent & Data Sovereignty:** Minor data processing requires legally authorized guardian consent records; the stack must remain host-portable to local Ethiopian data centers if required by ECA directives.
- **Sensitive ID Protection:** Strict protection and role-based masking of sensitive student and guardian identifiers (e.g., 16-digit Fayda FAN).

For the full 4-tier AI privacy model, see [functional-requirements.md](../01-requirements/functional-requirements.md#5-four-tier-ai-privacy-model).

## 6. Development and Execution Model

The approved execution model consists of **3 developers + AI coding agents**, led by a Lead Architect under specification-driven governance (approved specs before implementation).

### 3-Developer Track Ownership

| Track | Primary Ownership | Core Modules |
| --- | --- | --- |
| **Track 1: Lead Architect + Core ERP** | System architecture, guideline docs, PR/ADR/migration reviews, Multi-Tenancy, Auth/RBAC, Academics & Grading, Exports. | `Tenancy`, `Auth/RBAC`, `Academics (6-2-4)`, `Admissions/Fayda`, `EMIS/NSID Exports` |
| **Track 2: Operations & Collaboration** | Finance/Verification, Lightweight HR & Transport, Collaboration Pillar, Web/Mobile UI delivery. | `Finance + Verification`, `HR`, `Transport`, `Communication Book`, `Messaging`, `Announcements` |
| **Track 3: Workflow & AI Intelligence** | Deterministic Workflow Engine, Telegram Bot, Background Jobs, Knowledge Repo, OCR Pipeline, AI Adapter. | `Workflow/Approvals`, `Telegram Adapter`, `OCR Ingestion`, `AI Assistant`, `Cost Governance` |

## 7. Architectural Direction

The approved architectural baseline is a **Modular Monolith** with asynchronous background job queues, event-driven workflow handlers, explicit module service interfaces, isolated external-service adapters, and strict multi-tenant data isolation.

For finalized architecture decisions, technology stack, and ADRs (`ADR-001`–`ADR-014`), see [phase-3-architecture-baseline.md](../03-system-architecture/phase-3-architecture-baseline.md).

## 8. Product Quality Objectives

1. Maintainability
2. Reliability
3. Scalability
4. Availability
5. Security
6. Performance
7. Usability
8. Interoperability
9. Portability
10. Data integrity and recoverability

Measurable targets (`NFR-001`–`NFR-010`) and constraints (`TC-001`–`TC-009`) are maintained in [non-functional-requirements.md](../01-requirements/non-functional-requirements.md).

## 9. Initial Release Direction & Related Docs

v1.0 prioritizes core ERP capabilities, essential collaboration features, deterministic workflows, and foundational AI assistance. Advanced collaboration, advanced AI agents, and commercial payment/SMS integrations are progressively deferred (see [functional-requirements.md](../01-requirements/functional-requirements.md#6-release-prioritization-moscow)).

### Related Documents

- [stakeholder-register.md](../01-requirements/stakeholder-register.md)
- [functional-requirements.md](../01-requirements/functional-requirements.md)
- [non-functional-requirements.md](../01-requirements/non-functional-requirements.md)
- [decision-log.md](../09-project-management/decision-log.md)
- [requirements-traceability-matrix.md](../09-project-management/requirements-traceability-matrix.md)
