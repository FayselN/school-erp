# Phase 4: Implementation Preparation — Document 4.4: Migration & Database Bootstrap Runbook (v1.8)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 4 — Implementation Preparation (Document 4 of 6)  
**Last Updated:** 2026-12-23

**Version:** 1.8 (Supersedes v1.7; closes Finding 4.4-10)

**Status:** APPROVED — FROZEN

> **Gate Boundary Notice:** All Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), Document 4.1 (v1.1), Document 4.2 (v1.1), and Document 4.3 (v1.6) baselines are **APPROVED — FROZEN** and are not reopened here. Gate 2 Runtime Verification remains **PENDING**. No application code is written until all six Phase 4 preparation documents are reviewed and approved.

## Revision Summary (v1.7 → v1.8)

|**Finding**|**Severity**|**Resolution Applied**|
|---|---|---|
|**4.4-10**|High|Closed stale migration eligibility after lock wait in **§5.3.A**: inside each per-file `BEGIN; SET LOCAL ROLE app_owner; ... COMMIT;` transaction, every Stage B runner must now acquire the shared database-scoped advisory transaction lock (`pg_advisory_xact_lock`), re-read `internal_migrations.migration_audit_logs` (or confirm `EMPTY_BOOTSTRAPPED` for `001_activity_3_2_base.sql`), recompute the live catalog fingerprint, revalidate the contiguous prefix/predecessor/pre-migration fingerprint, and confirm the target migration is still the next eligible migration before executing DDL/data changes and inserting its audit record. If another runner committed the migration while waiting on the lock, the waiting runner exits cleanly without re-executing DDL or inserting a duplicate audit row. Added competing-runner commit-path and rollback-path CI tests to **§6**.|

## 1. Purpose & Requirement Provenance

This runbook defines the exact, repeatable operational procedure for bootstrapping a PostgreSQL 18 cluster, executing the two-stage migration chain (Stage A → Stage B), verifying post-migration catalog and privilege invariants, and recovering safely from migration failures.

|**Provenance Category**|**Runbook Implications**|
|---|---|
|**Research-Based Requirements**|Zero-data-loss legacy migration guarantees for Ethiopian school financial records (synthetic allocation batches, permanent financial tombstones); strict separation of statutory audit archives from operational tables.|
|**Engineering-Validated Requirements**|Strict two-principal execution (`svc_sec_anchor_login` for Stage A, `svc_migrator_login` for Stage B) over direct PostgreSQL connections bypassing PgBouncer; per-file explicit `BEGIN; SET LOCAL ROLE ...; COMMIT;` transaction boundaries serialized by a shared database-scoped advisory transaction lock with mandatory post-lock in-transaction revalidation; in-transaction audit logging and pre-execution SHA-256 manifest digest verification; independently authorized, lock-protected, one-time Legacy Baseline Adoption for pre-manifest databases; fail-closed catalog assertions (`R1-A`–`R1-H`, `R2`, `R3`, `R4`, `R5`, `R6`); `pgaudit.log_parameter = off` enforcement; verifiable PITR base-backup and WAL-archive procedures.|

## 2. Execution Principals & Connection Rules

Every database operation runs under the least-privileged login principal authorized for that phase. PgBouncer (`6432`) is never used for bootstrap, migrations, or compliance audits; all such commands connect directly to PostgreSQL 18 (`5432`) with `psql -v ON_ERROR_STOP=1`.

