# Phase 4: Implementation Preparation — Document 4.4: Migration & Database Bootstrap Runbook (v1.11 PROPOSED — PENDING APPROVAL)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 4 — Implementation Preparation (Document 4 of 6)  
**Last Updated:** 2026-12-26

**Version:** 1.11 **PROPOSED — PENDING APPROVAL** (versioned revision draft under Phase 2 reconciliation `MD-05`/`MD-06`; supersedes v1.10 only upon explicit approval; frozen v1.10 revision remains preserved unchanged at `docs/05-implementation/database-bootstrap-and-migration-runbook.md`; Stage 3 implementation remains NOT ACCEPTED)

**Status:** **PROPOSED — PENDING APPROVAL** (not approved or frozen; documentation/specification draft only; no `.sql` file, manifest digest change, migration execution, or runtime claim is authorized; Gate 2 Runtime Verification remains **PENDING**; Stage 3 implementation remains **NOT ACCEPTED**; runtime re-verification remains **NOT RUN/BLOCKED**; independent re-review is required)

> **Gate Boundary Notice:** All Phase 2 (v1.3), Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8), Document 4.1 (v1.1), Document 4.2 (v1.3), Document 4.3 (v1.8), and Document 4.4 v1.9/v1.10 baselines are **APPROVED — FROZEN** and are not reopened here. Gate 2 Runtime Verification remains **PENDING**. Frozen v1.10 remains the effective approved baseline until this v1.11 draft is explicitly approved. This v1.11 proposed revision only corrects Stage B phase-runner commands (`C4`), aligns the Stage A runner commands to explicit phases (`NEW-06`), corrects the Stage B `009` nine-function contract names (`C5`) to match actual Stage B `009` SQL, and cross-references addendum §4A, audit `003`, `apps/maintenance-worker/src/db-transitions.ts`; frozen `DB-CHG-007 v1.4.8`, Stage A/B `007`–`009` SQL, and v1.10 remain untouched. Stage 3 implementation remains **NOT ACCEPTED**; runtime re-verification of corrective changes is **NOT RUN/BLOCKED**; independent re-review is required. Proposed replacement specifications `001`–`006` under `docs/04-system-design/database/*.proposed.md` and this v1.11 runbook remain **PROPOSED — PENDING APPROVAL**; they are not effective baselines until Gate 2 approval and separate versioned authorization. Gate 2 must also approve the `002` resolver ownership-handoff/read-path correction and the `006` `pgvector` bootstrap/dimension decision before those baselines can be materialized.

## Revision Summary (v1.8 → v1.11 PROPOSED)

