# Module Note: Student Admissions & Guardian Onboarding (Modules 1 & 5)

**Domain:** 1 — Core School Management  
**Wave:** Wave 1  
**SSOTs:** [`admissions-and-finance-api-spec.md`](../../docs/04-system-design/backend/admissions-and-finance-api-spec.md) (`3.3.3.3`), [`DB-CHG-003-admissions-finance-schema.md`](../../docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md), [`business-process-flows.md`](../../docs/02-domain-analysis/business-process-flows.md) (`BP-001`)  
**Last Updated:** 2026-12-23

## Owned Entities

- Module 1: `AdmissionApplication`, `StudentEnrollment`, `StudentExternalId`.
- Module 5: `GuardianProfile`, `StudentGuardianLink`, `GuardianConsentRecord`.

## State Machine & Key Endpoints

`DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → ENROLLED` (terminal `CANCELLED` from Draft/Submitted/Under Review; `TRANSFERRED_OUT` / `GRADUATED` from Enrolled).

Endpoints: Create/review admission application, enroll approved student, creation-only external ID registration, rotate external ID, retrieve masked/audited unmasked external IDs.

## Non-Negotiable Invariants

- Per-child guardian flags are independent: `is_legal_guardian`, `can_pickup`, `receive_alerts`, `portal_access` (`BR-007`).
- Student may remain enrolled without an active guardian User account (`portal_access = false`).
- Minor data processing (< 16) requires a linked `GuardianConsentRecord` (`BR-008`, Proclamation No. 1321/2024).
- External IDs (e.g., 16-digit `FAYDA_FAN`) are encrypted via KMS/AES-256-GCM with AAD `school_id:student_id:identifier_type`, rotation advisory lock, masked non-admin views, and atomic audit logging on unmask/export (`ADR-005`, `BR-006`).
