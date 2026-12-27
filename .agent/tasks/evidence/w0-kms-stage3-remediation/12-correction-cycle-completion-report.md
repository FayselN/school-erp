# Correction Cycle Completion Report — Proposed Stage B `001`–`006` Specifications & Proposed Runbook v1.11

**Task / Scope:** `W0-KMS-S3-REMEDIATION-001` — Phase 2 documentation/specification correction cycle (confirmed SQL/RLS/ownership/grant/constraint/trigger/cross-migration contract corrections only)  
**Date:** 2026-12-27  
**Status:** **CORRECTION DELIVERABLES COMPLETE — READY FOR GATE 2 REVIEW**; all proposed documents remain `PROPOSED — PENDING APPROVAL`; Gate 2 **PENDING**; Stage 3 **NOT ACCEPTED**; P1 blocker remains  
**Approval Basis / Baselines Consulted:** Approved/frozen baselines and decisions `MD-01`–`MD-08`, `DEC-01`–`DEC-07`, frozen `DB-CHG-007 v1.4.8`, frozen Stage A/B `007`–`009` SQL, bootstrap `001`–`004`, frozen runbook v1.10, `docs/lock-order-inventory.yaml`, and repository implementation evidence. Derived `.agent/` notes were inspected only as non-authoritative evidence.

---

## 1. Scope Actually Performed

- Reviewed all six proposed replacement specifications `docs/04-system-design/database/001`–`006-*.proposed.md` and proposed runbook revision `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md` against frozen SQL, bootstrap, manifest/runner, and approved decision evidence.
- Applied documentation-only corrections to the proposed documents for:
  1. `001`: RLS posture/exceptions, `internal_migrations` ACL-only/auditor notes, fail-closed global/platform-row policies, `student_external_ids` rotation contract, `guardian_consent_records` revocation grant contract, `outbox_events` relay policies, `background_jobs` nullable/platform-row RLS, removed ambiguous `?` drafting marks, explicit `financial_operation_idempotency` grants, and §12.2 open items.
  2. `002`: resolver ownership-handoff options A/B/C with fail-closed requirement, resolver read-path defect/options R1/R2/R3 under FORCE RLS, preflight assertions, and open Gate 2 items.
  3. `003`: canonical `payment_allocations.amount_minor` (no `batch_id`/`allocation_batch_id`), explicit `student_external_ids` column-level rotation grant, explicit `normalize_payment_ref` contract/revoke/grant/fail-closed parity, `financial_ledger_entries` reference nullable confirmation, `academic_years.status` default/enum proposal, explicit auditor/tenant/owner RLS policies, `background_jobs` verify-only note, divergence table/open items.
  4. `004`: replaced blanket NOT NULL claim with explicit nullable markers across schemas/columns, clarified five proposed `app_writes.*` contracts and setup/exam coverage gap, fail-closed §2 preflight, lock/state no-op open items, and open Gate 2 register.
  5. `005`: added authoritative nullable-column register for all 21 tables, corrected append-only write posture (`submission_versions`/`approval_history` INSERT-only; guarded `communication_book_entries` update), corrected revocation lists (including `app_runtime`), explicit `app_event_consumer` `SELECT` policies and INSERT/UPDATE-only policies, circular-FK/history/recipient/EMIS-WASH/transport open items.
  6. `006`: added authoritative nullable-column register for all 17 tables, corrected revocation lists (including `app_runtime`), explicit `app_event_consumer` policies and append-only write posture, blocking `pgvector` extension/type preflight with fail-closed `42704`, storage lifecycle/legal-hold/retention/quota/reporting open items.
  7. Proposed runbook v1.11: corrected “verbatim” wording to approved Option B IoR replacement-spec materialization after Gate 2 approval and separate `APR-W0D2-01`; added `pgvector` and resolver ownership/read-path prerequisites; synchronized phase flags/`009` function names; preserved frozen v1.10; retained `PROPOSED — PENDING APPROVAL`.
- Produced four review deliverables under `.agent/tasks/evidence/w0-kms-stage3-remediation/`:
  - `09-correction-traceability-matrix.md`
  - `10-unresolved-decision-register.md`
  - `11-cross-migration-integration-review.md`
  - `12-correction-cycle-completion-report.md` (this report)

