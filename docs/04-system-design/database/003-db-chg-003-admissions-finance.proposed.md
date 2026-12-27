# 003 — DB-CHG-003 Admissions, External IDs & Finance (Option B IoR Replacement Baseline)

> **STATUS: `PROPOSED — PENDING APPROVAL` (Phase 2 documentation/specification only; no `.sql` file, manifest digest change, migration execution, or runtime claim is authorized).**

> **S5 Conditional Revision Notice (2026-12-27):** Checkpoint 1 decision for Batch E (Report 27) conditionally approved the design directions recorded below, including the explicit **`D-11` fail-closed uniqueness deferral** (no active-reference uniqueness may rely on the unapproved deterministic `normalize_payment_ref` fallback), approved `student_external_ids` column-level rotation/supersession direction, nullable `financial_ledger_entries.reference_id` with required `source_operation_id`, `PLANNING` status default/enum, and retention of the `mig_003_*` helper contracts with final bodies at SQL authoring. This remains a **proposed** specification: it is **not** Gate 2 approval, Runbook v1.11 approval, `AUTH-01`, `AUTH-02`, or Stage 3 acceptance. Required owner confirmations (`B-DOM-02`, `B-DB-02`, `B-SEC-04`) remain **PENDING / NOT OBTAINED**.

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Baseline Slot:** Stage B manifest seq `3` — `db/migrations/stage-b-app/003_db_chg_003.sql`  
**Manifest Identity:** `DB-CHG-003` / `1.0.0`  
**Predecessor:** `DB-CHG-002` / `1.0.0` (`FP_DB_CHG_002`)  
**Resulting Fingerprint:** `FP_DB_CHG_003` (catalog variant `FRESH_DB_CHG_003`)  
**Domain / Wave:** Wave 1 — Admissions, External Identifiers, ETB Finance (Modules 1, 5, 6)  
**Date:** 2026-12-26

---

## 1. Provenance and Lineage (Option B IoR Replacement Baseline)

- **Option B Implementation-of-Record (IoR) Replacement Baseline** under approved `MD-01`/`MD-02`; **not** recovered historical frozen SQL bytes.
- Reuses manifest slot `3`, file name `003_db_chg_003.sql`, identity `DB-CHG-003` / `1.0.0`, predecessor `DB-CHG-002` / `1.0.0`, and fingerprints `FP_DB_CHG_002` → `FP_DB_CHG_003`.
- Historical frozen bytes are unavailable (`manifest.json` entry 3 `sha256: null`, `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`).
- **Approved conflict resolutions honored:**
  - `MD-04` (C3): retire undefined `app_migrator`; migration actor is `svc_migrator_login → SET LOCAL ROLE app_owner`; no role named `app_migrator` is created or granted.
  - `MD-07` (C6/C7): replace comment-only RLS/trigger placeholders and undefined `mig_003_*` helpers with concrete executable DDL specifications below; `internal_migrations.migration_batch_progress` is created by `001` and only verified here.
  - `FRESH_DB_CHG_003` guard: `003` must not create the five forbidden objects listed in §8.

### 1.1 Authoritative Sources

- `docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md` v1.3.2 (ownership register, DDL fragments, column matrix, rollout/smoke tests) — where consistent with frozen `007` and approved resolutions.
- `docs/04-system-design/database/physical-database-design-and-migration.md` v1.4.1 (§3–§8 conventions, RLS, composite FK register, financial integrity, external ID encryption).
- `docs/04-system-design/backend/admissions-and-finance-api-spec.md` v1.3.2 (statuses, ETB policy, lifecycle, append-only/RLS models, ledger sequencing, payment APIs).
- Frozen `db/migrations/stage-b-app/007_db_chg_007_stage_b.sql` (columns/constraints it requires and later alters).
- `db/bootstrap/001_extensions_and_schemas.sql`, `002_roles_and_privileges.sql`, `db/runner/migrate-stage-b.mjs`, `db/migrations/stage-b-app/manifest.json`.
- Phase 1 deliverables under `.agent/tasks/evidence/w0-kms-stage3-remediation/`.

---

## 2. Execution Contract (Specification — NOT EXECUTED)

When later materialized and authorized under separate `APR-W0D2-01`:

1. `BEGIN; SET LOCAL ROLE app_owner; SET LOCAL lock_timeout = '10s'; SET LOCAL statement_timeout = '5min';`
2. `SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));`
3. Assert `session_user = 'svc_migrator_login'` and `current_user = 'app_owner'`.
4. Post-lock revalidation (fail closed `42501`/`23514`/`42P01`):
   - `internal_migrations.migration_audit_logs` exists, owned by `app_owner`; latest committed row is exactly `DB-CHG-002` / `1.0.0` with `metadata_jsonb->>'post_fingerprint' = 'FP_DB_CHG_002'`; no `DB-CHG-003` row exists.
   - `public.school_tenants`, `public.users`, `public.academic_years`, `public.grade_levels`, `public.sections`, `public.students`, `public.student_enrollments`, `public.guardian_profiles`, `public.student_guardian_links`, `public.admission_applications`, `public.student_external_ids`, `public.fee_structures`, `public.student_invoices`, `public.payment_submissions`, `public.verified_payments`, `public.payment_allocations`, `public.financial_ledger_entries`, `public.financial_operation_idempotency`, `public.outbox_events`, `public.background_jobs` exist and are owned by `app_owner` (all from `001`, with `refresh_token_families`/resolver from `002`). `background_jobs` is created/owned by `001` (§8.2); `003` does not alter its structure, ACL, or RLS. Its platform-row (`school_id IS NULL`) and worker policy/grants remain a Gate 2 decision recorded in `001` §8.2/§12.2 and §9 below, not invented here.
   - `internal_migrations.migration_batch_progress` exists with expected PK `(migration_id, task_name)` and owner `app_owner`; `003` does **not** create or regrant it; no ACL grants exist for any `app_migrator` role (role `app_migrator` must not exist; assertion fails closed if it does in a way that implies legacy unapproved state).
   - DB-CHG-003 target objects/tables (`payment_reversals`, `payment_allocation_reversals`, `file_attachments`, `student_ledger_counters`, `school_student_code_counters`, `admission_operation_idempotency`, `mig_003_*` functions) do **not** pre-exist.
   - `auth` schema owner is `sec_trust_anchor_owner`; `003` makes no changes in `auth`.
   - Assert **zero rows** in `public.payment_submissions`, `public.verified_payments`, and `public.financial_ledger_entries` (fresh-install invariant). This fresh-install baseline path does not backfill non-empty legacy state; any non-empty state fails closed (`23514`) and must be handled only by separately approved staged migration procedures. The `mig_003_*` helper contracts in §5.5 define deterministic logic for such future authorized use.
5. Apply DDL in dependency order per §§3–9.
6. Insert exactly one audit row (§10).
7. `COMMIT;`

Any failed assertion aborts the whole transaction, leaving no partial DDL and no audit row.

---

## 3. `internal_migrations` Verification (No Creation)

