# Phase 3 — Admissions, Enrollment & Finance API Specifications (Activity 3.3.3, Part 2)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 3 — System Design (Activity 3.3.3, Part 2: 3.3.3.3 & 3.3.3.6)  
**Version:** 1.3.2 (Consolidated Final Specification)  
**Status:** APPROVED — FROZEN  
**Last Updated:** 2026-12-23  
**Scope:** Student Admissions & Enrollment (Modules 1 & 5) and Finance — Payment Submissions, Verification & Allocations (Module 6)  
**Related Specs:** [api-and-integration-specifications.md](api-and-integration-specifications.md) (Part 1 global conventions & IAM/tenancy v1.4.7) · [DB-CHG-003-admissions-finance-schema.md](../database/DB-CHG-003-admissions-finance-schema.md) · [DB-CHG-007-v1.4.8-migration-specification.md](../database/DB-CHG-007-v1.4.8-migration-specification.md)

---

## 1. Financial Architecture, Database Prerequisites, Security & Concurrency Invariants

### 1.1 Unified 5-Stage Financial Lifecycle

Both electronic payment submissions and manual cash/bank payments follow one accounting lifecycle that strictly separates payer receipt from student invoice attribution:

1. **Submitted (`payment_submissions`):** Electronic payment reference submitted by a guardian or staff member (`PENDING`). Creates no financial balance and no student ledger credit.

2. **Verified (`verified_payments`):** Funds confirmed received by the school from `payer_guardian_id` (`status = 'ACTIVE'`, `allocated_amount_minor = 0`). Unallocated funds reside at the payer-payment level (`unallocated = verified_amount_minor - allocated_amount_minor`), never prematurely credited to a student ledger.

3. **Allocated (`payment_allocations`):** Assigns portions of an `ACTIVE` `verified_payments` record to payable `student_invoices` (supporting partial payments, multi-invoice settlement, and multi-sibling attribution). Allocation is the authoritative accounting event that:

    - Increments `verified_payments.allocated_amount_minor`.

    - Increments `student_invoices.paid_amount_minor` and updates `student_invoices.status` under the unified lifecycle policy (§1.4).

    - Appends an immutable `PAYMENT_CREDIT` (`direction = 'CREDIT'`) entry to `financial_ledger_entries` for each invoice's `student_id`.

4. **Full Reversal / Full Refund (**`payment_reversals` **+** `payment_allocation_reversals`**):** Full payment reversal or full refund only in v1.0 (partial allocation reversals and partial refunds are deferred to v1.1). Historical `verified_payments`, `payment_allocations`, and `financial_ledger_entries` rows are never deleted or modified. Active allocations are unwound via `payment_allocation_reversals` (bound declaratively to the same `verified_payment_id` and exact `allocated_amount_minor`), invoice balances and statuses are recalculated without overwriting terminal statuses (§1.4), offsetting `DEBIT` entries (`REVERSAL` or `REFUND`) are appended to each affected student's ledger, and any remaining unallocated balance is recorded explicitly in `payment_reversals.voided_unallocated_amount_minor`.

5. **Student Financial Ledger Sign Convention:** Every `financial_ledger_entries.amount_minor` is strictly positive (`CHECK (amount_minor > 0)`), paired with an explicit `direction` (`DEBIT | CREDIT`):

    - **DEBIT (increases balance owed):** `INVOICE_CHARGE`, `REVERSAL`, `REFUND`.

    - **CREDIT (decreases balance owed):** `PAYMENT_CREDIT`, `WAIVER`.

    - **Net Balance Formula:** $\text{outstandingBalanceMinor} = \sum \text{DEBIT} - \sum \text{CREDIT}$.

### 1.2 Database Engine Prerequisite & Native UUIDv7

- **Minimum Supported Database Version:** PostgreSQL 18.0 (matching the locked platform stack: NestJS 12 / Node.js 22.12+ LTS *(authoritative locked baseline; raw `revision-3.3-part2` text stated `Node.js 26 LTS` — tracked in [open-questions.md](../../09-project-management/open-questions.md))* / PostgreSQL 18 / Drizzle ORM).

- **UUID Generation Contract:** All `DEFAULT uuidv7()` column definitions in DB-CHG-003 rely on PostgreSQL 18's native built-in `uuidv7()` function.

### 1.3 ETB-Only Currency Policy & Minor-Unit Precision

Ethiopian Birr (`ETB`) is the sole supported financial currency in v1.0. Multi-currency accounting and exchange-rate conversions are out of scope.

- **Database-Level Enforcement (All 8 Financial Tables):** `currency_code CHAR(3) NOT NULL DEFAULT 'ETB' CHECK (currency_code = 'ETB')` is enforced on `fee_structures`, `student_invoices`, `payment_submissions`, `verified_payments`, `payment_allocations`, `payment_reversals`, `payment_allocation_reversals`, and `financial_ledger_entries`. (`financial_operation_idempotency` stores operation metadata only and carries no `currency_code` column.)

- **API & Adapter Enforcement:** All financial request DTOs require `"currencyCode": "ETB"` (`422 UNSUPPORTED_CURRENCY` otherwise). If `ITransactionVerificationAdapter.verify()` returns any currency other than `'ETB'`, the verification worker rejects automatic verification and transitions the submission to `MISMATCH`.

