# Deliverable 20 — Migration Readiness and Next Execution Plan

**Task / Scope:** `W0-KMS-S3-REMEDIATION-001` — per-migration readiness for proposed Stage B `001`–`006` and proposed Runbook v1.11, dependency/gate map, and the conditional next execution sequence.  
**Date:** 2026-12-27  
**Status:** **NOT READY FOR MATERIALIZATION / NOT READY FOR RUNTIME.** All proposed documents remain `PROPOSED — PENDING APPROVAL`; Gate 2 is **NOT APPROVED**; Stage 3 implementation remains **NOT ACCEPTED**; Stage 3 blocker remains **ACTIVE**. No SQL, manifest, protected/frozen artifact, bootstrap/image, DB/container, runtime test, commit, or push was executed or authorized.

Read with `18-r01-r04-validation-and-resolution.md` (`R-01`–`R-04`), `19-decision-resolution-and-approval-register.md` (Batches A–I and separate authorizations), and `16-independent-migration-readiness-report.md` (prior detailed readiness before `R-01`–`R-04`).

---

## 1. Per-Migration Readiness (Post-`R-01`–`R-04` Validation)

| Migration / artifact | Proposed file SHA-256 | Readiness | Concrete blockers / findings | Condition to unblock |
|---|---|---|---|---|
| **`001_activity_3_2_base.sql`** (`docs/04-system-design/database/001-activity-3-2-base.proposed.md`) | `2bddf05c0422650bd03802f2043514143945c5acbfbdc4094076f0356e9976df` (398 lines / 63,138 B; `PROPOSED — PENDING APPROVAL`) | **NOT READY / BLOCKED** | `R-01` malformed predicate/undefined `current_tenant` text corrected (pending approval); open Gate 2 owner-policy standard + frozen-SQL exceptions (`NEW-01`/`NEW-05`, Batches A), base schema/consent/write posture (`D-06`–`D-08`, Batch D), `background_jobs` policy (`D-13`); manifest `sha256: null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` | Gate 2 approval of corrected `001` + Batch A/D decisions + separate `APR-W0D2-01` materialization/manifest authorization after prerequisites; P1 removal only under that authorization |
| **`002_db_chg_002.sql`** (`002-db-chg-002-session-families.proposed.md`) | `a52af5aa38b227d4c50c016ca5b48a89f146d6cb0a544264568898f824699433` (216 lines / 20,185 B; `PROPOSED — PENDING APPROVAL`) | **NOT READY / BLOCKED** | `D-01` resolver ownership handoff and `D-02` read path unresolved (Batch B); bootstrap `002`/`004` and proposed `001` lack required membership/`SET` and table `SELECT`+RLS contract; materialized resolver would fail `42501`/zero rows; P1 blocker | Batch B explicit Option A/B/C + R1/R2/R3 decision; separately approved versioned bootstrap/Stage A/`001` change; Gate 2 approval; `APR-W0D2-01` |
| **`003_db_chg_003.sql`** (`003-db-chg-003-admissions-finance.proposed.md`) | `8eaf510178e428877ac7b8daa818a06c143da097b18f7ae01ba2ae975591e22c` (396 lines / 45,671 B; `PROPOSED — PENDING APPROVAL`) | **NOT READY / BLOCKED** | `D-10`/`D-11`/`D-12` open (Batch E: rotation grant/trigger, normalization parity/fallback, nullable `reference_id`/`academic_years.status`/helper contracts); `INT-11` exact `mig_003_*` bodies remain at SQL authoring (may be completed there if contracts approved); `D-09` canonical `amount_minor`/no-`batch_id` is settled by frozen `007` only (docs follow-up `Batch I`); Batch A owner policy prerequisite; P1 blocker | Batch A/E decisions; Gate 2 approval; exact helper bodies at SQL authoring under approved contracts; `APR-W0D2-01` |
| **`004_db_chg_004.sql`** (`004-db-chg-004-academics-attendance.proposed.md`) | `52149bc31feaf67b5a536e9b0d9d19436245285f52ec042c21560780cddca89c` (278 lines / 47,526 B; `PROPOSED — PENDING APPROVAL`) | **NOT READY / BLOCKED** | `D-14` proposed schema/functions/coverage open; **`R-02` `app.roster_reopen_authorized` GUC transaction-locality claim is an unresolved design gap**; **`INT-04` five setup/exam tables lack approved write path**; `SECURITY DEFINER` `app_writes.*` depend on Batch A owner policies; P1 blocker | Batch A + Batch F (schema approval, DB-state/approved roster mechanism, setup/exam write path); revise `004` accordingly; Gate 2 approval; `APR-W0D2-01` |
| **`005_db_chg_005.sql`** (`005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md`) | `81e5f013f5b16293ecf63b72c2180533a7f5fe2929ae722bf4823fc41e25d023` (339 lines / 55,189 B; `PROPOSED — PENDING APPROVAL`) | **NOT READY / BLOCKED** | `D-15` schema/write posture/recipient model/triggers open; **`R-04` initial `approval_requests` INSERT emits no `SUBMITTED` history and lacks validated actor/version capture**; guardian recipient identity/FK gap; approval-history writer/locking exactness; Batch A owner policy; P1 blocker | Batch A + Batch G (schema, recipient model, `R-04` INSERT+UPDATE history/owner-controlled creation); revise `005` accordingly; Gate 2 approval; `APR-W0D2-01` |
| **`006_db_chg_006.sql`** (`006-db-chg-006-knowledge-ai-reporting-storage.proposed.md`) | `ff71b40bf51675e742316691d590c0b52e4fb3ebb2515f31dc3ffc572624523a` (339 lines / 57,484 B; `PROPOSED — PENDING APPROVAL`) | **NOT READY / BLOCKED** | **`B-01` `pgvector` absent from Dockerfile/bootstrap; embedding dimension/index unapproved**; `D-16` schema/OCR/PII/retention/quota/reporting/worker contracts open; **`R-03` lifecycle trigger only UPDATE/DELETE while runtime/worker can INSERT `DELETED`/held rows directly**; compliance-only hold/retention function unapproved; Batch A owner policy; P1 blocker | Batch C (`B-01` versioned bootstrap/image + dimension/index benchmark) + Batch H (`D-16`, `R-03` INSERT guard/insert contract) + Batch A; revise `006`; Gate 2 approval; `APR-W0D2-01` |
| **Proposed Runbook v1.11** (`docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md`) | `79dca50bcd2e8963e8d82a9b4f23bf4927aa07b7f6b5566aed26a910853b8079` (374 lines / 56,101 B; `PROPOSED — PENDING APPROVAL`) | **Independently static-verified; NOT APPROVED; cannot unblock execution** | Commands/flags/fail-closed behavior/function names and the runbook-listed Stage A `007`/`008` + Stage B `008`/`009` digests match actual runners/SQL (frozen Stage B `007` digest verified via manifest/static verifier, not listed inline in runbook) and frozen v1.10 is preserved; still requires Gate 2 approval; cannot substitute for `001`–`006` materialization or `APR-W0D2-01`/`APR-RUN-01`; P1 blocker remains | Gate 2 explicit approval/versioned adoption of v1.11; upstream spec/protected decisions; separate materialization/runtime authorizations |