- `internal_migrations` schema and `migration_batch_progress` are owned by `app_owner` and were created by `001` (`MD-07`).
- `003` performs catalog assertions only on `internal_migrations.migration_batch_progress`:
  - columns `migration_id`, `task_name`, `cursor_key_1`, `cursor_key_2`, `pass_number`, `drift_count`, `batches_completed`, `rows_processed`, `status`, `updated_at`;
  - `PRIMARY KEY (migration_id, task_name)`;
  - `REVOKE ALL` from `PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor`;
  - no grant to or reference to `app_migrator` (`MD-04`).
- Migration-only helper functions in §5.5 are owned by `app_owner`, `SECURITY INVOKER`, fixed `search_path = pg_catalog, pg_temp`, executable only by `app_owner` (i.e., via `svc_migrator_login → app_owner`), and revoked from all runtime/worker/compliance roles.

---

## 4. Additive Alterations to `001` Base Tables

All tables below are owned by `app_owner`, tenant-scoped with existing `UNIQUE (school_id, id)` and `ENABLE/FORCE RLS` from `001`. New tenant-leading indexes are added as listed.

### 4.1 Admissions & External Identifiers

| Table | DDL Contract (all `IF NOT EXISTS` / idempotent where represented) |
|---|---|
| `public.academic_years` | `ADD COLUMN status TEXT NOT NULL DEFAULT 'PLANNING'`; `ADD CONSTRAINT chk_academic_years_status CHECK (status IN ('PLANNING','OPEN_FOR_ENROLLMENT','ACTIVE','CLOSED'))`. *(Batch E conditionally approved default `'PLANNING'` and four-value enum, Report 27; API spec validates these four values. Fresh-install table is expected empty, and no legacy status backfill is performed here—non-empty state must use a separately approved staged path. Subject to `B-DOM-02`/`B-DB-02`; materialization still fails closed if the approved contract is absent.)* |
| `public.admission_applications` | `ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1)`; `ADD COLUMN reviewed_by_membership_id UUID`; `ADD COLUMN decision_notes TEXT`; `ADD CONSTRAINT fk_admission_reviewer_membership FOREIGN KEY (school_id, reviewed_by_membership_id) REFERENCES public.tenant_memberships (school_id, id) ON DELETE RESTRICT` (nullable, MATCH SIMPLE); `CREATE UNIQUE INDEX uq_admission_active_existing_student ON public.admission_applications (school_id, target_academic_year_id, student_id) WHERE student_id IS NOT NULL AND status IN ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','ENROLLED')`; index `idx_admission_school_status (school_id, status)`. |
| `public.student_external_ids` | `ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE`; `ADD COLUMN superseded_at TIMESTAMPTZ`; `ADD COLUMN superseded_by_id UUID`; `ADD CONSTRAINT fk_ext_id_superseded_by FOREIGN KEY (school_id, superseded_by_id) REFERENCES public.student_external_ids (school_id, id) ON DELETE RESTRICT` (nullable, MATCH SIMPLE); `DROP CONSTRAINT IF EXISTS student_external_ids_verification_status_check` and add `CONSTRAINT chk_student_external_ids_verification_status CHECK (verification_status IN ('PENDING','NSID_PENDING','VERIFIED','REJECTED'))`; `CREATE UNIQUE INDEX uq_ext_id_active_type ON public.student_external_ids (school_id, student_id, identifier_type) WHERE is_active`; `CREATE UNIQUE INDEX uq_student_external_id_active_hash ON public.student_external_ids (school_id, identifier_type, hmac_key_version, identifier_hash) WHERE is_active`; index `idx_ext_id_student_active (school_id, student_id) WHERE is_active`. The existing `001` keys `uq_student_external_ids_key_iv` and hash uniqueness remain. |

Grants/rotation contract for `student_external_ids` (**Batch E conditionally approved design direction, Report 27; subject to `B-DOM-02`/`B-DB-02`/`B-SEC-04`**): existing `001` grants remain `SELECT, INSERT` to `app_runtime`. For active-record rotation, `003` adopts the explicit column-level grant in §7.1: `GRANT UPDATE (is_active, superseded_at, superseded_by_id) ON TABLE public.student_external_ids TO app_runtime;`. Rotation updates only those three columns through the approved application/controlled path; encrypted identifier columns, hash, `kms_key_id`, and verification fields remain immutable/non-updatable by `app_runtime` (insert-new-row + supersede old row). No `DELETE`/`TRUNCATE`. A column-level UPDATE grant does not permit updating `verification_status`. **Supersession semantics to enforce fail-closed (trigger bindings in §6.1/§6.2):** an inactive/superseded row cannot be reactivated; `superseded_at` and `superseded_by_id` are set at most once; `superseded_by_id` must reference a non-self same-tenant/same-student/same-identifier-type replacement row; every update touching the three columns must be a valid active→superseded transition or one-time `superseded_by_id` fill after deactivation; encrypted/hash/verification fields must remain unchanged (also enforced by column privileges and checked by the trigger). Because `uq_ext_id_active_type` is a partial unique index on active rows, rotation ordering is: insert the replacement row (or deactivate the old row first if the unique index requires it), deactivate the old row with `superseded_at` set while leaving `superseded_by_id` null only if the replacement does not yet exist, insert the new active row, then fill `superseded_by_id` once in the same transaction; the exact trigger body/order is finalized at authorized SQL authoring and must fail closed on any other ordering/state. `sec_compliance_auditor` retains `SELECT`.

### 4.2 ETB-Only Constraints on Finance Tables

```sql
ALTER TABLE public.fee_structures             ADD CONSTRAINT chk_fee_structures_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.student_invoices           ADD CONSTRAINT chk_student_invoices_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.payment_submissions        ADD CONSTRAINT chk_payment_submissions_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.verified_payments          ADD CONSTRAINT chk_verified_payments_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.payment_allocations        ADD CONSTRAINT chk_payment_allocations_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.financial_ledger_entries   ADD CONSTRAINT chk_financial_ledger_etb_only CHECK (currency_code = 'ETB');
```

### 4.3 Invoices & Payments Balance Columns