### Explicitly NOT performed (prohibited / unauthorized)

- No `.sql` file created or modified (`001`–`006` Stage B SQL remains absent).
- No `db/migrations/stage-b-app/manifest.json` edit; `001`–`006` remain `sha256: null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`.
- No P1 blocker removal; no `APR-W0D2-01` or `APR-RUN-01`/`WP-06` authorization assumed.
- No migration execution, container startup, PostgreSQL connection, audit execution, DB tests, or runtime verification.
- No modification to frozen `DB-CHG-007 v1.4.8`, Stage A/B `007`–`009` SQL, frozen runbook v1.10, `infra/redis/users.acl.template`, or other protected baselines.
- No `git commit` or `git push`; no Wave 1 start; no Stage 3 acceptance or Gate 2 closure.
- No reading/moving/modifying `session_history.json` or `session_history2.json` (`DEC-07`).

---

## 2. Files Changed / Deliverables

### 2.1 Proposed documents edited (working-tree files; status remains `PROPOSED — PENDING APPROVAL`)

| File | Lines / Bytes | SHA-256 after corrections |
|---|---:|---|
| `docs/04-system-design/database/001-activity-3-2-base.proposed.md` | 388 / 56,732 | `37bd6c073876187d6378f11fb40d7fd80d61594bfec8ce3ecc2710a5678ae03a` |
| `docs/04-system-design/database/002-db-chg-002-session-families.proposed.md` | 213 / 18,389 | `b5aabd85990d8f08218307888b415bdd2da7676082857baea418af78abdc8ae8` |
| `docs/04-system-design/database/003-db-chg-003-admissions-finance.proposed.md` | 395 / 44,717 | `3f0d3385662c27eaa9d05ee27110bee88f4087c5692431cf636d2ca1e45ba516` |
| `docs/04-system-design/database/004-db-chg-004-academics-attendance.proposed.md` | 277 / 44,680 | `84731b2abe4071290d997bf0887a1a4d25c030eb7175f315bfd6706dfc351eaf` |
| `docs/04-system-design/database/005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md` | 337 / 51,883 | `6189b694be34deb6524983436215744754600acbbf280881fdd26855251a7f2e` |
| `docs/04-system-design/database/006-db-chg-006-knowledge-ai-reporting-storage.proposed.md` | 336 / 54,016 | `45a97233b5a253d4c473513a4d86ac418abd2584d245f0b8e948a4d76e235506` |
| `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md` | 376 / 55,291 | `782d824dd41ebf74267638d9060960822d387e1b1566da83a0e03cc21afeb93e` |

### 2.2 Evidence deliverables added

| File | Purpose |
|---|---|
| `.agent/tasks/evidence/w0-kms-stage3-remediation/09-correction-traceability-matrix.md` | Finding-to-document traceability (`COR-01`–`COR-12`), classifications, proposed corrections, hash/state verification |
| `.agent/tasks/evidence/w0-kms-stage3-remediation/10-unresolved-decision-register.md` | Open Gate 2/user decisions, bootstrap prerequisites, authorization gates (`D-*`, `B-*`, `DOC-*`, `AUTH-*`) with consequences/minimum information |
| `.agent/tasks/evidence/w0-kms-stage3-remediation/11-cross-migration-integration-review.md` | Cross-migration dependency/RLS/grant/composite-FK/outbox/jobs/`pgvector`/later-migration review |
| `.agent/tasks/evidence/w0-kms-stage3-remediation/12-correction-cycle-completion-report.md` | This completion/verification/acceptance report |

### 2.3 Protected artifacts verified unchanged (SHA-256)

