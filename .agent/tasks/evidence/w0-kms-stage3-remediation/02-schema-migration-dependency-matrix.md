# Phase 1 Deliverable 2 — Existing Schema and Migration Dependency Matrix

- **Date:** 2026-12-26
- **Status:** **PHASE 1 READ-ONLY DISCOVERY — FACTS OBSERVED; UNKNOWN OWNERSHIP NOT INFERRED**
- **Method:** Static inspection of manifest, Stage A/B SQL, bootstrap SQL, runners, audits, workers, and approved docs. **No database was executed.**

> **Legend:** `FACT` = directly observed in repository; `UNKNOWN` = no approved source found; `ABSENT` = manifest/file missing. “Expected owner” means the governing document/manifest says the relation belongs to that baseline; it does **not** assert the SQL file for that baseline creates it, because files `001`–`006` are absent.

---

## 1. Migration Chain and Identity Matrix (`db/migrations/stage-b-app/manifest.json`)

| Seq | File | `migration_id` / version | Predecessor | Pre → Post fingerprint | SHA-256 / status | File present? | Governing evidence |
|---|---|---|---|---|---|---|---|
| 1 | `001_activity_3_2_base.sql` | `ACT-3.2` / `1.4.0` | `EMPTY_BOOTSTRAPPED` | `null` → `FP_ACT_3_2_BASE` | `null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` | **ABSENT** | manifest; addendum §5; runbook §5.1 |
| 2 | `002_db_chg_002.sql` | `DB-CHG-002` / `1.0.0` | `ACT-3.2` / `1.4.0` | `FP_ACT_3_2_BASE` → `FP_DB_CHG_002` | `null` / blocked | **ABSENT** | manifest; runbook §5.1 |
| 3 | `003_db_chg_003.sql` | `DB-CHG-003` / `1.0.0` | `DB-CHG-002` / `1.0.0` | `FP_DB_CHG_002` → `FP_DB_CHG_003` | `null` / blocked | **ABSENT** | manifest; runbook §5.1 (`FP_DB_CHG_003` / `FRESH_DB_CHG_003`) |
| 4 | `004_db_chg_004.sql` | `DB-CHG-004` / `1.0.0` | `DB-CHG-003` / `1.0.0` | `FP_DB_CHG_003` → `FP_DB_CHG_004` | `null` / blocked | **ABSENT** | manifest; runbook §5.1 |
| 5 | `005_db_chg_005.sql` | `DB-CHG-005` / `1.0.0` | `DB-CHG-004` / `1.0.0` | `FP_DB_CHG_004` → `FP_DB_CHG_005` | `null` / blocked | **ABSENT** | manifest; runbook §5.1 |
| 6 | `006_db_chg_006.sql` | `DB-CHG-006` / `1.5.1` | `DB-CHG-005` / `1.0.0` | `FP_DB_CHG_005` → `FP_DB_CHG_006` | `null` / blocked | **ABSENT** | manifest; runbook §5.1 |
| 7 | `007_db_chg_007_stage_b.sql` | `DB-CHG-007` / `1.4.8` | `DB-CHG-006` / `1.5.1` | `FP_DB_CHG_006` → `FP_DB_CHG_007_V1_4_8` | `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d` | PRESENT (protected) | manifest; frozen v1.4.8; runbook |
| 8 | `008_db_chg_007_stage_b_kms_contract.sql` | `DB-CHG-007-KMS` / `1.0.0` | `DB-CHG-007` / `1.4.8` | `FP_DB_CHG_007_V1_4_8` → `FP_DB_CHG_007_KMS_V1_0_0` | `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0` | PRESENT | manifest; addendum v1.4.10; runbook |
| 9 | `009_db_chg_007_stage_b_maintenance_state.sql` | `DB-CHG-007-KMS` / `1.1.0` | `DB-CHG-007-KMS` / `1.0.0` | `FP_DB_CHG_007_KMS_V1_0_0` → `FP_DB_CHG_007_KMS_V1_1_0` | `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b` | PRESENT | manifest; addendum; runbook |