| Table | DDL Contract |
|---|---|
| `public.student_invoices` | `ADD COLUMN paid_amount_minor BIGINT NOT NULL DEFAULT 0`; `ADD CONSTRAINT chk_student_invoices_paid_bounds CHECK (paid_amount_minor >= 0 AND paid_amount_minor <= total_amount_minor)`; `ADD CONSTRAINT chk_student_invoices_non_active_unpaid CHECK (status NOT IN ('DRAFT','VOID','CANCELLED') OR paid_amount_minor = 0)`; `ADD CONSTRAINT uq_student_invoices_school_id_currency UNIQUE (school_id, id, currency_code)` (for currency-bound allocation FK). |
| `public.payment_submissions` | `ADD COLUMN receipt_attachment_id UUID`; `ADD COLUMN transaction_ref_raw TEXT`; `ADD COLUMN transaction_ref_normalized TEXT`; define immutable helper (§4.4); after the §2 zero-row assertion, `ALTER COLUMN transaction_ref_raw SET NOT NULL`; `ALTER COLUMN transaction_ref_normalized SET NOT NULL` (legacy rows are populated via `transaction_ref` / `normalize_payment_ref(transaction_ref)` only by separately approved staged migration paths); `ADD CONSTRAINT fk_payment_submissions_attachment FOREIGN KEY (school_id, receipt_attachment_id) REFERENCES public.file_attachments (school_id, id) ON DELETE RESTRICT` (added after `file_attachments` creation); `CREATE UNIQUE INDEX uq_payment_submissions_attachment ON public.payment_submissions (school_id, receipt_attachment_id) WHERE receipt_attachment_id IS NOT NULL`; index `idx_payment_submissions_active_ref (school_id, provider_code, status)`. **`D-11` explicit fail-closed uniqueness deferral (Batch E approved, Report 27):** `uq_payment_submission_active_ref` (on `(school_id, provider_code, transaction_ref_normalized) WHERE status <> 'REJECTED'`) and **any other active-reference uniqueness on `transaction_ref_normalized` must NOT be materialized** under the unapproved deterministic fallback because it is not provider parity. No active-reference uniqueness constraint/index is created by `003`; `transaction_ref_normalized` may be stored only as a non-authoritative helper value and cannot be used to enforce uniqueness. Materialization remains fail-closed/blocked for active-reference uniqueness until authoritative provider-specific normalization rules (Module 15 registry) and finance-owner confirmation are approved in a future versioned change (`STK-OPEN-004` provider selection pending). |
| `public.verified_payments` | `ADD COLUMN allocated_amount_minor BIGINT NOT NULL DEFAULT 0`; `ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE'`; `ADD COLUMN payment_method TEXT`; `ADD COLUMN receipt_ref TEXT`; `ADD COLUMN received_at TIMESTAMPTZ`; `ALTER COLUMN received_at SET NOT NULL` (fresh-install tables are empty; legacy rows are populated with `COALESCE(received_at, verified_at, created_at)` only by separately approved staged migration paths); `ADD CONSTRAINT chk_verified_payments_alloc_bounds CHECK (allocated_amount_minor >= 0 AND allocated_amount_minor <= verified_amount_minor)`; `ADD CONSTRAINT chk_verified_payments_status CHECK (status IN ('ACTIVE','REVERSED','REFUNDED'))`; `ADD CONSTRAINT chk_verified_payments_payment_method CHECK (payment_method IS NULL OR payment_method IN ('CASH','BANK_SLIP','CHECK','ELECTRONIC'))`; `ADD CONSTRAINT uq_verified_payments_school_id_amount UNIQUE (school_id, id, verified_amount_minor)` (required by `payment_reversals` FK); `ADD CONSTRAINT uq_verified_payments_school_id_currency UNIQUE (school_id, id, currency_code)` (required by allocation currency FK); `CREATE UNIQUE INDEX uq_verified_payments_receipt_ref ON public.verified_payments (school_id, receipt_ref) WHERE receipt_ref IS NOT NULL`; index `idx_verified_payments_school_status (school_id, status)`. Grants become `SELECT, INSERT, UPDATE` to `app_runtime` (API updates allocation total/status; `001` had `SELECT, INSERT` only; this is the approved Batch E/Batch A-aligned direction subject to `B-DOM-02`/`B-DB-02`/`B-SEC-04`); revoke `DELETE, TRUNCATE`; principal triggers in §6. |
| `public.payment_allocations` | **Canonical column is `amount_minor`** (from `001`, as required by frozen `007`; settled, not reopened) and `DB-CHG-003`/API spec wording `allocated_amount_minor` requires the separately authorized Batch I versioned documentation correction. `ADD CONSTRAINT uq_pa_school_id_vp_amount UNIQUE (school_id, id, verified_payment_id, amount_minor)` (adapts DB-CHG-003 `allocated_amount_minor` to canonical `amount_minor`); `ADD CONSTRAINT fk_pa_verified_payment_currency FOREIGN KEY (school_id, verified_payment_id, currency_code) REFERENCES public.verified_payments (school_id, id, currency_code) ON DELETE RESTRICT`; `ADD CONSTRAINT fk_pa_invoice_currency FOREIGN KEY (school_id, invoice_id, currency_code) REFERENCES public.student_invoices (school_id, id, currency_code) ON DELETE RESTRICT`. **Must not add `batch_id` or `allocation_batch_id` here** (frozen `007` owns `allocation_batch_id` and rejects `batch_id`; settled, not reopened). |
| `public.financial_ledger_entries` | `ADD COLUMN ledger_sequence BIGINT` *(nullable at add time; set NOT NULL below)*; `ADD COLUMN direction TEXT` *(nullable at add time; set NOT NULL below)*; `ADD COLUMN reference_id UUID` *(nullable; Batch E approved — satisfies approved API spec `reference_id`; no uniqueness/FK without further approval)*; **`source_operation_id UUID NOT NULL`** (Batch E approved required; `001` already defines `source_operation_id UUID`; `003` asserts it is present/NOT NULL and does not drop it); `ADD CONSTRAINT chk_fle_entry_type CHECK (entry_type IN ('INVOICE_CHARGE','PAYMENT_CREDIT','WAIVER','REVERSAL','REFUND'))`; `ADD CONSTRAINT chk_fle_direction CHECK (direction IN ('DEBIT','CREDIT'))`; `ADD CONSTRAINT chk_fle_direction_entry_type CHECK ((entry_type IN ('INVOICE_CHARGE','REVERSAL','REFUND') AND direction = 'DEBIT') OR (entry_type IN ('PAYMENT_CREDIT','WAIVER') AND direction = 'CREDIT'))`; `ADD CONSTRAINT chk_fle_ledger_sequence_positive CHECK (ledger_sequence >= 1)`; `ADD CONSTRAINT uq_fin_ledger_student_seq UNIQUE (school_id, student_id, ledger_sequence)`; then `ALTER COLUMN ledger_sequence SET NOT NULL`; `ALTER COLUMN direction SET NOT NULL` (fresh-install tables are empty; staged upgrade paths use the §5.5 helpers before these SET NOT NULL steps). `reference_id` remains nullable; no uniqueness/FK is proposed without Gate 2 approval. Index `idx_fle_school_student_created_id ON public.financial_ledger_entries (school_id, student_id, created_at ASC, id ASC)`; index `idx_fle_source_operation (school_id, source_operation, source_operation_id)`. Append-only triggers in §6. |

### 4.4 Payment Reference Normalization Helper — `D-11` Fail-Closed Uniqueness Deferral

**Checkpoint 1 / Report 27 decision (`D-11`):** the proposed deterministic fallback `public.normalize_payment_ref(p_ref TEXT) RETURNS TEXT` is **not** provider parity and **must not underlie uniqueness**. The approved disposition is an **explicit fail-closed uniqueness deferral**:

`public.normalize_payment_ref(p_ref TEXT) RETURNS TEXT` — retained only as a **non-authoritative, unapproved helper contract** (not approved as a provider-specific normalization contract), `LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path = pg_catalog, pg_temp`, owner `app_owner`; body placeholder retained for reference only (`SELECT upper(regexp_replace(btrim(p_ref), '[[:space:]-]+', '', 'g'));`) and must not be treated as approved provider behavior.

