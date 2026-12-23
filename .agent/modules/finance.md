# Module Note: Financial Management (`finance/`, Module 6)

**Domain:** 1 — Core School Management  
**Wave:** Wave 1 (`3.3.3` Part 2, `DB-CHG-003`, `DB-CHG-007`)  
**SSOTs:** [`admissions-and-finance-api-spec.md`](../../docs/04-system-design/backend/admissions-and-finance-api-spec.md) (`3.3.3.6`), [`DB-CHG-003-admissions-finance-schema.md`](../../docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md), [`DB-CHG-007-v1.4.8-migration-specification.md`](../../docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md)  
**Last Updated:** 2026-12-23

## Owned Entities

`FeeStructure`, `StudentInvoice`, `InvoiceLineItem`, `PaymentSubmission`, `VerifiedPayment`, `PaymentAllocation`, `FinancialLedgerEntry`, `RefundRecord`, `PaymentReversal`, `FeeWaiverOrScholarship`, `ExpenseRecord`, `financial_operation_idempotency`.

## Non-Negotiable Invariants (`BR-012`)

- **ETB-Only, Minor Units:** PostgreSQL `BIGINT`, TS `bigint`, Dart `BigInt`, OpenAPI string `pattern: "^-?[0-9]+$"` (`Rec. B`). Zero floats.
- **One-Way 5-Stage Lifecycle:** `PaymentSubmission → Verification → VerifiedPayment → PaymentAllocation → StudentInvoice`. `REJECTED`/`DISPUTED` never create `VerifiedPayment` or touch ledger.
- **Transaction Uniqueness:** `(school_id, provider_code, transaction_ref)`; `submission_id` nullable for manual cash payments.
- **Canonical 7-Step Lock Hierarchy:** Lock `verified_payments` before target `student_invoices` (`ORDER BY id ASC FOR UPDATE`) to prevent deadlocks.
- **Append-Only Ledger:** No `UPDATE`/`DELETE` by `app_runtime`; refunds/reversals post immutable records. `credit_balance` is strictly derived.
- **Idempotency (`R3`):** Mandatory `Idempotency-Key` + RFC 8785 JCS SHA-256 fingerprint on financial POSTs; 90d response pruning + permanent tombstones (`TOMBSTONE_ONLY` recovery).
- **Currency Match:** Composite `(school_id, id, currency_code)` FKs on `payment_allocations`.
