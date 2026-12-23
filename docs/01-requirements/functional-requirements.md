# Functional Requirements Specification

**Project:** AI-Powered Multi-Tenant School Management, Collaboration, Knowledge Management & Intelligent Workflow Automation Platform  
**Phase:** Phase 1 — Requirements Engineering (Activities 1.3–1.6)  
**Version:** 1.1  
**Status:** APPROVED — FROZEN  
**Last Updated:** 2026-12-23

---

## 1. School ERP Requirements (`FR-ERP`)

| ID | Requirement | Description |
| --- | --- | --- |
| `FR-ERP-001` | Tenant Provisioning & Isolation | Provision, configure, and initialize school tenants with strict data isolation between tenants. |
| `FR-ERP-002` | Multi-Role Identity & Dynamic Delegation | Single user account holds multiple roles simultaneously; Directors/Admins dynamically enable optional roles (Academic Coordinator, IT Support). |
| `FR-ERP-003` | Configurable Academic Hierarchy | Configure academic years, semesters, divisions, grade levels, sections, and grade-level student portal access. |
| `FR-ERP-004` | Dual Calendar Presentation | Render academic dates, schedules, and reports in EC, GC, or both per school configuration. |
| `FR-ERP-005` | Teacher Assignments | Assign Teachers as Homeroom Teacher (per academic year/section) and/or Subject Teacher (per subject/section). |
| `FR-ERP-006` | Admissions, Guardians & Fayda FAN | Generate unique internal Student ID separate from government IDs; record legally authorized guardians (distinguishing relationship, pickup authority, and minor consent); store optional 16-digit Fayda FAN with admin-only full visibility and masked non-admin views. |
| `FR-ERP-007` | Attendance & Grading | Daily/subject attendance, KG descriptive rubrics, configurable Addis Ababa 6-2-4 weighting templates, automated roster/rank calculations, promotion/honors rules, and independent Grade 6/8/12 external exam records. |
| `FR-ERP-008` | Finance & Payment Verification | Fee structures, invoicing, automated verification of parent-submitted transaction references (preventing duplicate reuse), and manual payment recording fallback. |
| `FR-ERP-009` | Lightweight HR, Transport & Facilities | Staff profiles and EMIS qualifications, school bus routes linked to authorized pickup guardians, school facility counts (for EMIS), and NGO/supplier directories. |
| `FR-ERP-010` | Government Exports | Authorized Admins export structured Excel/CSV packages for MoE NSID uploads and annual EMIS censuses. |

## 2. Collaboration Requirements (`FR-COL`)

| ID | Requirement | Description |
| --- | --- | --- |
| `FR-COL-001` | Digital Communication Book | Daily student remarks, behavior notes, and homework for configurable lower grades (e.g., KG–Grade 4). |
| `FR-COL-002` | Parent–School Direct Messaging | Structured, auditable in-platform messaging between authorized guardians and assigned staff. |
| `FR-COL-003` | Targeted Announcements | School-wide, division, grade, or section announcements via In-App and linked Telegram. |
| `FR-COL-004` | Staff Communication Spaces | Internal staff-only discussion channels isolated from parent/student views. |
| `FR-COL-005` | Teacher Resource & Lesson Sharing | Upload, organize, and share lesson plans, worksheets, and exam templates within the school. |
| `FR-COL-006` | Department-Level Coordination | Dedicated department spaces for syllabi, shared assessments, and pacing. |
| `FR-COL-007` | Institutional Document Collaboration | Collaborative drafting, commenting, and version control for institutional documents. |
| `FR-COL-008` | Staff Task Management | Assign operational/academic tasks with due dates, priority, and completion tracking. |
| `FR-COL-009` | Policy-Gated Student Collaboration | Moderated educational discussions and group assignment spaces where enabled by school policy. |

## 3. Workflow Automation Requirements (`FR-WF`)

