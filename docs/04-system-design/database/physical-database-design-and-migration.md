# Phase 3 — Physical Database Design and Migration Baseline

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 3 — System Design (Activity 3.2 v1.4.1 incl. `DOM-CHG-001` & `DB-CHG-002`)  
**Version:** 1.4.1  
**Status:** APPROVED — FROZEN (Gate 2 runtime verification PENDING)  
**Last Updated:** 2026-12-23  
**Database:** PostgreSQL 18  
**ORM:** Drizzle ORM  
**Migration Artifact:** DB-CHG-007 v1.4.8  
**Related Artifacts:** Activity 3.2 v1.4.1; DOM-CHG-001; DB-CHG-002; Phase 2 v1.3.

---

## 1. Purpose

This document records the physical database design principles, tenant-isolation requirements, database integrity rules and consolidated DB-CHG-007 migration.

It separates:

1. Database architecture conventions.

2. Multi-tenant isolation and RLS.

3. Composite foreign-key strategy.

4. Domain-specific integrity rules.

5. Session-family schema and migration.

6. DB-CHG-007 v1.4.8 migration requirements.

7. Runtime verification and migration readiness.

The SQL migration source is authoritative for exact executable statements. This document records its structure and intent rather than replacing the original SQL artifact.

## 2. Database Architecture

PostgreSQL 18 is the authoritative relational database.

The database also supports vector search through pgvector, subject to target-host extension validation and performance benchmarking.

Drizzle ORM is used for application database access and migration integration.

Database transactions are used to protect:

- Tenant-scoped mutations.

- Financial operations.

- Session revocation.

- Approval operations.

- Audit records.

- Outbox event creation.

- Idempotency reservations.

## 3. Global Database Conventions

### 3.1 Identifiers

Primary keys use PostgreSQL UUIDv7:

```text
uuidv7()
```

### 3.2 Timestamps

Timestamps use:

```text
TIMESTAMPTZ
```

Stored timestamps represent UTC.

Standard timestamp fields include:

- `created_at`

- `updated_at`

- Optional `deleted_at`

### 3.3 Monetary Values

Money is stored as:

```text
amount_minor BIGINT
currency_code CHAR(3)
```

The default currency is ETB.

`NUMERIC` is reserved for values such as academic scores and weights where decimal precision is required.

### 3.4 Tenant-Scoped Tables

Every tenant-scoped table must define:

```text
UNIQUE (school_id, id)
```

Tenant-leading composite B-tree indexes are required.

Tenant-to-tenant relationships use composite foreign keys containing `school_id`.

Global entities use ordinary global foreign keys.

## 4. Database Privilege Model

The application uses separated database roles.

The `app_runtime` role must not have `TRUNCATE` permission on tenant tables because PostgreSQL Row-Level Security does not protect TRUNCATE operations.

Financial ledger and security audit records are append-only.

The runtime role must not receive UPDATE or DELETE privileges over append-only financial or security records.

The application runtime role must use the intended NOBYPASSRLS posture.

Database ownership and elevated migration permissions must remain separated from ordinary application runtime permissions.

## 5. Row-Level Security

Tenant-scoped tables use Row-Level Security.

The documented policy expression is:

```text
school_id =
NULLIF(
    current_setting('app.current_tenant_id', true),
    ''
)::uuid
```

Standard tenant policies apply the same tenant condition to:

- `USING`

- `WITH CHECK`

The RLS strategy requires:

- RLS enabled.

- RLS forced where specified by the baseline.

- Runtime role without BYPASSRLS.

- Tenant context established inside the transaction.

- Tenant context propagated correctly into background workers.

- No tenant context leakage between transactions.

## 6. Composite Foreign-Key Strategy

Global entities use ordinary single-column foreign keys.

Examples include:

- `users.id`

- `permissions.id`

- `platform_roles.id`

- `school_tenants.id`

Tenant-scoped relationships use composite foreign keys:

```text
(school_id, target_id)
```

This prevents a tenant-scoped record from referencing another tenant's resource.

### 6.1 Important Nullable Relationships

The design explicitly addresses nullable relationships, including:

- `admission_applications.student_id`

- `guardian_profiles.membership_id`

- `staff_profiles.department_id`

- `assessment_components.subject_id`

