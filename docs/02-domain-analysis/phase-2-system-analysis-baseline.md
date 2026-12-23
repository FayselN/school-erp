# Phase 2: System Analysis — Master Baseline

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 2 — System Analysis (Activities 2.1, 2.2, 2.3)  
**Version:** 1.3  
**Status:** APPROVED — FROZEN (Consolidated & Reconciled — Supersedes all prior drafts)  
**Last Updated:** 2026-12-23  
**Baseline Dependency:** Phase 1 Requirements Engineering Baseline (Activities 1.1–1.6)

---

## 1. Purpose and Scope

Phase 2 establishes the system's actors, use cases, business processes, conceptual domain model, and mandatory business rules. These artifacts are analysis-level specifications, not standalone implementation specifications.

Before a major use case is implemented in Phase 5, it must be refined into a **ten-point implementation specification** aligned with Phase 3 API contracts and physical database design:

1. Trigger
2. Preconditions
3. Main flow
4. Alternative flows
5. Exception flows
6. Postconditions
7. Business rules
8. Authorization
9. Data entities
10. Acceptance criteria

## 2. Phase 2 Activities

| Activity | Description | Baseline Status |
| --- | --- | --- |
| 2.1 | Actor and Use Case Specification | Approved |
| 2.2 | Core Business Process Flows | Approved |
| 2.3 | Conceptual Domain Model and Business Rules | Approved |

## 3. Architectural and Scoping Foundations

### 3.1 Modular Monolith

All 18 logical modules across six business domains reside inside one Modular Monolith for v1 (not 18 separate microservices or databases):

- **ERP Modules:** Own authoritative school business data and enforce domain invariants.
- **Workflow Automation (Module 14):** Coordinates deterministic rule evaluation and reusable versioned approval workflows; emits events rather than directly modifying other modules' tables.
- **Shared Background Job Infrastructure:** Owns asynchronous execution, scheduling, retries, dead-letter queues, and worker monitoring across all 18 modules. Each owning module maintains its own domain-specific job record (e.g., `OcrIngestionJob`, `ReportGenerationJob`, `NotificationDeliveryLog`, `PaymentSubmission`).
- **Collaboration (Module 7):** Owns conversations, messages, announcements, communication books, and staff spaces; delegates channel delivery to Module 15.
- **Notification & Integration (Module 15):** Owns delivery and external integration adapters.
- **AI Intelligence (Module 13):** Performs two-stage permission-filtered retrieval, drafting, and OCR within strict security boundaries.
- **External Adapters:** Isolate Telegram, Transaction Verification APIs, and AI/OCR providers so external outages never block or corrupt core ERP state.

### 3.2 Three-Tier Entity Scoping

| Scope | `school_id` Rule | Examples |
| --- | --- | --- |
| **Global Entities** | No `school_id` | `User`, `Permission`, `PlatformRole`, `PlatformRoleAssignment`, global platform configuration |
| **Tenant Entities** | Mandatory `school_id` | `Student`, `StudentEnrollment`, `StaffProfile`, `AcademicYear`, `StudentInvoice`, `KnowledgeDocument` |
| **Tenant Relationship Entities** | Mandatory `school_id` (may reference Global Entities) | `TenantMembership`, `TenantRole`, `UserRoleAssignment`, `StudentGuardianLink` |

### 3.3 Cross-Module Ownership

Every tenant-owned entity has one owning module. Modules may write only to entities they own. Cross-module reads must occur through defined internal service interfaces. The Workflow Engine coordinates processes but does not directly mutate other modules' authoritative records.

## 4. Activity 2.1 — Actor Model and Use Case Catalogue (v1.0 MVP)

### 4.1 Actors

| Actor | Category | Core Goal & Interaction Boundary |
| --- | --- | --- |
| Platform Operator | Platform Ops | Provisions tenants, manages platform configurations, monitors health/backups, enforces AI quotas, and executes audited recovery via `PlatformRole`. |
| School Owner | School Leadership | Views high-level enrollment, financial collection vs. arrears, and operational dashboards. |
| School Director / Principal | School Leadership | Oversees daily operations, delegates dynamic roles, and approves exam papers, rosters, and controlled grade reopenings. |
| School Admin / Registrar | School Ops | Manages admissions, academic structure, staff/guardian records, facilities, Knowledge Base OCR, and NSID/EMIS exports. |
| Academic Coordinator *(Dynamic)* | School Ops | Configures 6-2-4 grading templates, teacher-section assignments, and reviews academic submissions when enabled. |
| Finance Officer | School Ops | Configures fee structures, generates invoices, manually verifies cash/slips, resolves payment exceptions, and reconciles ledgers. |
| HR Officer | School Ops | Maintains staff profiles, EMIS qualification categories, and staff attendance/leave records. |
| Transport Coordinator | School Ops | Manages bus routes, vehicles, drivers, and student transport rosters linked to pickup-authorized guardians. |
| Teacher *(Unified)* | Academic | Records attendance, enters assessments, logs Communication Book notes, submits exam papers for approval, and messages parents. |
| Parent / Guardian | Family | Views permitted student data, receives alerts, submits fee references, and queries school policies — scoped by per-child flags (`is_legal_guardian`, `can_pickup`, `receive_alerts`, `portal_access`). |
| Student *(Configurable)* | Academic | Views personal timetable, homework, exam schedules, and published report cards (only when enabled by school/grade policy). |
| External Systems *(Secondary)* | Integrations | Telegram Bot API, Transaction Verification API, and AI/OCR Inference Provider (all invoked via isolated adapters). |

