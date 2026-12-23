# DB-CHG-003 — Admissions & Finance Physical Schema DDL

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 3 — System Design (Activity 3.3.3, Part 2 §3)  
**Version:** 1.3.2 (`DB-CHG-003` Baseline)  
**Status:** APPROVED — FROZEN *(superseded in part by subsequent migration `DB-CHG-007 v1.4.8`)*  
**Last Updated:** 2026-12-23  
**Database:** PostgreSQL 18.0+

> **Migration Lineage Note:** `DB-CHG-003` defines the base dependency-ordered DDL for Student Admissions, External Identifiers, and Finance (invoices, payments, allocations, ledger). The subsequent migration [DB-CHG-007-v1.4.8-migration-specification.md](DB-CHG-007-v1.4.8-migration-specification.md) builds on and modifies this schema (including payment allocation batches, Stage A security bootstrap, and catalog fingerprint verification). Execute migrations strictly in the ordered manifest documented in [database-bootstrap-and-migration-runbook.md](../../05-implementation/database-bootstrap-and-migration-runbook.md).

---

## 3. Physical Schema DDL (DB-CHG-003), Column Matrix & Rollout Strategy

### 3.1 Baseline Table Ownership Register

|**Table**|**Owning Baseline / Change**|**Role in DB-CHG-003**|
|---|---|---|
|`users`, `refresh_token_families`|Activity 3.2 v1.4 + DB-CHG-002|Referenced by `FOR SHARE OF u, f` locks (unchanged).|
|`academic_years`, `grade_levels`, `sections`, `students`, `student_enrollments`, `guardian_profiles`, `student_guardian_links`, `admission_applications`, `student_external_ids`|Activity 3.2 v1.4 (Baseline)|Altered by DB-CHG-003 (`academic_years.status`, `admission_applications` versioning & partial unique index, `student_external_ids` active/rotation columns & indexes).|
|`fee_structures`, `student_invoices`, `payment_submissions`, `verified_payments`, `payment_allocations`, `financial_ledger_entries`|Activity 3.2 v1.4 (Baseline)|Altered by DB-CHG-003 (ETB CHECK, balance columns, composite unique keys, invoice payability/terminal triggers, append-only immutability, ledger sequencing).|
|`financial_operation_idempotency`|Activity 3.2 v1.4 + 3.3.1 v1.1.2|Verified present with principal-scoped PK and RLS; no currency column.|
|`payment_reversals`, `payment_allocation_reversals`, `file_attachments`, `student_ledger_counters`, `school_student_code_counters`, `admission_operation_idempotency`|Created by DB-CHG-003|Created in Stage 2 with tenant RLS policies and fail-closed `app_runtime` grants.|
|`internal_migrations.migration_batch_progress`|Created by DB-CHG-003|Isolated in `internal_migrations` schema owned by `app_owner`; never granted to `app_runtime`.|

### 3.2 Complete Dependency-Ordered Physical DDL (PostgreSQL 18.0+)

-- [Executable DDL — Final Target Schema in Strict Dependency Order]

-- 1. Isolated internal_migrations schema & progress tracking (M2)
CREATE SCHEMA IF NOT EXISTS internal_migrations AUTHORIZATION app_owner;
REVOKE ALL ON SCHEMA internal_migrations FROM PUBLIC, app_runtime;
GRANT USAGE ON SCHEMA internal_migrations TO app_migrator;

CREATE TABLE internal_migrations.migration_batch_progress (
  migration_id      TEXT NOT NULL,
  task_name         TEXT NOT NULL,
  cursor_key_1      TEXT,
  cursor_key_2      TEXT,
  pass_number       INTEGER NOT NULL DEFAULT 1,
  drift_count       BIGINT,
  batches_completed BIGINT NOT NULL DEFAULT 0,
  rows_processed    BIGINT NOT NULL DEFAULT 0,
  status            TEXT NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED', 'FAILED')),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (migration_id, task_name)
);
ALTER TABLE internal_migrations.migration_batch_progress OWNER TO app_owner;
REVOKE ALL ON TABLE internal_migrations.migration_batch_progress FROM PUBLIC, app_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE internal_migrations.migration_batch_progress TO app_migrator;