- Subject links in academic assignments and attendance sessions.

### 6.2 MATCH SIMPLE Requirements

Attendance section-subject and academic assignment section-subject composite foreign keys explicitly use `MATCH SIMPLE`.

They must not be changed to `MATCH FULL`.

The design permits a null subject relationship for DAILY attendance and HOMEROOM assignments.

CHECK constraints enforce a non-null `subject_id` when the record represents a SUBJECT operation.

### 6.3 Deferred Facilities Scope

The facilities module is included in the v1.0 MVP scope for EMIS requirements.

The following are deferred to v1.1:

- Equipment assets.

- Maintenance requests.

### 6.4 Exhaustive Composite Foreign-Key Register (v1.0 MVP)

> **Global FK Exception:** Columns referencing Global Entities (`users.id`, `permissions.id`, `platform_roles.id`, `school_tenants.id`) use standard single-column FKs. All tenant-to-tenant relationships use composite `(school_id, target_id)` FKs. `section_subjects` is formally registered via `DOM-CHG-001`. `facilities` is v1.0 MVP (for EMIS); `equipment_assets` and `maintenance_requests` are deferred to v1.1.

|**Domain / Module**|**Child Table**|**Composite Foreign Key(s)**|**Parent Table(s)**|
|---|---|---|---|
|**IAM (16)**|`tenant_role_permissions`|`(school_id, tenant_role_id)`|`tenant_roles`|
||`user_role_assignments`|`(school_id, membership_id)`, `(school_id, tenant_role_id)`|`tenant_memberships`, `tenant_roles`|
|**Students (1)**|`admission_applications`|`(school_id, student_id)` _(NULL)_, `(school_id, target_academic_year_id)`, `(school_id, target_grade_level_id)`|`students`, `academic_years`, `grade_levels`|
||`student_enrollments`|`(school_id, student_id)`, `(school_id, academic_year_id)`, `(school_id, grade_level_id)`, `(school_id, academic_year_id, section_id)`|`students`, `academic_years`, `grade_levels`, `sections`|
||`student_external_ids`|`(school_id, student_id)`|`students`|
|**Guardians (5)**|`guardian_profiles`|`(school_id, membership_id)` _(NULL)_|`tenant_memberships`|
||`student_guardian_links` / `guardian_consent_records`|`(school_id, student_id)`, `(school_id, guardian_id)`|`students`, `guardian_profiles`|
|**Staff/HR (2)**|`staff_profiles`|`(school_id, membership_id)`, `(school_id, department_id)` _(NULL)_|`tenant_memberships`, `departments`|
|**Academics (3)**|`semesters` / `grade_levels`|`(school_id, academic_year_id)` / `(school_id, division_id)`|`academic_years` / `divisions`|
||`sections`|`(school_id, academic_year_id)`, `(school_id, grade_level_id)`|`academic_years`, `grade_levels`|
||`section_subjects`|`(school_id, academic_year_id, section_id)`, `(school_id, subject_id)`|`sections`, `subjects`|
||`academic_assignments`|`(school_id, staff_id)`, `(school_id, academic_year_id, section_id)`, `(school_id, academic_year_id, section_id, subject_id)` _(MATCH SIMPLE)_|`staff_profiles`, `sections`, `section_subjects`|
||`assessment_components`|`(school_id, grade_level_id)`, `(school_id, subject_id)` _(NULL)_|`grade_levels`, `subjects`|
||`assessments`|`(school_id, academic_year_id, semester_id)`, `(school_id, academic_year_id, section_id, subject_id)`, `(school_id, component_id)`|`semesters`, `section_subjects`, `assessment_components`|
||`student_marks`|`(school_id, academic_year_id, assessment_id)`, `(school_id, academic_year_id, student_enrollment_id)`|`assessments`, `student_enrollments`|
||`semester_rosters`|`(school_id, academic_year_id, semester_id)`, `(school_id, academic_year_id, section_id)`|`semesters`, `sections`|
||`supplementary_exams` / `external_exam_records`|`(school_id, student_enrollment_id)`|`student_enrollments`|
|**Attendance (4)**|`attendance_sessions`|`(school_id, academic_year_id, section_id)`, `(school_id, academic_year_id, section_id, subject_id)` _(MATCH SIMPLE)_|`sections`, `section_subjects`|
||`attendance_records`|`(school_id, session_id)`, `(school_id, student_enrollment_id)`|`attendance_sessions`, `student_enrollments`|
|**Finance (6)**|`fee_structures`|`(school_id, academic_year_id)`, `(school_id, grade_level_id)`|`academic_years`, `grade_levels`|
||`student_invoices` / `payment_submissions`|`(school_id, student_enrollment_id)` / `(school_id, submitted_by_guardian_id)`|`student_enrollments` / `guardian_profiles`|
||`verified_payments`|`(school_id, submission_id)` _(NULL)_, `(school_id, payer_guardian_id)`|`payment_submissions`, `guardian_profiles`|
||`payment_allocations`|`(school_id, verified_payment_id, currency_code)`, `(school_id, invoice_id, currency_code)`|`verified_payments`, `student_invoices`|
||`financial_ledger_entries`|`(school_id, student_id)`, `(school_id, created_by_membership_id)`|`students`, `tenant_memberships`|
|**Collab (7)**|`communication_book_entries`|`(school_id, student_enrollment_id)`, `(school_id, teacher_id)`|`student_enrollments`, `staff_profiles`|
||`conversation_participants` / `messages`|`(school_id, thread_id)`, `(school_id, membership_id / sender_membership_id)`|`conversation_threads`, `tenant_memberships`|
|**Transport (9)**|`route_stops` / `student_transport_assignments`|`(school_id, route_id)` / `(school_id, student_enrollment_id)`, `(school_id, route_id)`|`bus_routes`, `student_enrollments`|
|**Knowledge / AI (12–13)**|`document_versions` / `document_chunk_indexes`|`(school_id, document_id)`|`knowledge_documents`|
||`document_acls`|`(school_id, document_id)`, `(school_id, tenant_role_id)`, `(school_id, department_id)`, `(school_id, membership_id)`|`knowledge_documents`, `tenant_roles`, `departments`, `tenant_memberships`|
|**Workflow / Notif (14–15)**|`submission_versions` / `approval_history`|`(school_id, request_id)`|`approval_requests`|
||`notification_delivery_logs`|`(school_id, notification_id)`|`notifications`|

