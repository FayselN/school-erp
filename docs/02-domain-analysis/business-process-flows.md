# Phase 2 — Business Process Flows

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Activity:** 2.2 — Core Business Process Flows  
**Phase:** Phase 2 — System Analysis (Activity 2.2)  
**Version:** 1.3  
**Status:** APPROVED — FROZEN  
**Last Updated:** 2026-12-23

---

## BP-001: Student Admission and Granular Guardian Onboarding

### State Machine

`DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → ENROLLED`

Additional transitions:

- `CANCELLED` from Draft, Submitted, or Under Review.

- `TRANSFERRED_OUT` or `GRADUATED` from Enrolled.

The admission lifecycle is configurable per school.

### Main Flow

1. School Admin creates an `AdmissionApplication`.

2. Student Management checks for duplicate students using name and date of birth or `StudentExternalId`.

3. The system checks whether guardian phone/email information already exists within the tenant, allowing an existing guardian profile to be reused.

4. Parent & Guardian Management links one or more guardians through `StudentGuardianLink`.

5. Each guardian link has independent flags:

    - `is_legal_guardian`

    - `can_pickup`

    - `receive_alerts`

    - `portal_access`

6. A `GuardianConsentRecord` is linked where required for minors under 16.

7. After admission approval:

    - Internal `student_code` is generated.

    - Active `StudentEnrollment` is created for `(academic_year_id, grade_level_id, section_id)`.

    - Optional government identifiers are recorded (`StudentExternalId`, e.g., `FAYDA_FAN` / `MOE_NSID` with verification status).

    - `student.enrolled` is emitted.

8. Background processing generates a one-time Telegram onboarding token for guardians with `receive_alerts = true`.

### Alternative and Exception Flows

**Transfer-In**

The previous school and transfer certificate reference are recorded before enrollment.

**Cancelled Admission**

The application transitions to `CANCELLED`. No section seat or active student ID is consumed.

**Unverified or Offline Guardian**

A student may remain enrolled without an active guardian User account. `portal_access` remains disabled until verification is completed.

---

## BP-002: Attendance Recording, Corrections and Idempotent Alerts

### Main Flow

1. Teacher submits attendance for an `AttendanceSession` of type `DAILY` or `SUBJECT`.

2. Attendance records are saved against `StudentEnrollment`.

3. Unique session constraints prevent duplicate sessions and records.

4. Resubmission within the configurable editing window updates existing records.

5. Workflow Automation evaluates the school's alert policy.

6. The policy may notify guardians for absence only, or absence and lateness.

7. A configurable repeated-absence threshold may additionally notify the Homeroom Teacher and Director.

8. Notification records are created and dispatched through the notification infrastructure.

### Notification Idempotency

Delivery is tracked per:

`(notification_id, recipient_id, channel)`

This allows multiple guardians and channels to be tracked independently.

### Alternative and Exception Flows

**Post-Submission Correction**

- Teacher may edit within a configurable window.

- After the window closes, only authorized Director/Admin roles may edit.

- Corrections create immutable `AttendanceAuditLog` entries containing old status, new status, actor, and reason.

**No Telegram Account or API Outage**

- In-app notification succeeds independently.

- Missing Telegram links are skipped.

- Transient API failures are retried with exponential backoff.

- Exhausted retries move to the dead-letter queue.

---

## BP-003: Fee Payment Verification and Ledger Reconciliation

### Separated Lifecycles

**StudentInvoice**

`UNPAID → PARTIALLY_PAID → PAID`

Additional states:

- `OVERPAID`

- `VOID`

**PaymentSubmission**

`PENDING → VERIFIED | REJECTED | DISPUTED | REVERSED`

### One-Way Financial Flow

`PaymentSubmission → Verification → VerifiedPayment → PaymentAllocation → StudentInvoice`

### Main Flow

1. Parent submits a payment reference using `provider_code` and `transaction_ref`.

2. The system enforces uniqueness of:

    `(school_id, provider_code, transaction_ref)`

3. The transaction verification adapter is invoked asynchronously.

4. When verification succeeds:

    - `PaymentSubmission.status` becomes `VERIFIED`.

    - A linked `VerifiedPayment` is created.

    - `PaymentAllocation` records map funds to one or more invoices.

    - Immutable `FinancialLedgerEntry` records are posted.

5. Invoice status is derived from verified allocations.

6. Excess funds are derived as `credit_balance` and flagged for Finance Officer review.

### Alternative and Exception Flows

**Invalid or Mismatched Account**

- Submission becomes `REJECTED`.

- No `VerifiedPayment` is created.

- Ledger remains untouched.

- Parent receives a reason.

**Provider Timeout, Unsupported Bank or Conflict**

- Submission becomes `DISPUTED` or enters manual review.

- Finance Officer verifies the transaction against bank statements or slips.

