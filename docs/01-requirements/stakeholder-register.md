# Stakeholder Register

**Project:** AI-Powered Multi-Tenant School Management, Collaboration, Knowledge Management & Intelligent Workflow Automation Platform  
**Phase:** Phase 1 — Requirements Engineering (Activities 1.1 v1.5 & 1.2 v1.1)  
**Version:** 1.5  
**Status:** APPROVED — FROZEN  
**Last Updated:** 2026-12-23

---

## 1. Platform Operations (Direct — v1)

| Stakeholder | v1 Status | Responsibilities & Interface |
| --- | --- | --- |
| **Platform Operator** | Direct (v1) | Tenant provisioning, strict tenant isolation, database backups, technical support, AI quota governance, and monitoring. Operated via CLI/scripts or minimal internal tooling in v1; organizationally and functionally distinct from school-level admins. |

## 2. Tier A: School Users (Direct — v1)

| Stakeholder | v1 Status | Responsibilities & Authorization Boundary |
| --- | --- | --- |
| **School Owner** | Include | Business oversight, enrollment metrics, and fee collection vs. arrears visibility. Can share one account with School Director in smaller schools. |
| **School Director / Principal** | Include | Daily academic/operational oversight, exam/roster approvals, and dynamic role delegation. |
| **School Admin / Registrar** | Include | Admissions, school settings, academic years, sections, user setup, facility records, Knowledge Base OCR review, and full visibility/export of restricted IDs (Fayda FAN). Absorbs IT duties if no IT staff exists. |
| **Academic Coordinator / Vice Director** | Dynamic (v1) | Optional role (common in high schools). Dynamically enabled and granted scoped academic permissions by the Director/Admin. |
| **Finance Officer** | Include (v1) | Fee structures, invoice tracking, and reviewing API-verified or manual payment records. Supports multi-duty assignment on a single account for smaller schools. |
| **Teacher** *(Unified Identity)* | Include (v1) | Single user identity holding configurable **Homeroom** (per section/academic year) and/or **Subject** assignments. Masked view of sensitive IDs (`************1234`). |
| **Parent / Guardian** | Include (v1) | Accesses permitted student information (Web/Mobile + linked Telegram alerts). Supports up to 2 legally authorized guardians recorded at registration, with ID-verified pickup authorization and separate minor consent records. |
| **Student** *(Configurable Grades)* | Include (v1) | Access is never hardcoded; configured per school using Ethiopian federal curriculum grade templates. |
| **School IT Support** | Dynamic (v1) | Optional role. Registered only if the school has dedicated technical staff; otherwise absorbed by School Admin. |
| **HR Officer** | Include (Lightweight v1) | Staff profiles, EMIS qualification categories, and basic attendance/leave tracking. |
| **Transport Coordinator** | Include (Lightweight v1) | Bus routes, vehicle/driver assignments, and student transport rosters linked to authorized pickup guardians. |

### Identity and Authorization Rules

- A teacher has one unified identity.
- One account can hold multiple duties.
- Homeroom and subject teaching assignments are configurable.
- Optional school roles are dynamically enabled.
- Sensitive student identifiers are masked for unauthorized roles.

## 3. Tier B: External Service Integrations (Active — v1)

| External Service | v1 Status | Role in v1 Architecture |
| --- | --- | --- |
| **Transaction Verification API** *(e.g., Check.et, Verify.ET)* | Active (Adapter) | Verifies bank/mobile money transfers (CBE, Telebirr, BOA, Dashen) against the school's receiving account and expected amount, preventing fake screenshots and duplicate receipts. |
| **Telegram Bot API** | Active (Primary Channel) | Near-$0 primary external notification channel (~90% pilot parent adoption) for real-time attendance, grade, fee, and announcement alerts. |
| **AI / LLM & OCR Inference Provider** | Active (Adapter) | Provider-agnostic adapter for photo-to-digital OCR ingestion, Knowledge Base Q&A, and assistive EN/AM drafting with mandatory PII protection. |

External integrations must be isolated behind interchangeable adapters. See [external-integrations-and-operations.md](../04-system-design/infrastructure/external-integrations-and-operations.md).

## 4. Tier C: Government, Regulatory & Indirect Stakeholders (No Login)

| Stakeholder | v1 Status | Role, Constraints & v1 Support |
| --- | --- | --- |
| **WEO / REB / MoE** | Indirect | Local/regional/national curriculum, academic calendar, and reporting oversight. |
| **EMIS** | Indirect (Export Support) | One-click Excel/CSV EMIS census exports covering enrollment, repeaters/dropouts, teacher qualifications, and lightweight **Facility & Resource Tracking** (classrooms, labs, libraries, computers, WASH). |
| **Fayda / NSID Processes** | Indirect (Export Support) | Optional 16-digit `fayda_fan` (Fayda Alias Number, not FIN), masked in teacher views, with admin-only **"Ready for NSID / MoE Upload"** Excel/CSV export and status tracking (`NSID Pending` / `NSID Linked`). |
| **Ethiopian Communications Authority (ECA)** | Regulatory Authority | Data controller/processor registration, children's data, and hosting compliance validated against Proclamation No. 1321/2024. |
| **NGOs & Scholarship Orgs** | Indirect (Records) | Structured records for sponsored students and grants/donations without external logins. |
| **Suppliers** | Indirect (Records) | Vendor/supplier directory records for procurement and expense logging without external logins. |
| **PTSA** | No v1 UI | Represented through existing Parent and Teacher accounts. |

## 5. Tier D: Deferred Stakeholders and Capabilities (v2+)

- **Full Super Admin Web Console** (v2 — CLI/minimal internal tooling in v1).
- **Library Management / Librarian** (v2 — `STK-DEC-016`).
- **Full Payment Gateways** *(Chapa, Telebirr, CBE Birr checkout/webhooks)* (v2 — replaced by Transaction Verification API in v1).
- **SMS Gateway Providers** (v2 — replaced by Telegram Bot + In-App in v1).
- **Biometric / Fingerprint Devices** (v2+ — hardware dependency and heightened biometric compliance).

## 6. Stakeholder Value Proposition Summary

- **Platform Operator:** Scripted multi-tenant provisioning, strict DB isolation, and adapter-isolated external services.
- **Owner & Director:** Live executive dashboards, intelligent approval workflows (exam papers, report cards), and dynamic role delegation.
- **Admin / Registrar & Academic Coordinator:** Automated admissions, Photo-to-Digital OCR Knowledge Base ingestion (with mandatory Ge'ez review), pre-loaded 6-2-4 weighting templates, and one-click NSID/EMIS exports.
- **Teacher:** Digital Communication Book for lower grades (KG–Grade 4), automated 6-2-4 roster math, digital exam approval routing, and human-in-the-loop EN/AM drafting.
- **Parent & Student:** Instant Telegram + In-App alerts (absences, daily notes, grades, fee reminders), frictionless fee verification, AI Policy Q&A, and policy-gated student portal.
- **Finance, HR & Transport:** Automated Transaction ID verification + scheduled billing/reminders; centralized EMIS staff qualifications; digital bus rosters linked to authorized pickup guardians.

## 7. Locked Stakeholder Decisions

All locked stakeholder decisions (`STK-DEC-001`–`STK-DEC-016`) are maintained authoritatively in [decision-log.md](../09-project-management/decision-log.md).

## 8. Related Documents

- [project-overview.md](../00-project-overview/project-overview.md)
- [decision-log.md](../09-project-management/decision-log.md)
- [open-questions.md](../09-project-management/open-questions.md) (`STK-OPEN-001`–`012`)
