# DB-CHG-007 Addendum — KMS Stage 3 Contract & Provisioning (v1.4.10)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 3 / Phase 4 — Wave 0 KMS Stage 3 Implementation  
**Document Version:** 1.4.10 (versioned corrective revision of v1.4.9 addendum to `DB-CHG-007` v1.4.8; does not modify v1.4.8)  
**Migration Identity:** `DB-CHG-007-KMS` / `1.0.0` (Stage B `008`) and `DB-CHG-007-KMS` / `1.1.0` (Stage B `009`, approved `APR-SQL-04`)  
**Last Updated:** 2026-12-26  
**Status:** CORRECTIVE IMPLEMENTATION APPLIED — STATIC CHECKS PASSED; RUNTIME RE-VERIFICATION NOT RUN/BLOCKED; STAGE 3 NOT ACCEPTED; INDEPENDENT REVIEW REQUIRED

> **Revision v1.4.10 (corrective, `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-02`):** Records the `WP-02` corrective updates to Stage A/B `008` (strict preflight membership options, canonical lowercase signature hex, explicit UTC/offset `issuedAt`, Stage B owner/four-function ACL assertions), the approved `APR-SQL-04` Stage B `009` durable maintenance pending/retry state migration (`DB-CHG-007-KMS` `1.1.0`), the approved `DEC-01` Option 1 fresh-install sequence, and updated SHA-256 digests. Historical v1.4.9 digests are preserved below: Stage A `008` `f484ee3f6ae4b1693ca11ac9cf74e363da8ec097f1214a85f9b69898058dabcd`; Stage B `008` `9f991c8bd95825bdfa0fc58d8219e78118424415595ba12f63ffe7d762e071d4`. Corrective runtime verification remains **NOT RUN / BLOCKED** under `APR-RUN-01` (and Stage B on prerequisite P1); Stage 3 remains **NOT ACCEPTED**.

> **Frozen baseline preservation:** `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` remains byte-for-byte unchanged (SHA-256 `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb`). The verbatim materialized `007` migration files are also unchanged: Stage A `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5`; Stage B `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d`. This addendum records new versioned Stage A `008`, Stage B `008`, and Stage B `009` migrations and their verification scope only. `P4-C06` remains **OPEN**; Final Gate 2 remains **PENDING**.

## 1. Approved Change Traceability