|**Login Principal**|**Connection Path**|**Target Role (`SET LOCAL ROLE`)**|**Authorized Scope**|
|---|---|---|---|
|**Cluster Superuser (Bootstrap-only)**|Direct `5432`|Superuser|One-time cluster initialization (`db/bootstrap/`): install extensions (`pgsodium`, `pgaudit`), create schemas, provision the non-superuser role hierarchy, and lock away superuser credentials. Never executes Stage A/B migrations or application workloads.|
|`svc_sec_anchor_login`|Direct `5432`|`sec_trust_anchor_owner` (`NOLOGIN`)|Executes `db/migrations/stage-a-security/` exclusively. Owns `auth.kms_evidence_verification_keys` and `auth._verify_kms_evidence_core` / `verify_kms_evidence_live` / `verify_kms_evidence_historical`.|
|`svc_migrator_login`|Direct `5432`|`app_owner` (`NOLOGIN`)|Executes `db/migrations/stage-b-app/` exclusively after Stage A commits. Owns application tables, `app_writes.*`, `internal_maintenance.*`, and `internal_migrations.migration_audit_logs`.|
|`svc_compliance_auditor_login`|Direct `5432`|`sec_compliance_auditor` (`NOLOGIN`)|Dedicated `LOGIN NOINHERIT` principal with narrowly scoped membership in `sec_compliance_auditor`. Executes `SET LOCAL ROLE sec_compliance_auditor` inside read-only audit transactions to invoke `auth.verify_kms_evidence_historical(...)` and inspect `internal_migrations.migration_audit_logs`. Zero application DDL or write privileges.|
|**Runtime / Worker Logins**|PgBouncer `6432` (`api`, `worker`) / Direct `5432` (`maintenance`, `outbox`, `checkpoint_repl`)|`app_runtime`, `app_event_consumer`, `app_maintenance`, `app_outbox_relay`, `app_controlled_writer`|Application runtime only; zero DDL privileges. Note: `svc_kms_worker` has no PostgreSQL login.|

## 3. Step 1 — Cluster Bootstrap (`db/bootstrap/`)

Executed once per new PostgreSQL 18 cluster (local Docker init, disposable CI container, or staging/production provisioning).

1. **Fresh vs. Initialized Cluster Check (Repeatability):**

    - Before running bootstrap DDL, the operator/script checks `pg_roles` and `information_schema.schemata` for the presence of `sec_trust_anchor_owner`, `app_owner`, and the `internal_migrations` schema.

    - If the cluster is already initialized, bootstrap aborts cleanly without recreating or altering existing roles/schemas; any subsequent cluster-level change requires an audited, versioned maintenance script.

2. **Extension & Parameter Verification:**

    - Confirm PostgreSQL 18 server is running with `shared_preload_libraries = 'pgsodium,pgaudit'`, `pgaudit.log_parameter = off`, and `log_statement = 'none'`.

    - Enable `pgsodium` and `pgaudit` extensions in the target database and verify `pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea)` and native `uuidv7()` resolve cleanly.

3. **Schema & Role Provisioning:**

    - Create schemas: `auth`, `internal_migrations`, `internal_maintenance`, `app_writes`, and harden `public` (`REVOKE CREATE ON SCHEMA public FROM PUBLIC`).

    - Create all `NOLOGIN` group/owner roles: `sec_trust_anchor_owner`, `app_owner`, `app_runtime`, `app_event_consumer`, `app_platform_runtime`, `app_outbox_relay`, `app_maintenance`, `app_controlled_writer`, `sec_compliance_auditor`.

    - Create all `LOGIN NOINHERIT` service principals: `svc_sec_anchor_login`, `svc_migrator_login`, `svc_compliance_auditor_login`, `svc_api_login`, `svc_worker_login`, `svc_maintenance_login`, `svc_outbox_relay_login`, `svc_platform_login`, `svc_checkpoint_repl_login`, granting each only its narrowly scoped `NOLOGIN` role membership.

    - Grant `USAGE, CREATE` on schema `auth` to `sec_trust_anchor_owner` and `app_owner`; grant `USAGE, CREATE` on `public`, `internal_migrations`, `internal_maintenance`, and `app_writes` to `app_owner`; grant `USAGE` on `internal_migrations` to `sec_compliance_auditor` (with read-only `SELECT` on `internal_migrations.migration_audit_logs` granted upon table creation in `001_activity_3_2_base.sql` or Legacy Baseline Adoption).

4. **Superuser Lock-Away:**

    - Verify OPS-ST6 / CR-22 superuser inventory confirms no application, migration, or auditor login holds `SUPERUSER`, `CREATEDB`, `CREATEROLE`, or `BYPASSRLS`.

    - Remove superuser credentials from deployment/CI runner environments before proceeding to Stage A.

