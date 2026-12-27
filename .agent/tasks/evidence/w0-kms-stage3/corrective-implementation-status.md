# Wave 0 KMS Stage 3 Corrective Implementation Status & Evidence Note

- **Plan ID:** `PLAN-W0-KMS-S3-REMEDIATION-001`
- **Date:** 2026-12-26
- **Status:** **CORRECTIVE IMPLEMENTATION APPLIED IN WORKSPACE; STATIC CHECKS ONLY; RUNTIME RE-VERIFICATION NOT RUN/BLOCKED; STAGE 3 NOT ACCEPTED; INDEPENDENT RE-REVIEW REQUIRED**
- **Review basis:** Independent Antigravity Stage 3 review decision **`NOT ACCEPTED`**, findings `S3-01`–`S3-18` (17 confirmed in full or substance; `S3-12` partially confirmed with the reviewer's overstated portion documented; no finding dropped or renamed)
- **Historical planning records preserved:** D1–D5 (`wave-0-kms-stage3-corrective-engineering-plan.md`, `corrective-findings-matrix.md`, `corrective-baseline-impact-matrix.md`, `corrective-baseline-sql-recovery-report.md`, `corrective-approval-request.md`). The D5 file retains its planning-time `AWAITING EXPLICIT USER APPROVAL — NOTHING AUTHORIZED BY THIS DOCUMENT` wording and `APR-SQL-04` conditional wording; that historical record is **not** silently rewritten. Actual explicit approval is recorded below and in `docs/09-project-management/decision-log.md` §10, `docs/10-documentation-management/approval-register.md` §4, and the governance/derived registers updated under `WP-07`.

> **No claim of Stage 3 acceptance:** Document revisions approved/frozen under `APR-FRZ-01`/`APR-FRZ-02` are documentation approval only and are separate from Stage 3 acceptance. Stage 3 implementation remains **NOT ACCEPTED**; corrective runtime re-verification is **NOT RUN/BLOCKED** until explicit `APR-RUN-01` authorization and W0-D2 baseline availability. Historical Stage 3 logs in this directory predate corrective edits and are historical only, not proof of the corrective state.

---

## 1. Explicit User Approval Recorded (2026-12-26)

The user explicitly approved the corrective scope and decisions from D5:

- **Scope items:** `APR-CODE-01`, `APR-CODE-02`, `APR-CODE-03`, `APR-SQL-01`, `APR-SQL-02`, `APR-SQL-03`, `APR-SQL-04` (narrowly scoped Stage B `009` `internal_maintenance` durable pending/retry state schema, **Option A**), `APR-INFRA-01`, `APR-DOC-01`, `APR-DOC-02`, `APR-FRZ-01`, `APR-FRZ-02`, `APR-USER-01`.
- **Decisions:**
  - `DEC-01` — Option 1 immediate sequence **Stage A `007` → Stage B `001`–`007` → Stage A `008` → Stage B `008` → Stage B `009`** (no edits to frozen `007` SQL).
  - `DEC-02` — Reject client `scheduledAt` (`400`); server UTC time authoritative; configurable deletion delay with default `604800` seconds within approved bounds.
  - `DEC-03` — Uniform `403` denial for unknown/disallowed key lookups; malformed percent-encoding `400`; default bind `127.0.0.1` with explicit Compose override `0.0.0.0`.
  - `DEC-04` — Option A: preserve E1b least privilege; duplicate provisioning registration is a documented existence-only no-op with warning that stored public-key equality was **not verified**; adapter fixes remain required.
  - `DEC-05` — Correct Doc 4.4 wording truthfully; extend actual four-function grant/owner/PUBLIC assertions and boundary tests; record the narrower confirmed `S3-12` scope.
  - `DEC-06` — Code-only design superseded by explicit `APR-SQL-04` Option A approval for narrowly scoped Stage B `009` durable state schema/functions.
  - `DEC-07` — Preserve untracked `session_history.json` (~7.3 MB); exclude it in `.gitignore`/`.dockerignore` only; never read, commit, move, delete, or include in searches.

**Not authorized / deferred:**

- `APR-W0D2-01` — baseline SQL `001`–`006` recovery/materialization is **NOT AUTHORIZED — DEFERRED**; authoritative source/provenance has not been supplied. No SQL was reconstructed, fabricated, or hashed; manifest entries 1–6 remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`.
- `APR-RUN-01` / `WP-06` — corrective runtime verification (migrations, audits, containers, builds, test suites) is **NOT AUTHORIZED — NOT RUN/BLOCKED**.

---

## 2. Work Packages Implemented in Workspace (Static Checks Only)

### `WP-01` (`DEC-01` sequencing / runner hardening)

- Updated `db/runner/migrate-stage-a.mjs`, `db/runner/migrate-stage-b.mjs`, `db/runner/adopt-legacy-baseline.mjs` for the approved phase-aware order `Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`, phase-aware fail-closed runners, audit-table visibility re-evaluation (`hasAuditTable`), removal of dead `auth.sec` query, and hardened in-transaction catalog fingerprint/parameter binding in legacy adoption.
- Updated runner/adoption tests in place.
- No runtime migration execution.

### `WP-02` (`S3-04`/`S3-12`/`S3-16` SQL/audit/test corrective hardening)

- `db/bootstrap/004_kms_registry_provisioner_login.sh`: whole-string secret validation, secret-file source with fail-closed both-set rejection, env fallback, safe binding without printing/logging secrets.
- `db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql`: strict preflight membership/options, canonical lowercase signature hex, explicit UTC/offset `issuedAt`; SHA-256 `c6fd2a41b14a0686e6421f74bc81cc54c6f84d2ed0c56871b5969f989d422aa1`.
- `db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql`: strictness/owner/four-function ACL assertions; SHA-256 `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0`.
- `db/audits/sql/002_kms_verifier_transition_contract.sql`: complete four-function grants/owner/PUBLIC/effective-table privilege assertions plus negative checks; SHA-256 `3e1b57f6d1e22008e8f1fe4263cb303d69d00660e44179932673eb2562f91412`. Note: `S3-12` was partially confirmed/overstated — the Stage B `008` unexpected-grant loop already covered all four functions/roles; the corrected work fixes the deficient audit/test SQL, positive `app_maintenance` coverage, explicit PUBLIC checks, and Check 5 owner checks without repeating the reviewer's overstatement.
- `tests/db-verification/migrations/008-kms-contract.test.sql`: updated with grant/owner/ACL/strictness and negative probes; SHA-256 `0a44416e7a7809270de7f62c2f933e11eeb92d7dacaa6b746fb426fb8f851232`.
- `db/migrations/stage-b-app/manifest.json`: entry 8 digest updated; manifest SHA-256 `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48`.
- `docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md` revised to v1.4.10 (additive corrective revision; frozen `v1.4.8` untouched); SHA-256 `a9cc6786516aa6171d091b2cd209c80fdc54b008b3ad45c5495ea2520ab2049c`.

### `WP-05` (`S3-13`/`S3-18` infrastructure/evidence hygiene)

- Root `.dockerignore` added with exclusions for secrets, session transcript, and build artifacts; root `.gitignore` excludes `session_history.json` only; the file itself was not read, moved, modified, or deleted (`DEC-07`).
- `infra/docker-compose.yml`: per-file read-only secret mounts replacing broad `.secrets/` directory mounts for postgres/pgbouncer/redis/kms-local; postgres `KMS_REGISTRY_DB_PASSWORD` replaced by `KMS_REGISTRY_DB_PASSWORD_FILE` tmpfs secret file plus secret-init entrypoint; kms-local local-only guard/token/secret-init updates; `KMS_LOCAL_DELETION_DELAY_SECONDS: 604800`; `KMS_LOCAL_BIND_HOST: 0.0.0.0` Compose override. No broad privilege/default loosening; `infra/redis/users.acl.template` untouched.
- Test invocation deduplicated: `test-helpers.mjs` excluded from test-file execution; worker-replay run once in explicit root `test:kms-local`; accurate counts: kms-local 37, end-to-end 7, lint-boundaries 7, JCS 6, workspace scripts kms-adapter 10, kms-worker 8, maintenance-worker 18, jcs-vectors 14, lint-boundaries 7. Root `package.json` contains explicit `test:kms-local` for the five test files; `infra/docker-compose.yml` and root `package.json` were not modified during `WP-07`.
- `scripts/verify-kms-stage3-static.mjs` extended (section 13 and corrective checks); `tests/lint-boundaries/kms-isolation.test.mjs` hygiene assertions updated.

### `WP-03` (`APR-SQL-04` narrowly scoped durable maintenance pending/retry state)

- Added `db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql` (`DB-CHG-007-KMS` `1.1.0`): durable `internal_maintenance.kms_pending_operations` table with RLS, owned by `app_owner`; nine hardened `SECURITY DEFINER` functions owned by `app_owner` with fixed `search_path = pg_catalog, pg_temp`; **execute-only** to `app_maintenance` for disposition and bounded retry/pending state; **zero direct table DML/SELECT grants** to `app_maintenance`/`app_runtime`/runtime roles; self-assertions (including `MAINTAIN` privilege matrix) and atomic `1.1.0` audit row. SHA-256 `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b`.
- Manifest entry 9 added (`f36cf725...31ba5b`); entries 1–6 remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; entries 7–9 contiguous.
- New `db/audits/sql/003_kms_maintenance_state_contract.sql`: SHA-256 `17b8a5c73886a502ac9d19da12f207f9e45e737d73f00741f090b20e73971dc8`.
- `tests/db-verification/migrations/008-kms-contract.test.sql` extended with section 5 covering Stage B `009`, including exhausted-retry `c_req10c` reconciliation/dead-letter path. `008-kms-contract.test.mjs` updated for 9 manifest entries/`009` identity/fingerprints/digests.
- `apps/maintenance-worker/src/config.ts`, `db-transitions.ts`, `reconciliation.ts`, `main.ts`: durable pending/retry/reconciliation via the `009` execute-only functions; fail-closed startup check `SHOW pgaudit.log_parameter` must equal exactly `off`; no in-memory-only pending state or fabricated reconciliation time; retries bounded and dead-lettered at max attempts.
- `tests/integration/kms-local/worker-replay.test.mjs` and `tests/integration/kms-protocol/end-to-end.test.mjs` updated for durable state/startup checks.
- `009` has **not** been runtime-tested on PostgreSQL 18; the SQL contract test/section 5 cannot execute until runtime authorization and baseline availability.

### `WP-04` (`DEC-02`/`DEC-03`/`DEC-04` KMS contract/code hardening)

- `infra/kms-local/config.mjs`: `KMS_LOCAL_DELETION_DELAY_SECONDS` bounded `1..2592000` with default `604800`; default bind `127.0.0.1`, accepts explicit Compose `0.0.0.0`.
- `infra/kms-local/lifecycle.mjs`: rejects client `body.scheduledAt` with `400`; uses server UTC now plus configured delay for deletion schedule.
- `infra/kms-local/server.mjs`: `validateScheduleBody` accepts only `deletionDelaySeconds`; malformed percent-encoding returns `400` `"Invalid keyId percent-encoding"`; unknown-key denial is caught and converted to uniform `403` `accessDenied("KMS access denied")`; purpose authorization precedes lifecycle refresh.
- `apps/kms-worker/src/processor.ts`: awaits `result.awsRequestId` and fails closed with `KMS_RESPONSE_INVALID` when missing/empty rather than synthesizing an ID.
- `packages/kms-adapter/src/types.ts`, `local-http-client.ts`: removed `scheduledAt`; streaming response cap; `keyUsage` validation; rejects `scheduledAt`/`privateKeyBase64`; forwards `cancelledAt`.
- `apps/kms-worker/src/public-key-cache.ts`, worker config/main/`response-verifier.ts`: allowlist-gated bounded TTL cache (TTL `5..3600` seconds, default `300`, max entries); no Redis public-key path; never exports private keys/seeds.
- `scripts/provision-local-kms-verification-keys.mjs`: duplicate registration remains existence-only no-op with explicit warning `"Stored public-key equality was NOT verified"` (`DEC-04` Option A).
- `infra/docker-compose.yml` kms-local env includes `KMS_LOCAL_DELETION_DELAY_SECONDS: 604800`, `KMS_LOCAL_BIND_HOST: 0.0.0.0`, `KMS_LOCAL_FAULT_MODE: none`, token file envs, secret-init entrypoint, tmpfs, healthcheck, `user: "0:0"`, `read_only: true`.
- `.env.example` files, tests, static verifier section updated.
- Confirm no production parity claim: `P4-C06` remains **OPEN**; local stub is local-dev-only.

### `WP-07` (Documentation/governance reconciliation)

- Versioned corrective Docs approved/frozen under `APR-FRZ-01` as **documentation only** (separate from Stage 3 acceptance):
  - `docs/05-implementation/repository-and-service-architecture.md` v1.3
  - `docs/05-implementation/local-and-ci-environment-blueprint.md` v1.8
  - `docs/05-implementation/database-bootstrap-and-migration-runbook.md` v1.10
  - `docs/06-testing/verification-and-test-harness-plan.md` v1.3
  - `docs/05-implementation/coding-standards-and-contract-generation.md` v1.4
  - `docs/05-implementation/wave-0-deliverable-1-scaffold.md` v1.3 corrective record (`CR-W0D1-004` superseded; historical preserved)
  - `docs/05-implementation/kms-local-service-specification.proposed.md` corrective §22; §§17–§20 historical preserved
  - `docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md` v1.4.10 under `APR-FRZ-02`
- Updated governance/derived registers: `docs/09-project-management/{change-log,decision-log,open-questions}.md`; `docs/10-documentation-management/{approval-register,document-status-register,documentation-index,technical-review-history,version-history}.md`; `.agent/README.md`, `.agent/instructions/database-rules.md`, `.agent/references/wave-0-reference.md`, `.agent/context/infrastructure-overview.md`, `.agent/decisions/{proposed-changes,approved-decisions,deferred-decisions,active-constraints}.md`; `.agent/decisions/change-requests/CR-KMS-001.md`–`CR-KMS-006.md`; `.agent/tasks/{current-deliverable,current-wave,implementation-status}.md`, `.agent/tasks/task-registry.yaml`.
- Status wording separates **document approval/freeze** from **Stage 3 acceptance**: corrective documents approved/frozen; Stage 3 implementation **NOT ACCEPTED**; runtime re-verification **NOT RUN/BLOCKED**; independent re-review required.
- Frozen resources remain untouched: `DB-CHG-007 v1.4.8` SHA-256 `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb`; Stage A `007` SHA-256 `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5`; Stage B `007` SHA-256 `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d`; `infra/redis/users.acl.template` SHA-256 `2f8d091086b8ceb24a13e40ab806122ee3a86713ba038ac53cbabf1ae4e350bb`.

---

## 3. Checks Actually Run (Static Only)

- `node scripts/verify-kms-stage3-static.mjs` — **PASSED** (31 checks) after corrective file edits; must be rerun after final `WP-07` register edits before reporting completion.
- `node --check` on modified JS/MJS files and `node --experimental-strip-types --check` on modified TS files — **PASSED** (exit 0) as recorded during `WP-01`–`WP-05`; rerun targeted syntax checks after final edits.
- `git status`/static inspection used to confirm frozen files untouched and `session_history.json` not touched/read.
- **NOT RUN / BLOCKED after corrective edits:** all runtime migrations, database audits (`001`/`002`/`003`), PG 18 contract tests (`008-kms-contract.test.sql` and `.mjs`), container/Compose boots, Docker builds, install/build/lint/typecheck/unit tests, protocol tests, and any test suite. Historical Stage 3 logs (`static-checks.log`, `build-lint-unit.log`, `db-verification.log`, `redis-protocol-real.log`, `provisioner-real-pg.log`, `audit-runner.log`, `final-checks.log`, `install.log`) predate corrective edits and are **not** evidence of the corrective state.
- `APR-RUN-01`/`WP-06` not authorized; work stopped at `W0-D2-baseline` before `WP-06`.

---

## 4. Unresolved Risks / Blockers

1. **Stage 3 implementation is NOT ACCEPTED.** Corrective files require later runtime re-verification and independent re-review; no acceptance or gate closure is claimed.
2. **P1 / W0-D2 baseline SQL `001`–`006` absent.** Manifest entries 1–6 remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; `db/runner/migrate-stage-b.mjs` fails closed exit 2 before DB connection. The SQL was not reconstructed/fabricated. `APR-W0D2-01` deferred pending verbatim authoritative source/provenance.
3. **Runtime verification blocked.** `APR-RUN-01`/`WP-06` not authorized; Stage B `009` SQL and `008-kms-contract.test.sql`/audit `003`/runner phase order/provisioning/secret-file bootstrap have not been executed on PostgreSQL 18 after corrective edits.
4. **Full Compose/MinIO boot blocked** by `W0-D1-OPEN-003` (upstream image availability; MinIO runtime `NOT RUN`); PgBouncer pool health remains `W0-D1-OPEN-002`/blocked on W0-D2.
5. **Gate state unchanged:** W0-D1 **BLOCKED**; W0-D2 **NOT AUTHORIZED**; Wave 1 **NOT AUTHORIZED**; `P4-C06` **OPEN**; Final Gate 2 **PENDING**; no commits/pushes.

---

## 5. Current Gate / Status Snapshot

| Item | Status |
| --- | --- |
| Stage 3 implementation | **NOT ACCEPTED** (corrective static checks only; runtime `NOT RUN/BLOCKED`; independent re-review required) |
| `WP-01`, `WP-02`, `WP-05`, `WP-03`, `WP-04`, `WP-07` | **IMPLEMENTED IN WORKSPACE; STATIC CHECKS ONLY** |
| `WP-06` / `APR-RUN-01` | **NOT AUTHORIZED — NOT RUN/BLOCKED** |
| W0-D1 | **BLOCKED** |
| W0-D2 / `APR-W0D2-01` | **NOT AUTHORIZED — DEFERRED** |
| Wave 1 | **NOT AUTHORIZED** |
| `P4-C06` | **OPEN** |
| Final Gate 2 | **PENDING** |
| Frozen `DB-CHG-007 v1.4.8`, frozen Stage A/B `007` SQL, `infra/redis/users.acl.template` | **UNTOUCHED** |
| `session_history.json` | **PRESERVED UNTOUCHED; EXCLUDED ONLY** |