|**Finding / Scope**|**Severity**|**Resolution Applied**|
|---|---|---|
|**Phase 2 Runbook Corrections (`MD-05`/`MD-06`, resolving `C4`/`C5`)**|High|v1.11 **PROPOSED — PENDING APPROVAL**: corrected Stage B runner invocations to explicit phase flags `node db/runner/migrate-stage-b.mjs --phase stage-b-baseline` (`001`–`007`) and `node db/runner/migrate-stage-b.mjs --phase stage-b-008` (`008`–`009`), replacing invalid `--only 001..007`/`--only 007` and bare default invocations; aligned Stage A runner commands to explicit phase flags `node db/runner/migrate-stage-a.mjs --phase stage-a-007`/`--phase stage-a-008` (legacy `--only 007`/`--only 008` accepted only as aliases; one invocation runs one phase, never `007`→`008`); corrected Stage B `009` function names in the contract paragraph to the actual 9 names in `db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql`; added cross-references to `DB-CHG-007-v1.4.9-kms-addendum.md` §4A, `db/audits/sql/003_kms_maintenance_state_contract.sql`, and `apps/maintenance-worker/src/db-transitions.ts`. Frozen v1.10 preserved unchanged.|
|**Proposed Replacement Baseline Dependency & Gate 2 Preflight (`W0-KMS-S3-REMEDIATION-001` Phase 2 correction cycle)**|High|v1.11 remains **PROPOSED — PENDING APPROVAL**; proposed replacement specs `001`–`006` remain **PROPOSED — PENDING APPROVAL** and are not approved/frozen baselines. Added explicit Gate 2/P1 materialization preflight: resolver ownership-handoff (`002` §5.3) and `sec_trust_anchor_owner` read-path/RLS (`002` §5.4) require an approved versioned bootstrap/`001` correction; `006` requires `pgvector` (`vector(1536)`/HNSW proposed) absent from bootstrap `001`, so `006` fails closed until an approved bootstrap change and dimension/index decision; manifest `001`–`006` remain `sha256: null`/`BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; clarified that after Gate 2 approval and separate `APR-W0D2-01` authorization, `001`–`006` `.sql` are materialized from the approved Option B IoR replacement specifications (not claimed as historical frozen bytes); no SQL, manifest digest, or runtime execution is authorized/changed here.|
|**Corrective Reconciliation (`PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01` / `APR-SQL-04`)**|High|v1.10 (preserved): documented approved `DEC-01` Option 1 order (`Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`), phase-aware runners and fail-closed missing-baseline behavior; bootstrap `004` secret-file `KMS_REGISTRY_DB_PASSWORD_FILE` tmpfs handling with both-set rejection and env fallback (`WP-05`); corrected Stage A `008` digest and Stage B `008` strictness/ACL assertions (`WP-02`); added approved `APR-SQL-04` Stage B `009` (`DB-CHG-007-KMS` `1.1.0`) durable `internal_maintenance.kms_pending_operations` state with 9 hardened functions, RLS, execute-only grants, and audit `003` (`WP-03`); corrected audit `002` assertions under `DEC-05` (complete four-function grant/owner/`PUBLIC`/`MAINTAIN` checks; removed inaccurate guard-presence claim); recorded provisioning duplicate warning under `DEC-04`; distinguished document approval/freeze from Stage 3 **NOT ACCEPTED** / runtime **NOT RUN/BLOCKED** / independent re-review required.|
|**KMS Stage 3 (`CR-KMS-001/002/003/005`) — v1.9**|High|Documented Stage A `008` (verifier `requestId`/`responseStatus='SUCCEEDED'` replacement + E1b `sec_trust_anchor_owner` provisioning functions) after frozen `007`; Stage B `008` (6-argument transition functions + `CR-KMS-002` effective-time guards preserving `ALREADY_CANCELLED`) in manifest seq 8; tenth login `svc_kms_registry_login` → `kms_registry_provisioner` via bootstrap `003`/`004` (direct `5432`, idempotent, hidden generated password); operational provisioning separate from DDL; added post-migration audits `001_kms_provisioner_contract.sql` and `002_kms_verifier_transition_contract.sql`; Stage B baseline `001`–`006` P1/W0-D2 blocker recorded honestly.|
|*Prior v1.8* **4.4-10**|High|Closed stale migration eligibility after lock wait in **§5.3.A** (historical revision preserved).|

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
|**Cluster Superuser (Bootstrap-only)**|Direct `5432`|Superuser|One-time cluster initialization (`db/bootstrap/`): installs currently approved extensions (`pgsodium`, `pgaudit`), creates schemas, provisions the non-superuser role hierarchy, and locks away superuser credentials. Never executes Stage A/B migrations or application workloads. **`pgvector` is not installed by current bootstrap `001`;** installing it requires a separately approved versioned bootstrap change (a prerequisite only for proposed Stage B `006`, which fails closed if `vector` is absent).|
|`svc_sec_anchor_login`|Direct `5432`|`sec_trust_anchor_owner` (`NOLOGIN`)|Executes `db/migrations/stage-a-security/` exclusively. Owns `auth.kms_evidence_verification_keys` and `auth._verify_kms_evidence_core` / `verify_kms_evidence_live` / `verify_kms_evidence_historical`.|
|`svc_migrator_login`|Direct `5432`|`app_owner` (`NOLOGIN`)|Executes `db/migrations/stage-b-app/` exclusively after Stage A commits (under the approved `DEC-01` phase order). Owns application tables, `app_writes.*`, `internal_maintenance.*` (including Stage B `009` durable `kms_pending_operations` maintenance state), and `internal_migrations.migration_audit_logs`.|
|`svc_kms_registry_login`|Direct `5432`|`kms_registry_provisioner` (`NOLOGIN`, E1b)|Registered in bootstrap `003`/`004`. Member only of `kms_registry_provisioner` (`INHERIT FALSE`); executes only the three `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions (`auth.register_kms_evidence_verification_key`, `auth.retire_kms_evidence_verification_key`, `auth.revoke_kms_evidence_verification_key`). Schema `USAGE` only on `auth`; zero table privileges, zero DDL, zero runtime/worker privileges. Used by `scripts/provision-local-kms-verification-keys.mjs` (public key material only).|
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

    - **`pgvector` readiness gate (proposed Stage B `006` only):** confirm `SELECT to_regtype('vector') IS NOT NULL` if and only if an approved versioned bootstrap change has installed `pgvector`; current bootstrap does not install it. Do not install `pgvector` in this proposed runbook or from an `app_owner` migration; if absent at `006` execution time, `006` must fail closed (`42704`) before DDL/audit row. Embedding dimension/index parameters remain Gate 2 decisions.