| ID | Requirement | Description |
| --- | --- | --- |
| `FR-WF-001` | Automated Admissions Pipeline | Auto-generate internal Student ID, assign section, flag `NSID Pending` if FAN provided, and queue guardian onboarding notification. |
| `FR-WF-002` | Attendance & Absence Alerts | Automatically notify authorized guardians on *Absent*/*Late* and evaluate configurable repeated-absence thresholds. |
| `FR-WF-003` | Fee Billing & Reminder Cycles | Scheduled invoice generation, due-date reminders, and ledger updates upon verified payment. |
| `FR-WF-004` | Routine Academic Approvals | Route teacher-submitted exam papers/lesson plans to Director/Coordinator supporting *Approve*, *Request Revision (with comment)*, and *Reject*. |
| `FR-WF-005` | Report Card Lock & Publish | Lock grade edits on roster submission, route to Director for sign-off, and publish to authorized Parents/Students upon approval. |
| `FR-WF-006` | Scheduled Reporting | Auto-compile weekly attendance summaries, monthly fee arrears, and end-of-semester EMIS/NSID export packages. |

## 4. AI Intelligence Requirements (`FR-AI`)

| ID | Requirement | Description |
| --- | --- | --- |
| `FR-AI-001` | Permission-Aware Knowledge Repository | Manage school policies, calendars, and syllabi with tenant- and role-level access controls. |
| `FR-AI-002` | Photo-to-Digital OCR Ingestion | Digitize physical documents from photos with a mandatory Admin review-and-edit step before publishing (catching Amharic Ge'ez errors). |
| `FR-AI-003` | Centralized Role-Aware AI Assistant | Natural-language Q&A (EN/AM) scoped strictly to the user's authenticated role and authorized documents, with citations. |
| `FR-AI-004` | Assistive Content Drafting | Generate draft announcements, notices, and quiz templates (EN/AM) requiring explicit human confirmation before saving/sending. |
| `FR-AI-005` | Controlled Tool-Using AI Agents | Permission-checked read-only ERP queries by authorized staff; any write requires explicit human approval. |
| `FR-AI-006` | Multi-Step Task Assistance & Recommendations | Assistive multi-step operational preparation and non-binding recommendations. |
| `FR-AI-007` | AI-Assisted Reporting & Analytics | Natural-language summaries of aggregate school metrics from deterministic ERP queries. |
| `FR-AI-008` | AI Usage Monitoring & Cost Governance | Track token/request usage per tenant and user, enforce rate/budget caps, and log tool invocations. |
| `FR-AI-009` | 4-Tier AI Privacy & Data-Handling Model | Enforce the four-tier AI data-handling model defined in Section 5. |

## 5. Four-Tier AI Privacy Model

| Data Tier | Content Type | Allowed AI Processing Rule |
| --- | --- | --- |
| **Tier 1: Institutional / Non-PII** | Handbooks, fee policies, calendars, syllabi, anonymous aggregates. | Permitted on external or local LLMs; scoped by tenant and role ACLs. |
| **Tier 2: Tool-Mediated Student Data** | Authorized Teacher/Director querying a student's grades/attendance. | Direct identifiers replaced with ephemeral session tokens (pseudonymization) before external LLM calls; re-hydrated locally. |
| **Tier 3: High-Sensitivity / Regulated** | Raw Fayda FANs, guardian consent records, disciplinary/health notes. | **Never sent to external third-party LLM APIs.** Deterministic ERP views only. |
| **Tier 4: Prohibited Processing** | Behavioral scoring, predictive dropout profiling, autonomous decisions for minors (< 16). | **Strictly prohibited** across all external and local models (`STK-DEC-013`). |

## 6. Release Prioritization (MoSCoW)

| Priority | Target Release | Allocated Requirements |
| --- | --- | --- |
| **Must Have (M)** | **v1.0 MVP (Pilot Launch)** | **ERP:** `FR-ERP-001`–`010` (incl. HR/Transport/Facilities); **Collaboration:** `FR-COL-001`–`005`; **Workflow:** `FR-WF-001`–`006`; **AI:** `FR-AI-001`–`004`, `FR-AI-008`, `FR-AI-009`; **Quality & Delivery:** All `NFR-001`–`010`, Web App + Dedicated Mobile App. |
| **Should Have (S)** | **v1.1 (Fast Follow)** | `FR-COL-008` (Staff Task Management), `FR-AI-005` (Controlled Tool-Using ERP Read Agents), `FR-AI-007` (AI-Assisted Reporting & Analytics). |
| **Could Have (C)** | **v2.0 (Commercial Scale)** | `FR-COL-006` (Department Coordination), `FR-COL-007` (Institutional Doc Co-Editing), `FR-COL-009` (Policy-Gated Student Collaboration), `FR-AI-006` (Multi-Step Task Assistance). |
| **Won't Have (W)** | **Deferred (v2+)** | Full Super Admin Web Console, Library Management, Full Payment Gateways, Paid SMS Gateways, Biometric Devices, and Automated Minor Profiling *(permanently prohibited, not merely deferred)*. |

## 7. Related Documents

- [non-functional-requirements.md](non-functional-requirements.md)
- [project-overview.md](../00-project-overview/project-overview.md)
- [requirements-traceability-matrix.md](../09-project-management/requirements-traceability-matrix.md)
- [decision-log.md](../09-project-management/decision-log.md)
