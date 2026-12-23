# Phase 2 — Conceptual Domain Model and Business Rules

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Activity:** 2.3 — Conceptual Domain Model and Business Rules  
**Phase:** Phase 2 — System Analysis (Activity 2.3)  
**Version:** 1.3  
**Status:** APPROVED — FROZEN  
**Last Updated:** 2026-12-23

---

## 1. Domain and Module Map

The system contains six domains and 18 logical modules.

|Domain|Module|Logical Module|
|---|---|---|
|Core School Management|1|Student Management|
|Core School Management|2|Staff & HR Management|
|Core School Management|3|Academic Management|
|Core School Management|4|Attendance Management|
|Core School Management|5|Parent & Guardian Management|
|Core School Management|6|Financial Management|
|School Operations & Collaboration|7|Communication & Collaboration|
|School Operations & Collaboration|8|Events & Activities — v1.1+|
|School Operations & Collaboration|9|Transport Management|
|School Operations & Collaboration|10|Facilities & Resources|
|School Operations & Collaboration|11|Organization & Partnerships — v1.1+|
|Knowledge & AI Intelligence|12|Knowledge Management|
|Knowledge & AI Intelligence|13|AI Intelligence & Assistant|
|Workflow Automation & Integration|14|Workflow Automation|
|Workflow Automation & Integration|15|Notification & Integration|
|Platform Administration & Governance|16|Identity, Access & Security Management|
|Platform Administration & Governance|17|Multi-Tenant Platform Administration|
|Reporting, Analytics & Compliance|18|Reporting, Analytics & Government Compliance Management|

## 2. Entity Ownership by Module

### Domain 1 — Core School Management

**Module 1: Student Management**

Entities:

- `Student`

- `AdmissionApplication`

- `StudentEnrollment`

- `StudentExternalId`

- `StudentDisciplinaryRecord`

- `StudentDocument`

`Student` is the persistent school-specific identity.

`StudentEnrollment` tracks time-bound participation for an academic year, grade, and section.

`StudentExternalId` is generic and contains:

- `school_id`

- `student_id`

- `identifier_type`

- `identifier_value`

- `verification_status`

- `issuing_authority`

Examples include `FAYDA_FAN` / `NIDP` and `MOE_NSID` / `MOE`.

**Module 2: Staff & HR Management**

Entities:

- `StaffProfile`

- `Department`

- `StaffQualification`

- `StaffAttendance`

- `LeaveRequest`

Links to `TenantMembership` owned by Module 16.

**Module 3: Academic Management**

Entities:

- `AcademicYear`

- `Semester`

- `Division`

- `GradeLevel`

- `Section`

- `Subject`

- `AcademicAssignment`

- `GradingScale`

- `AssessmentComponent`

- `Assessment`

- `StudentMark`

- `SemesterRoster`

- `SupplementaryExam`

- `ExternalExamRecord`

- `TimetableSlot`

Grading chain:

`AssessmentComponent → Assessment → StudentMark`

The module owns academic assignments and authoritative `SemesterRoster` status.

**Module 4: Attendance Management**

Entities:

- `AttendanceSession`

- `AttendanceRecord`

- `AttendanceAuditLog`

`AttendanceSession` includes `session_type` (`DAILY` | `SUBJECT`), `section_id`, `academic_year_id`, `date`, `subject_id` (nullable for `DAILY`), and `period_id` (or `session_sequence` for double-period classes).

`AttendanceRecord` links to `StudentEnrollment`.

**Module 5: Parent & Guardian Management**

Entities:

- `GuardianProfile`

- `StudentGuardianLink`

- `GuardianConsentRecord`

`GuardianProfile` is school-scoped and may optionally link to a global `User` / `TenantMembership`.

Per-child access flags:

- `is_legal_guardian`

- `can_pickup`

- `receive_alerts`

- `portal_access`

**Module 6: Financial Management**

Entities:

- `FeeStructure`

- `StudentInvoice`

- `InvoiceLineItem`

- `PaymentSubmission`

- `VerifiedPayment`

- `PaymentAllocation`

- `FinancialLedgerEntry`

- `RefundRecord`

- `PaymentReversal`

- `FeeWaiverOrScholarship`

- `ExpenseRecord`

Supports monthly, quarterly, semester, and annual billing.

Payment submissions and verified payments are separate records. `PaymentAllocation` connects `VerifiedPayment` to `StudentInvoice` (`M:N`) across multiple invoices, billing cycles, or siblings.

`credit_balance` is derived from ledger entries and allocations.

### Domain 2 — School Operations & Collaboration

**Module 7: Communication & Collaboration**

Entities:

- `CommunicationBookEntry`

- `ConversationThread`

- `Message`

- `Announcement`

- `StaffChannel`

- `SharedTeachingResource`

Owns communication and collaboration records. Delegates delivery to Module 15.

**Module 8: Events & Activities — v1.1+**

Entities:

- `SchoolEvent`

- `EventParticipant`

- `EventConsent`