**No individual migration `001`–`006` is ready for materialization or execution now.** No combined approval is implied for any batch or migration.

---

## 2. Dependency and Gate Map

```text
Authoritative owner/Gate 2 decisions (Batches A–H in report 19)
  ├─ Batch A owner-policy standard/exceptions ──► 001, 004 prerequisites, frozen-007/008 legal-hold behavior
  ├─ Batch B D-01/D-02 resolver ownership/read path ──► protected versioned bootstrap/Stage A/001 change ──► 002
  ├─ Batch C B-01 pgvector image/bootstrap + dimension/index ──► protected Dockerfile/bootstrap change ──► 006
  ├─ Batch D 001 base schema/consent/write posture ──► 001
  ├─ Batch E 003 contracts/INT-11 helper contracts ──► 003
  ├─ Batch F 004 schema + R-02 DB-state/approved roster mechanism + INT-04 write path ──► 004
  ├─ Batch G 005 schema/recipient model + R-04 INSERT history/actor contract ──► 005
  └─ Batch H 006 schema/worker/compliance contracts + R-03 INSERT lifecycle guard ──► 006
        │
        ▼
Proposed-document revisions for approved changes (R-02–R-04 and any alternative options)
        │
        ▼
Explicit Gate 2 decision (AUTH-03) on proposed 001–006 + Runbook v1.11
        │  (separately; approval of text does not authorize execution)
        ▼
Separate protected changes approved/implemented (versioned bootstrap 002/004 role/read path, 001 policy/read-path, pgvector Dockerfile/bootstrap) + re-verification
        │
        ▼
Separate materialization authorization AUTH-01 / APR-W0D2-01
  → author 001–006 .sql from approved Option B specs (not claimed frozen bytes)
  → update manifest 001–006 digests/status only after prerequisites; remove P1 blocker only here
  → verify digests/static checks and re-review materialized SQL
        │
        ▼
Separate runtime authorization AUTH-02 / APR-RUN-01 / WP-06
  → disposable PostgreSQL 18 environment approved
  → Stage A 007 → Stage B baseline 001–007 → Stage A 008 → Stage B 008 → Stage B 009
  → required audits/negative tests (legal-hold under FORCE RLS, R-03/R-04/R-02, RLS/ACL)
        │
        ▼
Evidence review → Stage 3 re-review/acceptance, Gate 2 closure, Wave 1, commit/push
  (each separately authorized; all currently NOT AUTHORIZED / PROHIBITED)
```