## 4. Step 2 — Pre-Migration PITR Verification & Stage A: Security Bootstrap

### 4.1 Pre-Migration PITR Recovery Preparation (Staging & Production)

Before executing Stage A or Stage B against any staging or production database, the operator must establish a verifiable pre-migration PITR recovery target following the approved backup/DR operational procedures (OPS-ST5):

1. **Base Backup Verification:** Confirm a recent physical base backup (e.g., via `pg_basebackup` or the approved backup solution) completed successfully and is restorable.

2. **Continuous WAL Archiving Check:** Verify `archive_mode = on`, `pg_stat_archiver` shows zero unresolved archive failures, and the WAL archive chain from the base backup through the current segment is intact.

3. **Record Pre-Migration Recovery Target:** Record the exact pre-migration recovery target—both UTC timestamp and current LSN (`SELECT pg_current_wal_lsn();`)—in the change ticket.

4. **Optional WAL Segment Switch:** If `SELECT pg_switch_wal();` is invoked to force closure of the current WAL segment, treat it strictly as a segment-switch request and verify that the resulting WAL segment has actually been archived (via `pg_stat_archiver.last_archived_wal` / archive storage check) before starting migrations.

5. **Evidence Retention:** Retain the backup identifier, WAL coverage confirmation, recorded recovery target (LSN/timestamp), and most recent OPS-ST5 restore-test result in the deployment record.

### 4.2 Stage A Execution (`db/migrations/stage-a-security/`)

- **Pre-Execution File Hygiene:** Confirm raw `.sql` files contain zero Markdown escaping artifacts (e.g., `ARRAY[]::aclitem[]`, `::regclass` unescaped).

- **Execution Command:**

    ```bash
    psql "$SEC_ANCHOR_DB_URL" -v ON_ERROR_STOP=1 \
      -f db/migrations/stage-a-security/007_db_chg_007_stage_a.sql
    ```

- **Single Authoritative Transaction Boundary:** `--single-transaction` is not passed to `psql`; the Stage A script's own explicit `BEGIN; SET LOCAL ROLE sec_trust_anchor_owner; ... COMMIT;` is the sole transaction boundary.

- **What Stage A Enforces (DB-CHG-007 v1.4.8):**

    - Verifies `pgsodium.crypto_sign_verify_detached` availability.

    - Creates/upgrades `auth.kms_evidence_verification_keys`, validates `is_active ↔ key_state` consistency (`R4`) before dropping `is_active`, and installs append-only `BEFORE UPDATE OR DELETE` + `BEFORE TRUNCATE` triggers.

    - Revokes all privileges on `auth.kms_evidence_verification_keys` from `PUBLIC`, `app_owner`, and all runtime/worker roles.

    - Installs `auth._verify_kms_evidence_core`, `auth.verify_kms_evidence_live` (`GRANT EXECUTE` to `app_owner` only), and `auth.verify_kms_evidence_historical` (`GRANT EXECUTE` to `sec_compliance_auditor` only).

- **Stage A Commit Gate:** Stage B must not be invoked unless Stage A exits with code `0` and commits cleanly.

## 5. Step 3 — Stage B: Application Migration (`db/migrations/stage-b-app/`)

**Prerequisite:** Stage A committed cleanly.

### 5.1 Ordered Migration Manifest & Audit Contract

Every Stage B migration (`001` through `007`, and all future migrations) is governed by a checked-in, immutable manifest (`db/migrations/stage-b-app/manifest.json`) and a crash-consistent in-transaction audit contract:

- **Unique, Immutable Identity:** Every Stage B migration file has a unique, immutable `(migration_id, migration_version)` pair and SHA-256 file digest recorded in `manifest.json`, along with its exact predecessor and expected pre-/post-migration catalog fingerprint.