3. **Schema & Role Provisioning:**

    - Create schemas: `auth`, `internal_migrations`, `internal_maintenance`, `app_writes`, and harden `public` (`REVOKE CREATE ON SCHEMA public FROM PUBLIC`).

    - Create all `NOLOGIN` group/owner roles: `sec_trust_anchor_owner`, `app_owner`, `app_runtime`, `app_event_consumer`, `app_platform_runtime`, `app_outbox_relay`, `app_maintenance`, `app_controlled_writer`, `sec_compliance_auditor`, plus the E1b KMS provisioning role `kms_registry_provisioner` created by `db/bootstrap/003_kms_registry_provisioner.sql` (no table ownership, `USAGE` only on schema `auth`, execute-only on the three provisioning functions; hardened against public/runtime privilege leakage including PostgreSQL 18 `MAINTAIN`).

    - Create all `LOGIN NOINHERIT` service principals: `svc_sec_anchor_login`, `svc_migrator_login`, `svc_compliance_auditor_login`, `svc_api_login`, `svc_worker_login`, `svc_maintenance_login`, `svc_outbox_relay_login`, `svc_platform_login`, `svc_checkpoint_repl_login`, plus the E1b KMS provisioning login `svc_kms_registry_login` created idempotently by `db/bootstrap/004_kms_registry_provisioner_login.sh` (member only of `kms_registry_provisioner` with `INHERIT FALSE`; direct `5432` only). Bootstrap `004` reads the password from `KMS_REGISTRY_DB_PASSWORD_FILE` (preferred tmpfs secret file, e.g. `/run/sp-secrets/kms_registry_db_password`) or env `KMS_REGISTRY_DB_PASSWORD` fallback; if both are set it fails closed (`WP-05`); secrets are never printed/passed in argv, granting each login only its narrowly scoped `NOLOGIN` role membership.

    - **Bootstrap execution order:** `001_extensions_and_schemas.sql`, `002_roles_and_privileges.sql`, `003_kms_registry_provisioner.sql`, then `bash db/bootstrap/004_kms_registry_provisioner_login.sh` (idempotent on rerun; refuses duplicate/inconsistent roles). Local Compose mounts host `.secrets/kms_registry_db_password` per file into tmpfs and sets `KMS_REGISTRY_DB_PASSWORD_FILE=/run/sp-secrets/kms_registry_db_password` (never the password in service env). Existing clusters require an audited versioned bootstrap maintenance path for the new principal; never drop/recreate the cluster.

    - Grant `USAGE, CREATE` on schema `auth` to `sec_trust_anchor_owner` and `app_owner`; grant `USAGE, CREATE` on `public`, `internal_migrations`, `internal_maintenance`, and `app_writes` to `app_owner`; grant `USAGE` on `internal_migrations` to `sec_compliance_auditor` (with read-only `SELECT` on `internal_migrations.migration_audit_logs` granted upon table creation in `001_activity_3_2_base.sql` or Legacy Baseline Adoption).

    - **Resolver ownership/read-path prerequisite (proposed Stage B `002`; Gate 2 blocking):** current bootstrap `002` creates all group roles `NOLOGIN NOINHERIT` and grants `sec_trust_anchor_owner` only schema `USAGE, CREATE` on `auth`; it grants **no table `SELECT`** and no RLS policy on `public.tenant_memberships` or `public.school_tenants`, and `app_owner` has no membership/`SET` capability in `sec_trust_anchor_owner`. Proposed `001` applies `ENABLE`/`FORCE ROW LEVEL SECURITY` to those tenant tables. Therefore the proposed `SECURITY DEFINER` `auth.resolve_tenant_membership` (owned by `sec_trust_anchor_owner`) lacks both the ownership handoff capability and a read path (`42501` or zero rows). Before `002` materialisation, Gate 2 must approve exactly one ownership-handoff mechanism (`002` §5.3) and one resolver read-path option (`002` §5.4 R1 narrow bootstrap/`001` column-scoped `SELECT` + explicit RLS policies, or R2 approved controlled helper path; R3 rejected unless `MD-03` is reapproved), implemented by a separate versioned bootstrap/`001` change. Materialized `002` must preflight and fail closed before its audit row if the approved read path/owner/ACL assertions are absent; this runbook does not alter bootstrap SQL.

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