| Approved item | Option | Implementation in Stage A/B `008` |
| --- | --- | --- |
| `CR-KMS-001` | Option A1 | Stage A `008` replaces the verifier functions with `requestId` + `responseStatus = 'SUCCEEDED'` binding (owner `sec_trust_anchor_owner`); Stage B `008` replaces the four transition functions with 6-argument `p_request_id` signatures calling the updated live verifier. |
| `CR-KMS-002` | Option A | Stage B `008` adds strict `kms_deletion_effective_at` guards to `cancel_kms_deletion_for_legal_hold` (accepts strictly before effective time; rejects at/after with zero mutation) and `record_kms_cancellation_failed_key_destroyed` (accepts at/after effective time; rejects strictly before with zero mutation), while preserving the idempotent `ALREADY_CANCELLED` branch. |
| `CR-KMS-003` | Option E1b | Stage A `008` adds three `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions with execute-only grants to `kms_registry_provisioner`; bootstrap `003`/`004` provision `kms_registry_provisioner` and `svc_kms_registry_login`; local operational orchestration lives in `scripts/provision-local-kms-verification-keys.mjs`. |
| `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-SQL-04` (approved Option A schema scope; `DEC-06` superseded by explicit approval) | Narrow Stage B `009` schema/function change | Stage B `009` (`DB-CHG-007-KMS` / `1.1.0`) adds `internal_maintenance.kms_pending_operations`, RLS/no direct table ACLs, and nine `app_owner`-owned `SECURITY DEFINER` functions with fixed `search_path = pg_catalog, pg_temp` and execute-only to `app_maintenance` for durable pending/retry/reconciliation state and authoritative disposition-state reads. |

Related approved implementation constraints: `DEC-01` Option 1 phase-aware fresh-install sequencing, `DEC-02` server-authoritative deletion timing, `DEC-03` uniform denial/malformed URI `400`/loopback default, `DEC-04` Option A duplicate-provisioning semantics, `DEC-05` accurate runbook/audit wording, `CR-KMS-004` Option F1, `CR-KMS-005` Option A, and `CR-KMS-006` Option D1 are documented in Docs 4.2–4.6 (corrective versions). This addendum is limited to the database contract.

## 2. Migration Files, Digests & Ordering

**Approved execution order (`DEC-01` Option 1, `APR-FRZ-01` revision):** Stage A `007` → Stage B `001`–`007` → Stage A `008` → Stage B `008` → Stage B `009`, enforced by phase-aware fail-closed runners (`db/runner/migrate-stage-a.mjs` and `db/runner/migrate-stage-b.mjs`). Each migration file owns its transaction; runners never pass `--single-transaction`. Stage B `001`–`006` remain unavailable prerequisite P1 (`sha256:null`, `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`) until separately authorized verbatim materialization under W0-D2.

| Execution order | Path | Identity | SHA-256 | Notes |
| --- | --- | --- | --- | --- |
| 1 | `db/migrations/stage-a-security/007_db_chg_007_stage_a.sql` | `DB-CHG-007` / `1.4.8` | `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5` | Verbatim frozen Stage A SQL; never edited. Executed by `svc_sec_anchor_login` → `sec_trust_anchor_owner`, direct `5432`. |
| 2 | `db/migrations/stage-b-app/001_activity_3_2_base.sql`–`007_db_chg_007_stage_b.sql` | `ACT-3.2/1.4.0` through `DB-CHG-007/1.4.8` | `001`–`006`: `null` (`BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`); `007`: `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d` | Stage B baseline `001`–`006` are absent/unmaterialized prerequisite P1; `007` is verbatim frozen SQL executed in the pre-`008` phase by `svc_migrator_login` → `app_owner`, direct `5432`. |
| 3 | `db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql` | `DB-CHG-007-KMS` / `1.0.0` | `c6fd2a41b14a0686e6421f74bc81cc54c6f84d2ed0c56871b5969f989d422aa1` | New Stage A migration; owner `sec_trust_anchor_owner`; own `BEGIN; ... COMMIT;` transaction; v1.4.10 corrective strictness assertions. Runs only after Stage B `007` commits and before Stage B `008`. |
| 4 | `db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql` | `DB-CHG-007-KMS` / `1.0.0` | `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0` | New Stage B migration; owner `app_owner`; predecessor `DB-CHG-007`/`1.4.8`; post fingerprint `FP_DB_CHG_007_KMS_V1_0_0`; v1.4.10 owner/ACL assertion corrections. |
| 5 | `db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql` | `DB-CHG-007-KMS` / `1.1.0` | `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b` | New Stage B migration approved under `APR-SQL-04`; predecessor `DB-CHG-007-KMS`/`1.0.0`; post fingerprint `FP_DB_CHG_007_KMS_V1_1_0`; durable pending/retry state schema/functions. |

### 2.0 Corrective Digest Record (`APR-FRZ-02`)

| Artifact | v1.4.9 / pre-corrective SHA-256 | v1.4.10 corrective SHA-256 |
| --- | --- | --- |
| Stage A `008` | `f484ee3f6ae4b1693ca11ac9cf74e363da8ec097f1214a85f9b69898058dabcd` | `c6fd2a41b14a0686e6421f74bc81cc54c6f84d2ed0c56871b5969f989d422aa1` |
| Stage B `008` | `9f991c8bd95825bdfa0fc58d8219e78118424415595ba12f63ffe7d762e071d4` | `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0` |
| Stage B `009` | — (new) | `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b` |
| `manifest.json` | `8754f161d76fc47962bcbcf8fcdf2571144a6c8a2774aa5e2ebe881aab3b80fa` | `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48` |
| `tests/db-verification/migrations/008-kms-contract.test.sql` | pre-corrective | `0a44416e7a7809270de7f62c2f933e11eeb92d7dacaa6b746fb426fb8f851232` |

### 2.1 Bootstrap Prerequisite (`CR-KMS-003` Option E1b)

- `db/bootstrap/003_kms_registry_provisioner.sql` creates the `NOLOGIN NOINHERIT` role `kms_registry_provisioner` with no role memberships and no table ownership, hardens its schema privilege to `USAGE` only on `auth`, and records a role comment.
- `db/bootstrap/004_kms_registry_provisioner_login.sh` idempotently creates/verifies `svc_kms_registry_login` (`LOGIN NOINHERIT`, direct `5432`), member only of `kms_registry_provisioner` with `INHERIT FALSE`, using hidden local generated password environment `KMS_REGISTRY_DB_PASSWORD` or an approved tmpfs secret file `KMS_REGISTRY_DB_PASSWORD_FILE` (exactly one source; both-set fails closed; whole-string hex validation; never printed or passed in argv). It refuses duplicate/inconsistent roles.
- The bootstrap adds the tenth database login (`svc_kms_registry_login`); existing nine runtime/migration/auditor logins and their privilege boundaries remain unchanged.
- Existing clusters require the audited versioned bootstrap maintenance path for the new principal; no existing cluster is dropped/recreated.

## 3. Stage A `008` Contract (`sec_trust_anchor_owner`)

### 3.1 Preflight (fail closed)

The migration verifies `session_user = svc_sec_anchor_login`, `current_user = sec_trust_anchor_owner`, membership in `sec_trust_anchor_owner`, availability of `pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea)`, Stage A `007` table `auth.kms_evidence_verification_keys` and its append-only/truncate triggers, and bootstrap roles `kms_registry_provisioner`/`svc_kms_registry_login` including the exact membership (`INHERIT FALSE`, `SET TRUE`, `ADMIN FALSE`) and absence of extra memberships/options for `svc_kms_registry_login`. Any mismatch aborts `23514`/`42501`.

### 3.2 Provisioning Functions (`CR-KMS-003` Option E1b)

All three functions are `LANGUAGE plpgsql`, `SECURITY DEFINER`, `SET search_path = pg_catalog, pg_temp`, owned by `sec_trust_anchor_owner`, with `EXECUTE` granted only to `kms_registry_provisioner` and revoked from `PUBLIC` and all runtime/worker/service roles. No table privileges are granted to `kms_registry_provisioner`; table ACLs on `auth.kms_evidence_verification_keys` are defensively revoked from all non-owner roles.

| Function | Exact signature | Behavior |
| --- | --- | --- |
| Register verification key | `auth.register_kms_evidence_verification_key(p_kid TEXT, p_public_key_bytes BYTEA) RETURNS VOID` | Validates `kid` against `^[A-Za-z0-9._:-]{1,128}$` and exact 32-byte Ed25519 public key; rejects duplicate `kid` (`23505`) with no overwrite; inserts `algorithm='Ed25519'`, `key_state='ACTIVE_SIGNING'`, `created_at=NOW()` only. Never accepts private key/other columns. |
| Retire verification key | `auth.retire_kms_evidence_verification_key(p_kid TEXT) RETURNS VOID` | Locks existing row `FOR UPDATE`; requires `key_state = 'ACTIVE_SIGNING'`; transitions to `RETIRED_VERIFY_ONLY` setting `retired_at = NOW()`; rejects missing/already-retired/revoked/invalid input. |
| Revoke verification key | `auth.revoke_kms_evidence_verification_key(p_kid TEXT, p_reason TEXT) RETURNS VOID` | Trims/validates non-empty reason (≤512 chars); locks existing row `FOR UPDATE`; transitions non-revoked key to terminal `REVOKED_COMPROMISED` setting `revoked_at = NOW()` and `revocation_reason`; rejects already revoked, missing, or invalid input; never clears `retired_at` or key bytes. |

In-function catalog/schema assertions verify `prosecdef`, exact fixed `search_path`, owner, no `PUBLIC` execute, no runtime execute, table privilege absence for all roles/privileges (including PostgreSQL 18 `MAINTAIN`), and schema `USAGE`-only for `kms_registry_provisioner`.

### 3.3 Verifier Replacement (`CR-KMS-001` Option A1)

Old `verify_kms_evidence_envelope` overloads and old 6-argument live/historical / 7-argument core verifier signatures are dropped (fail-closed: no insecure fallback) and replaced, all owned by `sec_trust_anchor_owner`, `SECURITY DEFINER`, fixed `search_path`:

- `auth._verify_kms_evidence_core(p_signed_envelope TEXT, p_expected_school_id UUID, p_expected_pepper_version SMALLINT, p_expected_operation_id UUID, p_expected_request_id UUID, p_expected_kms_key_arn TEXT, p_expected_operation_type TEXT, p_expected_response_status TEXT, p_enforce_live_freshness BOOLEAN) RETURNS JSONB` (no caller grants)
- `auth.verify_kms_evidence_live(..., p_expected_response_status TEXT) RETURNS JSONB` (`EXECUTE` granted only to `app_owner`)
- `auth.verify_kms_evidence_historical(..., p_expected_response_status TEXT) RETURNS JSONB` (`EXECUTE` granted only to `sec_compliance_auditor`)

Preserved checks: envelope shape `v2.<kid>.<payload_b64>.<sig_hex>`, base64/hex decoding, 64-byte signature, verification key lookup/key-state/retired/revoked rules, live freshness 15m/5s, exact `v2.<kid>.<payload_b64>` signature verification via pgsodium, and existing school/pepper/operation/key/type bindings. v1.4.10 strictness: signature hex must match canonical lowercase `^[0-9a-f]{128}$` before decode, and `issuedAt` must be a JSON string matching explicit RFC3339 UTC/offset syntax before parsing (no session-timezone fallback). Added checks before return: non-null expected `requestId`; envelope `requestId` must be canonical lowercase UUIDv7 string equal to `p_expected_request_id::text`; expected `responseStatus` must be exactly `'SUCCEEDED'`; envelope `responseStatus` must be JSON string exactly `'SUCCEEDED'`. Missing/null/non-string/mismatch/`FAILED` or contradiction rejects with `23514`. Failure envelopes are never accepted as PostgreSQL evidence.

## 4. Stage B `008` Contract (`app_owner`)

Transaction header: `BEGIN; SET LOCAL ROLE app_owner; SET LOCAL lock_timeout = '10s'; SET LOCAL statement_timeout = '5min'; SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));` followed by seven mandatory pre-DDL post-lock revalidation checks:

1. session/current role (`svc_migrator_login`/`app_owner`);
2. Stage A `008` verifier signatures committed;
3. Stage A `008` E1b provisioning functions/grants committed and no runtime table privilege;
4. old Stage A verifier overloads absent;
5. prerequisite `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, `public.outbox_events` present;
6. `internal_migrations.migration_audit_logs` present and owned by `app_owner`;
7. target `DB-CHG-007-KMS`/`1.0.0` not already committed and latest audit row is `DB-CHG-007`/`1.4.8`.