- **In-Transaction Audit Record (Crash-Consistent):**

    - `001_activity_3_2_base.sql` (or Legacy Baseline Adoption for pre-manifest databases) ensures `internal_migrations.migration_audit_logs` exists (owned by `app_owner`, read-only `SELECT` granted to `sec_compliance_auditor`, zero runtime/worker access) with a unique constraint on `(migration_id, migration_version)` and a single-row uniqueness guard on `migration_id = 'LEGACY_BASELINE_ADOPTION'`.

    - Every Stage B migration file (`001` through `007`) inserts its own completion row into `internal_migrations.migration_audit_logs` inside the same `BEGIN; SET LOCAL ROLE app_owner; ... COMMIT;` transaction as its DDL and data changes—never as a separate post-commit write by the runner.

    - Consequently, if a migration fails or the process crashes before `COMMIT`, PostgreSQL rolls back both the DDL/data changes and the audit record atomically; if it commits, the audit record is durably present in the exact same commit.

**Ordered Stage B Chain (`manifest.json`):**

|**Seq**|**File**|**`migration_id` / `version`**|**Predecessor**|**Resulting Catalog Fingerprint**|
|---|---|---|---|---|
|1|`001_activity_3_2_base.sql`|`ACT-3.2` / `1.4.0`|`EMPTY_BOOTSTRAPPED`|`FP_ACT_3_2_BASE`|
|2|`002_db_chg_002.sql`|`DB-CHG-002` / `1.0.0`|`ACT-3.2` / `1.4.0`|`FP_DB_CHG_002`|
|3|`003_db_chg_003.sql`|`DB-CHG-003` / `1.0.0`|`DB-CHG-002` / `1.0.0`|`FP_DB_CHG_003` (`FRESH_DB_CHG_003`)|
|4|`004_db_chg_004.sql`|`DB-CHG-004` / `1.0.0`|`DB-CHG-003` / `1.0.0`|`FP_DB_CHG_004`|
|5|`005_db_chg_005.sql`|`DB-CHG-005` / `1.0.0`|`DB-CHG-004` / `1.0.0`|`FP_DB_CHG_005`|
|6|`006_db_chg_006.sql`|`DB-CHG-006` / `1.5.1`|`DB-CHG-005` / `1.0.0`|`FP_DB_CHG_006`|
|7|`007_db_chg_007_stage_b.sql`|`DB-CHG-007` / `1.4.8`|`DB-CHG-006` / `1.5.1` (or a verified Legacy Baseline Adoption record for `V1_0`–`V1_4_EQUIVALENT`)|`FP_DB_CHG_007_V1_4_8`|

### 5.2 Per-File Transaction, Shared Database-Scoped Lock & Timeout Model

- Each Stage B migration file executes as its own independent transaction via its explicit `BEGIN; SET LOCAL ROLE app_owner; ... COMMIT;` block:
```bash
psql "$MIGRATOR_DB_URL" -v ON_ERROR_STOP=1 \
  -f db/migrations/stage-b-app/<migration_file>.sql

```
- **Mandatory Shared Database-Scoped Lock:** Every Stage B execution path—including the ordinary manifest runner, every Stage B migration file (`001` through `007`), and Legacy Baseline Adoption—must acquire the exact same database-scoped advisory transaction lock immediately after `BEGIN; SET LOCAL ROLE app_owner;`:

    ```sql
    SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));
    ```

    The lock is held for the entire duration of each migration or adoption transaction and released automatically upon `COMMIT` or `ROLLBACK`. This guarantees strict serialization between concurrent Stage B migrations and Legacy Baseline Adoption attempts within the target database.

- Inside each migration transaction, `SET LOCAL lock_timeout = '10s';` and `SET LOCAL statement_timeout = '5min';` are applied locally so they restore automatically upon `COMMIT` or `ROLLBACK`.

- The migration runner executes eligible files sequentially and halts immediately upon any non-zero exit code.

### 5.3 Deterministic Resumption Eligibility, Fresh-Install Bootstrap, Digest Verification, Post-Lock Revalidation & Legacy Baseline Adoption

The runner enforces strict contiguous-prefix validation, pre-execution file digest verification, and post-lock in-transaction revalidation for all manifest-managed databases, and never silently accepts missing audit records simply because a catalog resembles a legacy state.