-- 2. ETB-only constraints on existing financial tables
ALTER TABLE public.fee_structures ADD CONSTRAINT chk_fee_structures_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.student_invoices ADD CONSTRAINT chk_student_invoices_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.payment_submissions ADD CONSTRAINT chk_payment_submissions_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.verified_payments ADD CONSTRAINT chk_verified_payments_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.payment_allocations ADD CONSTRAINT chk_payment_allocations_etb_only CHECK (currency_code = 'ETB');
ALTER TABLE public.financial_ledger_entries ADD CONSTRAINT chk_financial_ledger_etb_only CHECK (currency_code = 'ETB');

-- 3. Invoice balance bounds & non-active protection (B5)
ALTER TABLE public.student_invoices
  ADD CONSTRAINT chk_student_invoices_paid_bounds CHECK (
    paid_amount_minor >= 0 AND paid_amount_minor <= total_amount_minor
  ),
  ADD CONSTRAINT chk_student_invoices_non_active_unpaid CHECK (
    status NOT IN ('DRAFT', 'VOID', 'CANCELLED') OR paid_amount_minor = 0
  );

-- 4. Parent composite unique keys (for declarative full-reversal FKs)
ALTER TABLE public.verified_payments
  ADD CONSTRAINT uq_verified_payments_school_id_amount UNIQUE (school_id, id, verified_amount_minor),
  ADD CONSTRAINT chk_verified_payments_alloc_bounds CHECK (
    allocated_amount_minor >= 0 AND allocated_amount_minor <= verified_amount_minor
  ),
  ADD CONSTRAINT chk_verified_payments_status CHECK (status IN ('ACTIVE', 'REVERSED', 'REFUNDED'));

ALTER TABLE public.payment_allocations
  ADD CONSTRAINT uq_pa_school_id_vp_amount UNIQUE (school_id, id, verified_payment_id, allocated_amount_minor);

-- 5. Payable-invoice & terminal-transition triggers (B3)
CREATE OR REPLACE FUNCTION public.enforce_allocation_payable_invoice()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE v_invoice_status TEXT;
BEGIN
  SELECT inv.status INTO v_invoice_status
  FROM public.student_invoices inv
  WHERE inv.school_id = NEW.school_id AND inv.id = NEW.invoice_id
  FOR SHARE;

  IF v_invoice_status IS NULL THEN
    RAISE EXCEPTION 'Target invoice % not found in school %', NEW.invoice_id, NEW.school_id;
  END IF;
  IF v_invoice_status NOT IN ('UNPAID', 'PARTIALLY_PAID') THEN
    RAISE EXCEPTION 'Cannot allocate payment to invoice % in non-payable status %', NEW.invoice_id, v_invoice_status;
  END IF;
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.enforce_allocation_payable_invoice() OWNER TO app_owner;

CREATE TRIGGER trg_pa_require_payable_invoice
  BEFORE INSERT ON public.payment_allocations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_allocation_payable_invoice();

CREATE OR REPLACE FUNCTION public.prevent_terminal_invoice_with_active_allocations()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('DRAFT', 'VOID', 'CANCELLED')
     AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF EXISTS (
      SELECT 1 FROM public.payment_allocations pa
      WHERE pa.school_id = NEW.school_id
        AND pa.invoice_id = NEW.id
        AND NOT EXISTS (
          SELECT 1 FROM public.payment_allocation_reversals par
          WHERE par.school_id = pa.school_id AND par.original_allocation_id = pa.id
        )
    ) THEN
      RAISE EXCEPTION 'Cannot transition invoice % to % while active allocations exist', NEW.id, NEW.status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.prevent_terminal_invoice_with_active_allocations() OWNER TO app_owner;

