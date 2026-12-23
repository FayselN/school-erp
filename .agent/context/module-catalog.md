# Context: Module Catalog (6 Domains, 18 Logical Modules)

**SSOT:** [`docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md`](../../docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md)  
**Last Updated:** 2026-12-23

| # | Module | Domain | Folder | v1.0 Status | Module Note |
| --- | --- | --- | --- | --- | --- |
| 1 | Student Management | 1. Core ERP | `students/` | MVP | [`../modules/students.md`](../modules/students.md) / [`admissions.md`](../modules/admissions.md) |
| 2 | Staff & HR Management | 1. Core ERP | `staff-hr/` | Lightweight MVP | — |
| 3 | Academic Management | 1. Core ERP | `academics/` | MVP | [`../modules/academics.md`](../modules/academics.md) |
| 4 | Attendance Management | 1. Core ERP | `attendance/` | MVP | [`../modules/attendance.md`](../modules/attendance.md) |
| 5 | Parent & Guardian Mgmt | 1. Core ERP | `guardians/` | MVP | See `admissions.md` |
| 6 | Financial Management | 1. Core ERP | `finance/` | MVP | [`../modules/finance.md`](../modules/finance.md) |
| 7 | Communication & Collab | 2. Ops & Collab | `collaboration/` | MVP | [`../modules/communication.md`](../modules/communication.md) |
| 8 | Events & Activities | 2. Ops & Collab | `events/` | v1.1+ | Deferred |
| 9 | Transport Management | 2. Ops & Collab | `transport/` | Lightweight MVP | — |
| 10 | Facilities & Resources | 2. Ops & Collab | `facilities/` | EMIS counts MVP (assets v1.1) | — |
| 11 | Org & Partnerships | 2. Ops & Collab | `partnerships/` | v1.1+ | Deferred |
| 12 | Knowledge Management | 3. Knowledge & AI | `knowledge/` | MVP | Owns authoritative `DocumentACL` |
| 13 | AI Intelligence & Asst | 3. Knowledge & AI | `ai-assistant/` | MVP (core) | Derived chunk index; 2-stage ACL |
| 14 | Workflow Automation | 4. Workflow & Int | `workflow/` | MVP | Emits events only |
| 15 | Notification & Integration | 4. Workflow & Int | `notifications/` | MVP | Telegram, verify adapter, delivery idempotency |
| 16 | IAM & Security Mgmt | 6. Platform Admin | `iam/` | MVP | [`../modules/iam.md`](../modules/iam.md) |
| 17 | Multi-Tenant Platform Admin | 6. Platform Admin | `tenancy/` | MVP | [`../modules/tenancy.md`](../modules/tenancy.md) |
| 18 | Reporting, Analytics & Compliance | 5. Reporting | `reporting/` | MVP | Read-only consumer; NSID/EMIS |