Old 5-argument `internal_maintenance.*` transition functions are dropped and replaced with 6-argument functions adding `p_request_id UUID` between `p_disposition_operation_id` and `p_kms_key_arn`:

- `record_kms_deletion_scheduled(UUID, SMALLINT, UUID, UUID, TEXT, TEXT) RETURNS VOID`
- `cancel_kms_deletion_for_legal_hold(UUID, SMALLINT, UUID, UUID, TEXT, TEXT) RETURNS TEXT`
- `confirm_kms_key_destroyed(UUID, SMALLINT, UUID, UUID, TEXT, TEXT) RETURNS VOID`
- `record_kms_cancellation_failed_key_destroyed(UUID, SMALLINT, UUID, UUID, TEXT, TEXT) RETURNS VOID`

All four remain owned by `app_owner`, `SECURITY DEFINER`, fixed `search_path = pg_catalog, pg_temp`, with `EXECUTE` granted only to `app_maintenance`; `PUBLIC`, runtime/analyst/provisioner roles receive none. v1.4.10 self-assertions explicitly check direct `PUBLIC` ACL absence, positive `app_maintenance` execute grants for all four functions, and the expanded unexpected-role deny matrix. Each rejects null `p_request_id`, calls `auth.verify_kms_evidence_live(..., p_request_id, p_kms_key_arn, '<operationType>', 'SUCCEEDED')`, and retains frozen binding/state/legal-hold/lock/event/outbox behavior.