#### A. Standard Manifest Validation, Fresh-Install Bootstrap, SHA-256 Digest Verification & Mandatory Post-Lock Revalidation

Before executing any Stage B migration file (`001_activity_3_2_base.sql` through `007_db_chg_007_stage_b.sql`), the runner performs:

1. **Fresh-Install Bootstrap State (`EMPTY_BOOTSTRAPPED`):**

    - The runner checks whether `internal_migrations.migration_audit_logs` exists.

    - If `internal_migrations.migration_audit_logs` is absent, the runner recognizes `EMPTY_BOOTSTRAPPED` only when all expected bootstrap prerequisites exist (required schemas `auth`, `internal_migrations`, `internal_maintenance`, `app_writes`, frozen role hierarchy, `pgsodium`/`pgaudit` extensions, Stage A committed) and zero application tables exist in `public` / `app_writes` / `internal_maintenance`.

    - In `EMPTY_BOOTSTRAPPED`, the runner permits only `001_activity_3_2_base.sql`.

    - `001_activity_3_2_base.sql` acquires the database-scoped advisory lock, revalidates `EMPTY_BOOTSTRAPPED`, creates `internal_migrations.migration_audit_logs`, applies the base schema, and inserts its own completion record atomically inside its `BEGIN ... COMMIT` transaction.

    - After `001_activity_3_2_base.sql` commits, all subsequent migrations (`002`–`007`) use the normal contiguous-prefix and fingerprint validation below.

    - Any other missing-table or inconsistent state (e.g., application tables exist while `internal_migrations.migration_audit_logs` is missing, or bootstrap prerequisites are incomplete) fails closed immediately.

2. **History & Fingerprint Prefix Validation (Post-001 & Adopted Databases):**

    - Read all committed rows from `internal_migrations.migration_audit_logs` and compute the live catalog fingerprint.

    - Validate that the committed audit history is either:

        - An exact, contiguous prefix of `manifest.json` starting from `001_activity_3_2_base.sql`; or

        - A single verified Legacy Baseline Adoption record (created via §5.3.B) followed by an exact, contiguous sequence of subsequent manifest migrations starting at `007_db_chg_007_stage_b.sql`.

    - Validate that the live catalog fingerprint matches the last committed record's expected post-migration fingerprint.

    - Any missing record, duplicate `(migration_id, migration_version)`, out-of-order entry, or audit-log/catalog mismatch triggers an immediate fail-closed halt—the runner never guesses or auto-skips.

3. **Pre-Execution SHA-256 File Integrity Check:**

    - Read the expected SHA-256 digest for the target migration file from the immutable `manifest.json`.

    - Compute the SHA-256 digest of the actual `.sql` file on disk immediately before execution.

    - Compare the computed digest against the expected manifest digest.

    - Halt immediately (fail-closed, non-zero exit) if the two values differ; do not open a database transaction or execute the file.

    - The runner must never automatically update `manifest.json` digests to accommodate a modified migration file. Whenever migration contents legitimately change before release, a reviewed `manifest.json` update and a new migration version are required.

4. **Locked Execution & Mandatory Post-Lock Revalidation (4.4-10):** Inside each per-file `BEGIN; SET LOCAL ROLE app_owner; ... COMMIT;` transaction, the runner executes the following strict sequence:

    1. Acquire the shared database-scoped advisory transaction lock (`SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));`).

    2. Re-read `internal_migrations.migration_audit_logs` (or confirm `EMPTY_BOOTSTRAPPED` for `001_activity_3_2_base.sql`).

    3. Recompute the live catalog fingerprint.

    4. Revalidate the exact contiguous prefix, predecessor, and expected pre-migration fingerprint.

    5. Confirm that the target migration is still the next eligible migration.

    6. Only then execute its DDL and data changes.

    7. Insert its audit record inside the same transaction and commit.

    - **Competing-Runner Safe Exit:** If another runner has already committed that migration while this runner waited on the lock, the waiting runner safely recognizes that the migration is already committed and stops without re-executing DDL or inserting a duplicate audit record.