Hard ordering constraints (frozen): `001 → 002 → 003 → 004 → 005 → 006 → 007 → 008 → 009`; Stage A `007` commits before Stage B baseline; Stage A `008` after Stage B `007` and before Stage B `008`; Stage B `009` after `008`; manifest P1 `001`–`006` blocker must be resolved only by separately authorized materialization (not fabricated). `006` additionally depends on `B-01` external image/bootstrap prerequisite. No gate may be skipped by approving a later document.

---

## 3. Conditional Next Execution Plan — NOT AUTHORIZED

This plan is conditional on explicit approvals; **none of its execution steps is authorized now**.

### Phase 0 — Owner/Gate 2 decisions (blocked waiting on owner)
1. Owner answers Batches A–H (and chooses whether to authorize Batch I documentation reconciliation); each decision recorded with exact option/scope.
2. If an option differs from proposed text, supply exact contracts/names/signatures/columns before proposed-doc revision.
3. No SQL/materialization/runtime action is taken during Phase 0.

### Phase 1 — Proposed-document revisions and independent review (requires explicit scope authorization)
1. Apply approved revisions to proposed `001`–`006` (including `R-02`–`R-04` contracts, `R-01` already applied, approved options) and Runbook v1.11 if changed; keep all as `PROPOSED — PENDING APPROVAL` until explicit Gate 2 approval/freeze.
2. Re-run static verifier/dependency-reference/runner-command/status/no-SQL checks and inspect diffs; no SQL materialization.
3. Obtain explicit Gate 2 approval/rejection for proposed documents and separate versioned protected changes.
4. Only after explicit approval/adoption may v1.11 supersede v1.10; v1.10 remains preserved until then.

### Phase 2 — Protected prerequisites (requires separate approvals; not authorized)
1. Approve and implement versioned bootstrap/Stage A/`001` resolver ownership/read-path change (`D-01`/`D-02`), preserving least privilege and avoiding broad `BYPASSRLS`/`USING (true)`.
2. Approve and implement versioned PostgreSQL 18 image/bootstrap `pgvector` install + extension + approved dimension/index based on `ADR-002` benchmark evidence (`B-01`).
3. Approve/implement `001` owner-policy contract and any approved Batch A–H contract changes; preserve frozen `007`–`009` and bootstrap provenance with versioned change records.
4. Re-verify protected artifact hashes/diffs and prerequisites before materialization.