`CR-KMS-002` guards:

- `cancel_kms_deletion_for_legal_hold` preserves the existing idempotent `ALREADY_CANCELLED` branch (no mutation, returns `'ALREADY_CANCELLED'`), then after state/legal-hold checks requires `kms_deletion_effective_at IS NOT NULL AND NOW() < kms_deletion_effective_at`; null or `NOW() >= effective_at` raises `23514` (`Cancellation rejected at/after kms_deletion_effective_at`) with zero UPDATE/event insert. Equality rejects.
- `record_kms_cancellation_failed_key_destroyed` requires `kms_deletion_effective_at IS NOT NULL AND NOW() >= kms_deletion_effective_at` before any UPDATE/event/outbox insert; earlier/null raises `23514` (`Reconciliation rejected prior to kms_deletion_effective_at`) with zero mutation. Equality accepts.
- `record_kms_deletion_scheduled` preserves future-effective-time requirement; `confirm_kms_key_destroyed` preserves existing `NOW() >= effective_at` requirement.

All changes and contract assertions commit atomically with one `internal_migrations.migration_audit_logs` row: `migration_id='DB-CHG-007-KMS'`, `migration_version='1.0.0'`, `starting_schema_variant='DB_CHG_007_V1_4_8'`, metadata `pre_fingerprint=FP_DB_CHG_007_V1_4_8`, `post_fingerprint=FP_DB_CHG_007_KMS_V1_0_0`, `cr_refs=['CR-KMS-001','CR-KMS-002']`.