**Direct Manual Cash Payment**

Finance Officer creates a `VerifiedPayment` directly with `submission_id = NULL`.

**Refunds and Reversals**

Handled using immutable `RefundRecord` and `PaymentReversal` records. Existing ledger records are not deleted.

---

## BP-004: Versioned Routine Academic Approval

### State Machine

`DRAFT → SUBMITTED → APPROVED | REVISION_REQUESTED | REJECTED`

A revision request allows a new version to be submitted.

### Main Flow

1. Teacher uploads the initial file.

2. An immutable `SubmissionVersion` is created with:

    - File URL.

    - Version number.

    - Submitter.

    - Submission timestamp.

3. An `ApprovalRequest` is created.

4. Workflow Automation routes the request to the Director or Academic Coordinator.

5. Every state transition is recorded in `ApprovalHistory`.

### Reviewer Decisions

**Approve**

The exact approved version is locked through `approved_version_id`.

**Request Revision**

A mandatory comment is saved. The teacher uploads a new version without overwriting the previous version.

**Reject**

A mandatory reason is saved and the request is closed.

---

## BP-005: Semester Roster Approval, Publishing and Controlled Reopening

### State Machine

`OPEN → PENDING_APPROVAL → APPROVED → PUBLISHED`

Controlled reopening:

`PUBLISHED → REOPENED → PENDING_APPROVAL`

### Ownership Split

**Academic Management — Module 3**

- Owns `SemesterRoster`.

- Validates completeness.

- Owns the authoritative roster status.

- Is the only module allowed to mutate `SemesterRoster.status`.

**Workflow Automation — Module 14**

- Owns approval request workflow.

- Emits approval events.

- Does not directly mutate roster status.

### Main Flow

1. Academic Management validates that all active enrollments have marks or an explicit `EXAM_ABSENT` or `EXCUSED` flag for required subjects.

2. It computes totals, A–F grades, ranks, promotion status, and Honors flags.

3. Workflow Automation creates an `ApprovalRequest`.

4. Teacher grade edits are locked while the roster is pending approval.

5. Director reviews and approves the request.

6. Workflow Automation emits the approval event.

7. Academic Management transitions the roster to `APPROVED`.

8. Director triggers immediate or scheduled publication.

9. Academic Management transitions the roster to `PUBLISHED`.

10. Background workers generate PDF report cards.

11. Notification & Integration dispatches in-app and Telegram alerts.

### Alternative and Exception Flows

**Post-Publication Correction**

- Only the Director can trigger reopening.

- A mandatory reason is required.

- Modified marks create immutable audit records.

- The roster must pass approval and publication again.

**Supplementary Exams**

Students failing one or two subjects may be flagged `SUPPLEMENTARY_ELIGIBLE`.

Supplementary marks are stored in `SupplementaryExam` and do not overwrite original semester scores.

---

## BP-006: OCR Ingestion and Two-Stage Permission-Filtered AI Q&A

### Document State Machine

`UPLOADED → OCR_PROCESSING → PENDING_REVIEW → PUBLISHED → ARCHIVED / DELETED`

### Main Flow

1. Admin uploads Tier 1 institutional document photos (no student PII) and assigns an authoritative `DocumentACL` (`school_id`, `allowed_roles`, optional `allowed_departments` or `allowed_users`).

2. Background workers invoke the OCR adapter.

3. Extracted text enters `PENDING_REVIEW`.

4. Admin reviews and corrects OCR errors, including Amharic Ge'ez/Fidel and English text.

5. Admin explicitly publishes the document.

6. Background workers create document chunks in `DocumentChunkIndex`.

7. Index entries include tenant and document references and ACL metadata.

8. ACL changes, archival, or deletion trigger index synchronization or purge jobs.

### Two-Stage Authorized AI Retrieval

**Stage 1 — Pre-Retrieval Filter**

Vector search filters using:

- `school_id`

- Indexed ACL metadata

**Stage 2 — Authoritative Pre-LLM Revalidation**

Before any retrieved chunk or cached result reaches the LLM, the system revalidates against Module 12's live:

- `DocumentACL`

- Publication status

Deleted, unpublished, or permission-revoked documents must be blocked.

### Prompt-Injection Defense and Grounding

- OCR chunks are treated as untrusted data.

- Retrieved text is wrapped in untrusted data blocks.

- Embedded instructions must not be executed.

- If no authorized content matches, the assistant explicitly states that the information is unavailable.

- Token usage is logged against tenant quotas.
---

## Related Documents

- [phase-2-system-analysis-baseline.md](phase-2-system-analysis-baseline.md)
- [conceptual-domain-model-and-business-rules.md](conceptual-domain-model-and-business-rules.md)
- [admissions-and-finance-api-spec.md](../04-system-design/backend/admissions-and-finance-api-spec.md)