> **Explicit** `MATCH SIMPLE` **Dependency:** `fk_attendance_section_subject` and `fk_assignment_section_subject` rely on PostgreSQL's default `MATCH SIMPLE` so `DAILY` attendance and `HOMEROOM` assignments (`subject_id IS NULL`) bypass the subject check while `CHECK` constraints enforce non-null `subject_id` for `SUBJECT` rows. Never alter to `MATCH FULL`.

## 7. Attendance Integrity

Attendance session constraints include:

```text
session_sequence > 0
```

DAILY sessions require:

- `subject_id IS NULL`

- `period_id IS NULL`

- `session_sequence = 1`

SUBJECT sessions require:

- `subject_id IS NOT NULL`

### 7.1 Uniqueness

Daily attendance uniqueness:

```text
(school_id, academic_year_id, section_id, date)
```

applies to DAILY sessions.

Subject attendance uniqueness:

```text
(school_id, academic_year_id, section_id, date,
 subject_id, period_id, session_sequence)
```

uses `NULLS NOT DISTINCT` for the SUBJECT-session index.

## 8. Financial Database Integrity

Financial operations must preserve amount and currency integrity.

### 8.1 Positive Amounts

Claimed, verified and allocated amounts must be positive.

### 8.2 Payment Uniqueness

A verified payment must be unique per non-null payment submission.

### 8.3 Currency Integrity

Currency is included in the relevant uniqueness and relationship constraints.

The payment allocation composite foreign key includes currency information so that allocations cannot cross currency boundaries.

### 8.4 Allocation Locking

The documented lock order is:

1. Lock the verified payment.

2. Lock invoice rows in ascending ID order.

The total allocated amount must not exceed the verified payment amount.

### 8.5 Idempotency

Financial idempotency uses:

```text
(school_id, principal_membership_id,
 operation_type, idempotency_key)
```

The API-level idempotency contract is documented in the backend API specification.

## 9. Transactional Outbox

Outbox publication uses atomic claiming.

The design requires:

- `FOR UPDATE SKIP LOCKED`.

- Claim tokens.