- **Execution Command (Approved `DEC-01` Option 1 Fresh-Install Order):**

    The approved fresh-install order is `Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`. Stage A `007` must commit first; Stage B `001`–`007` then run before Stage A `008` because frozen `DB-CHG-007` Stage B `007` requires the Stage A `007` security anchor and establishes `DB-CHG-007` `1.4.8` before the versioned KMS migrations; Stage A `008` then installs the corrected verifier/provisioning contract required by Stage B `008`; Stage B `008` and `009` complete the transition and durable maintenance state contracts. Use the phase-aware runners: `node db/runner/migrate-stage-a.mjs --phase stage-a-007`, `node db/runner/migrate-stage-b.mjs --phase stage-b-baseline` (`001`–`007`), `node db/runner/migrate-stage-a.mjs --phase stage-a-008`, then `node db/runner/migrate-stage-b.mjs --phase stage-b-008` (`008`–`009`). `db/runner/migrate-stage-a.mjs` requires an explicit `--phase stage-a-007 | stage-a-008` (legacy `--only 007`/`--only 008` accepted only as aliases; a bare invocation or invalid/unknown/conflicting flags fail closed with exit code `2`); one invocation executes one phase only — it never runs full `007`→`008` in a single invocation. `db/runner/migrate-stage-b.mjs` requires an explicit `--phase` mode (`stage-b-baseline` or `stage-b-008`); a bare invocation or an invalid/`--only` Stage B invocation fails closed with exit code `2`, and any runner invocation that would violate this order or encounters P1-missing baseline `001`–`006` fails closed.

    ```bash
    # Stage A 007 (frozen security anchor; one phase per runner invocation)
    node db/runner/migrate-stage-a.mjs --phase stage-a-007
    # Stage B 001 -> 007 via manifest runner (requires Gate 2-approved 001-006 replacement files and APR-W0D2-01)
    node db/runner/migrate-stage-b.mjs --phase stage-b-baseline
    # Stage A 008 (versioned KMS provisioning/verifier contract; separate invocation)
    node db/runner/migrate-stage-a.mjs --phase stage-a-008
    # Stage B 008 -> 009 via manifest runner
    node db/runner/migrate-stage-b.mjs --phase stage-b-008
    ```

    - **Ordering & Digests:** Stage A `007_db_chg_007_stage_a.sql` (frozen `DB-CHG-007` `1.4.8`, SHA-256 `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5`) commits first. Versioned Stage A `008_db_chg_007_stage_a_kms_provisioning.sql` (`DB-CHG-007-KMS` `1.0.0`, corrective SHA-256 `c6fd2a41b14a0686e6421f74bc81cc54c6f84d2ed0c56871b5969f989d422aa1`) commits after Stage B `007` and before Stage B `008`/`009`. `db/runner/migrate-stage-a.mjs` requires an explicit `--phase stage-a-007 | stage-a-008` (legacy `--only 007`/`--only 008` is accepted only as an alias for the corresponding single phase); implicit sequencing is not permitted, one invocation executes exactly one phase, and it does not run both `007` and `008`; each phase enforces prerequisites/order and fails closed if out of order. It requires `SEC_ANCHOR_DB_URL` and synthetic `PGPASSWORD` via environment only (never argv/logs). Historical pre-corrective Stage A `008` SHA-256 `f484ee3f6ae4b1693ca11ac9cf74e363da8ec097f1214a85f9b69898058dabcd` is preserved in the addendum history and is superseded by the corrective file.

- **Single Authoritative Transaction Boundary:** `--single-transaction` is not passed to `psql`; the Stage A script's own explicit `BEGIN; SET LOCAL ROLE sec_trust_anchor_owner; ... COMMIT;` is the sole transaction boundary.

- **What Stage A `007` Enforces (frozen DB-CHG-007 v1.4.8):**

    - Verifies `pgsodium.crypto_sign_verify_detached` availability.

    - Creates/upgrades `auth.kms_evidence_verification_keys`, validates `is_active ↔ key_state` consistency (`R4`) before dropping `is_active`, and installs append-only `BEFORE UPDATE OR DELETE` + `BEFORE TRUNCATE` triggers.

    - Revokes all privileges on `auth.kms_evidence_verification_keys` from `PUBLIC`, `app_owner`, and all runtime/worker roles.

    - Installs `auth._verify_kms_evidence_core`, `auth.verify_kms_evidence_live` (`GRANT EXECUTE` to `app_owner` only), and `auth.verify_kms_evidence_historical` (`GRANT EXECUTE` to `sec_compliance_auditor` only).