- `normalize_payment_ref` must not be used to enforce active-reference uniqueness; no unique constraint/index may depend on `transaction_ref_normalized` or on this function (`uq_payment_submission_active_ref` removed/deferred; see §4.3).
- The helper may be materialized only as a clearly non-authoritative helper with the exact revoke/grant below, or omitted; if omitted, `transaction_ref_normalized` must be populated by an approved future provider-specific contract before it is required `NOT NULL` — materialization must **fail closed** rather than invent provider parity.
- Authoritative provider-specific normalization rules remain missing (API spec references Module 15 registry; `STK-OPEN-004` provider selection pending; no provider contract/source found). Active-reference uniqueness remains **BLOCKED — MISSING SOURCE / fail-closed deferral** until authoritative provider-specific rules and finance-owner confirmation exist, approved in a future versioned change with `B-DOM-02`/`B-DB-02`/`B-SEC-04` confirmations.
- Explicit grants for the retained helper (if materialized): `REVOKE ALL ON FUNCTION public.normalize_payment_ref(TEXT) FROM PUBLIC, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner; GRANT EXECUTE ON FUNCTION public.normalize_payment_ref(TEXT) TO app_runtime, app_owner;` owner `app_owner`; no PUBLIC or other-role execute. It must not be referenced by any uniqueness constraint/index or provider-parity assertion; `003` must fail closed if the unapproved fallback is treated as provider parity.

---

## 5. New Tables Created by `003`

All new tables: `OWNER TO app_owner`; tenant-scoped with `school_id UUID NOT NULL REFERENCES public.school_tenants(id) ON DELETE RESTRICT`; `UNIQUE (school_id, id)` where an `id` column exists; tenant-leading indexes; `REVOKE ALL` from `PUBLIC`, `app_runtime`, `app_event_consumer`, `app_platform_runtime`, `app_outbox_relay`, `app_maintenance`, `app_controlled_writer`; minimum grants stated; `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY` (MD-07); explicit fail-closed tenant policies in §7.2; **no `TRUNCATE` grant to any non-owner role**; **no `app_migrator` grants**.

### 5.1 `public.payment_reversals`

| Column | Type / Constraints |
|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT uuidv7()` |
| `school_id` | `UUID NOT NULL` |
| `verified_payment_id` | `UUID NOT NULL` |
| `operation_type` | `TEXT NOT NULL CHECK (operation_type IN ('REVERSAL','REFUND'))` |
| `currency_code` | `CHAR(3) NOT NULL DEFAULT 'ETB' CONSTRAINT chk_payment_reversals_etb_only CHECK (currency_code = 'ETB')` |
| `reversed_amount_minor` | `BIGINT NOT NULL CHECK (reversed_amount_minor > 0)` |
| `reversed_allocated_amount_minor` | `BIGINT NOT NULL CHECK (reversed_allocated_amount_minor >= 0)` |
| `voided_unallocated_amount_minor` | `BIGINT NOT NULL CHECK (voided_unallocated_amount_minor >= 0)` |
| `external_refund_ref` | `TEXT` |
| `reason` | `TEXT NOT NULL` |
| `recorded_by_membership_id` | `UUID NOT NULL` |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` |

Constraints/indexes: `chk_payment_reversal_amount_split CHECK (reversed_amount_minor = reversed_allocated_amount_minor + voided_unallocated_amount_minor)`; `uq_payment_reversals_school_id_vp UNIQUE (school_id, id, verified_payment_id)`; `uq_payment_reversals_school_payment UNIQUE (school_id, verified_payment_id)` (one full reversal/refund per verified payment); `fk_payment_reversals_vp_amount FOREIGN KEY (school_id, verified_payment_id, reversed_amount_minor) REFERENCES public.verified_payments (school_id, id, verified_amount_minor) ON DELETE RESTRICT`; `fk_payment_reversals_recorder FOREIGN KEY (school_id, recorded_by_membership_id) REFERENCES public.tenant_memberships (school_id, id) ON DELETE RESTRICT`; `CREATE UNIQUE INDEX uq_payment_reversals_ext_refund_ref ON public.payment_reversals (school_id, external_refund_ref) WHERE external_refund_ref IS NOT NULL`; `idx_pr_school_created (school_id, created_at DESC)`. Grants: `SELECT, INSERT` to `app_runtime`; `SELECT` to `sec_compliance_auditor`.

### 5.2 `public.payment_allocation_reversals`

| Column | Type / Constraints |
|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT uuidv7()` |
| `school_id` | `UUID NOT NULL` |
| `verified_payment_id` | `UUID NOT NULL` |
| `original_allocation_id` | `UUID NOT NULL` |
| `payment_reversal_id` | `UUID NOT NULL` |
| `reversed_amount_minor` | `BIGINT NOT NULL CHECK (reversed_amount_minor > 0)` |
| `currency_code` | `CHAR(3) NOT NULL DEFAULT 'ETB' CONSTRAINT chk_alloc_reversals_etb_only CHECK (currency_code = 'ETB')` |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` |

Constraints: `uq_alloc_rev_school_orig UNIQUE (school_id, original_allocation_id)`; `fk_alloc_rev_original_alloc FOREIGN KEY (school_id, original_allocation_id, verified_payment_id, reversed_amount_minor) REFERENCES public.payment_allocations (school_id, id, verified_payment_id, amount_minor) ON DELETE RESTRICT` (canonical `amount_minor`); `fk_alloc_rev_payment_reversal FOREIGN KEY (school_id, payment_reversal_id, verified_payment_id) REFERENCES public.payment_reversals (school_id, id, verified_payment_id) ON DELETE RESTRICT`; index `idx_par_school_payment_reversal (school_id, payment_reversal_id)`. Grants: `SELECT, INSERT` to `app_runtime`; `SELECT` to `sec_compliance_auditor`.

### 5.3 `public.file_attachments`

| Column | Type / Constraints |
|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT uuidv7()` |
| `school_id` | `UUID NOT NULL` |
| `uploaded_by_membership_id` | `UUID NOT NULL` |
| `storage_key` | `TEXT NOT NULL` |
| `purpose` | `TEXT NOT NULL` |
| `upload_status` | `TEXT NOT NULL CHECK (upload_status IN ('PENDING','UPLOADED','DELETED'))` |
| `attached_to_entity_type` | `TEXT` |
| `attached_to_entity_id` | `UUID` |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` |