- A five-minute lease.

- Batch size of 100.

- Claim commit before Redis/BullMQ publication.

- Conditional PUBLISHED transition only when event ID, claim token and PROCESSING state still match.

Workers must not mark an event published using stale ownership information.

## 10. Student External Identifier Encryption

Student external identifiers use field-level encryption.

The documented design includes:

- Encrypted identifier storage.

- 96-bit CSPRNG IV.

- KMS key identifier.

- HMAC-SHA256.

- HMAC key version.

- Last-four-character display field.

- Associated data binding.

AAD format:

```text
school_id || ':' || student_id || ':' || identifier_type
```

Uniqueness includes:

```text
(school_id, identifier_type,
 hmac_key_version, identifier_hash)
```

The design also includes:

- Unique `(key_id, encryption_iv)`.

- Three IV collision retries.

- Critical alert on exhaustion.

- Advisory-lock coordination during HMAC rotation across active and previous key versions.

## 11. AI Document Authorization

Document ACLs require exactly one of:

- `tenant_role_id`

- `department_id`

- `membership_id`

Retrieval must join document chunks to published, non-deleted knowledge documents.

Role, department and membership authorization must be checked before returning vector-search results.

The design specifies two-stage authorization and permission revalidation.

## 12. Session-Family Database Design

The global session-family table is:

```text
refresh_token_families
```

It contains:

- UUIDv7 primary key.

- Global user foreign key.

- ACTIVE or REVOKED status.

- `revoked_at`.

- Creation and update timestamps.

The status check requires:

- ACTIVE → `revoked_at IS NULL`

- REVOKED → `revoked_at IS NOT NULL`

Indexes include:

```text
(user_id) WHERE status = 'ACTIVE'
```

and an index on:

```text
refresh_tokens.family_id
```

### 12.1 Authoritative Session Validation

Every authenticated request checks PostgreSQL primary for:

- User status.

- User token version.

- Refresh-token family status.

Redis is not authoritative for session revocation or token-version checks.

### 12.2 Session Lifecycle

- Login creates a family and initial refresh token.

- Refresh rotates the token within the same family.

- Single logout revokes the family.

- Global logout/password reset increments `token_version` and revokes active families.

- Every authenticated request validates the family associated with JWT `sid`.

### 12.3 Membership Resolution

The design uses:

```text
auth.resolve_tenant_membership(p_user_id, p_school_id)
```

The function is SECURITY DEFINER, owned by a dedicated non-superuser `auth_lookup_owner`, with restricted search path.

It is intended to provide the tenant membership resolution boundary without weakening RLS.

## 13. DB-CHG-002 Session-Family Migration

The documented migration sequence is:

1. Online expansion: create the family table and indexes.

2. Verify that existing family identifiers do not span multiple users.

3. Enable an authentication-write maintenance fence across REST, services and workers.

4. Return 503 with Retry-After during the maintenance period for blocked authentication writes.

5. Drain old application instances.

6. Verify no old authentication-write sessions remain.

7. Backfill families under a SHARE ROW EXCLUSIVE lock on `refresh_tokens`.

8. Check for orphan records.

9. Add the foreign key as NOT VALID and validate it.

10. Deploy family-authoritative Release A.

11. Verify readiness.

12. Disable maintenance mode.

Rollback must not drop the family table while Release A remains active.

### 13.1 Canonical `DB-CHG-002` DDL & Hardened Membership Lookup (`R9`)
```sql
-- 1. Global Session Family Table (Activity 3.2 v1.4.1 / DB-CHG-002)
CREATE TABLE public.refresh_token_families (
  id         UUID PRIMARY KEY DEFAULT uuidv7(),
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_rtf_revoked_consistency CHECK (
    (status = 'ACTIVE' AND revoked_at IS NULL) OR (status = 'REVOKED' AND revoked_at IS NOT NULL)
  )
);
CREATE INDEX idx_rtf_user_active ON public.refresh_token_families (user_id) WHERE status = 'ACTIVE';
CREATE INDEX idx_refresh_tokens_family_id ON public.refresh_tokens (family_id);

-- 2. Hardened SECURITY DEFINER Membership Lookup (owned by non-superuser auth_lookup_owner)
CREATE OR REPLACE FUNCTION auth.resolve_tenant_membership(p_user_id UUID, p_school_id UUID)
RETURNS TABLE (membership_id UUID, membership_status TEXT, tenant_status TEXT)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT tm.id, tm.status, st.status
  FROM public.tenant_memberships tm
  INNER JOIN public.school_tenants st ON st.id = tm.school_id
  WHERE tm.user_id = p_user_id AND tm.school_id = p_school_id LIMIT 1;
$$;
REVOKE ALL ON FUNCTION auth.resolve_tenant_membership(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.resolve_tenant_membership(UUID, UUID) TO app_runtime;

```
**Concurrency-Safe 4-Phase Migration (`DB-CHG-002`):**