Consumes Student, Staff, and Facility references through read interfaces.

**Module 9: Transport Management**

Entities:

- `Vehicle`

- `BusRoute`

- `RouteStop`

- `StudentTransportAssignment`

- `TransportAttendance`

Reads pickup-authorized guardian relationships from Module 5.

**Module 10: Facilities & Resources**

Entities:

- `Facility`

- `EquipmentAsset`

- `MaintenanceRequest`

Tracks facilities, equipment, and WASH counts required for EMIS.

**Module 11: Organization & Partnerships — v1.1+**

Entities:

- `ExternalOrganization`

- `PartnershipMoU`

- `SponsorshipRecord`

Tracks NGOs, scholarship partners, and suppliers. Financial inflows and outflows are recorded in Module 6.

### Domain 3 — Knowledge & AI Intelligence

**Module 12: Knowledge Management**

Entities:

- `KnowledgeDocument`

- `DocumentVersion`

- `DocumentACL`

- `OcrIngestionJob`

Owns authoritative `DocumentACL` (`school_id`, `allowed_roles`, `allowed_departments`, `allowed_users`) and publication status.

Publication lifecycle:

`PENDING_REVIEW → PUBLISHED → ARCHIVED / DELETED`

**Module 13: AI Intelligence & Assistant**

Entities:

- `DocumentChunkIndex`

- `AiSession`

- `AiInteractionLog`

- `AiQuotaUsage`

- `AiApprovalDraft`

`DocumentChunkIndex` is a derived search index, not the authoritative permission source.

Every retrieval must be revalidated against Module 12's live `DocumentACL`.

### Domain 4 — Workflow Automation & Integration

**Module 14: Workflow Automation**

Entities:

- `WorkflowRule`

- `ApprovalRequest`

- `SubmissionVersion`

- `ApprovalHistory`

Owns deterministic rule evaluation and reusable versioned approval workflows.

Emits approval events and delegates asynchronous execution to shared background infrastructure.

**Module 15: Notification & Integration**

Entities:

- `Notification`

- `NotificationDeliveryLog`

- `TelegramAccountLink`

- `IntegrationAdapterConfig`

Delivery idempotency is enforced per:

`(notification_id, recipient_id, channel)`

### Domain 5 — Reporting, Analytics & Compliance

**Module 18: Reporting, Analytics & Government Compliance**

Entities:

- `ReportDefinition`

- `ExportTemplate`

- `ReportAccessPolicy`

- `ScheduledReportConfig`

- `ReportGenerationJob`

- `ReportExecutionHistory`

- `ComplianceExportPackage`

This is a process owner, not an authoritative business-data owner.

It consumes data from Modules 1, 2, 3, 4, 6, and 10 through defined read interfaces or derived read views.

It does not write to or duplicate authoritative business tables.

### Domain 6 — Platform Administration & Governance

**Module 16: Identity, Access & Security Management**

Entities:

- `User` — Global

- `Permission` — Global

- `PlatformRole` — Global

- `PlatformRoleAssignment` — Global

- `TenantMembership` — Tenant

- `TenantRole` — Tenant

- `UserRoleAssignment` — Tenant

- `SecurityAuditLog`

- `SupportAccessGrant`

Platform roles and tenant roles are separate.

Exceptional operator access requires a time-bound, audited `SupportAccessGrant`.

**Module 17: Multi-Tenant Platform Administration**

Entities:

- `SchoolTenant`

- `SchoolSettings`

- `TenantSubscription`

- `BackupVerificationLog`

Owns the root tenant isolation entity and tenant configuration.

## 3. Mandatory Business Rules and Invariants

These rules must be enforced in the domain and database layers, never solely in the UI.

### A. Multi-Tenancy, Identity and Authorization

**BR-001 — Scoped Multi-Tenancy and Isolation**

Every Tenant Entity and Tenant Relationship Entity must carry a mandatory `school_id`.

Foreign keys between tenant-owned records belonging to different schools are forbidden.

Global entities are excluded from `school_id` and may be referenced by multiple tenant memberships.

**BR-002 — Global Identity, Tenant-Scoped Roles**

A global `User` may hold multiple `TenantMembership` records across schools and multiple tenant role assignments within one school.

Permissions are evaluated strictly within the active `TenantMembership`.

**BR-003 — Composite Resource-Level and Platform Authorization**

Platform roles and tenant roles are strictly separated.

School-level authorization evaluates:

`TenantMembership + TenantRole/Permission + AcademicAssignment + Resource-Specific Rules`

An academic assignment does not automatically grant access to financial records, private guardian messages, other teachers' attendance, or school-wide settings.

**BR-004 — Audited Operator Separation**

Platform Operators have no default read access to tenant grades, messages, or sensitive `StudentExternalId` values.

Exceptional troubleshooting requires a time-bound, audited `SupportAccessGrant`.

### B. Student, Guardian and Compliance Rules

**BR-005 — Persistent Student vs. Enrollment History**

`Student` persists across academic years.

`StudentEnrollment` anchors each academic year's grade, section, attendance, and marks.