- **What Stage A `008` Enforces (DB-CHG-007-KMS `1.0.0`, `CR-KMS-001` A1 + `CR-KMS-003` E1b):**

    - Preflight verifies `session_user=svc_sec_anchor_login`, `current_user=sec_trust_anchor_owner`, `pgsodium` function, Stage A `007` table/triggers, and bootstrap roles `kms_registry_provisioner`/`svc_kms_registry_login` including the required membership; any mismatch aborts fail-closed (`23514`/`42501`).

    - Adds the three E1b provisioning functions owned by `sec_trust_anchor_owner`, `SECURITY DEFINER`, `SET search_path = pg_catalog, pg_temp`: `auth.register_kms_evidence_verification_key(p_kid TEXT, p_public_key_bytes BYTEA)`, `auth.retire_kms_evidence_verification_key(p_kid TEXT)`, `auth.revoke_kms_evidence_verification_key(p_kid TEXT, p_reason TEXT)`. `EXECUTE` is granted only to `kms_registry_provisioner`; `PUBLIC` and all runtime/worker/service roles are revoked; table ACLs on `auth.kms_evidence_verification_keys` are defensively revoked from all non-owner roles. Functions accept public material only, never private keys or arbitrary columns, and enforce kid format (1–128 chars), exact 32-byte Ed25519 public key, `ACTIVE_SIGNING → RETIRED_VERIFY_ONLY → REVOKED_COMPROMISED` transitions with `FOR UPDATE` locking and timestamps.

    - Drops old verifier overloads (no insecure fallback) and replaces `auth._verify_kms_evidence_core`/`verify_kms_evidence_live`/`verify_kms_evidence_historical` with `p_expected_request_id UUID` and `p_expected_response_status TEXT` parameters; live/historical grants remain `app_owner` and `sec_compliance_auditor` only. Verification requires canonical lowercase UUIDv7 `requestId` matching the expected UUID and `responseStatus = 'SUCCEEDED'` in both expected parameter and envelope JSON string; failure envelopes are never accepted as PostgreSQL evidence.

    - **Operational provisioning step (separate from DDL):** After `kms-local` starts and exposes verification public key(s), run `node scripts/provision-local-kms-verification-keys.mjs` with `SEC_ANCHOR_DB_URL`/`KMS_REGISTRY_DB_URL`, synthetic `PGPASSWORD`/`KMS_REGISTRY_DB_PASSWORD` (or secret-file-supported env), and local `kms-local` endpoint; supports dry-run, register, existence-only duplicate handling under approved `DEC-04` Option A (documented no-op; emits warning `"Stored public-key equality was NOT verified"` because stored equality is not checked), retire, and revoke. Public keys only; never send private keys/seed to DB/SQL/logs. Historical disposable PG 18 evidence recorded the flow `ACTIVE_SIGNING → RETIRED_VERIFY_ONLY → REVOKED_COMPROMISED` with no secret output; that evidence predates the corrective `DEC-04` warning changes and has not been re-run after corrective edits (`WP-06` runtime **NOT RUN/BLOCKED**).

- **Stage A Commit Gate:** Stage B must not be invoked unless Stage A exits with code `0` and commits cleanly.

## 5. Step 3 — Stage B: Application Migration (`db/migrations/stage-b-app/`)

**Prerequisite:** Stage A committed cleanly.

### 5.1 Ordered Migration Manifest & Audit Contract

Every Stage B migration (`001` through `009`, and all future migrations) is governed by a checked-in, immutable manifest (`db/migrations/stage-b-app/manifest.json`) and a crash-consistent in-transaction audit contract:

- **Unique, Immutable Identity:** Every Stage B migration file has a unique, immutable `(migration_id, migration_version)` pair and SHA-256 file digest recorded in `manifest.json`, along with its exact predecessor and expected pre-/post-migration catalog fingerprint.

- **In-Transaction Audit Record (Crash-Consistent):**

    - `001_activity_3_2_base.sql` (or Legacy Baseline Adoption for pre-manifest databases) ensures `internal_migrations.migration_audit_logs` exists (owned by `app_owner`, read-only `SELECT` granted to `sec_compliance_auditor`, zero runtime/worker access) with a unique constraint on `(migration_id, migration_version)` and a single-row uniqueness guard on `migration_id = 'LEGACY_BASELINE_ADOPTION'`.

    - Every Stage B migration file (`001` through `009`) inserts its own completion row into `internal_migrations.migration_audit_logs` inside the same `BEGIN; SET LOCAL ROLE app_owner; ... COMMIT;` transaction as its DDL and data changes—never as a separate post-commit write by the runner.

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
|8|`008_db_chg_007_stage_b_kms_contract.sql`|`DB-CHG-007-KMS` / `1.0.0`|`DB-CHG-007` / `1.4.8`|`FP_DB_CHG_007_KMS_V1_0_0`|
|9|`009_db_chg_007_stage_b_maintenance_state.sql`|`DB-CHG-007-KMS` / `1.1.0`|`DB-CHG-007-KMS` / `1.0.0`|`FP_DB_CHG_007_KMS_V1_1_0`|

**Stage B `008` Contract (`CR-KMS-001` A1 / `CR-KMS-002` A; corrective `WP-02`):** Runs as `svc_migrator_login` → `SET LOCAL ROLE app_owner` direct `5432` under the shared `internal_migrations.stage_b_lock` advisory transaction lock with seven post-lock revalidation checks (roles; Stage A `008` verifier signatures; Stage A `008` E1b provisioning functions/grants/no runtime table privilege; old verifier overloads absent; prerequisite tables; `internal_migrations.migration_audit_logs` present; target `DB-CHG-007-KMS`/`1.0.0` not committed and latest audit row is `DB-CHG-007`/`1.4.8`). Drops old 5-argument `internal_maintenance.*` transitions and installs 6-argument functions adding `p_request_id UUID` between `p_disposition_operation_id` and `p_kms_key_arn`: `record_kms_deletion_scheduled`, `cancel_kms_deletion_for_legal_hold`, `confirm_kms_key_destroyed`, `record_kms_cancellation_failed_key_destroyed`; all owned by `app_owner`, `SECURITY DEFINER`, fixed `search_path`, `EXECUTE` to `app_maintenance` only with explicit `PUBLIC` and runtime/worker revocation assertions and owner checks. `cancel_kms_deletion_for_legal_hold` preserves idempotent `ALREADY_CANCELLED` then requires `NOW() < kms_deletion_effective_at` (equality/after rejects `23514` with zero mutation); `record_kms_cancellation_failed_key_destroyed` requires `NOW() >= kms_deletion_effective_at` (earlier/null rejects `23514` with zero mutation). Inserts one atomic audit row `DB-CHG-007-KMS`/`1.0.0` with `pre_fingerprint=FP_DB_CHG_007_V1_4_8`, `post_fingerprint=FP_DB_CHG_007_KMS_V1_0_0`, `cr_refs=['CR-KMS-001','CR-KMS-002']`. Corrective SHA-256 `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0`.