1. **Online Expand:** Create `refresh_token_families` and indexes; verify 0 `family_id`s span multiple `user_id`s.

2. **Auth-Write Fence & Drain:** Enable `AUTH_MAINTENANCE_MODE = true` across **all** auth-write entry points (REST, services, workers; returns `503` with `Retry-After: 30`); drain all pre-migration instances and verify `0` active auth-write sessions in `pg_stat_activity`.

3. **Atomic Backfill & FK Install:** Inside one transaction, `LOCK TABLE public.refresh_tokens IN SHARE ROW EXCLUSIVE MODE`, backfill `refresh_token_families` (`ACTIVE` iff `BOOL_AND(revoked_at IS NULL) AND BOOL_OR(replaced_by_id IS NULL AND expires_at > NOW())`), verify zero orphans, add `fk_refresh_tokens_family NOT VALID`, commit, then `VALIDATE CONSTRAINT`.

4. **Release A Activation:** Deploy family-authoritative Release A, verify readiness, set `AUTH_MAINTENANCE_MODE = false`.

## 14. `DB-CHG-003` & `DB-CHG-007 v1.4.8` Migration Specifications (SSOT Links)

To avoid duplicating executable DDL and review matrices across multiple files, the full migration specifications are maintained authoritatively in:

- **`DB-CHG-003` (Base Admissions & Finance DDL, v1.3.2):** [DB-CHG-003-admissions-finance-schema.md](DB-CHG-003-admissions-finance-schema.md) — dependency-ordered PostgreSQL 18 DDL, column classification matrix, staged rollout, and smoke tests.
- **`DB-CHG-007` (Stage A Security Bootstrap & Stage B Application Migration, v1.4.8):** [DB-CHG-007-v1.4.8-migration-specification.md](DB-CHG-007-v1.4.8-migration-specification.md) — executable Stage A (`svc_sec_anchor_login`) and Stage B (`svc_migrator_login`) SQL, 6-variant catalog fingerprint detection, payment allocation batch migration, and v1.4.2→v1.4.8 review closure matrix.
- **Execution Runbook (Principals, Manifest Chain, 7 Post-Lock Checks, PITR):** [database-bootstrap-and-migration-runbook.md](../../05-implementation/database-bootstrap-and-migration-runbook.md).
- **Gate 2 Runtime Suites & Evidence Contract:** [evidence-archival-and-gate-2-closure.md](../../06-testing/evidence-archival-and-gate-2-closure.md).

## 22. Implementation Readiness versus Runtime Approval

The following statuses must remain distinct:

|Status|Meaning|
|---|---|
|Architecture approved|Architecture baseline accepted|
|Migration implementation-ready|Migration artifact prepared for controlled execution|
|Migration executed|SQL successfully executed in the target environment|
|Runtime verified|Required runtime suites passed|
|Gate 2 approved|Mandatory evidence reviewed and gate formally approved|

DB-CHG-007 v1.4.8 is documented as implementation-ready.

It must not be described as runtime verified or Gate 2 approved until the required evidence exists.

---

## Related Documents

- [phase-3-architecture-baseline.md](../../03-system-architecture/phase-3-architecture-baseline.md)
- [api-and-integration-specifications.md](../backend/api-and-integration-specifications.md)
- [DB-CHG-003-admissions-finance-schema.md](DB-CHG-003-admissions-finance-schema.md)
- [DB-CHG-007-v1.4.8-migration-specification.md](DB-CHG-007-v1.4.8-migration-specification.md)
- [database-bootstrap-and-migration-runbook.md](../../05-implementation/database-bootstrap-and-migration-runbook.md)