**BR-006 — Internal vs. Flexible Government ID Separation**

Internal `student_code` is the authoritative school identifier.

Government IDs are stored generically in `StudentExternalId`.

They:

- Must not be database primary keys.

- Must be encrypted at rest.

- Must be masked in non-admin views.

- Must have immutable access audit logging whenever unmasked or exported.

- Must follow retention rules aligned with ECA directives.

**BR-007 — Decoupled and Granular Guardian Access**

Student admission does not require an active guardian User account.

Per-child guardian flags are independent permissions:

- `is_legal_guardian`

- `can_pickup`

- `receive_alerts`

- `portal_access`

**BR-008 — Legal Compliance vs. Product Safety Policy**

Legal obligation:

Processing data for minors under 16 requires a linked `GuardianConsentRecord` and validated compliance with Proclamation No. 1321/2024.

Product safety policy:

Automated behavioral or academic profiling of minors is permanently prohibited across all modules, independently of external regulatory changes.

### C. Academic, Attendance, Financial and Reporting Rules

**BR-009 — Configurable KG–12 and Weighted Template Invariant**

Grade levels, divisions, student portal access, and grading scales are tenant-configurable data.

The 100% weight-sum invariant applies only to weighted numeric `AssessmentComponent` grading templates for Grades 1–12.

It does not restrict descriptive or rubric-based KG templates.

**BR-010 — Separated Roster Ownership, Approval and Publishing**

Module 3 owns `SemesterRoster` data and authoritative status:

`OPEN → PENDING_APPROVAL → APPROVED → PUBLISHED`

Audited reopening is supported.

Module 14 owns the approval workflow and emits approval events without directly mutating roster status.

Supplementary and national exam scores do not overwrite internal semester marks.

**BR-011 — Explicit Attendance Uniqueness and Recipient-Channel Idempotency**

Daily attendance session uniqueness:

`(school_id, section_id, date)`

Subject attendance session uniqueness:

`(school_id, section_id, date, subject_id, period_id)`

Where periods are not used, `session_sequence` is used instead.

Phase 3 SQL design must handle nullable `period_id` using `UNIQUE NULLS NOT DISTINCT` or partial unique indexes.

One attendance record is allowed per:

`(student_enrollment_id, attendance_session_id)`

Notification delivery idempotency is enforced per:

`(notification_id, recipient_id, channel)`

**BR-012 — Financial Ledger, Allocation and Reconciliation**

Payment transaction uniqueness:

`(school_id, provider_code, transaction_ref)`

`PaymentSubmission` and `VerifiedPayment` are separate records.

`submission_id` may be null for direct manual cash payments.

A `REJECTED` or `DISPUTED` submission must not create a `VerifiedPayment` or alter the ledger.

`PaymentAllocation` supports multiple invoices, billing cycles, and sibling students.

Refunds and reversals preserve immutable audit trails.

`credit_balance` is derived from ledger entries and allocations.

**BR-013 — Immutable Approval Versioning**

Every revision creates a new `SubmissionVersion`.

Approval locks the exact `approved_version_id`.

**BR-014 — Authoritative Reporting Source**

Module 18 must not write to or duplicate authoritative business tables.

EMIS and NSID exports consume source modules or derived read views.

### D. AI Security and External Isolation Rules

**BR-015 — Two-Stage Authoritative AI Authorization and Prompt-Injection Defense**

Stage 1: Pre-Retrieval Filter.

Vector search filters by `school_id` and indexed ACL metadata.

Stage 2: Authoritative Pre-LLM Revalidation.

Before any retrieved chunk or cached result reaches the LLM, the system revalidates against Module 12's live `DocumentACL` and `status = PUBLISHED`.

Deleted, unpublished, or revoked documents must be blocked.

OCR text must pass `PENDING_REVIEW` before indexing and must always be treated as untrusted data to prevent prompt injection.

**BR-016 — External Failure Isolation**

Outages in Telegram, transaction verification APIs, or AI/OCR providers must never block or roll back core ERP transactions.

## 4. Phase 3 Design Obligations

The following details require technical realization in Phase 3:

- Physical schema and composite tenant-scoped foreign keys.

- Attendance uniqueness constraints, including nullable period handling.

- Authorization enforcement and resource-level permission evaluation.

- Payment ledger and allocation constraints.

- Approval version persistence and exact-version locking.

- Live document ACL revalidation before LLM invocation.

- Derived search-index synchronization and purge behavior.

- Internal service interfaces and module ownership enforcement.

The conceptual model does not independently prescribe all physical database implementation choices.

**Baseline:** Approved Phase 2 v1.3.
---

## Related Documents

- [phase-2-system-analysis-baseline.md](phase-2-system-analysis-baseline.md)
- [business-process-flows.md](business-process-flows.md)
- [phase-3-architecture-baseline.md](../03-system-architecture/phase-3-architecture-baseline.md)
- [physical-database-design-and-migration.md](../04-system-design/database/physical-database-design-and-migration.md)