**FACT:** manifest entries are contiguous 001–009. **FACT:** `db/runner/migrate-stage-b.mjs` `loadManifest()` checks contiguity, identity/fingerprint continuity, SHA-256 format, file presence and non-null digest; missing/null entry exits `2` with `BLOCKED: prerequisite P1 unresolved` before any DB connection (lines 54–95). Thus runner cannot execute any entry while entries 1–6 are null.

---

## 2. Stage A / Stage B Execution Dependencies (Observed)

| Migration | Principal / role | Hard prerequisites observed in code/docs | Creates / changes | Source |
|---|---|---|---|---|
| Bootstrap `001` | cluster superuser | PostgreSQL 18, `pgsodium`, `pgaudit`, `uuidv7()` | `auth`, `internal_migrations`, `internal_maintenance`, `app_writes` schemas; `public` hardening | `db/bootstrap/001` |
| Bootstrap `002` | cluster superuser | bootstrap `001` | NOLOGIN roles + 10 LOGIN service roles incl. `svc_migrator_login → app_owner`, `svc_sec_anchor_login → sec_trust_anchor_owner`, `svc_maintenance_login → app_maintenance`; schema ownership (`auth` = `sec_trust_anchor_owner`; `public`/`internal_migrations`/`internal_maintenance`/`app_writes` = `app_owner`) | `db/bootstrap/002` |
| Bootstrap `003`/`004` | cluster superuser | bootstrap `002`; secret file/env | `kms_registry_provisioner` (NOLOGIN) and `svc_kms_registry_login` (LOGIN, member only of provisioner) | `db/bootstrap/003`, `004` |
| Stage A `007` (frozen) | `svc_sec_anchor_login` → `SET LOCAL ROLE sec_trust_anchor_owner` | `pgsodium.crypto_sign_verify_detached`; bootstrap roles/schemas | `auth.kms_evidence_verification_keys`, triggers, `_verify_kms_evidence_core`, old 6-arg `verify_kms_evidence_live`/`historical` (grants to `app_owner` / `sec_compliance_auditor`) | `stage-a-security/007`; v1.4.8 |
| Stage B `001`–`006` | `svc_migrator_login` → `SET LOCAL ROLE app_owner` | Bootstrap schemas/roles; sequential predecessor | **UNKNOWN DDL** — approved SQL absent | manifest; runbook §5.1 |
| Stage B `007` (frozen) | `svc_migrator_login` → `SET LOCAL ROLE app_owner` | (a) Stage A `007` committed: `auth.kms_evidence_verification_keys` owned by `sec_trust_anchor_owner`, no `is_active`, old 6-arg verifiers present; (b) six DB-CHG-003 baseline tables present: `public.school_tenants`, `public.verified_payments`, `public.tenant_memberships`, `public.payment_allocations`, `public.financial_operation_idempotency`, `public.outbox_events`; (c) one of 6 starting variants (`FRESH_DB_CHG_003`, `V1_0`, `V1_1`, `V1_2`, `V1_3`, `V1_4_EQUIVALENT`) | `public.payment_allocation_batches`; `prevent_append_only_mutation`; `internal_migrations.migration_audit_logs`; alters `payment_allocations`, `financial_operation_idempotency`; tenant closure tables/functions (`auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, etc. as present in SQL); audit row `DB-CHG-007`/`1.4.8` | `stage-b-app/007` lines 9–115, 258–264 |
| Stage A `008` (corrected) | `svc_sec_anchor_login` → `SET LOCAL ROLE sec_trust_anchor_owner` | Stage A `007` objects/triggers; bootstrap `kms_registry_provisioner` + `svc_kms_registry_login`; role attrs/membership | 3 E1b provisioning functions; drops old 6-arg verifier overloads; installs 8-arg `_verify_kms_evidence_core`/`verify_kms_evidence_live`/`historical` | `stage-a-security/008`; runbook §4.2 |
| Stage B `008` | `svc_migrator_login` → `SET LOCAL ROLE app_owner` | 7 post-lock checks: Stage A `007`+`008` 8-arg verifiers; E1b provisioning functions/grants (`kms_registry_provisioner` EXECUTE, `app_runtime` no table SELECT); old 6-arg overloads absent; prerequisite tables `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, `public.outbox_events`; `migration_audit_logs` exists & owned by `app_owner`; target `DB-CHG-007-KMS`/`1.0.0` not committed; latest audit row `DB-CHG-007`/`1.4.8` | 4 transition functions (`record_kms_deletion_scheduled`, `cancel_kms_deletion_for_legal_hold`, `confirm_kms_key_destroyed`, `record_kms_cancellation_failed_key_destroyed`) owned by `app_owner`, `SECURITY DEFINER`, EXECUTE only to `app_maintenance`; audit row `DB-CHG-007-KMS`/`1.0.0` | `stage-b-app/008` lines 14–99, 421–470 |
| Stage B `009` | `svc_migrator_login` → `SET LOCAL ROLE app_owner` | Stage B `008` 4 transition functions; `migration_audit_logs` exists/owned by `app_owner`; target `1.1.0` not committed; latest audit row `DB-CHG-007-KMS`/`1.0.0`; `internal_maintenance.kms_pending_operations` absent | `internal_maintenance.kms_pending_operations` + RLS; 9 functions (see §3); audit row `DB-CHG-007-KMS`/`1.1.0` | `stage-b-app/009` lines 16–75, 766+ |

**FACT (sequencing):** Approved `DEC-01` Option 1 fresh-install order is `Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`. Note tension: frozen Stage B `007` requires old 6-arg Stage A verifiers, while Stage A `008` drops them — this is why Stage A `008` follows Stage B `007`.

---

## 3. Schema-Object Dependency Matrix (Objects Referenced by Frozen/Dependent Migrations)

### 3.1 Relations consumed by Stage B `007` (frozen) — expected creator/owner

| Relation | Required by | Expected owning baseline per docs/manifest | Actual approved creator evidence | Status |
|---|---|---|---|---|
| `public.school_tenants` | Stage B `007` lines 40, 122, 124 etc. | Activity 3.2 baseline (DB-CHG-003 ownership register lists `school_tenants`? — **FACT:** not in B2 register; B2 register lists baseline tables as altered; `school_tenants` is assumed Activity 3.2) | **UNKNOWN — file 001 absent** | **ABSENT/UNVERIFIED** |
| `public.verified_payments` | Stage B `007` line 40, FK line 123 | Activity 3.2 baseline + altered by `DB-CHG-003` | **UNKNOWN — files 001/003 absent** (B2 §3.2 shows only ALTERs) | **ABSENT/UNVERIFIED** |
| `public.tenant_memberships` | Stage B `007` line 40, FK line 124 | Activity 3.2 baseline; referenced by `auth.resolve_tenant_membership` (B1 §13.1) | **UNKNOWN — file 001 absent** | **ABSENT/UNVERIFIED** |
| `public.payment_allocations` | Stage B `007` lines 41, 102, 246–253, 267–275 | Activity 3.2 baseline + altered by `DB-CHG-003` | **UNKNOWN — files 001/003 absent** | **ABSENT/UNVERIFIED** |
| `public.financial_operation_idempotency` | Stage B `007` lines 41, 102 | Activity 3.2 + 3.3.1 v1.1.2 (B2 register row) | **UNKNOWN — file 001 absent** | **ABSENT/UNVERIFIED** |
| `public.outbox_events` | Stage B `007` line 41; Stage B `008` line 56 | Activity 3.2 baseline / later baselines | **UNKNOWN — file 001 absent** | **ABSENT/UNVERIFIED** |
| `auth.tenant_closure_peppers` | Stage B `007` fingerprint check (lines 14, 48–51); Stage B `008` line 56 | DB-CHG-007-related; exact baseline creator U NKNOWN | **UNKNOWN** — Stage B `007` itself references existing table; exact creator not established without 001–006 | **UNKNOWN** |
| `auth.tenant_closure_disposition_events` | Stage B `007` line 15; Stage B `008` line 56 | DB-CHG-007-related; exact baseline creator UNKNOWN | **UNKNOWN** | **UNKNOWN** |
| `auth.financial_idempotency_legal_holds` | Stage B `007` line 16 (fingerprint variant) | DB-CHG-007-related; exact creator UNKNOWN | **UNKNOWN** | **UNKNOWN** |
| `auth.kms_evidence_signing_keys` | Stage B `007` line 17 (drop at line 74) | Prior/legacy object (if present) | **UNKNOWN** | **UNKNOWN** |
| `auth.kms_evidence_verification_keys` | Stage B `007` lines 22–37 | Stage A `007` creates | **PRESENT** — Stage A `007` §2 | **VERIFIED** |
| `internal_migrations.migration_audit_logs` | Stage B `007` lines 85–99; Stage B `008` lines 63–78; Stage B `009` lines 36–51 | Runbook §5.1 says `001_activity_3_2_base.sql` (or adoption) ensures it exists; Stage B `007` also `CREATE TABLE IF NOT EXISTS` | `007` contains create-if-not-exists + alteration; **001 expected to ensure it** per runbook | **UNVERIFIED pre-007** |

> **Observation (fact, not resolved):** The Stage B `007` `R2 abort` message says “missing DB-CHG-003 baseline tables”, while the manifest expects `DB-CHG-006` as predecessor. Some relations may be created by `ACT-3.2`, `DB-CHG-003`, or `004`–`006`; because `001`–`006` SQL is absent, the true per-baseline creator/ownership cannot be verified in Phase 1.

### 3.2 Relations/functions created or required by Stage A `007`/`008`, Stage B `008`/`009` (verified present in SQL)

| Object | Owner/role | Created by | Consumed by | Status |
|---|---|---|---|---|
| `auth.kms_evidence_verification_keys` | `sec_trust_anchor_owner` | Stage A `007` | Stage A `008`, audits, provisioning script | **FACT (SQL)** |
| `auth.verify_kms_evidence_live(text,uuid,smallint,uuid,text,text)` (old 6-arg) | `sec_trust_anchor_owner` | Stage A `007` | Required by Stage B `007` line 33; dropped by Stage A `008` | **FACT (SQL)** |
| `auth.verify_kms_evidence_historical(text,uuid,smallint,uuid,text,text)` (old 6-arg) | `sec_trust_anchor_owner` | Stage A `007` | Required by Stage B `007` line 34; dropped by Stage A `008` | **FACT (SQL)** |
| `auth.register_kms_evidence_verification_key(text,bytea)`, `retire...`, `revoke...` | `sec_trust_anchor_owner`; EXECUTE to `kms_registry_provisioner` | Stage A `008` | Stage B `008` checks 2 | **FACT (SQL)** |
| `auth.verify_kms_evidence_live(text,uuid,smallint,uuid,uuid,text,text,text)` (8-arg) + historical + core | `sec_trust_anchor_owner` | Stage A `008` | Stage B `008` check 1 | **FACT (SQL)** |
| `internal_maintenance.record_kms_deletion_scheduled(uuid,smallint,uuid,uuid,text,text)` | `app_owner`; EXECUTE `app_maintenance` | Stage B `008` | Stage B `009` prereq; maintenance-worker | **FACT (SQL)** |
| `internal_maintenance.cancel_kms_deletion_for_legal_hold(...)`, `confirm_kms_key_destroyed(...)`, `record_kms_cancellation_failed_key_destroyed(...)` (all 6-arg) | `app_owner`; EXECUTE `app_maintenance` | Stage B `008` | Stage B `009` prereq; maintenance-worker | **FACT (SQL)** |
| `internal_maintenance.kms_pending_operations` | `app_owner`; RLS; zero direct grants to runtime roles | Stage B `009` | Stage B `009` 9 functions; audit `003`; tests | **FACT (SQL)** |
| Nine Stage B `009` functions (see Deliverable 3/4 list): `record_kms_pending_operation`, `get_kms_pending_operation`, `record_kms_retryable_failure`, `mark_kms_reconciliation_pending`, `complete_kms_pending_operation`, `list_due_kms_pending_operations`, `claim_kms_pending_retry`, `claim_kms_pending_reconciliation`, `get_kms_disposition_state` | `app_owner`; `SECURITY DEFINER`; EXECUTE only to `app_maintenance` | Stage B `009` | `apps/maintenance-worker/src/db-transitions.ts`, audit `003`, test SQL | **FACT (SQL)** |

### 3.3 Tables explicitly assumed by `DB-CHG-003` (partial evidence only)

From `DB-CHG-003` §3.1 register (FACT): baseline tables referenced/altered include `users`, `refresh_token_families` (Activity 3.2 + DB-CHG-002), `academic_years`, `grade_levels`, `sections`, `students`, `student_enrollments`, `guardian_profiles`, `student_guardian_links`, `admission_applications`, `student_external_ids`, `fee_structures`, `student_invoices`, `payment_submissions`, `verified_payments`, `payment_allocations`, `financial_ledger_entries`. `DB-CHG-003` creates `payment_reversals`, `payment_allocation_reversals`, `file_attachments`, `student_ledger_counters`, `school_student_code_counters`, `admission_operation_idempotency`, `internal_migrations.migration_batch_progress`.

**UNKNOWN:** exact DDL/keys/constraints/functions/triggers/policies/grants for `001`–`006` (including whether `DB-CHG-003` placeholders were ever resolved in the missing executable baseline), and whether `DB-CHG-004`/`005`/`006` create the tenant closure or outbox relations. Not inferred.

---

## 4. Role / Ownership Dependency Matrix (Observed Conflicts Surface Here)

| Role / schema ownership | Bootstrap `002` fact | Referenced by | Conflict / unknown |
|---|---|---|---|
| `auth` schema owner | `sec_trust_anchor_owner` | B1 §12.3/§13.1 says `auth.resolve_tenant_membership` owned by dedicated `auth_lookup_owner` | **CONFLICT C2:** `auth_lookup_owner` role does not exist in bootstrap `002`; `auth` schema owned by `sec_trust_anchor_owner`. |
| `auth_lookup_owner` | **NOT CREATED** in bootstrap `002`/`003`/`004` | B1 §12.3/§13.1 | **CONFLICT C2** (recorded, unresolved). |
| `app_migrator` | **NOT CREATED** in bootstrap | `DB-CHG-003` §3.2 lines 34, 51 (grants on schema/table, comments) | **CONFLICT C3:** actual migration principal is `svc_migrator_login → app_owner`. |
| `svc_migrator_login` → `app_owner` | Created/configured in bootstrap `002` | Stage B runners, `007`/`008`/`009` (session_user/current_user assertions) | Consistent with runbook/Stage B SQL. |
| `svc_sec_anchor_login` → `sec_trust_anchor_owner` | bootstrap `002` | Stage A `007`/`008` | Consistent. |
| `app_maintenance` / `svc_maintenance_login` | bootstrap `002` | Stage B `008`/`009` EXECUTE grants; maintenance-worker | Consistent. |
| `kms_registry_provisioner` / `svc_kms_registry_login` | bootstrap `003`/`004` | Stage A `008`; Stage B `008` check 2 | Consistent. |
| `internal_migrations.migration_audit_logs` owner | Runbook says `app_owner` | Stage B `007`/`008`/`009` | Consistent. |

---

## 5. Derived/Consumer Dependencies (Code and Tests that Break if Contracts Change)

| Consumer | Depends on | Evidence |
|---|---|---|
| `db/runner/migrate-stage-b.mjs` | manifest entries 1–9 digests/identities; phase flags; Stage A/B prerequisites; audit rows; fingerprint transitions | lines 23–118, 408–517 |
| `db/audits/sql/002_kms_verifier_transition_contract.sql` | Stage A `008` four functions/grants; Stage B `008` transition functions | audit file |
| `db/audits/sql/003_kms_maintenance_state_contract.sql` | Stage B `009` table + 9 functions/ACLs | audit file |
| `apps/maintenance-worker/src/db-transitions.ts` | 4 Stage B `008` functions + Stage B `009` pending/retry/reconciliation functions | source |
| `tests/db-verification/migrations/008-kms-contract.test.sql` | Stage B `008` + `009` contracts; audit rows | test SQL |
| `scripts/verify-kms-stage3-static.mjs` | manifest continuity, file digests, contract names, ACL assertions | script (31 checks) |
| `db/runner/adopt-legacy-baseline.mjs` | baseline fingerprints `V1_0`–`V1_4_EQUIVALENT`, audit table, catalog verification | runner |

**FACT:** none of the missing `001`–`006` files is referenced by an existing implementation file other than manifest/runner/runbook/addendum/evidence; the missing bytes/DDL cannot be reconstructed from consumers.