### Phase 3 — Materialization (requires explicit `AUTH-01` / `APR-W0D2-01`; NOT AUTHORIZED)
1. Author `001`–`006` `.sql` from approved Option B IoR replacement specifications (never claimed as recovered historical frozen bytes; preserve provenance metadata/slot identities/fingerprints).
2. Materialize `001`–`006` only in dependency order and include fail-closed preflight assertions from each spec (owner/read path, `pgvector`, policy/ACL/trigger contracts, audit-row atomicity).
3. Update `manifest.json` `001`–`006` digests/status only after approved SQL exists and passes review; remove `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` only under this authorization.
4. Run static/dependency/reference/hash checks and independent review of materialized SQL; no migration execution until `AUTH-02`.

### Phase 4 — Runtime verification (requires explicit `AUTH-02` / `APR-RUN-01` / `WP-06`; NOT AUTHORIZED)
1. Provision approved disposable PostgreSQL 18 environment (including approved `pgvector` image/bootstrap); verify Stage A/B login boundaries and direct 5432 connections.
2. Execute only approved runners in order:
   - `node db/runner/migrate-stage-a.mjs --phase stage-a-007`
   - `node db/runner/migrate-stage-b.mjs --phase stage-b-baseline` (`001`–`007`)
   - `node db/runner/migrate-stage-a.mjs --phase stage-a-008`
   - `node db/runner/migrate-stage-b.mjs --phase stage-b-008` (`008`–`009`)
   Each invocation runs one phase; bare/conflicting/unknown flags fail closed exit `2`; no direct `psql -f` fallback.
3. Run approved audits/assertions and required negative/security tests: legal-hold under FORCE RLS (`NEW-01`/`NEW-04`), `R-03` INSERT rejection/insert path, `R-04` initial history/actor capture, `R-02` roster authorization without forgeable GUC, resolver read path under FORCE RLS, grant/RLS `TRUNCATE`/DELETE denials, audit atomicity/rollback.
4. Record actual commands, outputs, exit codes, and any failures; never claim unexecuted tests passed.

### Phase 5 — Evidence and acceptance (separate authorization; NOT AUTHORIZED)
1. Assemble independent review evidence for materialized SQL and runtime results.
2. Explicitly authorize/deny Stage 3 acceptance, Gate 2 closure, Wave 1 start, commit, and push — each separately; none is implied by this plan or any report.

**Stop conditions / fail-closed rules:** Stop and return to Phase 0 if any listed decision is unapproved, any required protected change is missing, any static/hash/lineage check fails, any materialized SQL would fabricate missing bytes or remove P1 without authorization, any runner fail-closed check fails, or any tenant/security/RLS invariant would be weakened. No silent fallback between competing options.

---

## 4. Final Fresh Verification Evidence

All commands below were executed read-only from `/home/faysel/02_projects/01_complete_fullstack/school-erp` **after** reports `18`–`20` were created. No command executed migrations, connected to a database, started containers, or modified protected/frozen artifacts. Results are fresh outputs from this final run; exit codes are actual shell exit codes.

### 4.1 Required static verifier
Command: `node scripts/verify-kms-stage3-static.mjs`
- **Exit code:** `0`; **30 `PASS` lines, 0 `FAIL`**, final line `KMS Stage 3 static verification passed.`
- Observed PASS summary includes: frozen `DB-CHG-007 v1.4.8` hash/no diff, `infra/redis/users.acl.template` unchanged, Stage A/B `007` materialized SQL digest matches, 63 Stage 3 implementation files present/non-empty, all `kms-local`/`kms-worker`/`maintenance-worker` static security markers, Stage A/B `008` old signatures removed/new signatures/hardening, Stage B `009` durable pending/retry/audit 003/pgaudit contract, manifest contiguous `001`–`009` with P1 blocker and exact `007`/`008`/`009` digests, pinned package versions, loopback-only kms-local Compose, Dockerfile digest/non-root, scripts executable, lock-order inventory/hygiene/secret mount checks, and final verifier success.