## 4A. Stage B `009` Contract (`APR-SQL-04`, `DB-CHG-007-KMS` `1.1.0`)

Transaction header mirrors Stage B `008` (`BEGIN; SET LOCAL ROLE app_owner; SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='5min';` shared advisory lock) with pre-DDL checks for `svc_migrator_login`/`app_owner`, Stage B `008` four transition signatures, `migration_audit_logs` owner/absence of `1.1.0`, latest committed row exactly `DB-CHG-007-KMS`/`1.0.0`, and absence of the pending table.

- **Durable table:** `internal_maintenance.kms_pending_operations` owned by `app_owner`, RLS enabled, zero direct table privileges for `PUBLIC`, `app_maintenance`, `app_runtime`, and all runtime/analyst/provisioner/login roles (including `MAINTAIN` checks); FK to `auth.tenant_closure_peppers(school_id, pepper_version)`; statuses `PENDING`, `RETRY_SCHEDULED`, `RECONCILIATION_PENDING`, `COMPLETED`, `DEAD_LETTERED`; bounded `max_attempts` and `max_reconciliation_attempts` (`1..20`); retry rows require non-null `next_attempt_at`, all other statuses require null.
- **Nine functions** (all `LANGUAGE plpgsql`, `SECURITY DEFINER`, owned by `app_owner`, `SET search_path = pg_catalog, pg_temp`, `EXECUTE` only to `app_maintenance`, no `PUBLIC` or other role grants):
  1. `internal_maintenance.record_kms_pending_operation(UUID, SMALLINT, UUID, UUID, TEXT, TEXT, INTEGER, INTEGER)` validates authoritative pepper row/operation binding and active-state compatibility, inserts `PENDING` attempt 1, allows re-creation only after terminal `COMPLETED`/`DEAD_LETTERED`, and rejects a conflicting active pending row.
  2. `internal_maintenance.get_kms_pending_operation(UUID)` returns only `status='PENDING'` rows.
  3. `internal_maintenance.record_kms_retryable_failure(UUID, TEXT, TIMESTAMPTZ)` accepts only `KMS_THROTTLED`/`KMS_UNAVAILABLE`, requires `next_attempt_at > NOW()`, dead-letters when `attempt_count >= max_attempts`, otherwise sets `RETRY_SCHEDULED`.
  4. `internal_maintenance.mark_kms_reconciliation_pending(UUID, TEXT)` moves `PENDING` to `RECONCILIATION_PENDING` with `next_attempt_at=NULL`.
  5. `internal_maintenance.complete_kms_pending_operation(UUID, TEXT, TEXT)` sets terminal `COMPLETED` or `DEAD_LETTERED` from any active status.
  6. `internal_maintenance.list_due_kms_pending_operations(TIMESTAMPTZ, TIMESTAMPTZ, INTEGER)` returns bounded due rows with `due_reason` `RETRY_DUE` (`RETRY_SCHEDULED`, due, attempt count below max), `RECONCILIATION_PENDING`, or `REQUEST_TIMEOUT` (stale `PENDING`).
  7. `internal_maintenance.claim_kms_pending_retry(UUID, UUID)` atomically rotates `request_id` to a fresh UUID, increments `attempt_count`, resets `PENDING`, and enforces due/status/attempt bounds.
  8. `internal_maintenance.claim_kms_pending_reconciliation(UUID, UUID, TEXT, TIMESTAMPTZ, TIMESTAMPTZ)` atomically rotates `request_id`, increments `reconciliation_attempt_count`, sets requested operation type/status, and enforces stale/reconciliation status and attempt bounds.
  9. `internal_maintenance.get_kms_disposition_state(UUID, SMALLINT)` returns authoritative `disposition_state`, `legal_hold_cancellation_required`, `kms_deletion_effective_at`, `disposition_operation_id`, and `kms_key_arn` for reconciliation routing (no fabricated state/time).