CREATE TRIGGER trg_si_block_terminal_with_allocations
  BEFORE UPDATE OF status ON public.student_invoices
  FOR EACH ROW EXECUTE FUNCTION public.prevent_terminal_invoice_with_active_allocations();

-- 6. payment_reversals
CREATE TABLE public.payment_reversals (
  id                              UUID PRIMARY KEY DEFAULT uuidv7(),
  school_id                       UUID NOT NULL,
  verified_payment_id             UUID NOT NULL,
  operation_type                  TEXT NOT NULL CHECK (operation_type IN ('REVERSAL', 'REFUND')),
  currency_code                   CHAR(3) NOT NULL DEFAULT 'ETB'
                                  CONSTRAINT chk_payment_reversals_etb_only CHECK (currency_code = 'ETB'),
  reversed_amount_minor           BIGINT NOT NULL CHECK (reversed_amount_minor > 0),
  reversed_allocated_amount_minor BIGINT NOT NULL CHECK (reversed_allocated_amount_minor >= 0),
  voided_unallocated_amount_minor BIGINT NOT NULL CHECK (voided_unallocated_amount_minor >= 0),
  external_refund_ref             TEXT,
  reason                          TEXT NOT NULL,
  recorded_by_membership_id       UUID NOT NULL,
  created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_payment_reversal_amount_split CHECK (
    reversed_amount_minor = reversed_allocated_amount_minor + voided_unallocated_amount_minor
  ),
  CONSTRAINT uq_payment_reversals_school_id_vp UNIQUE (school_id, id, verified_payment_id),
  CONSTRAINT uq_payment_reversals_school_payment UNIQUE (school_id, verified_payment_id),
  CONSTRAINT fk_payment_reversals_vp_amount
    FOREIGN KEY (school_id, verified_payment_id, reversed_amount_minor)
    REFERENCES public.verified_payments (school_id, id, verified_amount_minor)
);
CREATE UNIQUE INDEX uq_payment_reversals_ext_refund_ref
  ON public.payment_reversals (school_id, external_refund_ref)
  WHERE external_refund_ref IS NOT NULL;

-- 7. payment_allocation_reversals (canonical original_allocation_id + verified_payment_id)
CREATE TABLE public.payment_allocation_reversals (
  id                     UUID PRIMARY KEY DEFAULT uuidv7(),
  school_id              UUID NOT NULL,
  verified_payment_id    UUID NOT NULL,
  original_allocation_id UUID NOT NULL,
  payment_reversal_id    UUID NOT NULL,
  reversed_amount_minor  BIGINT NOT NULL CHECK (reversed_amount_minor > 0),
  currency_code          CHAR(3) NOT NULL DEFAULT 'ETB'
                         CONSTRAINT chk_alloc_reversals_etb_only CHECK (currency_code = 'ETB'),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_alloc_rev_school_orig UNIQUE (school_id, original_allocation_id),
  CONSTRAINT fk_alloc_rev_original_alloc
    FOREIGN KEY (school_id, original_allocation_id, verified_payment_id, reversed_amount_minor)
    REFERENCES public.payment_allocations (school_id, id, verified_payment_id, allocated_amount_minor),
  CONSTRAINT fk_alloc_rev_payment_reversal
    FOREIGN KEY (school_id, payment_reversal_id, verified_payment_id)
    REFERENCES public.payment_reversals (school_id, id, verified_payment_id)
);