Constraints/indexes: `uq_file_attachments_school_id UNIQUE (school_id, id)`; `chk_attachment_binding_pair CHECK ((attached_to_entity_type IS NULL AND attached_to_entity_id IS NULL) OR (attached_to_entity_type IS NOT NULL AND attached_to_entity_id IS NOT NULL))`; `fk_file_attachments_uploader FOREIGN KEY (school_id, uploaded_by_membership_id) REFERENCES public.tenant_memberships (school_id, id) ON DELETE RESTRICT`; `CREATE UNIQUE INDEX uq_file_attachments_storage_key ON public.file_attachments (school_id, storage_key)`; index `(school_id, attached_to_entity_type, attached_to_entity_id)`. Grants: `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `sec_compliance_auditor`.

### 5.4 Counters & Admission Idempotency

- **`public.student_ledger_counters`**: `school_id UUID NOT NULL`, `student_id UUID NOT NULL`, `last_sequence BIGINT NOT NULL DEFAULT 0 CHECK (last_sequence >= 0)`, `PRIMARY KEY (school_id, student_id)`, `FOREIGN KEY (school_id, student_id) REFERENCES public.students (school_id, id) ON DELETE RESTRICT`. Grants: `SELECT, INSERT, UPDATE` to `app_runtime`; `SELECT` to `sec_compliance_auditor`.
- **`public.school_student_code_counters`**: `school_id UUID NOT NULL`, `academic_year_id UUID NOT NULL`, `last_sequence BIGINT NOT NULL DEFAULT 0 CHECK (last_sequence >= 0)`, `PRIMARY KEY (school_id, academic_year_id)`, `FOREIGN KEY (school_id, academic_year_id) REFERENCES public.academic_years (school_id, id) ON DELETE RESTRICT`. Grants: `SELECT, INSERT, UPDATE` to `app_runtime`.
- **`public.admission_operation_idempotency`**: `school_id UUID NOT NULL`, `principal_membership_id UUID NOT NULL`, `operation_type TEXT NOT NULL`, `idempotency_key UUID NOT NULL`, `request_hash BYTEA NOT NULL`, `response_status SMALLINT`, `response_json JSONB`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `PRIMARY KEY (school_id, principal_membership_id, operation_type, idempotency_key)`, `FOREIGN KEY (school_id, principal_membership_id) REFERENCES public.tenant_memberships (school_id, id) ON DELETE RESTRICT`. Grants: `SELECT, INSERT, UPDATE` to `app_runtime`.

*(No `currency_code`, `legal_hold`, or `school_id`-only surrogate uniqueness on counters beyond PKs; all tenant-scoped `school_id` FKs reference `public.school_tenants(id)`.)*

### 5.5 `internal_migrations` Migration Helpers (Concrete Contracts, MD-07)

Created in schema `internal_migrations`, owned by `app_owner`, `SECURITY INVOKER`, `SET search_path = pg_catalog, pg_temp`, `REVOKE ALL ... FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor`; only owner can execute. Executor contract is `svc_migrator_login → SET LOCAL ROLE app_owner` (`MD-04`; no `app_migrator`).

1. **`internal_migrations.mig_003_backfill_student_ledger_batch(p_batch_limit INTEGER DEFAULT 1000) RETURNS TABLE (students_processed INTEGER, entries_sequenced BIGINT)`**
   - Reject `p_batch_limit IS NULL OR p_batch_limit < 1` with `22023`.
   - Select up to `p_batch_limit` distinct `(school_id, student_id)` with unsequenced ledger rows (`ledger_sequence IS NULL` — only relevant to staged upgrade paths; on fresh install returns 0 rows).
   - For each student in ascending `(school_id, student_id)` UUID order: compute `ROW_NUMBER()` over `(created_at ASC, id ASC)`, map `entry_type` → `direction` using exhaustive map (`INVOICE_CHARGE`/`REVERSAL`/`REFUND` → `DEBIT`; `PAYMENT_CREDIT`/`WAIVER` → `CREDIT`), update only `NULL` `ledger_sequence`/`direction` rows, upsert `student_ledger_counters.last_sequence` to `MAX(ledger_sequence)` in same transaction; return counts. Raise `23514` on any unknown `entry_type` or duplicate/negative sequence.

2. **`internal_migrations.mig_003_reconcile_ledger_under_freeze(p_batch_limit INTEGER DEFAULT 1000) RETURNS TABLE (students_processed INTEGER, entries_updated BIGINT)`**
   - Reject invalid limit (`22023`).
   - Step 1: reject any `NULL` or unknown `entry_type` (`23514`).
   - Step 2: materialize up to `p_batch_limit` affected `(school_id, student_id)` pairs into `pg_temp.tmp_reseq_students` using independent deterministic ordering.
   - Step 3: `UPDATE public.financial_ledger_entries SET ledger_sequence = NULL` for those students.
   - Step 4: assign deterministic `ROW_NUMBER()` `1..N` ordered by `created_at ASC, id ASC` and set `direction` from the exhaustive map.
   - Step 5: upsert `student_ledger_counters` to `MAX(ledger_sequence)`.
   - Step 6: reset counters to `0` for affected students having zero ledger entries where `last_sequence <> 0`.
   - Verify postconditions (dense `1..N`, unique, non-null direction) before returning counts.

These functions are migration utilities, not runtime APIs. They deliberately assert no business rules beyond deterministic sequencing/direction mapping already stated in approved design. **Batch E decision (Report 27):** the `mig_003_*` helper contracts are retained, with exact PL/pgSQL bodies (locking, `pg_temp` DDL, counter upsert/idempotency semantics, fail-closed assertions) to be finalized during authorized SQL authoring; no SQL is authored or authorized in S5. Their later retirement (`DROP FUNCTION`) is an operational action under future change control, not part of the baseline.

---

## 6. Status Constraints & Lifecycle Triggers

### 6.1 Triggers/Functions Created by `003`

All functions `LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp`, owner `app_owner` (using canonical schema-qualified references and explicit `RG`/`ERRCODE`).

1. `public.enforce_allocation_payable_invoice() RETURNS TRIGGER`
   - On `BEFORE INSERT ON public.payment_allocations FOR EACH ROW`: `SELECT inv.status INTO v_invoice_status FROM public.student_invoices inv WHERE inv.school_id = NEW.school_id AND inv.id = NEW.invoice_id FOR SHARE;`
   - If not found → `RAISE EXCEPTION ... USING ERRCODE = '23503'`; if status not in `('UNPAID','PARTIALLY_PAID')` → `RAISE EXCEPTION ... USING ERRCODE = '23514'`; else `RETURN NEW`.
   - Trigger name: `trg_pa_require_payable_invoice`.

2. `public.prevent_terminal_invoice_with_active_allocations() RETURNS TRIGGER`
   - On `BEFORE UPDATE OF status ON public.student_invoices FOR EACH ROW`: when `NEW.status IN ('DRAFT','VOID','CANCELLED') AND OLD.status IS DISTINCT FROM NEW.status`, raise `23514` if exists an allocation `pa` for `(NEW.school_id, NEW.id)` without a corresponding `payment_allocation_reversals` `(school_id, original_allocation_id)`; else `RETURN NEW`.
   - Trigger name: `trg_si_block_terminal_with_allocations`.

3. `public.prevent_append_only_mutation()` is inherited from `001` and reused unchanged (frozen `007` later replaces it with identical contract).

4. `public.prevent_verified_payment_principal_mutation() RETURNS TRIGGER`
   - On `BEFORE UPDATE ON public.verified_payments FOR EACH ROW`: raise `23514` if any immutable principal/provenance field changes: `NEW.id IS DISTINCT FROM OLD.id OR NEW.school_id IS DISTINCT FROM OLD.school_id OR NEW.verified_amount_minor IS DISTINCT FROM OLD.verified_amount_minor OR NEW.currency_code IS DISTINCT FROM OLD.currency_code OR NEW.submission_id IS DISTINCT FROM OLD.submission_id OR NEW.payer_guardian_id IS DISTINCT FROM OLD.payer_guardian_id OR NEW.verified_at IS DISTINCT FROM OLD.verified_at OR NEW.verified_by_membership_id IS DISTINCT FROM OLD.verified_by_membership_id`; else `RETURN NEW`. (Covers all principal/provenance columns present in `001`; nullable FKs use `IS DISTINCT FROM` so setting/clearing them is also blocked. Operational status/allocation updates added by `003` remain governed by §4.2 and are not redefined here.)
   - Triggers: `trg_vp_immutable_principal BEFORE UPDATE`; `trg_vp_no_delete BEFORE DELETE FOR EACH ROW`; `trg_vp_no_truncate BEFORE TRUNCATE FOR EACH STATEMENT` → `prevent_append_only_mutation()`.

5. `public.enforce_student_external_id_supersession() RETURNS TRIGGER` *(Batch E conditionally approved direction, Report 27; exact body finalized at authorized SQL authoring)*
   - On `BEFORE INSERT OR UPDATE ON public.student_external_ids FOR EACH ROW`: on `INSERT`, require `is_active = TRUE AND superseded_at IS NULL AND superseded_by_id IS NULL` (reject pre-superseded/node-active inserts with `23514`, except a separately approved staged import path); on `UPDATE`, require all identifier/encryption/hash/verification columns (`id`, `school_id`, `student_id`, `identifier_type`, `identifier_value_encrypted`, `encryption_iv`, `kms_key_id`, `identifier_hash`, `hmac_key_version`, `last_four`, `verification_status`, `issuing_authority`, `created_at`) unchanged (`23514` otherwise); reject any `is_active` transition from `false` to `true`; require an active row being superseded to set `is_active = false` with `superseded_at` non-null and `superseded_at >= created_at`; allow `superseded_by_id` to be set at most once from `NULL` to a non-self row in the same `(school_id, student_id, identifier_type)` (it may be set on the deactivating update only if the replacement row already exists, or in a single subsequent update after the replacement is inserted); reject clearing either `superseded_at` or `superseded_by_id` once set; reject updates to an already superseded row other than the one-time `superseded_by_id` fill. Trigger owner `app_owner`, `LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp`; bindings in §6.2.

### 6.2 Trigger Bindings (Explicit Executable List)

- `public.financial_ledger_entries`: `trg_fle_append_only_ud BEFORE UPDATE OR DELETE FOR EACH ROW`, `trg_fle_append_only_trunc BEFORE TRUNCATE FOR EACH STATEMENT` → `public.prevent_append_only_mutation()`. No UPDATE/DELETE/TRUNCATE grants to runtime.
- `public.payment_reversals`, `public.payment_allocation_reversals`: same append-only bindings (`trg_pr_append_only_ud`/`_trunc`, `trg_par_append_only_ud`/`_trunc`).
- `public.payment_allocations`: append-only/immutability bindings named to be superseded cleanly by frozen `007`'s backfill:
  - `trg_pa_immutable_batch_identity BEFORE UPDATE FOR EACH ROW` → `public.prevent_append_only_mutation()` (prevents runtime UPDATE; fresh-install backfill in `007` has zero rows and `007` explicitly drops this trigger before adding its own batch/amount immutability trigger);
  - `trg_pa_block_delete BEFORE DELETE FOR EACH ROW` → `public.prevent_append_only_mutation()`;
  - `trg_pa_block_truncate BEFORE TRUNCATE FOR EACH STATEMENT` → `public.prevent_append_only_mutation()`;
  - `trg_pa_require_payable_invoice BEFORE INSERT FOR EACH ROW` → `public.enforce_allocation_payable_invoice()`.
  `007` drops the legacy `trg_pa_immutable_batch_identity` and creates `trg_pa_immutable_batch_and_amount` (plus `trg_pa_enforce_same_tx_batch`); it drops/recreates `trg_pa_block_delete` and `trg_pa_block_truncate`; `trg_pa_require_payable_invoice` remains.
- `public.verified_payments`: `trg_vp_immutable_principal` (BEFORE UPDATE), `trg_vp_no_delete` (BEFORE DELETE), `trg_vp_no_truncate` (BEFORE TRUNCATE).
- `public.student_invoices`: `trg_si_block_terminal_with_allocations BEFORE UPDATE OF status FOR EACH ROW` → `public.prevent_terminal_invoice_with_active_allocations()`.
- `public.student_external_ids`: `trg_ext_id_enforce_supersession BEFORE INSERT OR UPDATE FOR EACH ROW` → `public.enforce_student_external_id_supersession()` (Batch E conditionally approved direction; trigger body finalized at authorized SQL authoring and covered by fail-closed catalog assertions).

---

## 7. Ownership, Grants, and RLS Policies (Explicit Executable Semantics)

### 7.1 Grant Matrix

```sql
ALTER TABLE public.payment_reversals, public.payment_allocation_reversals,
  public.file_attachments, public.student_ledger_counters,
  public.school_student_code_counters, public.admission_operation_idempotency
  OWNER TO app_owner;