- **Audit:** inserts one atomic `internal_migrations.migration_audit_logs` row `migration_id='DB-CHG-007-KMS'`, `migration_version='1.1.0'`, metadata `pre_fingerprint=FP_DB_CHG_007_KMS_V1_0_0`, `post_fingerprint=FP_DB_CHG_007_KMS_V1_1_0`, plus catalog self-assertions. Post-migration contract audit is `db/audits/sql/003_kms_maintenance_state_contract.sql`; SQL assertions in `tests/db-verification/migrations/008-kms-contract.test.sql` include the Stage B `009` section (not runtime executed).

## 5. Closure & Fingerprint Matrix

| Seq | File | Identity | Predecessor | SHA-256 status | Post fingerprint |
| --- | --- | --- | --- | --- | --- |
| 1 | `001_activity_3_2_base.sql` | `ACT-3.2` / `1.4.0` | `EMPTY_BOOTSTRAPPED` | `null` — `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` | `FP_ACT_3_2_BASE` |
| 2 | `002_db_chg_002.sql` | `DB-CHG-002` / `1.0.0` | `ACT-3.2` / `1.4.0` | `null` — `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` | `FP_DB_CHG_002` |
| 3 | `003_db_chg_003.sql` | `DB-CHG-003` / `1.0.0` | `DB-CHG-002` / `1.0.0` | `null` — `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` | `FP_DB_CHG_003` |
| 4 | `004_db_chg_004.sql` | `DB-CHG-004` / `1.0.0` | `DB-CHG-003` / `1.0.0` | `null` — `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` | `FP_DB_CHG_004` |
| 5 | `005_db_chg_005.sql` | `DB-CHG-005` / `1.0.0` | `DB-CHG-004` / `1.0.0` | `null` — `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` | `FP_DB_CHG_005` |
| 6 | `006_db_chg_006.sql` | `DB-CHG-006` / `1.5.1` | `DB-CHG-005` / `1.0.0` | `null` — `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` | `FP_DB_CHG_006` |
| 7 | `007_db_chg_007_stage_b.sql` | `DB-CHG-007` / `1.4.8` | `DB-CHG-006` / `1.5.1` (or verified adoption) | `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d` | `FP_DB_CHG_007_V1_4_8` |
| 8 | `008_db_chg_007_stage_b_kms_contract.sql` | `DB-CHG-007-KMS` / `1.0.0` | `DB-CHG-007` / `1.4.8` | `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0` | `FP_DB_CHG_007_KMS_V1_0_0` |
| 9 | `009_db_chg_007_stage_b_maintenance_state.sql` | `DB-CHG-007-KMS` / `1.1.0` | `DB-CHG-007-KMS` / `1.0.0` | `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b` | `FP_DB_CHG_007_KMS_V1_1_0` |