- **Integer Precision & Rounding:** All monetary amounts are stored as `BIGINT` minor units (santim; `100` minor units = `1.00 ETB`) and exchanged as `{ "amountMinor": <integer>, "currencyCode": "ETB" }`. Floating-point types are prohibited. Percentage calculations (discounts, waivers, penalties) use exact BigInt rational arithmetic rounded to the nearest single santim using Half-to-Even (Banker's Rounding). Installment splits assign any 1-santim remainder deterministically to the final installment.

### 1.4 Unified Invoice Lifecycle Policy

One invoice lifecycle policy applies identically across payment allocation, payment reversal, historical backfill, and Stage 4 reconciliation:

- **Payable / Active Statuses:** `UNPAID`, `PARTIALLY_PAID`, `PAID`.

- **Non-Active / Terminal Statuses:** `DRAFT`, `VOID`, `CANCELLED`.

- **Allocation Eligibility & Terminal Transition Guards:**

    - Payment allocations are strictly prohibited against `DRAFT`, `VOID`, and `CANCELLED` invoices (`422 INVOICE_NOT_PAYABLE` at API; enforced at DB level by `trg_pa_require_payable_invoice` acquiring `FOR SHARE` on `student_invoices`).

    - `student_invoices` enforces `chk_student_invoices_non_active_unpaid`: `CHECK (status NOT IN ('DRAFT', 'VOID', 'CANCELLED') OR paid_amount_minor = 0)`.

    - Complementary `BEFORE UPDATE OF status` trigger (`trg_si_block_terminal_with_allocations`) blocks transitioning an invoice to `DRAFT`, `VOID`, or `CANCELLED` whenever active (non-reversed) allocations exist, serializing concurrent allocation and void/cancel attempts.

- **Authoritative Status Calculation (Used Identically by Live Reversal, Backfill & Reconciliation):**
status = CASE
  WHEN status IN ('VOID', 'CANCELLED', 'DRAFT') THEN status
  WHEN new_paid = 0 THEN 'UNPAID'
  WHEN new_paid < total_amount_minor THEN 'PARTIALLY_PAID'
  ELSE 'PAID'
END

### 1.5 Canonical 7-Step Financial Lock Acquisition Hierarchy

All financial write paths must acquire locks in this strict global order to prevent deadlocks:

1. **Session & Auth Locks:** `FOR SHARE OF u, f` on `(public.users, public.refresh_token_families)`.

2. **Idempotency Reservation:** `public.financial_operation_idempotency` (`SET LOCAL lock_timeout = '3s'`).

3. **Submission Lock (when applicable):** `public.payment_submissions` (`FOR UPDATE`).

4. **Verified-Payment Lock:** `public.verified_payments` (`ORDER BY id ASC FOR UPDATE`).

5. **Original Allocation Locks (when applicable):** `public.payment_allocations` (`WHERE school_id = $1 AND verified_payment_id = $2 ORDER BY id ASC FOR UPDATE`).

6. **Invoice Locks:** `public.student_invoices` (`ORDER BY id ASC FOR UPDATE`).

7. **Ledger Counter Reservations:** `public.student_ledger_counters` atomic upsert executed in strict ascending `student_id` UUID order.

### 1.6 Append-Only Security Model, Role Separation & RLS Row-Lock Grant

> **Security Scope Statement:** The database triggers, RLS policies, and role grants prevent mutations by the application runtime role (`app_runtime`) and protect against ordinary application defects. They do not protect against the table owner (`app_owner`) or a PostgreSQL superuser; access to those identities must be governed via separate PAM and change-management controls.

- **Role Separation:**

    - `app_owner` (`NOLOGIN`) owns all four append-only financial tables (`financial_ledger_entries`, `payment_allocations`, `payment_reversals`, `payment_allocation_reversals`) and the `internal_migrations` schema. Only the controlled CI/CD migration identity (`app_migrator`) may assume `app_owner`.

    - `app_runtime` is strictly `NOSUPERUSER`, `NOBYPASSRLS`, not a member of `app_owner`, and holds zero `DELETE` or `TRUNCATE` privileges on financial tables.

    - Any `SECURITY DEFINER` function owned by `app_owner` must enforce `SET search_path = pg_catalog, pg_temp`, fully schema-qualified references, `REVOKE ALL FROM PUBLIC`, minimal `GRANT EXECUTE`, and explicit authorization checks.

- **Row-Locking Privilege & RLS Policy on** `payment_allocations`**:**

    - PostgreSQL requires `UPDATE` privilege and an `UPDATE` RLS policy to execute `SELECT ... FOR UPDATE`.

    - `GRANT UPDATE (id) ON public.payment_allocations TO app_runtime;` is granted strictly for row-locking capability, paired with `pol_pa_update_lock_only` (`FOR UPDATE TO app_runtime USING (school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid) WITH CHECK (false)`).

    - Runtime code cannot modify allocation data: `app_runtime` holds no `UPDATE` grant on data columns, `WITH CHECK (false)` rejects policy updates, and `trg_immutable_payment_allocations_ud` unconditionally raises an exception on every `UPDATE` or `DELETE` statement.

- **Verified-Payment Principal Immutability:** `trg_vp_immutable_principal` blocks any modification to `id`, `school_id`, `verified_amount_minor`, or `currency_code` after insert; `DELETE` and `TRUNCATE` are revoked and trigger-blocked.

### 1.7 Global Execution Pipeline & Idempotency Rules (Inherited from Part 1 v1.4.7)

- **Pipeline:** `JwtAuthGuard` (PostgreSQL primary check on `users` + `refresh_token_families`) → `TenantResolutionGuard` (`X-School-Id` via `auth.resolve_tenant_membership`) → `PermissionGuard` → `UnitOfWorkInterceptor` (`SELECT set_config('app.current_tenant_id', $1, true)`).

- **High-Risk Serialization:** Unmasked FAN reads and all financial write operations bypass permission caches, verify authoritative PostgreSQL permissions (R10), and acquire `FOR SHARE OF u, f` inside the final write transaction.

- **Idempotency Contract:** Scoped to `(school_id, principal_membership_id, operation_type, idempotency_key)` with RFC 8785 (JCS) SHA-256 `request_hash` over canonical body + HTTP method + normalized path + `operation_type` (+ `If-Match` when applicable). Sets `SET LOCAL lock_timeout = '3s'`; catches SQLSTATE `55P03`, explicitly rolls back, and returns `409 IDEMPOTENCY_REQUEST_IN_PROGRESS` (`Retry-After: 2`). Returns `409 IDEMPOTENCY_KEY_PAYLOAD_MISMATCH` on hash conflict. Persists canonical HTTP status and `response_json` atomically inside the mutation transaction (90-day payload retention; audit-aligned tombstone retention).

- **Dynamic ETags & Concealment:** Optimistic concurrency ETags derive from persisted integer `version` (`"admission-{version}"`). Cross-tenant or undiscoverable student/invoice/FAN lookups return `404 Not Found` (`application/problem+json` RFC 9457 with W3C `traceparent`/`traceId`).

## 2. Concurrency-Safe Student Ledger Sequencing

Every ledger write (`INVOICE_CHARGE`, `PAYMENT_CREDIT`, `WAIVER`, `REVERSAL`, `REFUND`) reserves contiguous, strictly unique per-student sequence numbers using one atomic upsert. Redundant `INSERT ... ON CONFLICT DO NOTHING` counter initialization during enrollment is prohibited.

-- [Parameterized Application Query]
-- $1 = school_id (UUID), $2 = student_id (UUID), $3 = entries_count (BIGINT >= 1)
INSERT INTO public.student_ledger_counters (school_id, student_id, last_sequence)
VALUES ($1, $2, $3)
ON CONFLICT (school_id, student_id)
DO UPDATE SET last_sequence = public.student_ledger_counters.last_sequence + EXCLUDED.last_sequence
RETURNING last_sequence;

- **Contiguous Range Assignment:** Count $N_s \ge 1$ entries needed per distinct `student_id`. Executing the upsert with `$3 = N_s` returns `last_sequence` $= M_s$; assign $[M_s - N_s + 1, \dots, M_s]$ sequentially to that student's entries.

- **Deadlock-Free Multi-Student Ordering:** Sort distinct `student_id` values in strict ascending UUID order before invoking the upsert.

- **Same-Transaction Atomicity & Uniqueness:** Sequence reservation and `INSERT INTO public.financial_ledger_entries` execute in the same transaction, backed by `uq_fin_ledger_student_seq UNIQUE (school_id, student_id, ledger_sequence)`.

## 3. Physical Schema DDL (`DB-CHG-003`)

The complete dependency-ordered PostgreSQL 18 DDL, table ownership register, new-column classification matrix, staged rollout, and cutover smoke tests for `DB-CHG-003` are maintained in [DB-CHG-003-admissions-finance-schema.md](../database/DB-CHG-003-admissions-finance-schema.md). For subsequent payment-allocation batch and security-bootstrap migrations, see [DB-CHG-007-v1.4.8-migration-specification.md](../database/DB-CHG-007-v1.4.8-migration-specification.md).

## 4. Revision 3.3.3.3 — Student Admissions & Enrollment Endpoints (Modules 1 & 5)

### 1. Create Student Admission Application

- **Method & Path:** `POST /api/v1/admissions`

- **Actors & Permissions:** School Admin, Registrar, Admissions Officer — `admissions.write` (+ `students.reinstate_expelled` when re-admitting an expelled student).

- **Headers:** Optional `Idempotency-Key: <uuid>` (scoped to `'ADMISSION_CREATE'`).

- **Request DTO:**
{
  "targetAcademicYearId": "01946a2b-1000-7000-8000-000000000010",
  "targetGradeLevelId": "01946a2b-1000-7000-8000-000000000020",
  "existingStudentId": null,
  "submitImmediately": true,
  "isTransfer": true,
  "previousSchool": "Bole Preparatory School",
  "confirmDistinctApplicant": false,
  "distinctApplicantReason": null,
  "applicant": {
    "firstName": "Hanna",
    "middleName": "Tadesse",
    "lastName": "Bekele",
    "dob": "2014-05-12",
    "gender": "FEMALE"
  },
  "primaryGuardian": {
    "fullName": "Tadesse Bekele",
    "phone": "+251911223344",
    "email": "tadesse.bekele@example.et",
    "relationshipType": "FATHER",
    "isLegalGuardian": true
  }
}

- **Validation &** `submitImmediately` **Contract:**

    - `targetAcademicYearId` must exist in `school_id` with `status IN ('PLANNING', 'OPEN_FOR_ENROLLMENT', 'ACTIVE')`; `targetGradeLevelId` must exist in `school_id`.

    - `existingStudentId != null`: must exist in `school_id` and not already be enrolled in `targetAcademicYearId` (`409 ALREADY_ENROLLED_IN_YEAR`).

    - `existingStudentId == null`: `applicant` (past `dob`, `gender: MALE | FEMALE`) and `primaryGuardian` (E.164 phone) required. `isTransfer = true` requires `previousSchool` (2–150 chars); `confirmDistinctApplicant = true` requires `distinctApplicantReason` (10–250 chars).

    - `submitImmediately: true` → persists `status = 'SUBMITTED'` + atomically inserts `admissions.application.submitted.v1` into `outbox_events`. `submitImmediately: false` → persists `status = 'DRAFT'`, zero outbox events.

- **Response (201 Created):** Returns dynamic header `ETag: "admission-1"` and the created `AdmissionApplication` mirroring committed `status`.

- **Errors:** `400`, `401`, `403` (`REINSTATEMENT_PERMISSION_REQUIRED`), `404` (`ACADEMIC_YEAR_NOT_FOUND`, `GRADE_LEVEL_NOT_FOUND`, `STUDENT_NOT_FOUND`), `409` (`DUPLICATE_ACTIVE_APPLICATION`, `POTENTIAL_DUPLICATE_APPLICANT`, `ALREADY_ENROLLED_IN_YEAR`, `IDEMPOTENCY_*`), `422` (`ACADEMIC_YEAR_CLOSED`, `TRANSFER_SCHOOL_REQUIRED`, `INVALID_DATE_OF_BIRTH`).

- **Transaction Boundary:** Active statuses (`DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `ENROLLED`) hold uniqueness; `REJECTED`/`CANCELLED` release it. Existing students enforced by `uq_admission_active_existing_student`. New applicants acquire `pg_advisory_xact_lock(hashtextextended(school_id || ':adm:' || target_academic_year_id || ':' || normalized_key, 0))` for soft duplicate check (overridable via `confirmDistinctApplicant = true` + audit log). Insert `admission_applications` (`version = 1`), `security_audit_logs`, optional `outbox_events`, optional idempotency response → commit.

### 2. Review / Transition Admission Application Status

- **Method & Path:** `PATCH /api/v1/admissions/:admissionId/status`

- **Actors & Permissions:** School Director, Academic Coordinator, Admissions Officer — `admissions.review` (`UNDER_REVIEW`, `APPROVED`, `REJECTED`); `admissions.write` (`DRAFT` → `SUBMITTED` or `CANCELLED`).

- **Headers:** Required `If-Match: "admission-{currentVersion}"`.

- **Request DTO:** `{ "status": "APPROVED", "decisionNotes": "Transfer transcript and birth certificate verified." }`

- **Validation:** Allowed: `DRAFT` → `SUBMITTED | CANCELLED`; `SUBMITTED` → `UNDER_REVIEW | APPROVED | REJECTED | CANCELLED` (single-step approval intentionally allowed); `UNDER_REVIEW` → `APPROVED | REJECTED | CANCELLED`. Disallowed: transitions out of `ENROLLED`, `REJECTED`, `CANCELLED`, or setting `ENROLLED` directly (`422 INVALID_STATUS_TRANSITION`). `decisionNotes` mandatory (5–500 chars) when `REJECTED` (`422 REJECTION_REASON_REQUIRED`).

- **Response (200 OK):** Updated `AdmissionApplication` with incremented `version` and dynamic header `ETag: "admission-{newVersion}"`.

- **Errors:** `400`, `401`, `403`, `404` (`ADMISSION_NOT_FOUND`), `409` (`ADMISSION_VERSION_CONFLICT`), `422` (`INVALID_STATUS_TRANSITION`, `REJECTION_REASON_REQUIRED`), `428` (`PRECONDITION_REQUIRED`).

- **Transaction Boundary:** Lock `admission_applications` (`FOR UPDATE`) → verify `If-Match` → validate transition → update `status`, `reviewed_by_membership_id`, `decision_notes`, `version = version + 1` → `security_audit_logs` + `outbox_events` (`admissions.application.status_changed.v1`) → commit.

### 3. Enroll Approved Student into Academic Year, Grade & Section

- **Method & Path:** `POST /api/v1/admissions/:admissionId/enroll`

- **Actors & Permissions:** School Admin, Registrar — `students.enroll` (+ `fan.write` if `externalIdentifiers` is non-empty).

- **Headers:** Required `Idempotency-Key: <uuid>` (checked **before** `If-Match` for response-loss retry recovery) and `If-Match: "admission-{currentVersion}"`.

- **Request DTO:**
{
  "sectionId": "01946a2b-1000-7000-8000-000000000030",
  "studentCode": "AMA-2026-0412",
  "guardianLinks": [
    {
      "existingGuardianId": null,
      "fullName": "Tadesse Bekele",
      "phone": "+251911223344",
      "email": "tadesse.bekele@example.et",
      "relationshipType": "FATHER",
      "isLegalGuardian": true,
      "canPickup": true,
      "receiveAlerts": true,
      "portalAccess": true,
      "updateExistingGuardianContact": false
    }
  ],
  "externalIdentifiers": [
    {
      "identifierType": "FAYDA_FAN",
      "value": "1234567890123456",
      "issuingAuthority": "NIDP_ETHIOPIA"
    }
  ]
}

- **Validation:** `academic_years.status IN ('OPEN_FOR_ENROLLMENT', 'ACTIVE')`; `sectionId` belongs to `(school_id, target_academic_year_id, target_grade_level_id)`; `studentCode` optional (3–32 chars; auto-allocated via `school_student_code_counters` if omitted); `guardianLinks` 1–5 items with E.164 phone; `externalIdentifiers` 0–2 top-level items, max 1 per `identifierType` (`FAYDA_FAN`: `^[0-9]{16}$`; `MOE_NSID`: trimmed uppercase `^[A-Z]{2,4}[0-9]{8,14}$`), never replacing an existing active identifier (`409 IDENTIFIER_TYPE_ALREADY_EXISTS`).

- **Response (201 Created):** Dynamic `ETag: "admission-{newVersion}"` + `{ admissionId, admissionStatus: "ENROLLED", admissionVersion, student, enrollment, externalIdentifiers (masked) }`.

- **Errors:** `400`, `401`, `403`, `404` (`ADMISSION_NOT_FOUND`, `SECTION_NOT_FOUND`, `GUARDIAN_NOT_FOUND`), `409` (`ADMISSION_VERSION_CONFLICT`, `STUDENT_CODE_EXISTS`, `ALREADY_ENROLLED_IN_YEAR`, `AMBIGUOUS_GUARDIAN_MATCH`, `IDENTIFIER_TYPE_ALREADY_EXISTS`, `DUPLICATE_EXTERNAL_IDENTIFIER`, `IDEMPOTENCY_*`), `422` (`ADMISSION_NOT_APPROVED`, `ACADEMIC_YEAR_CLOSED_FOR_ENROLLMENT`, `SECTION_GRADE_MISMATCH`, `DUPLICATE_IDENTIFIER_TYPE_IN_REQUEST`, `INVALID_FAYDA_FAN_FORMAT`, `INVALID_MOE_NSID_FORMAT`), `428`, `500` (`ENCRYPTION_NONCE_EXHAUSTED`).

- **Transaction Boundary:**

    1. Reserve `Idempotency-Key` (`'ADMISSION_ENROLL'`, `SET LOCAL lock_timeout = '3s'`) in `admission_operation_idempotency` before checking `If-Match`.

    2. Lock `admission_applications` (`FOR UPDATE`), verify `If-Match` and `status = 'APPROVED'`.

    3. Lock `academic_years` (`FOR SHARE`) verifying `status IN ('OPEN_FOR_ENROLLMENT', 'ACTIVE')` and verify `sections`.

    4. Create/reactivate `students` (using atomic `school_student_code_counters` upsert with 10-attempt `SAVEPOINT` collision-skip if `studentCode` omitted; `student_ledger_counters` is **not** pre-initialized here).

    5. Insert `student_enrollments` (`UNIQUE (school_id, student_id, academic_year_id)`).

    6. Resolve `guardianLinks`: exact single match by phone/email reuses profile (updating contact fields only when `updateExistingGuardianContact = true`); no match inserts new; phone matching Guardian A while email matches Guardian B (`A.id <> B.id`) aborts with `409 AMBIGUOUS_GUARDIAN_MATCH`. Upsert `student_guardian_links` without deleting existing links.

    7. For each `externalIdentifiers` item (`identifierType ASC`): `pg_advisory_xact_lock` → dual-key HMAC duplicate check → AES-256-GCM encrypt (key_id, CSPRNG 96-bit IV, AAD) → insert with 3-attempt `SAVEPOINT` retry on `uq_external_id_key_iv` (full rollback + CRITICAL alert + `500 ENCRYPTION_NONCE_EXHAUSTED` on exhaustion).

    8. Update `admission_applications` (`status = 'ENROLLED'`, `student_id`, `version = version + 1`), insert `security_audit_logs` + `outbox_events` (`students.enrolled.v1`), persist 201 response → commit.

### 4. Register Student External Identifier (Creation-Only)

- **Method & Path:** `POST /api/v1/students/:studentId/external-ids`

- **Actors & Permissions:** School Admin, Registrar — `fan.write`.

- **Headers:** Required `Idempotency-Key: <uuid>` (`'EXTERNAL_ID_CREATE'`).

- **Request / Response (201 Created):** `{ identifierType, value, issuingAuthority }` → `{ id, studentId, identifierType, maskedValue, isActive: true, verificationStatus: "NSID_PENDING", issuingAuthority, createdAt }`.

- **Errors:** `400`, `401`, `403`, `404` (`STUDENT_NOT_FOUND`), `409` (`IDENTIFIER_TYPE_ALREADY_EXISTS`, `DUPLICATE_EXTERNAL_IDENTIFIER`, `IDEMPOTENCY_*`), `422` (`INVALID_FAYDA_FAN_FORMAT`, `INVALID_MOE_NSID_FORMAT`), `500` (`ENCRYPTION_NONCE_EXHAUSTED`).

- **Transaction Boundary:** Reserve `Idempotency-Key` → lock `students` (`FOR SHARE`) → `pg_advisory_xact_lock` on `(school_id, identifier_type, normalized_value)` → dual-key HMAC duplicate check across active rows → AES-256-GCM encrypt & insert with 3-attempt `SAVEPOINT` retry on `uq_external_id_key_iv` → `security_audit_logs` (`EXTERNAL_ID_REGISTERED`, last4 only) → persist 201 response → commit.

### 5. Rotate / Replace Active Student External Identifier

- **Method & Path:** `POST /api/v1/students/:studentId/external-ids/:externalId/rotate`

- **Actors & Permissions:** School Admin, Registrar — `fan.write` (authoritative PostgreSQL check + `FOR SHARE OF u, f`).

- **Headers:** Required `Idempotency-Key: <uuid>` (`'EXTERNAL_ID_ROTATE'`).

- **Request / Response (201 Created):** `{ newValue, issuingAuthority, rotationReason (10–300 chars) }` → `{ id, supersededIdentifierId, studentId, identifierType, maskedValue, isActive: true, verificationStatus: "NSID_PENDING", createdAt }`.

- **Errors:** `400`, `401`, `403`, `404` (`EXTERNAL_ID_NOT_FOUND`), `409` (`EXTERNAL_ID_ALREADY_SUPERSEDED`, `DUPLICATE_EXTERNAL_IDENTIFIER`, `IDEMPOTENCY_*`), `422` (`IDENTICAL_ROTATION_VALUE`, `INVALID_*_FORMAT`), `500` (`ENCRYPTION_NONCE_EXHAUSTED`).

- **Transaction Boundary:** `FOR SHARE OF u, f` → reserve `Idempotency-Key` → lock target row (`FOR UPDATE`, verify `is_active = true`) → advisory lock & dual-key HMAC duplicate check for `newValue` → set old row `is_active = false, superseded_at = NOW()` (retaining ciphertext untouched) → insert new active row (3-attempt `SAVEPOINT` nonce retry) → set old row `superseded_by_id = new_id` → `security_audit_logs` (`EXTERNAL_ID_ROTATED`, last4 only) → persist 201 response → commit.

### 6. Retrieve Student External Identifiers (Masked & Audited Unmasked)

- **Method & Path:** `GET /api/v1/students/:studentId/external-ids?unmask=false&includeHistory=false`

- **Actors & Permissions:** Registrar, School Admin, Authorized Teacher/Guardian — `students.read` (`unmask=false`); `fan.view_unmasked` (`unmask=true`, authoritative PostgreSQL check). Historical records are always masked. Optional/policy-required header `X-Access-Reason` (5–200 chars).

- **Authorization:** Linked guardians (`portal_access = true`) and assigned teachers (`AcademicAssignment`) may only read masked active identifiers (`unmask=true` returns `403 UNMASK_PERMISSION_DENIED`; unauthorized student lookups return `404`).

- **Transaction Boundary:** `unmask=false`: short RLS read. `unmask=true`: `FOR SHARE OF u, f` → verify authoritative `fan.view_unmasked` → decrypt active rows verifying AES-256-GCM tag & AAD → insert `security_audit_logs` (`FAN_UNMASKED_VIEW`, never storing plaintext) → commit before emitting response.

## 5. Revision 3.3.3.6 — Finance Endpoints (Module 6)

### 1. Submit Electronic Payment Reference for Verification

- **Method & Path:** `POST /api/v1/finance/payment-submissions`

- **Actors & Permissions:** Guardian (`portal_access = true`), Finance Officer, School Admin — `finance.submissions.create`.

- **Headers:** Required `Idempotency-Key: <uuid>` (`'PAYMENT_SUBMISSION'`).

- **Request DTO:**
{
  "guardianId": "01946a2b-6000-7000-8000-000000000001",
  "providerCode": "TELEBIRR",
  "transactionRef": "BL98X7Y21Z",
  "claimedAmount": { "amountMinor": 450000, "currencyCode": "ETB" },
  "intendedInvoiceIds": ["01946a2b-7000-7000-8000-000000000001"],
  "receiptAttachmentId": "01946a2b-d000-7000-8000-000000000001"
}

- **Validation:** Active `providerCode`; ref normalized via Module 15 registry (persisting `transaction_ref_raw` and `transaction_ref_normalized`); `amountMinor` `1..9,000,000,000,000`; `currencyCode === "ETB"`; `intendedInvoiceIds` optional advisory hints (max 20); `uq_payment_submission_active_ref` (`WHERE status <> 'REJECTED'`) allows re-submission after rejection. Guardians may only submit for their own `GuardianProfile` and linked students' invoices.

- **Response (202 Accepted):** `{ submissionId, jobId, status: "PENDING", providerCode, transactionRef, claimedAmount, statusUrl, submittedAt }`.

- **Errors:** `400`, `401`, `403`, `404` (`GUARDIAN_NOT_FOUND`, `INVOICE_NOT_FOUND`, `ATTACHMENT_NOT_FOUND`), `409` (`DUPLICATE_TRANSACTION_REF`, `ATTACHMENT_ALREADY_USED`, `IDEMPOTENCY_*`), `422` (`INVALID_AMOUNT`, `UNSUPPORTED_CURRENCY`, `UNSUPPORTED_PROVIDER`, `ATTACHMENT_NOT_READY`, `INVALID_ATTACHMENT_PURPOSE`).

- **Transaction Boundary (8-Step Atomic Order):**

    1. `FOR SHARE OF u, f` + authoritative permission check + reserve `Idempotency-Key` (`SET LOCAL lock_timeout = '3s'`).

    2. Generate stable `submissionId` (UUIDv7).

    3. Insert `payment_submissions` (`id = submissionId`, `status = 'PENDING'`, `currency_code = 'ETB'`, `receipt_attachment_id`).

    4. If `receiptAttachmentId` non-null: lock `file_attachments` (`FOR UPDATE`), verify `school_id`, `upload_status = 'UPLOADED'`, `purpose = 'PAYMENT_RECEIPT'`, caller ownership (or Finance staff), and `attached_to_entity_type IS NULL AND attached_to_entity_id IS NULL`; bind `attached_to_entity_type = 'PAYMENT_SUBMISSION', attached_to_entity_id = submissionId`.

    5. Insert `background_jobs` (`QUEUED`, R4 lease fields).

    6. Insert `outbox_events` (`finance.payment_submission.created.v1` with `traceparent`).

    7. Persist canonical 202 response in `financial_operation_idempotency`.

    8. Commit atomically.

- **Worker Verification Contract:** Worker claims job via R4 lease/fencing, calls `ITransactionVerificationAdapter.verify()` outside any open DB transaction, then opens final tx: `SELECT status FROM public.school_tenants WHERE id = $1 FOR SHARE` → lock `payment_submissions` (`FOR UPDATE`). If `status <> 'PENDING'`, log no-op and complete job. If `PENDING` and `MATCHED` with `ETB` and exact amount: set `VERIFIED`, insert `verified_payments` (`status = 'ACTIVE'`, `payment_method = 'ELECTRONIC'`, `allocated_amount_minor = 0`, no ledger write yet), write audit + outbox (`finance.payment.verified.v1`), complete job (fenced), commit. Non-ETB or amount variance → `MISMATCH`; `NOT_FOUND`/exhausted retries → `MANUAL_REVIEW_REQUIRED`.

### 2. Record Manual Cash / Direct Bank Payment (Verified Unallocated)

- **Method & Path:** `POST /api/v1/finance/payments/manual`

- **Actors & Permissions:** Finance Officer, School Bursar — `finance.payments.verify` (authoritative PostgreSQL check).

- **Headers:** Required `Idempotency-Key: <uuid>` (`'MANUAL_PAYMENT'`).

- **Request / Response (201 Created):** `{ payerGuardianId, paymentMethod: "CASH" | "BANK_SLIP" | "CHECK", receiptRef, verifiedAmount: { amountMinor, currencyCode: "ETB" }, receivedAt, notes }` → `{ verifiedPaymentId, submissionId: null, status: "ACTIVE", payerGuardianId, paymentMethod, receiptRef, verifiedAmount, allocatedAmount (0), unallocatedAmount, receivedAt, recordedAt }`.

- **Errors:** `400`, `401`, `403`, `404` (`GUARDIAN_NOT_FOUND`), `409` (`DUPLICATE_RECEIPT_REF`, `IDEMPOTENCY_*`), `422` (`INVALID_AMOUNT`, `UNSUPPORTED_CURRENCY`, `FUTURE_RECEIVED_AT`).

- **Transaction Boundary:** `FOR SHARE OF u, f` → reserve `Idempotency-Key` → insert `verified_payments` (`allocated_amount_minor = 0`) → audit + outbox (`finance.payment.verified.v1`) → store 201 response → commit. (No ledger write until allocated.)

### 3. Manually Verify or Reject a Payment Submission

- **Method & Path:** `POST /api/v1/finance/payment-submissions/:submissionId/manual-verify`

- **Actors & Permissions:** Finance Officer, School Bursar — `finance.payments.verify` (authoritative PostgreSQL check).

- **Headers:** Required `Idempotency-Key: <uuid>` (`'SUBMISSION_MANUAL_VERIFY'`).

- **Request / Response (200 OK):** `{ decision: "VERIFIED" | "REJECTED", verifiedAmount, acknowledgeAmountVariance, varianceReason, receivedAt, reviewNotes }` → `{ submissionId, submissionStatus, verifiedPaymentId, verifiedAmount, unallocatedAmount, reviewedAt }`.

- **Validation:** `VERIFIED` requires positive ETB amount (variance from `claimed_amount_minor` requires `acknowledgeAmountVariance = true` + `varianceReason` 10–500 chars); `REJECTED` requires `reviewNotes` (10–500 chars).

- **Errors:** `400`, `401`, `403`, `404` (`SUBMISSION_NOT_FOUND`), `409` (`SUBMISSION_ALREADY_TERMINAL`, `IDEMPOTENCY_*`), `422` (`UNSUPPORTED_CURRENCY`, `AMOUNT_VARIANCE_UNACKNOWLEDGED`, `INVALID_AMOUNT`, `REJECTION_REASON_REQUIRED`).

- **Transaction Boundary:** `FOR SHARE OF u, f` → reserve `Idempotency-Key` → lock `payment_submissions` (`FOR UPDATE`, verify `status IN ('PENDING', 'MANUAL_REVIEW_REQUIRED', 'MISMATCH')`) → if `VERIFIED`, insert `verified_payments` (`allocated_amount_minor = 0`, `payment_method = 'ELECTRONIC'`, protected by `uq_verified_payment_submission`) → update `payment_submissions.status` → audit + outbox → store 200 response → commit.

### 4. Allocate Verified Payment Across Student Invoices

- **Method & Path:** `POST /api/v1/finance/allocations`

- **Actors & Permissions:** Finance Officer, School Bursar — `finance.allocations.write` (authoritative PostgreSQL check).

- **Headers:** Required `Idempotency-Key: <uuid>` (`'PAYMENT_ALLOCATION'`).

- **Request DTO:** `{ verifiedPaymentId, allocations: [{ invoiceId, amount: { amountMinor, currencyCode: "ETB" } }] }` (1–50 items, unique `invoiceId` per request).

- **Validation:** `verified_payments.status = 'ACTIVE'`; batch sum <= unallocated balance; each invoice `status IN ('UNPAID', 'PARTIALLY_PAID')` (enforced by API + `trg_pa_require_payable_invoice`) and allocation $\le (\text{total} - \text{paid})$.

- **Response (201 Created):** `{ verifiedPaymentId, remainingUnallocatedAmount, allocations: [{ allocationId, invoiceId, studentId, allocatedAmount, invoicePaidAmount, invoiceStatus }] }`.

- **Errors:** `400`, `401`, `403`, `404` (`VERIFIED_PAYMENT_NOT_FOUND`, `INVOICE_NOT_FOUND`), `409` (`IDEMPOTENCY_*`), `422` (`PAYMENT_NOT_ALLOCATABLE`, `EXCEEDS_AVAILABLE_BALANCE`, `EXCEEDS_INVOICE_BALANCE`, `UNSUPPORTED_CURRENCY`, `INVOICE_NOT_PAYABLE`).

- **Transaction Boundary (Canonical 7-Step Lock Order):**

    1. `FOR SHARE OF u, f` + authoritative permission check → reserve `Idempotency-Key`.

    2. Lock `verified_payments` (`FOR UPDATE`, verify `ACTIVE` & `ETB`).

    3. Lock target `student_invoices` (`ORDER BY id ASC FOR UPDATE`, verify payable & balances).

    4. Group by `student_id`, sort ascending, execute atomic `student_ledger_counters` upsert (§2).

    5. Insert `payment_allocations`, increment `verified_payments.allocated_amount_minor`, increment each `student_invoices.paid_amount_minor` and update `status` (§1.4), append `PAYMENT_CREDIT` (`CREDIT`) ledger entries.

    6. Insert `security_audit_logs` + `outbox_events` (`finance.payment.allocated.v1`), store 201 response → commit.

### 5. Full Reversal or Full Refund of a Verified Payment

- **Method & Path:** `POST /api/v1/finance/payments/:verifiedPaymentId/reverse`

- **Actors & Permissions:** Finance Director, School Bursar — `finance.payments.reverse` (authoritative PostgreSQL check).

- **Headers:** Required `Idempotency-Key: <uuid>` (`'PAYMENT_REVERSAL'`).

- **Request DTO:** `{ operationType: "REVERSAL" | "REFUND", reason (10–500 chars), externalRefundRef (required 3–64 chars for REFUND; unique per school) }`.

- **Response (200 OK):** `{ verifiedPaymentId, reversalId, operationType, paymentStatus: "REVERSED" | "REFUNDED", reversedAmount, reversedAllocatedAmount, voidedUnallocatedAmount, allocationReversals: [{ allocationReversalId, originalAllocationId, invoiceId, studentId, reversedAmount, updatedInvoiceStatus }], recordedAt }`.

- **Errors:** `400`, `401`, `403`, `404` (`VERIFIED_PAYMENT_NOT_FOUND`), `409` (`PAYMENT_ALREADY_REVERSED`, `DUPLICATE_EXTERNAL_REFUND_REF`, `IDEMPOTENCY_*`), `422` (`EXTERNAL_REFUND_REF_REQUIRED`).

- **Transaction Boundary (Canonical 7-Step Lock Order & Single Aggregated Invoice Update — M1):**

    1. `FOR SHARE OF u, f` + authoritative permission check → reserve `Idempotency-Key`.

    2. Lock `verified_payments` (`FOR UPDATE`, verify `ACTIVE`).

    3. Lock original `payment_allocations` (`WHERE school_id = $1 AND verified_payment_id = $2 ORDER BY id ASC FOR UPDATE`, authorized via `GRANT UPDATE (id)` + `pol_pa_update_lock_only`). Filter to active (non-reversed) allocations; compute `reversed_allocated_amount_minor` and `voided_unallocated_amount_minor`.

    4. Deduplicate affected `invoice_id`s and lock `student_invoices` (`ORDER BY id ASC FOR UPDATE`).

    5. Count $N_s$ active allocations per distinct `student_id`, sort ascending, and execute atomic `student_ledger_counters` upsert (§2).

    6. Insert `payment_reversals`.

    7. For each active allocation: insert `payment_allocation_reversals` (`verified_payment_id`, `original_allocation_id`, `payment_reversal_id`, `reversed_amount_minor`) and append offsetting `DEBIT` ledger entry (`REVERSAL` | `REFUND`, `source_operation = 'PAYMENT_REVERSAL'`, `reference_id = allocation_reversal.id`).

    8. **Single Aggregated Update Per Distinct** `invoice_id`**:** Group active allocations by `invoice_id` (`total_reversed = SUM(allocated_amount_minor)`) and execute one `UPDATE public.student_invoices` per distinct `invoice_id` (ascending `id`), preserving `VOID`/`CANCELLED`/`DRAFT` statuses (§1.4) and mapping the `RETURNING status` to all corresponding `allocationReversals[].updatedInvoiceStatus` entries.

    9. Update `verified_payments` (`status = 'REFUNDED' | 'REVERSED'`, `allocated_amount_minor = 0`), insert `security_audit_logs` + `outbox_events` (`finance.payment.reversed.v1`), store 200 response → commit.

### 6. Query Student Financial Ledger

- **Method & Path:** `GET /api/v1/finance/students/:studentId/ledger?cursor=<opaque>&limit=30`

- **Actors & Permissions:** Finance Officer, School Admin, Linked Guardian (`portal_access = true`) — `finance.ledger.read`.

- **Request / Response (200 OK):** HMAC-SHA256 signed cursor encoding `{ v: 1, res: "finance-ledger", filterHash, asOfLedgerSequence, cursorLedgerSequence }`, `limit` `1–100` (default 30). Returns `{ studentId, asOfLedgerSequence, summary: { currencyCode: "ETB", totalDebitsMinor, totalCreditsMinor, outstandingBalanceMinor }, entries: [...], nextCursor }`.

- **Errors:** `400` (`INVALID_CURSOR`), `401`, `403`, `404` (`STUDENT_NOT_FOUND`).

- **Transaction Boundary & Stability:** Each HTTP page executes in its own short `REPEATABLE READ READ ONLY` transaction (keeping that single response's `summary` and `entries` consistent). Cross-page pagination stability is guaranteed by the cursor's fixed `asOfLedgerSequence` ceiling combined with `student_ledger_counters` row locking preventing lower sequences from committing later.

## 6. Pre-Implementation Confirmation Checklist

1. **Legacy Reversal & Refund Data:** Confirm whether any non-empty environment contains historical `REVERSAL`/`REFUND` ledger entries or reversed payments, and obtain Finance sign-off on deterministic mapping prior to Stage 2.

2. **Historical Allocations on Terminal Invoices:** Confirm via Stage 1 preflight that 0 active allocations target `DRAFT`, `VOID`, or `CANCELLED` invoices (or complete Finance-approved remediation first).

3. **Legacy** `verified_payments.payment_method`**:** Confirm whether legacy manual rows contain source metadata; otherwise column remains nullable for legacy rows while required on post-cutover API requests.

4. **Non-Invoice Legacy Ledger Entries (Gate 15):** Inventory any approved non-invoice ledger entries (opening balances, standalone waivers, non-allocation refunds) for Gate 15 reconciliation.

5. **Pre-Migration ACL Baseline Snapshot:** Capture `pg_class.relacl` and table owners prior to Stage 2 for Pre-Cutover Rollback.