| Protected Artifact | Observed SHA-256 | Result |
|---|---|---|
| `db/migrations/stage-b-app/manifest.json` | `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48` | MATCH — unchanged |
| Frozen `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` | `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb` | MATCH — unchanged |
| Stage B `007_db_chg_007_stage_b.sql` | `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d` | MATCH — unchanged |
| Stage B `008_db_chg_007_stage_b_kms_contract.sql` | `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0` | MATCH — unchanged |
| Stage B `009_db_chg_007_stage_b_maintenance_state.sql` | `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b` | MATCH — unchanged |
| Stage A `007_db_chg_007_stage_a.sql` | `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5` | MATCH — unchanged |
| Stage A `008_db_chg_007_stage_a_kms_provisioning.sql` | `c6fd2a41b14a0686e6421f74bc81cc54c6f84d2ed0c56871b5969f989d422aa1` | MATCH — unchanged |
| Frozen runbook v1.10 `docs/05-implementation/database-bootstrap-and-migration-runbook.md` | `654a615699f56612ae8e2ca1fb5bbb8887c152f2d871491512e22be252e43e3d` | MATCH — unchanged |
| `infra/redis/users.acl.template` | `2f8d091086b8ceb24a13e40ab806122ee3a86713ba038ac53cbabf1ae4e350bb` | MATCH — unchanged |

Stage B migration directory contains only frozen `007`/`008`/`009` SQL, `.gitkeep`, and unchanged `manifest.json`; no `001`–`006` Stage B `.sql` file exists.

---

## 3. Commands Executed and Verification Results