#### B. Controlled Legacy Baseline Adoption (Pre-Manifest `V1_0`–`V1_4_EQUIVALENT` Databases Only)

When upgrading an existing pre-manifest database (`V1_0`, `V1_1`, `V1_2`, `V1_3`, or `V1_4_EQUIVALENT`) that lacks `001`–`006` audit rows, an explicit, one-time Legacy Baseline Adoption must be executed before running `007_db_chg_007_stage_b.sql`:

> **Explicit** `FRESH_DB_CHG_003` **Exclusion:** `FRESH_DB_CHG_003` is supported only through the normal manifest-managed migration chain. It is **not** eligible for Legacy Baseline Adoption. The runner must establish the complete ordered migration history through `DB-CHG-006` before executing `DB-CHG-007` against this state.

1. **Initial Fingerprint Identification:** The adoption tool inspects the live catalog and computes its starting catalog fingerprint.

2. **Allowlist Verification:** It verifies that the fingerprint matches one of the five explicitly approved legacy states (`V1_0`, `V1_1`, `V1_2`, `V1_3`, `V1_4_EQUIVALENT`). Any unrecognized, partially upgraded, or non-legacy state (including `FRESH_DB_CHG_003`) fails closed immediately.

3. **Independent Authorization Validation:** A manually supplied ticket string is never treated as proof of authorization. Before opening the adoption write transaction, the adoption tool queries the existing deployment-approval / change-management mechanism (GitHub Actions Protected Environment deployment-approval API + OIDC runner identity, or the configured change-management API) and verifies all five conditions fail-closed:

    - **Existence:** The referenced change ticket or deployment approval record actually exists in the authoritative system.

    - **Approved State:** Its status is explicitly `APPROVED` (not `DRAFT`, `SUBMITTED`, `PENDING`, `REJECTED`, or `EXPIRED`).

    - **Scope Binding:** The approval record is explicitly bound to the exact target database/environment identifier and the exact detected legacy baseline fingerprint (e.g., `V1_3`).

    - **Authorized Principal:** The authenticated operator or deployment pipeline identity invoking the adoption tool is explicitly authorized to perform baseline adoption for that environment.

    - **Fail-Closed Enforcement:** If the approval system is unreachable, credentials are invalid, or any of the four checks above fails, the tool aborts immediately without opening a write transaction.

4. **Lock-Protected, Revalidated, One-Time Adoption Transaction (TOCTOU Safeguard):** Inside a single `BEGIN; SET LOCAL ROLE app_owner; ... COMMIT;` transaction, the tool performs in strict order:

    - **Acquire Shared Database-Scoped Migration/Adoption Lock:** Acquires the exact same database-scoped advisory transaction lock used by all Stage B migrations (`SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));`) and holds it until `COMMIT` or `ROLLBACK`.

    - **One-Time / Anti-Replay Check:** Ensures `internal_migrations.migration_audit_logs` exists (creating it if absent with `sec_compliance_auditor` read-only `SELECT` and a unique constraint preventing duplicate `LEGACY_BASELINE_ADOPTION` rows) and aborts fail-closed if any adoption or migration audit record already exists.

    - **In-Transaction Fingerprint Revalidation:** Recomputes the exact live catalog fingerprint inside the locked transaction immediately before inserting the adoption record, and aborts fail-closed if it differs from the exact legacy fingerprint bound to the validated approval in Step 3.

    - **Insert Durable Adoption Record:** Inserts the single, one-time `LEGACY_BASELINE_ADOPTION` record capturing `legacy_starting_fingerprint`, `approved_baseline_id`, `validated_approval_ref`, `authenticated_operator_identity`, `adopted_at` (UTC), and `manifest_version` (exact `manifest.json` version/digest), then commits.

5. **Deterministic Handoff:** Once committed, the standard migration runner (§5.3.A) recognizes the verified `LEGACY_BASELINE_ADOPTION` record as the deterministic predecessor of `007_db_chg_007_stage_b.sql` and proceeds—still enforcing pre-execution SHA-256 digest verification, database-scoped advisory locking, post-lock revalidation, and contiguous-prefix validation for all subsequent migrations.