`db/migrations/stage-b-app/manifest.json` is contiguous `001`–`009` with Stage B execution order `Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`; entries `001`–`006` remain `sha256: null` with `digest_status: BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` until the approved frozen baseline SQL is materialized verbatim under W0-D2. No SQL was fabricated or reconstructed.

## 6. Verification Evidence (2026-12-26)

All evidence logs are under `.agent/tasks/evidence/w0-kms-stage3/`; historical `.agent/tasks/evidence/w0-d1/` logs were untouched. **Important:** rows below describe the original `PLAN-W0-KMS-S3-001` Stage 3 execution before corrective edits; the corrective changes (`WP-01`–`WP-05`) have only been statically checked (`node scripts/verify-kms-stage3-static.mjs`, syntax checks) and **no runtime verification was re-executed** after those edits. All runtime results remain historical until explicit `APR-RUN-01` authorization and W0-D2 baseline materialization.

| Check | Status | Evidence / note |
| --- | --- | --- |
| Frozen v1.4.8 hash and diff; Redis ACL template diff; Stage 1/KMS static gates | **PASSED** | `static-checks.log` — v1.4.8 SHA-256 unchanged, both diffs exit 0, 61 required Stage 3 files, Compose config quiet exit 0. |
| Build, lint, typecheck, unit tests (JCS 6, kms-adapter 9, kms-worker 17, maintenance-worker 16), direct kms-local 35, boundary lint 6, protocol fake fakes 7 | **PASSED** | `build-lint-unit.log` — exit 0. |
| Real Redis 7.4 ACL protocol suite (`redis_kms`/`redis_maintenance`, unchanged namespace/ACL model) | **PASSED** | `redis-protocol-real.log` — 7/7 pass, exit 0; secrets redacted. |
| Disposable PostgreSQL 18 bootstrap `001`–`004` (including idempotent `004` rerun), role/membership matrix | **PASSED** | `db-verification.log` — PostgreSQL 18.7, 10-login role matrix, E1b role/membership verified. |
| Stage A runner `007` then `008` and `--only 008` idempotent rerun as `svc_sec_anchor_login` direct `5432` | **PASSED** | `db-verification.log` — exit 0; 3 verifier signatures, 3 provisioning functions present. |
| E1b audit `001_kms_provisioner_contract.sql` returns `0` | **PASSED** | `db-verification.log` — audit 001 exit 0, output `0`. |
| Stage A SQL contract assertions in one rolled-back transaction (`tests/db-verification/migrations/008-kms-contract.test.sql`) | **PASSED** | `db-verification.log` — contract SQL direct exit 0, `ROLLBACK`; Stage B portion reports `BLOCKED_STAGE_B_P1`. |
| DB harness (`tests/db-verification/migrations/008-kms-contract.test.mjs`) with disposable PG 18 | **PASSED (3) / BLOCKED (1 skip)** | `db-verification.log` — manifest/P1, runner fail-closed, Stage A SQL pass; Stage B transition assertions skipped with `BLOCKED` P1. |
| Real disposable PG E1b provisioning flow (dry-run, register, idempotent no-op register, retire, revoke; state `ACTIVE_SIGNING` → `RETIRED_VERIFY_ONLY` → `REVOKED_COMPROMISED`) | **PASSED** | `provisioner-real-pg.log` — all exits 0, no secret output. |
| Stage B runner on current manifest | **BLOCKED** | `db-verification.log` — `migrate-stage-b.mjs` exits 2 with `BLOCKED: prerequisite P1 unresolved` before DB connection. |
| Audit `002_kms_verifier_transition_contract.sql` | **BLOCKED** | `db-verification.log` / `audit-runner.log` — fails closed `relation "internal_migrations.migration_audit_logs" does not exist` on Stage A-only PG (exit 3/runner exit 1); expected until Stage B baseline chain is available. |
| Stage B `008` execution, transition SQL assertions (requestId/responseStatus, CR-KMS-002 `<`/`=`/`>` boundaries, zero-mutation, `ALREADY_CANCELLED`), tamper/competing-runner tests | **BLOCKED — NOT RUN** | Prerequisite P1: approved frozen baseline SQL `001`–`006` unavailable; no fabrication permitted. Full Stage B verification and Final Gate 2 remain pending. |
| Full Compose boot / real Postgres end-to-end protocol worker DB path | **NOT RUN / BLOCKED** | Scoped verification only; full Compose remains blocked by `W0-D1-OPEN-003` (MinIO) and `W0-D1-OPEN-002` (PgBouncer/W0-D2). Protocol end-to-end uses recording fake DB pool with real local KMS/Redis. |
| Corrective static verification (`PLAN-W0-KMS-S3-REMEDIATION-001` `WP-01`–`WP-05`) | **PASSED (static only)** | `node scripts/verify-kms-stage3-static.mjs` passed (63 required files; frozen hashes unchanged; manifest 001–009 with exact 007/008/009 digests; WP-04/WP-03/P1 marker checks); syntax checks only for TS/JS/SQL-adjacent scripts. No migrations, containers, builds, or test suites executed after corrective edits. |
| Corrective runtime verification (`WP-06` / `APR-RUN-01`) | **NOT RUN / BLOCKED** | Requires W0-D2 materialization of verbatim `001`–`006`, explicit `APR-RUN-01` authorization, and independent re-review; Stage B `008`/`009`, audits `002`/`003`, update SQL assertions, real `pg` driver suite, and Redis suite remain unexecuted. |