### 4.2 Platform Operations — `UC-OPS`

| ID | Use Case | Primary Actor | Core Outcome | Traceability |
| --- | --- | --- | --- | --- |
| `UC-OPS-01` | Provision & Initialize School Tenant | Platform Operator | Creates isolated `school_id`, seeds default `school_settings`, default `TenantRole` templates, and Ethiopian 6-2-4 curriculum templates. | `FR-ERP-001`, `TC-002` |
| `UC-OPS-02` | Monitor Tenant Health, Backups & AI Quotas | Platform Operator | Verifies daily backups/restores, inspects dead-letter queues, and adjusts tenant AI rate/budget caps. | `FR-AI-008`, `NFR-004`, `NFR-010` |

### 4.3 School ERP — `UC-ERP`

| ID | Use Case | Primary Actor(s) | Core Outcome & Key Alternatives | Traceability |
| --- | --- | --- | --- | --- |
| `UC-ERP-01` | Manage Staff Accounts & Multi-Role Delegation | School Admin, Director | Assigns multiple `TenantRole`s to one `TenantMembership`; dynamically enables Academic Coordinator or IT Support. | `FR-ERP-002` |
| `UC-ERP-02` | Configure Academic Structure & Dual Calendar | School Admin, Coordinator | Configures divisions, grades, sections, EC/GC display, and grade-level student portal access. | `FR-ERP-003`, `FR-ERP-004` |
| `UC-ERP-03` | Assign Homeroom & Subject Teachers | School Admin, Coordinator | Creates `AcademicAssignment` records linking teachers to sections per academic year (Homeroom) and per subject/section (Subject). | `FR-ERP-005` |
| `UC-ERP-04` | Admit / Transfer Student & Link Guardians | School Admin / Registrar | Manages admission lifecycle (`DRAFT → ENROLLED`); links guardians with granular permissions; stores optional `StudentExternalId` (e.g., 16-digit Fayda FAN); handles duplicates, transfers, cancellations. | `FR-ERP-006`, `FR-WF-001` |
| `UC-ERP-05` | Record & Correct Attendance | Teacher, Director | Saves daily/subject attendance against `StudentEnrollment`; controlled post-submission corrections with immutable audit trail. | `FR-ERP-007`, `FR-WF-002` |
| `UC-ERP-06` | Enter Assessments & Manage Supplementary Exams | Teacher | Records KG rubrics or 6-2-4 CA/Midterm/Final marks; flags exam absences and supplementary (re-sit) eligibility. | `FR-ERP-007` |
| `UC-ERP-07` | Configure Fee Structures & Generate Invoices | Finance Officer | Defines fee items per grade/division across monthly, quarterly, semester, or annual cycles and generates student invoices. | `FR-ERP-008`, `FR-WF-003` |
| `UC-ERP-08` | Submit Digital Fee Payment Reference | Parent / Guardian | Submits bank/Telebirr Transaction ID against one or more open invoices for automated adapter verification. | `FR-ERP-008` |
| `UC-ERP-09` | Manually Verify Payments & Reconcile Exceptions | Finance Officer | Logs cash/bank slips manually; resolves `DISPUTED`/manual-review submissions, partial payments, overpayments, allocations, refunds, and reversals. | `FR-ERP-008` |
| `UC-ERP-10` | Manage Staff HR Records & Qualifications | HR Officer, Admin | Maintains staff profiles, EMIS qualification levels, and basic attendance/leave logs. | `FR-ERP-009` |
| `UC-ERP-11` | Manage School Transport & Pickup Rosters | Transport Coordinator | Manages routes, vehicles, drivers, and student assignments linked strictly to guardians with `can_pickup = true`. | `FR-ERP-009` |
| `UC-ERP-12` | Maintain School Facilities & Indirect Directories | School Admin | Tracks classrooms, labs, libraries, computers, WASH counts (for EMIS), plus NGO/supplier directories. | `FR-ERP-009` |
| `UC-ERP-13` | Export NSID & EMIS Compliance Packages | School Admin | Generates one-click `.xlsx`/`.csv` files for MoE NSID upload (with masked/unmasked RBAC and audit logging) and annual EMIS census. | `FR-ERP-010`, `FR-WF-006` |