| Check / Command (documentation/static only) | Result | Notes |
|---|---|---|
| `node scripts/verify-kms-stage3-static.mjs` | **PASSED** (exit 0, 31/31 checks) | Permitted static verifier only; no DB/container/runtime execution |
| Proposed-doc status/marker grep `PROPOSED — PENDING APPROVAL` | **PASSED** | All six proposed specs + proposed runbook v1.11 retain marker |
| Ambiguous `?` drafting marker grep on proposed specs + v1.11 | **PASSED** | No leftover ambiguous `?` drafting markers found after final edits |
| `sha256sum` protected artifact set | **PASSED (MATCH)** | Values in §2.3 unchanged |
| `sha256sum` proposed docs + runbook v1.11 | **RECORDED** | Values in §2.1 are final for this cycle |
| `ls -la db/migrations/stage-b-app/` | **CONFIRMED** | Only `007`–`009` SQL, `.gitkeep`, `manifest.json`; no `001`–`006` `.sql` |
| Manifest entry inspection (`node -e ... manifest.json`) | **CONFIRMED** | Slots `001`–`006` remain `sha256: null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; `007`–`009` unchanged |
| Runner code inspection (`db/runner/migrate-stage-b.mjs`) | **CONFIRMED BY CODE REVIEW ONLY** | Requires explicit `--phase`; fails closed exit 2 on P1/blocker; **NOT EXECUTED** |
| Bootstrap/SQL inspection (`db/bootstrap/001`/`002`) | **CONFIRMED BY CODE REVIEW ONLY** | Only `pgsodium`/`pgaudit` installed; `sec_trust_anchor_owner` has no table `SELECT`/RLS policy; `app_owner` lacks membership/`SET` in resolver owner role |
| SQL materialization / migration execution | **NOT RUN / BLOCKED** | Prohibited in this cycle; P1 blocker active |
| PostgreSQL/container startup and DB audits | **NOT RUN / BLOCKED** | `APR-RUN-01`/`WP-06` not authorized |
| DB/runtime tests | **NOT RUN / BLOCKED** | No runtime or acceptance claim |

**No FAILED checks observed in the permitted static/read-only verification set.**

---

## 4. Findings, Unresolved Risks, and Approval Requests (Gate 2)

### 4.1 Confirmed/blocking issues that must be resolved before materialization

1. **Resolver ownership handoff (`D-01`, `002` §5.3):** `app_owner` cannot transfer `auth.resolve_tenant_membership` ownership to `sec_trust_anchor_owner` under current bootstrap `002` (`NOLOGIN NOINHERIT`, no membership/`SET`). Gate 2 must choose exactly one approved mechanism (Option A narrow role membership/`SET`; Option B security-owned Stage A handoff; Option C ownership change requiring `MD-03` reapproval) and authorize a versioned bootstrap/Stage A change. Materialized `002` must preflight and fail closed before audit row.
2. **Resolver read path under FORCE RLS (`D-02`, `002` §5.4):** `sec_trust_anchor_owner` has no table `SELECT`/RLS policy for `public.tenant_memberships`/`public.school_tenants`, while proposed `001` applies FORCE RLS. Gate 2 must choose R1 (column-scoped `SELECT` + explicit explicit `SELECT` policies), R2 (separately approved controlled helper/owner path), or R3 (ownership change only with `MD-03` reapproval). Broad DML/`BYPASSRLS` must not be granted.
3. **`pgvector` bootstrap (`B-01`, `006` §2/§9.2, runbook §2/§3):** bootstrap `001` installs only `pgsodium` and `pgaudit`; `006` requires `vector`/`vector(1536)` + proposed HNSW. `006` fails closed `42704` until a separately approved versioned bootstrap change installs `pgvector`; embedding dimension/index requires `ADR-002` benchmark evidence.
4. **RLS/grant/owner policy set (`D-03`–`D-05`, `D-06`–`D-08`, `D-13`):** global/platform rows, outbox relay cross-tenant policy, `internal_migrations` ACL-only/auditor context, owner policies under FORCE RLS, `guardian_consent_records` revocation semantics, `divisions`/base write posture, `school_settings`, `platform_role_assignments`, and exact proposed `001` columns/enums remain open.
5. **Finance/schema contracts (`D-09`–`D-12`):** approve canonical `payment_allocations.amount_minor` (and future versioned correction of frozen `DB-CHG-003`/API wording); no `batch_id`/`allocation_batch_id` in `003`; approve `student_external_ids` rotation column grant; approve deterministic `normalize_payment_ref` fallback or fail closed; confirm `reference_id` nullability, `academic_years.status` enum/default, `mig_003_*` retention/bodies, auditor/helper tenant context.
6. **`004`–`006` proposed schemas/functions/FKs (`D-14`–`D-16`):** approve proposed columns/enums/checks/triggers/RLS, five `app_writes.*` names/signatures/coverage, new `periods`/timetable/grading/supplementary/external-exam FK register entries, attendance enum/`UNMARKED`/`session_date`/KG/weight/roster lock rules; `005` circular FKs/recipient identity/EMIS-WASH/transport granularity/announcement/approval-history rules; `006` OCR/PII/prompt-injection/retention, storage lifecycle/legal-hold/provider key/quota units/reporting/EMIS/NSID mechanics and worker write paths.
7. **Versioned documentation follow-up (`D-17`/`DOC-01`):** future approved corrections for `.agent/modules/communication.md`, `docs/05-implementation/phase-4-implementation-strategy.md`, `.agent/modules/iam.md`, `.agent/modules/academics.md`, `docs/lock-order-inventory.yaml`, and frozen `DB-CHG-003`/API wording divergence. Not edited in this cycle.

### 4.2 Authorizations still absent

- **`AUTH-01` (`APR-W0D2-01`):** NOT AUTHORIZED — materialization of `001`–`006` SQL from approved Option B IoR replacement specs, manifest digest/status updates, and P1 removal.
- **`AUTH-02` (`APR-RUN-01`/`WP-06`):** NOT AUTHORIZED — runtime verification/containers/migrations/audits/DB tests.
- **`AUTH-03`:** Gate 2 review/decision on proposed specs and runbook v1.11; frozen v1.10 remains effective until explicit approval and versioned replacement/freeze.

---

## 5. Acceptance Status

| Item | Status |
|---|---|
| Phase 2 correction-cycle documentation deliverables (`09`–`12`) | **COMPLETE — READY FOR GATE 2 REVIEW** |
| Proposed replacement specs `001`–`006` | **PROPOSED — PENDING APPROVAL** (not approved/frozen, not materialized) |
| Proposed runbook v1.11 | **PROPOSED — PENDING APPROVAL** (frozen v1.10 preserved) |
| Gate 2 technical review | **PENDING** |
| Stage 3 acceptance | **NOT ACCEPTED** |
| P1 blocker / manifest `001`–`006` | **ACTIVE — unchanged (`sha256: null`, `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`)** |
| SQL materialization / migrations / runtime tests | **NOT RUN / BLOCKED** |
| Wave 1 | **NOT STARTED** |

No commit or push was performed. Repository working tree remains dirty/untracked with the proposed docs and evidence deliverables as working-tree files.