REVOKE ALL ON TABLE public.payment_reversals, public.payment_allocation_reversals,
  public.file_attachments, public.student_ledger_counters,
  public.school_student_code_counters, public.admission_operation_idempotency,
  public.payment_allocations
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime,
       app_outbox_relay, app_maintenance, app_controlled_writer,
       sec_compliance_auditor, kms_registry_provisioner;

GRANT SELECT, INSERT ON TABLE public.payment_reversals,
  public.payment_allocation_reversals TO app_runtime;
GRANT SELECT, INSERT ON TABLE public.payment_allocations TO app_runtime;
GRANT UPDATE (id) ON TABLE public.payment_allocations TO app_runtime; -- row-lock only (Batch E/app canonical posture aligned with 001)
-- 003 admissions external-ID rotation: column-level only (Batch E conditionally approved design direction, Report 27; subject to B-DOM-02/B-DB-02/B-SEC-04)
GRANT UPDATE (is_active, superseded_at, superseded_by_id)
  ON TABLE public.student_external_ids TO app_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE public.file_attachments,
  public.student_ledger_counters, public.school_student_code_counters,
  public.admission_operation_idempotency TO app_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE public.verified_payments TO app_runtime;
REVOKE DELETE, TRUNCATE ON TABLE public.verified_payments,
  public.student_invoices, public.payment_submissions, public.fee_structures,
  public.student_external_ids
  FROM PUBLIC, app_runtime, app_event_consumer, app_platform_runtime,
       app_outbox_relay, app_maintenance, app_controlled_writer;
GRANT SELECT ON TABLE public.payment_reversals, public.payment_allocation_reversals,
  public.file_attachments, public.student_ledger_counters,
  public.school_student_code_counters, public.admission_operation_idempotency,
  public.payment_allocations, public.financial_ledger_entries,
  public.verified_payments, public.student_external_ids,
  public.academic_years, public.admission_applications, public.payment_submissions,
  public.student_invoices, public.fee_structures
  TO sec_compliance_auditor;