## 7. Residual Risks & Next Prerequisite

- **Prerequisite P1 (blocking):** materialize `001_activity_3_2_base.sql`–`006_db_chg_006.sql` verbatim from approved frozen baselines under W0-D2, then run full Stage B `001`–`009` chain in approved `DEC-01` order, audits `002`/`003`, transition/state contract assertions, tamper/competing-runner tests, and `FP_DB_CHG_007_KMS_V1_0_0`/`FP_DB_CHG_007_KMS_V1_1_0` verification on disposable PG 18 under `APR-RUN-01`.
- **Corrective implementation not runtime-verified:** `WP-01`–`WP-05` changes (runner sequencing, SQL/audit strictness, Stage B `009` schema/functions, durable worker state/reconciliation, KMS-local/API/cache hardening, Compose secret-mount changes) are statically checked only; no runtime result may be claimed until executed and logged.
- **Stage B `007` → Stage A `008` interval:** after Stage B `007` and before Stage A `008`, frozen 6-argument transition functions remain installed against Stage A `007` verifiers; after Stage A `008` and before Stage B `008`, old 5-argument transition functions calling removed verifier signatures fail closed. Both intervals are fail-closed and must be enforced by phase-aware runners.
- **Local KMS co-location:** `CR-KMS-006` Option D1 accepts local-dev-only single-process key co-location risk; `P4-C06` stays open until Stage 4 real-provider/staging parity proof. Local results never close Gate 2.
- **Independent review:** required before W0-D1 acceptance or close of Final Gate 2; Stage 3 remains **NOT ACCEPTED**.

## Related Documents

- [DB-CHG-007 v1.4.8 Migration Specification](DB-CHG-007-v1.4.8-migration-specification.md) — frozen authoritative baseline, untouched.
- [Document 4.4 Migration & Database Bootstrap Runbook v1.10](../../05-implementation/database-bootstrap-and-migration-runbook.md)
- [Document 4.3 Local & CI Environment Blueprint v1.8](../../05-implementation/local-and-ci-environment-blueprint.md)
- [Document 4.5 Verification & Test Harness Plan v1.3](../../06-testing/verification-and-test-harness-plan.md)
- [Local KMS Service Specification](../../05-implementation/kms-local-service-specification.proposed.md)
- [Stage 3 Implementation Plan](../../../.agent/tasks/wave-0-kms-stage3-implementation-plan.md)
- [Corrective Engineering Plan](../../../.agent/tasks/wave-0-kms-stage3-corrective-engineering-plan.md)