### 4.4 Student Portal — `UC-STU`

| ID | Use Case | Primary Actor | Core Outcome | Traceability |
| --- | --- | --- | --- | --- |
| `UC-STU-01` | View Personal Timetable & Exam Schedule | Student *(Enabled Grades)* | Views read-only class timetable and upcoming exam dates in configured calendar (EC/GC). | `FR-ERP-003`, `FR-ERP-004` |
| `UC-STU-02` | View Homework & Published Report Cards | Student *(Enabled Grades)* | Accesses assigned homework/resources and downloads published semester report cards. | `FR-ERP-003`, `FR-WF-005` |

### 4.5 Collaboration, Workflow & AI — `UC-COL`, `UC-WF`, `UC-AI`

| ID | Use Case | Primary Actor(s) | Core Outcome | Traceability |
| --- | --- | --- | --- | --- |
| `UC-COL-01` | Log & View Digital Communication Book | Teacher, Parent | Daily remarks/homework for configurable lower grades (e.g., KG–4), synced to authorized guardians. | `FR-COL-001` |
| `UC-COL-02` | Exchange Parent–School Direct Messages | Parent, Teacher, Admin | Auditable in-platform threads scoped to authorized guardians and assigned staff without exposing personal phone numbers. | `FR-COL-002` |
| `UC-COL-03` | Publish Targeted Announcements | Director, Admin, Teacher | Broadcasts to school, division, grade, or section via In-App + Telegram. | `FR-COL-003` |
| `UC-COL-04` | Participate in Staff Spaces & Share Resources | Staff, Teachers | Internal staff-only channels and shared lesson-plan/worksheet repository. | `FR-COL-004`, `FR-COL-005` |
| `UC-WF-01` | Submit & Review Versioned Academic Approvals | Teacher, Director / Coord. | Routes exam papers/lesson plans through versioned approval states with full audit history. | `FR-WF-004` |
| `UC-WF-02` | Approve, Publish & Reopen Semester Rosters | Teacher, Director | Separates roster approval from report card publishing; supports audited reopening. | `FR-WF-005` |
| `UC-AI-01` | Digitize & Publish Knowledge Base Documents | School Admin | Photo-to-digital OCR → mandatory human review → ACL-tagged publication and index sync. | `FR-AI-001`, `FR-AI-002` |
| `UC-AI-02` | Query Permission-Filtered AI Assistant | Parent, Teacher, Admin | Two-stage ACL-filtered Q&A with citations, prompt-injection defense, and explicit "not found" handling. | `FR-AI-003`, `FR-AI-008`, `FR-AI-009` |
| `UC-AI-03` | Generate Human-Reviewed Content Drafts | Teacher, Admin | Generates English/Amharic draft notices or quiz templates requiring explicit human confirmation. | `FR-AI-004`, `FR-AI-008` |

## 5. Activity 2.2 — Business Process Catalogue (Summary)

The six hardened business process flows (`BP-001`–`BP-006`) cover student admission & guardian onboarding, attendance & idempotent alerts, fee payment verification & ledger reconciliation, versioned academic approvals, semester roster publishing/reopening, and OCR ingestion & two-stage AI Q&A.

- **Single Source of Truth:** [business-process-flows.md](business-process-flows.md)

## 6. Activity 2.3 — Conceptual Domain Model (Summary)

The conceptual domain model organizes the system into **six domains and 18 logical modules** (Modules 8 and 11 are v1.1+), three-tier entity ownership, and 16 mandatory business rules (`BR-001`–`BR-016`).

- **Single Source of Truth:** [conceptual-domain-model-and-business-rules.md](conceptual-domain-model-and-business-rules.md)

## 7. Phase 2 Exit Gate

Phase 2 is **closed and approved** at **v1.3**, locking:

- Complete actor model and granular use-case catalogue with Phase 1 traceability.
- Hardened business process flows and state machines (`BP-001`–`BP-006`).
- Six-domain, 18-module conceptual domain model and three-tier scoping model.
- Sixteen mandatory business rules (`BR-001`–`BR-016`).

**Baseline Rule:** Phase 3 design must preserve Phase 2's approved ownership boundaries, business invariants, and actor/use-case intent. Any change to an approved analysis decision must be explicitly documented and reviewed rather than silently introduced. See [phase-3-architecture-baseline.md](../03-system-architecture/phase-3-architecture-baseline.md).