-- 8. file_attachments & submission binding
CREATE TABLE public.file_attachments (
  id                        UUID PRIMARY KEY DEFAULT uuidv7(),
  school_id                 UUID NOT NULL,
  uploaded_by_membership_id UUID NOT NULL,
  storage_key               TEXT NOT NULL,
  purpose                   TEXT NOT NULL,
  upload_status             TEXT NOT NULL CHECK (upload_status IN ('PENDING', 'UPLOADED', 'DELETED')),
  attached_to_entity_type   TEXT,
  attached_to_entity_id     UUID,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_file_attachments_school_id UNIQUE (school_id, id),
  CONSTRAINT chk_attachment_binding_pair CHECK (
    (attached_to_entity_type IS NULL     AND attached_to_entity_id IS NULL)
    OR
    (attached_to_entity_type IS NOT NULL AND attached_to_entity_id IS NOT NULL)
  )
);
ALTER TABLE public.payment_submissions
  ADD CONSTRAINT fk_payment_submissions_attachment
    FOREIGN KEY (school_id, receipt_attachment_id)
    REFERENCES public.file_attachments (school_id, id);
CREATE UNIQUE INDEX uq_payment_submissions_attachment
  ON public.payment_submissions (school_id, receipt_attachment_id)
  WHERE receipt_attachment_id IS NOT NULL;

-- 9. Counters & Admission Idempotency
CREATE TABLE public.student_ledger_counters (
  school_id     UUID NOT NULL,
  student_id    UUID NOT NULL,
  last_sequence BIGINT NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
  PRIMARY KEY (school_id, student_id)
);
CREATE TABLE public.school_student_code_counters (
  school_id        UUID NOT NULL,
  academic_year_id UUID NOT NULL,
  last_sequence    BIGINT NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
  PRIMARY KEY (school_id, academic_year_id)
);
CREATE TABLE public.admission_operation_idempotency (
  school_id               UUID NOT NULL,
  principal_membership_id UUID NOT NULL,
  operation_type          TEXT NOT NULL,
  idempotency_key         UUID NOT NULL,
  request_hash            BYTEA NOT NULL,
  response_status         SMALLINT,
  response_json           JSONB,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (school_id, principal_membership_id, operation_type, idempotency_key)
);

-- 10. Ownership, Append-Only Triggers, Least-Privilege Grants & Fail-Closed RLS Policies (B2)
ALTER TABLE public.financial_ledger_entries OWNER TO app_owner;
ALTER TABLE public.payment_allocations OWNER TO app_owner;
ALTER TABLE public.payment_reversals OWNER TO app_owner;
ALTER TABLE public.payment_allocation_reversals OWNER TO app_owner;

REVOKE ALL ON TABLE public.financial_ledger_entries, public.payment_allocations,
  public.payment_reversals, public.payment_allocation_reversals,
  public.file_attachments, public.student_ledger_counters,
  public.school_student_code_counters, public.admission_operation_idempotency
  FROM PUBLIC, app_runtime;

GRANT SELECT, INSERT ON TABLE public.financial_ledger_entries, public.payment_allocations,
  public.payment_reversals, public.payment_allocation_reversals TO app_runtime;
GRANT UPDATE (id) ON public.payment_allocations TO app_runtime; -- Row-lock only; updates blocked by policy + trigger
GRANT SELECT, INSERT, UPDATE ON TABLE public.file_attachments, public.student_ledger_counters,
  public.school_student_code_counters, public.admission_operation_idempotency TO app_runtime;
REVOKE DELETE, TRUNCATE ON TABLE public.verified_payments FROM PUBLIC, app_runtime;

-- Fail-closed tenant RLS on all 6 new tenant-scoped tables + lock-only UPDATE policy on payment_allocations
ALTER TABLE public.payment_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocation_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_ledger_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_student_code_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admission_operation_idempotency ENABLE ROW LEVEL SECURITY;