### 5.4 What `007_db_chg_007_stage_b.sql` Enforces (DB-CHG-007 v1.4.8)

- **R5 Preflight:** Aborts (`23514`) if Stage A has not committed cleanly.

- **R2 Fingerprint Detection:** Classifies starting state strictly into one of 6 supported fingerprints (`FRESH_DB_CHG_003`, `V1_0`, `V1_1`, `V1_2`, `V1_3`, `V1_4_EQUIVALENT`); aborts on any unrecognized partial state. _Note:_ `_FRESH_DB_CHG_003_` _is supported only through the normal manifest-managed migration chain—it is not eligible for Legacy Baseline Adoption, and the runner must establish the complete ordered migration history through_ `_DB-CHG-006_` _before executing_ `_DB-CHG-007_` _against this state._

- **R3 Allocation-Batch Contract & Backfill:** Verifies all 9 columns, PK, unique constraint, index, ownership, and full FK semantics (`confrelid`, `conkey`, `confkey`, `confdeltype = 'r'`), backfills legacy `NULL` rows with synthetic batches, asserts zero `NULL`s remain, and records the run in `internal_migrations.migration_audit_logs` inside the same transaction.

- **R1-A–R1-H Disposition-Events Contract:** Creates/hardens `auth.tenant_closure_disposition_events`, executes self-healing table-level `REVOKE ALL` (Option A), and runs the fail-closed catalog verification (exact 8 columns, canonical defaults via `pg_get_expr`, PK, FK `ON DELETE RESTRICT`, validated `chk_tcde_event_type` & `pepper_version >= 1` CHECKs, complete B-tree index contract, zero RLS policies, exact trigger bitmasks, `PUBLIC` ACL checks, and effective table/column privilege checks including PostgreSQL 18 `MAINTAIN`).

- **R2/R6 Pepper Validation:** Aborts (`23514`) on any legacy row with `NULL` mandatory state fields, missing cryptographic metadata, or SQL 3VL `IS NOT TRUE` state-machine violation before applying `SET NOT NULL` and `CHECK` constraints.

- **KMS Transition Functions:** Installs all 4 `internal_maintenance.*` functions owned by `app_owner`, invoking `auth.verify_kms_evidence_live(...)`, granted strictly to `app_maintenance`.

## 6. Post-Migration Verification & Audit Checklist (`db/audits/`)

Run immediately after Stage B completes in local dev, CI Stage 3, and staging/production deployments:

|**Audit Check**|**Execution Principal**|**Pass Criterion**|
|---|---|---|
|`pgaudit` **Parameter Check**|`svc_maintenance_login`|`SHOW pgaudit.log_parameter;` returns `off`.|
|**Migration Audit Log & Historical Verifier Check**|`svc_compliance_auditor_login` (`SET LOCAL ROLE sec_compliance_auditor`)|`internal_migrations.migration_audit_logs` matches `manifest.json` contiguously (or via verified `LEGACY_BASELINE_ADOPTION`) through `DB-CHG-007` (`1.4.8`); `auth.verify_kms_evidence_historical(...)` is callable; zero write/DDL privileges exist.|
|**RLS & Privilege Audits (DB-CR22–DB-CR30)**|`svc_migrator_login`|`audit_cr28_rls_policies()`, `audit_cr28_effective_privileges()`, `audit_sync_sequence_unique_indexes()`, and `audit_privileged_roles()` return `0` violations.|
|**Effective/Inherited Role Verification**|`svc_migrator_login`|Confirms `svc_api_login`, `svc_worker_login`, `svc_maintenance_login`, `svc_outbox_relay_login`, and `svc_compliance_auditor_login` hold only their approved effective and inherited privileges.|
|**Negative, Concurrency & Fresh-Install Suite (Disposable CI Only)**|CI Harness|Executes `R1-A`–`R1-H` (including inherited `MAINTAIN` via `test_maint_parent`), `R2` NULL-state abort, `R3` FK mismatch abort, crash-interruption resumption (`4.4-04`), Legacy Baseline Adoption positive/negative tests (`4.4-05`, including rejection of `FRESH_DB_CHG_003`), manifest SHA-256 tamper test (`4.4-06`), Legacy Adoption authorization & TOCTOU tests (`4.4-07`), migration vs. adoption concurrency serialization test (`4.4-08`), fresh-install first-migration bootstrap test (`4.4-09`), competing-runner post-lock revalidation tests (`4.4-10`: **commit path** — Runner A acquires lock and commits; Runner B waits, acquires lock, revalidates, detects migration is already committed, and exits cleanly with zero duplicate execution or duplicate audit rows; **rollback path** — Runner A acquires lock and rolls back; Runner B waits, acquires lock, revalidates, confirms eligibility, and executes/commits cleanly), and all 6 starting fingerprints against disposable PG 18 instances.|