**Stage B `009` Maintenance-State Contract (`APR-SQL-04`; `DEC-06`; corrected under Phase 2 `MD-05`/`MD-06`):** Runs as `svc_migrator_login` → `SET LOCAL ROLE app_owner` direct `5432` under the shared `stage_b_lock` with pre-lock/post-lock lineage checks and inserts one atomic audit row `DB-CHG-007-KMS`/`1.1.0` (`pre_fingerprint=FP_DB_CHG_007_KMS_V1_0_0`, `post_fingerprint=FP_DB_CHG_007_KMS_V1_1_0`). Adds the durable `internal_maintenance.kms_pending_operations` pending/retry state table owned by `app_owner` with RLS and zero direct table `SELECT`/DML/`MAINTAIN` grants to `app_maintenance`, `app_runtime`, or runtime/worker roles. Creates 9 hardened `SECURITY DEFINER` functions owned by `app_owner` with fixed `search_path = pg_catalog, pg_temp` and execute-only grants to `app_maintenance` (disposition state plus bounded retry/pending state): `record_kms_pending_operation`, `get_kms_pending_operation` (returns only `status = 'PENDING'`), `record_kms_retryable_failure` (accepts only retryable `KMS_THROTTLED`/`KMS_UNAVAILABLE`, requires `next_attempt_at > NOW()`, dead-letters when `attempt_count >= max_attempts`, otherwise sets `RETRY_SCHEDULED`), `mark_kms_reconciliation_pending`, `complete_kms_pending_operation`, `list_due_kms_pending_operations` (returns `due_reason` `RETRY_DUE` / `RECONCILIATION_PENDING` / `REQUEST_TIMEOUT`), `claim_kms_pending_retry`, `claim_kms_pending_reconciliation` (rotates `request_id` to a fresh UUID, increments `reconciliation_attempt_count`, sets requested operation type/status), and `get_kms_disposition_state` (returns authoritative `disposition_state`, `legal_hold_cancellation_required`, `kms_deletion_effective_at`, `disposition_operation_id`, `kms_key_arn`; no fabricated state/time); retry/reconciliation claims rotate `request_id` to a fresh UUID and enforce due/status/attempt bounds. The authoritative contract text is `DB-CHG-007-v1.4.9-kms-addendum.md` §4A, post-migration catalog assertions are in `db/audits/sql/003_kms_maintenance_state_contract.sql`, and the maintenance-worker consumer of these functions is `apps/maintenance-worker/src/db-transitions.ts` (execute-only `SECURITY DEFINER` calls; no direct table writes). Entry 9 corrective SHA-256 `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b`.

**Manifest P1 Blocker (Current):** `db/migrations/stage-b-app/manifest.json` is contiguous `001`–`009`; entries `001`–`006` have `sha256: null` and `digest_status: BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` because the historical frozen baseline SQL bytes are unavailable. Proposed replacement specifications `001`–`006` (`Option B IoR Replacement Baseline`, `PROPOSED — PENDING APPROVAL`) are not yet approved baselines; `db/runner/migrate-stage-b.mjs` fails closed with exit 2 before any DB connection, and SQL is never fabricated/reconstructed or claimed as historical frozen bytes. Stage B `008`/`009` execution, audits `002`/`003`, transition boundary/maintenance-state assertions, and tamper/competing-runner tests remain `BLOCKED` until Gate 2 approves the replacement specifications and a separate `APR-W0D2-01` authorization materializes `001`–`006` `.sql` from those approved specifications and updates manifest digests/status accordingly (including resolution of the `002` resolver ownership/read-path and `006` `pgvector` prerequisites).

### 5.2 Per-File Transaction, Shared Database-Scoped Lock & Timeout Model

- Each Stage B migration file executes as its own independent transaction via its explicit `BEGIN; SET LOCAL ROLE app_owner; ... COMMIT;` block:
```bash
psql "$MIGRATOR_DB_URL" -v ON_ERROR_STOP=1 \
  -f db/migrations/stage-b-app/<migration_file>.sql

```
- **Mandatory Shared Database-Scoped Lock:** Every Stage B execution path—including the ordinary manifest runner, every Stage B migration file (`001` through `009`), and Legacy Baseline Adoption—must acquire the exact same database-scoped advisory transaction lock immediately after `BEGIN; SET LOCAL ROLE app_owner;`:

    ```sql
    SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));
    ```

    The lock is held for the entire duration of each migration or adoption transaction and released automatically upon `COMMIT` or `ROLLBACK`. This guarantees strict serialization between concurrent Stage B migrations and Legacy Baseline Adoption attempts within the target database.