-- Example tenant predicate used identically across pol_pr_*, pol_par_*, pol_fa_*, pol_slc_*, pol_sscc_*, pol_aoi_*:
-- USING (school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
-- WITH CHECK (school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
CREATE POLICY pol_pa_update_lock_only ON public.payment_allocations
  FOR UPDATE TO app_runtime
  USING (school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (false);

-- Append-only & principal-immutability triggers
CREATE OR REPLACE FUNCTION public.prevent_append_only_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Table %.% is append-only; % operations are prohibited',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP;
END;
$$;
ALTER FUNCTION public.prevent_append_only_mutation() OWNER TO app_owner;

CREATE OR REPLACE FUNCTION public.prevent_verified_payment_principal_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.school_id IS DISTINCT FROM OLD.school_id
     OR NEW.verified_amount_minor IS DISTINCT FROM OLD.verified_amount_minor
     OR NEW.currency_code IS DISTINCT FROM OLD.currency_code THEN
    RAISE EXCEPTION 'Immutable principal fields on public.verified_payments cannot be modified';
  END IF;
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.prevent_verified_payment_principal_mutation() OWNER TO app_owner;

-- Attach BEFORE UPDATE OR DELETE (FOR EACH ROW) + BEFORE TRUNCATE (FOR EACH STATEMENT)
-- to: financial_ledger_entries, payment_allocations, payment_reversals, payment_allocation_reversals
-- Attach trg_vp_immutable_principal (BEFORE UPDATE), trg_vp_no_delete (BEFORE DELETE), trg_vp_no_truncate (BEFORE TRUNCATE)
-- to: verified_payments

### 3.3 Exhaustive New-Column Classification Matrix

|**Table & Column**|**Stage 2 DDL Default**|**Backfilled?**|**Stage 4 `SET NOT NULL`?**|
|---|---|---|---|
|`student_invoices.paid_amount_minor`|`BIGINT NOT NULL DEFAULT 0`|Yes (drift-driven)|Already `NOT NULL`|
|`verified_payments.allocated_amount_minor`|`BIGINT NOT NULL DEFAULT 0`|Yes (drift-driven)|Already `NOT NULL`|
|`verified_payments.status`|`TEXT NOT NULL DEFAULT 'ACTIVE'`|Yes (from `payment_reversals`)|Already `NOT NULL`|
|`verified_payments.payment_method`|`TEXT NULL` (no invented default)|Only where deterministically mappable|No (enforced required at API)|
|`verified_payments.receipt_ref`|`TEXT NULL`|No|No (NULL for electronic)|
|`verified_payments.received_at`|`TIMESTAMPTZ NULL`|Yes (`COALESCE(verified_at, created_at)`)|**Yes** (after 0 NULLs)|
|`payment_submissions.receipt_attachment_id`|`UUID NULL`|No|No (optional)|
|`payment_submissions.transaction_ref_raw`|`TEXT NULL`|Yes (`= transaction_ref`)|**Yes** (after 0 NULLs)|
|`payment_submissions.transaction_ref_normalized`|`TEXT NULL`|Yes (`normalize_ref(...)`)|**Yes** (after 0 NULLs)|
|`student_external_ids.is_active`|`BOOLEAN NOT NULL DEFAULT TRUE`|Covered by default|Already `NOT NULL`|
|`student_external_ids.superseded_at` / `superseded_by_id`|`TIMESTAMPTZ NULL` / `UUID NULL`|No|No|
|`admission_applications.version`|`INTEGER NOT NULL DEFAULT 1`|Covered by default|Already `NOT NULL`|
|`admission_applications.reviewed_by_membership_id` / `decision_notes`|`UUID NULL` / `TEXT NULL`|No|No|
|`academic_years.status`|`TEXT NULL`|Yes (explicit mapping; unknown halts)|**Yes** (after 0 NULLs)|
|`financial_ledger_entries.ledger_sequence`|`BIGINT NULL`|Yes (student-grouped sequencing)|**Yes** (after Gate 1)|
|`financial_ledger_entries.direction`|`TEXT NULL`|Yes (exhaustive `entry_type` map)|**Yes** (after Gate 2)|

### 3.4 DB-CHG-003 Staged Migration, Cutover Gates & Smoke Tests

#### Pre-Cutover Production-Scale Validation Gate (M3)

Before production rollout, execute a full rehearsal on a production-scale clone verifying:

1. Total Stage 4 write-freeze duration stays $\le 50\%$ of the scheduled maintenance window budget, with `EXPLAIN ANALYZE` confirming index usage on `idx_fle_school_student_created_id`.

2. Two fault-injection drills pass cleanly: (a) forced verification gate failure → clean Pre-Cutover Rollback; (b) mid-batch connection drop during Stage 3A → clean resume from `internal_migrations.migration_batch_progress`.

#### Migration Stages

- **Stage 1 — Preflight Validation (Read-Only):** Verify PG $\ge 18.0$, zero non-ETB rows, zero unknown invoice statuses or ledger `entry_type` values, zero active allocations targeting `DRAFT`/`VOID`/`CANCELLED` invoices, zero over-allocations/duplicates, and investigate all legacy reversal sources (halting on unmappable legacy reversals until Finance sign-off).

- **Stage 2 — Online Schema Expansion:** Create `internal_migrations`, new tables, RLS policies, and additive columns per §3.3. Import Finance-approved mappable legacy reversals if any.

- **Stage 3A — Online Drift-Driven Batched Backfill:** Run resumable 1-tx/batch passes ($\le 10,000$ rows/batch for invoices/payments/refs; $\le 1,000$ complete students/batch via `internal_migrations.mig_003_backfill_student_ledger_batch`, `SECURITY INVOKER`, executed by `app_migrator`), checkpointing `drift_count` in `internal_migrations.migration_batch_progress` until drift converges below threshold. (Optional temporary sync trigger is **disabled by default**.)

- **Stage 3B — Pre-Freeze Concurrent Indexes:** Outside transaction blocks, build `CONCURRENTLY`:

    - Full unique indexes (attached via `USING INDEX` in Stage 4.4): `idx_uq_verified_payments_school_id_amount`, `idx_uq_pa_school_id_vp_amount`, `idx_uq_fin_ledger_student_seq`.

    - Supporting index for Stage 4 ledger reconciliation: `idx_fle_school_student_created_id ON public.financial_ledger_entries (school_id, student_id, created_at ASC, id ASC)`.

    - Standalone partial unique indexes (never attached via `USING INDEX`): `uq_admission_active_existing_student`, `uq_ext_id_active_type`, `uq_student_external_id_active_hash`, `uq_verified_payments_receipt_ref`.

    - Verify `pg_index.indisvalid = true` for every index.

- **Stage 4 — Bounded Write-Freeze, Reconciliation & Cutover:**

    - Every DDL step uses `SET LOCAL lock_timeout = '5s'; SET LOCAL statement_timeout = '120s';` with 5-attempt exponential backoff (2s, 4s, 8s, 16s, 30s).

    - **4.1 Freeze & Drain:** Enable `ADMISSION_FINANCE_MAINTENANCE_MODE = true` (`503 Retry-After: 60`), drain 100% of pre-migration instances, confirm 0 active writers in `pg_stat_activity`.

    - **4.2 Partial-Index & Terminal-Invoice Preflight:** Re-verify 0 duplicate active keys and 0 active allocations on `DRAFT`/`VOID`/`CANCELLED` invoices.

    - **4.3 Complete 10-Domain Reconciliation:** Run final drift-driven passes for invoices, verified payments, allocations, reversals, refs, admissions, and student-code counters. Run batched `internal_migrations.mig_003_reconcile_ledger_under_freeze(p_batch_limit)` (`SECURITY INVOKER`), which executes **separate sequential statements** inside PL/pgSQL:

        1. Reject any `NULL` or unknown `entry_type`.

        2. Materialize affected `(school_id, student_id)` pairs (independent of UUID order) into `pg_temp.tmp_reseq_students`.

        3. `UPDATE public.financial_ledger_entries SET ledger_sequence = NULL` for those affected students.

        4. `UPDATE public.financial_ledger_entries` assigning deterministic `ROW_NUMBER()` `1..N` (ordered by `created_at ASC, id ASC`) and `direction`.

        5. Upsert `student_ledger_counters` to `MAX(ledger_sequence)`.

        6. Repair `student_ledger_counters` rows where `last_sequence <> 0` for students with zero ledger entries (`SET last_sequence = 0`).

    - **4.4 Attach Indexes,** `SET NOT NULL`**, Constraints, Ownership & Triggers:** Attach the 3 full unique indexes via `USING INDEX`; create `uq_payment_submission_active_ref`; apply `SET NOT NULL` strictly to the 6 verified columns in §3.3; validate all composite FKs and CHECKs; apply `app_owner` ownership, grants, RLS policies, and triggers (§3.2 Step 10).

    - **4.5 Verification Gates (1–15) &** `app_runtime` **Smoke Suite (ST-1–ST-7):**

        - **15 Gates (all must return 0 violations):** (1) Ledger seq non-null; (2) Ledger direction non-null; (3) Ledger seq unique; (4) Dense `1..N` per student; (5) Counter-to-max parity; (6) Zero-entry counters `= 0`; (7) Exhaustive `entry_type`; (8) Invoice `paid_amount_minor` parity; (9) Verified payment `allocated_amount_minor` parity & `0` on reversed/refunded; (10) ETB-only across all 8 financial tables; (11) Amount bounds; (12) Invoice status consistency & 0 active allocations on `DRAFT`/`VOID`/`CANCELLED`; (13) Payment reversal aggregate parity (including zero-allocation reversals); (14) Ledger-to-allocation/reversal parity by `entry_type`/`source_operation`; (15) Student balance consistency (`DEBIT - CREDIT = active unpaid invoices + documented non-invoice adjustments`).

        - **7 Smoke Tests (run as** `app_runtime` **in rolled-back transactions):**

            - **ST-1:** End-to-end allocation + multi-allocation reversal under RLS (`SELECT ... FOR UPDATE` on `payment_allocations` succeeds).

            - **ST-2:** Append-only (`UPDATE`/`DELETE`/`TRUNCATE` fail) and `verified_payments` principal immutability.

            - **ST-3:** Payability (`trg_pa_require_payable_invoice`) & terminal-transition (`trg_si_block_terminal_with_allocations`) triggers.

            - **ST-4:** Two-session concurrency interleavings (allocation vs. void/cancel; allocation vs. reversal).

            - **ST-5:** Cross-tenant RLS isolation across all 6 new tables.

            - **ST-6:** Unset `app.current_tenant_id` fail-closed behavior.

            - **ST-7:** `internal_migrations` schema access denial for `app_runtime`.

    - **4.6 Cutover & Post-Stabilization Retirement:** Deploy 100% Part 2 instances, lift `ADMISSION_FINANCE_MAINTENANCE_MODE`, and after stabilization `DROP FUNCTION` on `internal_migrations.mig_003_*`.

- **Stage 5 — Rollback & Recovery:**

    - **Pre-Cutover (Before Step 4.6):** Drop DB-CHG-003 triggers, revoke `UPDATE (id)`, restore pre-migration `pg_class.relacl` and table owners, drop DB-CHG-003 constraints/indexes/migration objects/unused additive tables, verify old app, and resume.

    - **Post-Cutover (After Step 4.6):** Forward repair is mandatory (never drop active financial/idempotency/audit tables).

---

## Related Documents

- [admissions-and-finance-api-spec.md](../backend/admissions-and-finance-api-spec.md)
- [physical-database-design-and-migration.md](physical-database-design-and-migration.md)
- [DB-CHG-007-v1.4.8-migration-specification.md](DB-CHG-007-v1.4.8-migration-specification.md)
- [database-bootstrap-and-migration-runbook.md](../../05-implementation/database-bootstrap-and-migration-runbook.md)