## 7. Failure Handling, Partial-Chain Recovery & PITR

- **Per-File Rollback & Immediate Halt:**

    - Each Stage A or Stage B migration file runs in its own explicit transaction (`BEGIN ... COMMIT`). A failed assertion (SQLSTATE `23514`, `42501`, `23503`) or mid-transaction crash rolls back only the currently executing migration file (leaving neither its DDL/data changes nor its `migration_audit_logs` record committed); previously committed migrations remain committed with their durable audit records intact.

    - The migration runner stops immediately upon failure. Operators must never blindly rerun the entire migration chain against a partially upgraded database.

- **Inspect, Remediate & Resume:**

    - Inspect `internal_migrations.migration_audit_logs` and the live catalog fingerprint against `manifest.json` to confirm the exact last committed migration (or verified `LEGACY_BASELINE_ADOPTION` record).

    - For legacy-data aborts (`R4` / `R6` / `R2`), never relax constraints or invent cryptographic metadata. Remediate offending rows via an audited, reviewed pre-migration data-fix script tested on a staging clone.

    - Resume strictly via the manifest-, digest-, lock-, post-lock-revalidated, and fingerprint-validated runner (§5.3.A), which will fail closed if any inconsistency exists.

- **Forward-Only Policy & PITR Recovery:**

    - Merged migrations are never edited in place and never rolled back via ad-hoc `DROP` scripts in production.

    - If a post-commit regression requires full restoration in staging/production, execute the approved PITR restore procedure (OPS-ST5) using the verified base backup and continuous WAL archive chain to restore to the recorded pre-migration PITR recovery target (LSN/timestamp).

## 8. Implementation-Stage Risks & Mitigations

| **Risk**                                                                           | **Likelihood** | **Impact** | **Practical Mitigation**                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------- | -------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Lock Contention During** `ACCESS EXCLUSIVE` **on** `payment_allocations` | Medium         | High       | Execute Stage B during a scheduled maintenance window with `SET LOCAL lock_timeout = '10s'` and `SET LOCAL statement_timeout = '5min'` inside each migration transaction so lock waits fail fast and auto-restore on exit. |
| **Stage B Executed Before Stage A Commits**                                        | Low            | Medium     | Enforced automatically by `R5` preflight in Stage B (`23514` abort) and ordered CI/CD pipeline stages.                                                                                                                     |
| **Markdown/Escaping Corruption or Tampering in** `.sql` **Files**              | Low            | High       | Pre-execution SHA-256 manifest digest check (`4.4-06`) blocks unreviewed file changes, and CI Stage 3 executes every raw `.sql` file directly via `psql -v ON_ERROR_STOP=1` against a real PG 18 container.                |

---

## Related Documents

- [DB-CHG-003-admissions-finance-schema.md](../04-system-design/database/DB-CHG-003-admissions-finance-schema.md)
- [DB-CHG-007-v1.4.8-migration-specification.md](../04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md)
- [physical-database-design-and-migration.md](../04-system-design/database/physical-database-design-and-migration.md)
- [local-and-ci-environment-blueprint.md](local-and-ci-environment-blueprint.md)
- [coding-standards-and-contract-generation.md](coding-standards-and-contract-generation.md)
- [evidence-archival-and-gate-2-closure.md](../06-testing/evidence-archival-and-gate-2-closure.md)