```

No `DELETE`/`TRUNCATE` grants on append-only financial tables to any runtime role; no grant to `app_migrator` (role retired per `MD-04`).

### 7.2 RLS Policies (No Comment-Only Placeholders)

All tenant tables below get `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`. Standard predicate:
`school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`.

```sql
ALTER TABLE public.payment_reversals            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_reversals            FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocation_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocation_reversals FORCE ROW LEVEL SECURITY;
ALTER TABLE public.file_attachments             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_attachments             FORCE ROW LEVEL SECURITY;
ALTER TABLE public.student_ledger_counters      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_ledger_counters      FORCE ROW LEVEL SECURITY;
ALTER TABLE public.school_student_code_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_student_code_counters FORCE ROW LEVEL SECURITY;
ALTER TABLE public.admission_operation_idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admission_operation_idempotency FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations          FORCE ROW LEVEL SECURITY;
```

Policies (exact names):
- `pol_pr_tenant ON public.payment_reversals FOR ALL TO app_runtime USING (pred) WITH CHECK (pred)` (SELECT/INSERT only by grants).
- `pol_par_tenant ON public.payment_allocation_reversals FOR ALL TO app_runtime USING (pred) WITH CHECK (pred)`.
- `pol_fa_tenant ON public.file_attachments FOR ALL TO app_runtime USING (pred) WITH CHECK (pred)`.
- `pol_slc_tenant ON public.student_ledger_counters FOR ALL TO app_runtime USING (pred) WITH CHECK (pred)`.
- `pol_sscc_tenant ON public.school_student_code_counters FOR ALL TO app_runtime USING (pred) WITH CHECK (pred)`.
- `pol_aoi_tenant ON public.admission_operation_idempotency FOR ALL TO app_runtime USING (pred) WITH CHECK (pred)`.
- For `payment_allocations` (if `001` created a generic `pol_payment_allocations_tenant`, `DROP POLICY` it first):
  - `pol_pa_select_tenant FOR SELECT TO app_runtime USING (pred)`;
  - `pol_pa_insert_tenant FOR INSERT TO app_runtime WITH CHECK (pred)`;
  - `pol_pa_update_lock_only FOR UPDATE TO app_runtime USING (pred) WITH CHECK (false)` (matches DB-CHG-003/API spec §1.6; runtime `SELECT ... FOR UPDATE` allowed, mutation always rejected).
- Retain the existing tenant policies from `001`/`002` for altered tables (`academic_years`, `admission_applications`, `student_external_ids`, finance base tables) and add FORCE if missing (open item if `001` uses non-forced for some base tables; proposed consistent FORCE across all tenant-scoped tables).
- **Auditor tenant-context policy (Batch A conditionally approved direction, Report 27; aligned with `001` §9.3):** for every table listed in the `sec_compliance_auditor` `SELECT` grant above, add `pol_<table>_auditor_select FOR SELECT TO sec_compliance_auditor USING (pred)` (`<table>` mapped to exact policy naming at SQL authoring). Auditor reads require `app.current_tenant_id` to be set; missing/blank context returns zero rows (fail-closed). No cross-tenant/global auditor policy is granted; if compliance reporting requires cross-tenant or NULL-tenant reads, that needs a separate approved policy/security decision. Exact policy names must match the approved list before materialization; `B-SEC-01`/`B-COMP-01` remain pending.
- **Owner/helper FORCE-RLS prerequisite (Batch A conditionally approved owner policy standard; Batch E direction):** `mig_003_*` helpers are `SECURITY INVOKER` and execute as `app_owner`; under `FORCE RLS`, `app_owner` relies on the approved explicit owner policy standard (`pol_<table>_owner_controlled FOR ALL TO app_owner USING (pred) WITH CHECK (pred)`) for `003` altered/new tenant tables, matching `001` §9.3; `USING (true)` is limited to `financial_operation_idempotency` and `outbox_events` owner policies (plus separately approved Batch B `sec_trust_anchor_owner` read policies), never extended here. `003` does not grant a bypass; no `BYPASSRLS`. Exact owner-policy/tenant-context contract remains subject to `B-DB-02`/`B-SEC-04` and Gate 2 before materialization. Existing `001` tables retain the `001` owner-policy standard; `003` new/altered tables receive the tenant-predicated owner policy.

---

## 8. `FRESH_DB_CHG_003` Guard and Compatibility with Frozen `007`

`003` (and `001`/`002`) must leave **all five** of these absent (frozen `007` R2 detection): `public.payment_allocation_batches`, `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, `auth.financial_idempotency_legal_holds`, `auth.kms_evidence_signing_keys`. Also absent: `payment_allocations.batch_id` / `allocation_batch_id`, `internal_maintenance.kms_pending_operations`, all DB-CHG-007 objects (`007` creates them).

Frozen `007` compatibility assertions that `003` must satisfy:
- `payment_allocations` has `school_id`, `id`, `verified_payment_id`, `invoice_id`, `created_by_membership_id`, `amount_minor`, `currency_code`, `created_at` (NOT NULL) and **no `batch_id`**.
- `verified_payments` has PK/unique `(school_id, id)` and `(school_id, id, verified_amount_minor)`; `tenant_memberships`, `school_tenants`, `financial_operation_idempotency`, `outbox_events` exist.
- `007` later locks `financial_operation_idempotency`, `payment_allocations` and adds `allocation_batch_id`, batch table, triggers, closure tables; it drops/recreates named allocation triggers as noted.

---

## 9. Known Divergences and Proposed Resolutions