### 4.2 Migration dependency/reference + `R-01`–`R-04` evidence checks
Command: inline Node check against proposed `001`–`006`/Runbook v1.11 (28 assertions).
- **Exit code:** `0`; **28/28 `PASS`**, final line `Migration dependency/reference and finding-evidence checks: 28/28 PASS`.
- Confirmed `R-01` corrected scalar `<tenant_uuid>`/boolean `<pred>` definitions and zero malformed `school_id = <pred>` or undefined `\bcurrent_tenant\b` across all seven proposed docs; retained `001` owner/auditor policy standard and `financial_operation_idempotency` `USING (true)` exception; confirmed `R-02`/`R-03`/`R-04` remain explicitly present as open evidence in `004`/`006`/`005` (not silently fixed); confirmed canonical `payment_allocations.amount_minor`/no `batch_id`/`allocation_batch_id`, `003` trigger provenance columns, `004` parameter order/grading-scale FK/setup coverage text, `005` route-bound stop FKs/route stops unique/no dangling `next_thread_sequence`/approved-version exclusivity/recipient gap, `006` Tier-4/legal_hold exclusion/OCR invariant/`pgvector` fail-closed precondition, and Runbook v1.11 exact nine `009` function names.

### 4.3 Documented commands vs actual runner/SQL checks
Command: inline Node check inspecting proposed Runbook v1.11, `db/runner/migrate-stage-a.mjs`, `db/runner/migrate-stage-b.mjs`, frozen Stage B `008`/`009` SQL, and `manifest.json` (17 assertions).
- **Exit code:** `0`; **17/17 `PASS`**, final line `Documented-command vs actual runner/SQL checks: 17/17 PASS`.
- Confirmed Runner A/B phase flags, exit-`2` fail-closed behavior, legacy `--only` alias/one-phase rules, Stage B `loadManifest()` P1 check before DB URL, runbook command strings, retracted `007→008` single-invocation claim, no direct `psql -f` fallback, Stage B `008` four six-argument functions, `009` nine functions, Runbook-listed Stage A `007`/`008` and Stage B `008`/`009` digests match actual files, and manifest seq `7` frozen Stage B `007` digest matches actual file (runbook defers to manifest for that frozen digest did not overstate as inline).

### 4.4 Unresolved drafting-marker scan
Command: `grep -nE 'TODO|TBD|FIXME|XXX|\?\?\?|\[TODO\]|<TBD>|\?'` over the seven proposed docs.
- **Result:** no output; grep exit code `1` (no matches); `matches=0`. No unresolved markers or stray question-mark placeholders found.

### 4.5 Protected artifact hashes and diff checks
Command: Node `sha256sum`/expected comparison + `git diff --name-only` over protected paths (9 artifacts + bootstrap SQL/Dockerfile path diff check).
- **Exit code:** `0`; **9/9 `PASS`** expected SHA-256 matches; `PASS protected paths git diff empty (0 changed)`.
- Confirmed unchanged: `manifest.json` (`9e2380…aea48`), `DB-CHG-007 v1.4.8` spec (`e99b64…9bbb`), Stage B `007`/`008`/`009` SQL (`838fdb…279d`/`82d999…daf0`/`f36cf7…ba5b`), Stage A `007`/`008` SQL (`ca7d23…4aa5`/`c6fd2a…2aa1`), frozen Runbook v1.10 (`654a61…e3d`), `infra/redis/users.acl.template` (`2f8d09…50bb`), and no working-tree diff on protected paths or `db/bootstrap/001_extensions_and_schemas.sql`/`infra/docker/postgres18-pgsodium.Dockerfile`.