- Inside each migration transaction, `SET LOCAL lock_timeout = '10s';` and `SET LOCAL statement_timeout = '5min';` are applied locally so they restore automatically upon `COMMIT` or `ROLLBACK`.

- The migration runner executes eligible files sequentially and halts immediately upon any non-zero exit code.

### 5.3 Deterministic Resumption Eligibility, Fresh-Install Bootstrap, Digest Verification, Post-Lock Revalidation & Legacy Baseline Adoption

The runner enforces strict contiguous-prefix validation, pre-execution file digest verification, and post-lock in-transaction revalidation for all manifest-managed databases, and never silently accepts missing audit records simply because a catalog resembles a legacy state.

#### A. Standard Manifest Validation, Fresh-Install Bootstrap, SHA-256 Digest Verification & Mandatory Post-Lock Revalidation

Before executing any Stage B migration file (`001_activity_3_2_base.sql` through `009_db_chg_007_stage_b_maintenance_state.sql`), the runner performs:

1. **Fresh-Install Bootstrap State (`EMPTY_BOOTSTRAPPED`):**

    - The runner checks whether `internal_migrations.migration_audit_logs` exists.

    - If `internal_migrations.migration_audit_logs` is absent, the runner recognizes `EMPTY_BOOTSTRAPPED` only when all expected bootstrap prerequisites exist (required schemas `auth`, `internal_migrations`, `internal_maintenance`, `app_writes`, frozen role hierarchy, `pgsodium`/`pgaudit` extensions, Stage A committed) and zero application tables exist in `public` / `app_writes` / `internal_maintenance`.

    - In `EMPTY_BOOTSTRAPPED`, the runner permits only `001_activity_3_2_base.sql`.

    - `001_activity_3_2_base.sql` acquires the database-scoped advisory lock, revalidates `EMPTY_BOOTSTRAPPED`, creates `internal_migrations.migration_audit_logs`, applies the base schema, and inserts its own completion record atomically inside its `BEGIN ... COMMIT` transaction.

    - After `001_activity_3_2_base.sql` commits, all subsequent migrations (`002`–`009`) use the normal contiguous-prefix and fingerprint validation below.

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

- **KMS Transition Functions (frozen `007`):** Installs the original 4 five-argument `internal_maintenance.*` transition functions owned by `app_owner`, invoking `auth.verify_kms_evidence_live(...)`, granted strictly to `app_maintenance`; these are superseded by the versioned 6-argument four transition functions in Stage B `008` and supplemented (not replaced) by the 9 durable maintenance-state/retry functions in Stage B `009`. The 4 transition functions and the 9 Stage B `009` maintenance-state functions are distinct contracts with distinct audit assertions (`002` vs `003`).

## 6. Post-Migration Verification & Audit Checklist (`db/audits/`)

Run immediately after Stage B completes in local dev, CI Stage 3, and staging/production deployments:

|**Audit Check**|**Execution Principal**|**Pass Criterion**|
|---|---|---|
|`pgaudit` **Parameter Check**|`svc_maintenance_login`|`SHOW pgaudit.log_parameter;` returns `off`.|
|**Migration Audit Log & Historical Verifier Check**|`svc_compliance_auditor_login` (`SET LOCAL ROLE sec_compliance_auditor`)|`internal_migrations.migration_audit_logs` matches `manifest.json` contiguously (or via verified `LEGACY_BASELINE_ADOPTION`) through `DB-CHG-007-KMS` (`1.0.0`/`1.1.0`, including `DB-CHG-007` `1.4.8` and Stage B `008`/`009`); `auth.verify_kms_evidence_historical(...)` is callable; zero write/DDL privileges exist.|
|**RLS & Privilege Audits (DB-CR22–DB-CR30)**|`svc_migrator_login`|`audit_cr28_rls_policies()`, `audit_cr28_effective_privileges()`, `audit_sync_sequence_unique_indexes()`, and `audit_privileged_roles()` return `0` violations.|
|**Effective/Inherited Role Verification**|`svc_migrator_login`|Confirms `svc_api_login`, `svc_worker_login`, `svc_maintenance_login`, `svc_outbox_relay_login`, `svc_compliance_auditor_login`, and `svc_kms_registry_login` hold only their approved effective and inherited privileges.|
|**E1b Provisioning Contract Audit**|Audit runner (`svc_sec_anchor_login` / `svc_kms_registry_login` assertions)|`db/audits/sql/001_kms_provisioner_contract.sql` asserts three functions `SECURITY DEFINER`, owned by `sec_trust_anchor_owner`, fixed `search_path`, execute-only to `kms_registry_provisioner`, zero `PUBLIC`/runtime execute, table privileges absent for all roles (including `MAINTAIN`), schema `USAGE` only, role membership/inheritance and login attributes correct. Historical disposable PG 18 evidence recorded this audit returning `0` before the corrective edits; corrective implementation has **not** been runtime re-verified (`WP-06` `NOT RUN/BLOCKED`).|
|**Verifier/Transition Contract Audit (`DEC-05`)**|Audit runner (`svc_migrator_login`)|`db/audits/sql/002_kms_verifier_transition_contract.sql` returns `0` after full Stage B chain: corrected verifier signatures/grants, 6-argument transition signatures/grants, old overloads absent, complete grant/owner/`PUBLIC`/`MAINTAIN` assertions for all four transition functions, `ALREADY_CANCELLED`/effective-time guard behavior is verified by SQL tests rather than a catalog guard-presence check, and audit row `DB-CHG-007-KMS`/`1.0.0`. Currently `BLOCKED` pre-Stage-B (`internal_migrations.migration_audit_logs` absent on Stage A-only PG); expected fail-closed. Corrective static rewrites are **not** runtime re-verified.|
|**Maintenance-State Contract Audit (`APR-SQL-04`)**|Audit runner (`svc_migrator_login`)|`db/audits/sql/003_kms_maintenance_state_contract.sql` returns `0` after full Stage B chain: `internal_maintenance.kms_pending_operations` schema/RLS/ownership, zero direct table privileges for `app_maintenance`/`app_runtime`/runtime roles (including `MAINTAIN`), all 9 `SECURITY DEFINER` functions owned by `app_owner` with fixed `search_path`, execute-only to `app_maintenance`, explicit `PUBLIC`/runtime revocations, and audit row `DB-CHG-007-KMS`/`1.1.0`. Corrective `009` is **NOT RUN/BLOCKED** on P1 and runtime re-verification is not authorized (`WP-06` `NOT RUN/BLOCKED`).|
|**KMS Stage 3 Corrective Verification Status (2026-12-26)**|Static inspection/syntax checks only after corrective edits|Prior historical scoped evidence (pre-corrective edits) recorded static/Stage 1 gates, build/lint/typecheck/unit, real Redis 7.4 ACL protocol 7/7, disposable PG 18 bootstrap/Stage A `007`→`008`/audit 001/contract SQL/DB harness/real provisioning flow `PASSED`, with Stage B manifest/runner fail-closed and Stage B runtime tests `BLOCKED` on P1. **After corrective `WP-01`–`WP-05` edits, only static checks/syntax checks were run**; runtime re-verification (`WP-06`) is **NOT RUN/BLOCKED** pending separate `APR-RUN-01` authorization and W0-D2 baseline resolution. No prior `PASSED` result is claimed for the corrective code. Full Compose/MinIO boot `NOT RUN`. Stage 3 implementation remains **NOT ACCEPTED**.|
|**Negative, Concurrency & Fresh-Install Suite (Disposable CI Only)**|CI Harness|Executes `R1-A`–`R1-H` (including inherited `MAINTAIN` via `test_maint_parent`), `R2` NULL-state abort, `R3` FK mismatch abort, crash-interruption resumption (`4.4-04`), Legacy Baseline Adoption positive/negative tests (`4.4-05`, including rejection of `FRESH_DB_CHG_003`), manifest SHA-256 tamper test (`4.4-06`), Legacy Adoption authorization & TOCTOU tests (`4.4-07`), migration vs. adoption concurrency serialization test (`4.4-08`), fresh-install first-migration bootstrap test (`4.4-09`), competing-runner post-lock revalidation tests (`4.4-10`: **commit path** — Runner A acquires lock and commits; Runner B waits, acquires lock, revalidates, detects migration is already committed, and exits cleanly with zero duplicate execution or duplicate audit rows; **rollback path** — Runner A acquires lock and rolls back; Runner B waits, acquires lock, revalidates, confirms eligibility, and executes/commits cleanly), all 6 starting fingerprints against disposable PG 18 instances, and corrective Stage B `008`/`009` contract/negative/tamper assertions (including `kms_pending_operations` retry/reconciliation/dead-letter and `DEC-02`–`DEC-05` local KMS/adapter contract tests). Runtime execution after corrective edits is **NOT RUN/BLOCKED** pending separate authorization.|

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
- [DB-CHG-007-v1.4.9-kms-addendum.md](../04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md) (v1.4.10 corrective addendum)
- [kms-local-service-specification.proposed.md](kms-local-service-specification.proposed.md) (corrective implementation record; Stage 3 NOT ACCEPTED; runtime re-verification NOT RUN/BLOCKED)
- [evidence-archival-and-gate-2-closure.md](../06-testing/evidence-archival-and-gate-2-closure.md)