| Divergence | Sources | Resolution in this spec | Gate 2 / owner status |
|---|---|---|---|
| `payment_allocations.amount_minor` vs `allocated_amount_minor` | `001`/frozen `007` require `amount_minor`; `DB-CHG-003` §3.2 constraints/FKs and API spec use `allocated_amount_minor` | Canonical DB column is `amount_minor`; all `003` constraints/FKs/triggers adapt to `amount_minor`; `003` must not add `batch_id` or `allocation_batch_id`. Future versioned documentation correction separately authorized (Batch I). | **Settled by frozen `007`; not reopened** |
| `student_external_ids` rotation grants/supersession | `001` grants only `SELECT, INSERT`; active/superseded columns added by `003`; no runtime write grant existed | Batch E conditionally approved design direction: column-level `GRANT UPDATE (is_active, superseded_at, superseded_by_id)` only; immutable encrypted/hash/verification fields; no DELETE/TRUNCATE; supersession trigger semantics §4.1/§6.1. | **Conditionally approved direction (Batch E); pending `B-DOM-02`/`B-DB-02`/`B-SEC-04` + Gate 2** |
| `app_migrator` role | `DB-CHG-003` §3.2/§3.4; API spec §1.6 | Retired per `MD-04`; actor is `svc_migrator_login → app_owner`; no `app_migrator` grants/role. | Resolved by `MD-04` (not reopened) |
| `migration_batch_progress` creator | `DB-CHG-003` §3.1/§3.2 says created by `DB-CHG-003`; `MD-07` says `001` owns it | `001` creates; `003` asserts only; no re-create/grant. | Resolved by `MD-07` (not reopened) |
| `normalize_ref(...)` / active-reference uniqueness | `DB-CHG-003` §3.3; `STK-OPEN-004` provider selection pending; API spec Module 15 registry | **`D-11` explicit fail-closed uniqueness deferral (Batch E approved):** deterministic `normalize_payment_ref` fallback is not provider parity and must not underlie uniqueness; no active-reference unique index/materialized dependency; helper retained non-authoritative only; provider-specific rules + finance-owner confirmation missing. | **BLOCKED — MISSING SOURCE / fail-closed deferral; pending `B-DOM-02`/`B-DB-02`/`B-SEC-04`** |
| `financial_ledger_entries.reference_id` / `source_operation_id` | API spec §5.5; not in `DB-CHG-003` column matrix | Batch E conditionally approved: nullable `reference_id UUID`; `source_operation_id` required (asserted present/NOT NULL); no uniqueness/FK without further approval. | **Conditionally approved direction (Batch E); pending owner confirmations + Gate 2** |
| `academic_years.status` value domain/default | API spec requires `PLANNING`/`OPEN_FOR_ENROLLMENT`/`ACTIVE`/`CLOSED`; `DB-CHG-003` says backfill unknown halts | Batch E conditionally approved: default `'PLANNING'` and four-value CHECK; fresh-install empty only, no legacy backfill; fail closed if unapproved default/enum absent. | **Conditionally approved direction (Batch E); pending `B-DOM-02`/`B-DB-02` + Gate 2** |
| `background_jobs` table | Approved API specs reference `public.background_jobs`; no DB spec defines it | Batch A conditionally approved `001` ownership; `003` verifies presence/owner only and does not alter ACL/RLS. Platform-row and worker policy/grants remain explicit pending decision in `001` §8.2/§12.2. | **Conditionally approved ownership (Batch A); worker policy pending `B-SEC-03`/`B-DB-02`** |
| `sec_compliance_auditor` RLS | `001`/`002` global/tenant auditor access; `003` new/altered tables | Batch A conditionally approved standard: explicit `pol_<table>_auditor_select` tenant-predicate policies; tenant context required; cross-tenant/NULL-tenant auditor reads unapproved. | **Conditionally approved direction; pending `B-COMP-01`/`B-SEC-01` + Gate 2** |
| `app_owner` FORCE-RLS helper path | `mig_003_*` helpers are `SECURITY INVOKER`; `003` forces RLS on tenant tables | Batch A conditionally approved owner policy standard (tenant-predicated `pol_<table>_owner_controlled`); `USING (true)` only for frozen `financial_operation_idempotency`/`outbox_events` owner policies; no bypass; exact body/tenant context finalized at SQL authoring. | **Conditionally approved direction; pending `B-DB-02`/`B-SEC-04` + Gate 2** |
| `payment_allocations` trigger names vs `007` | DB-CHG-003 generic append-only triggers; frozen `007` drops specific names | `003` uses names `007` explicitly `DROP TRIGGER IF EXISTS` / recreates, avoiding residual trigger conflicts. | Documented; verify in materialization tests |

---

## 10. Audit Row / Fingerprint Contract

Atomic audit row inserted before `COMMIT`:

- `migration_id = 'DB-CHG-003'`
- `migration_version = '1.0.0'`
- `migration_run_id = uuidv7()`
- `starting_schema_variant = 'AT_DB_CHG_002'` (proposed label; `001`/`002` metadata captures lineage)
- `synthetic_batch_headers_created = 0`
- `legacy_allocation_rows_assigned = 0`
- `metadata_jsonb`:

```json
{
  "pre_fingerprint": "FP_DB_CHG_002",
  "post_fingerprint": "FP_DB_CHG_003",
  "catalog_variant": "FRESH_DB_CHG_003",
  "implementation_of_record": "Option B IoR Replacement Baseline",
  "provenance": {
    "slot": 3,
    "file": "003_db_chg_003.sql",
    "identity": "DB-CHG-003/1.0.0",
    "historical_frozen_bytes_claimed": false
  },
  "cr_refs": ["MD-02", "MD-04", "MD-07"]
}
```

Runner `liveFingerprint()` must observe `FP_DB_CHG_003`; frozen `007` must classify starting variant `FRESH_DB_CHG_003`.

---

## 11. Traceability and Open Gate 2 Items

- Requirements covered: `FR-ERP-001`, `FR-ERP-006`, `FR-ERP-008`, `FR-ERP-010` (financial data base), `FR-WF-001`/`FR-WF-002`/`FR-WF-003` (supporting idempotency/outbox/financial operations), `NFR-002`, `NFR-005`, `NFR-010`.
- Stage B frozen dependencies provided: all six `007` prerequisite tables plus `outbox_events`, `background_jobs`; `008` outbox; `007` catalog variant preserved.
- **Decision status (Checkpoint 1 / Report 27) and remaining items before SQL materialization:**
  1. **`payment_allocations.amount_minor` (settled by frozen `007`, not reopened):** canonical column is `amount_minor`; `003` adds neither `batch_id` nor `allocation_batch_id`. The future versioned `DB-CHG-003`/API wording correction is part of separately authorized Batch I documentation reconciliation.
  2. **`student_external_ids` rotation/supersession — conditionally approved direction (Batch E):** column-level `UPDATE (is_active, superseded_at, superseded_by_id)` only; supersession trigger semantics recorded in §4.1/§6.1/§6.2; subject to `B-DOM-02`/`B-DB-02`/`B-SEC-04` confirmations and exact trigger body at SQL authoring.
  3. **`D-11` active-reference uniqueness — explicit fail-closed deferral (approved):** deterministic `normalize_payment_ref` is not provider parity and must not underlie uniqueness; no `uq_payment_submission_active_ref`; provider-specific rules + finance-owner confirmation remain missing (`BLOCKED — MISSING SOURCE`). `003` must fail closed rather than materialize fallback-based uniqueness.
  4. **`financial_ledger_entries` / `academic_years` — conditionally approved (Batch E):** nullable `reference_id`, required `source_operation_id`, default `'PLANNING'` four-value CHECK; fresh-install only/no legacy backfill; subject to `B-DOM-02`/`B-DB-02`/`B-SEC-04`.
  5. **`background_jobs` (Batch A conditionally approved ownership in `001`):** `003` verifies only; platform-row/worker policy/grants remain pending `B-SEC-03`/`B-DB-02` in `001` §8.2/§12.2.
  6. **Auditor/owner policies (Batch A conditionally approved direction):** auditor tenant-context policies/names and `app_owner` tenant-predicated owner-policy standard for `mig_003_*` execution remain subject to `B-COMP-01`/`B-SEC-01`/`B-DB-02`/`B-SEC-04` and Gate 2; `USING (true)` limited to frozen `financial_operation_idempotency`/`outbox_events` owner policies plus Batch B `sec_trust_anchor_owner` read policies.
  7. **`mig_003_*` helpers — retained (approved):** remain after fresh-install baseline (retirement only by later change); exact PL/pgSQL bodies finalized during authorized SQL authoring; no SQL authored/authorized in S5.
  8. **Protected/frozen artifacts preserved; no materialization:** no `.sql` file, manifest digest, P1 blocker, migration, or runtime execution in S5; Gate 2, Runbook v1.11, `AUTH-01`, and `AUTH-02` remain not granted/not authorized.