### 4.6 Manifest `001`–`006` status, proposed status markers, no `001`–`006` SQL
Command: inline Node manifest/status/find check.
- **Exit code:** `0`; manifest **6/6 PASS** (`seq=1..6` each `sha256=null`, `digest_status=BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`); proposed status **7/7 PASS** (`PROPOSED — PENDING APPROVAL` in all proposed `001`–`006` and Runbook v1.11); **`PASS no SQL 001-006 files (found 0)`**; overall `8/8 PASS`.

### 4.7 Runner CLI fail-closed probes (DB env explicitly unset; no DB connection)
All eight probes exited `2` with actual output:
- `migrate-stage-a.mjs --phase stage-a-007` → exit `2`, `ERROR: SEC_ANCHOR_DB_URL is required (svc_sec_anchor_login, direct 5432)`
- `migrate-stage-a.mjs --phase stage-a-008` → exit `2`, same required-env error
- `migrate-stage-a.mjs` (bare) → exit `2`, `ERROR: Explicit --phase is required: stage-a-007 | stage-a-008 (approved order: Stage A 007 -> Stage B 001-007 -> Stage A 008 -> Stage B 008)`
- `migrate-stage-a.mjs --only 007 --phase stage-a-008` → exit `2`, `ERROR: Conflicting --phase stage-a-008 and --only 007`
- `migrate-stage-b.mjs` (bare) → exit `2`, `ERROR: Explicit --phase is required: stage-b-baseline | stage-b-008 (approved order: Stage A 007 -> Stage B 001-007 -> Stage A 008 -> Stage B 008)`
- `migrate-stage-b.mjs --only 007` → exit `2`, `ERROR: Unknown argument: --only`
- `migrate-stage-b.mjs --phase stage-b-baseline` → exit `2`, `BLOCKED: prerequisite P1 unresolved — 001_activity_3_2_base.sql is missing (sha256=null); materialize approved frozen baseline SQL verbatim before Stage B execution.`
- `migrate-stage-b.mjs --phase stage-b-008` → exit `2`, same P1 unresolved message
- No DB connection or migration occurred; env vars were unset and fail-closed behavior is demonstrated.

### 4.8 Git state
- `git diff --stat`: **8 modified files, 137 insertions(+), 90 deletions(-)** — modified `09-correction-traceability-matrix.md`, proposed `001`–`006`, proposed Runbook v1.11; not committed/pushed.
- `git status --short`: the 8 modified files plus untracked evidence reports `13`–`20` (including newly created `18`–`20`). No SQL files added; no manifest/protected edits.
- HEAD remains `ad26dc6 docs: add Gate 2 independent technical review` on `master`; no commit/push performed.

**Fresh verification conclusion:** all executed static/documentation/hash/status/CLI fail-closed checks passed with actual exit codes recorded above (except grep's expected no-match exit `1`); no runtime/DB/container/migration test was executed, and none is claimed. Gate 2 remains **NOT APPROVED**, Stage 3 remains **NOT ACCEPTED**, Stage 3 blocker remains **ACTIVE**, and no SQL materialization or runtime authorization is granted.

---

## 5. Current Conclusion and Required Approvals

- **Gate 2 approval:** NOT GRANTED (`AUTH-03` pending; proposed `001`–`006`/Runbook v1.11 remain proposed).
- **SQL materialization:** NOT AUTHORIZED (`AUTH-01`/`APR-W0D2-01` blocked; manifest `001`–`006` null/blocked; no `.sql` created).
- **Runtime verification:** NOT AUTHORIZED / NOT RUN (`AUTH-02`/`APR-RUN-01`/`WP-06` blocked).
- **Stage 3 acceptance:** NOT ACCEPTED; Stage 3 blocker ACTIVE; Wave 1 not started; no commit/push.
- **Required next actions:** owner decisions in report `19` Batches A–H (and Batch I if desired), proposed-doc revisions for chosen options/`R-02`–`R-04`, separate versioned protected changes (`D-01`/`D-02`, `B-01`, Batch A/schema decisions), then explicit Gate 2 decision and separate `APR-W0D2-01`/`APR-RUN-01` authorizations.
