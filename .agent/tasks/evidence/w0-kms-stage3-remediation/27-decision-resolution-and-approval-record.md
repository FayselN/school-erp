# Deliverable 27 — Decision Resolution and Approval Record

**Task / Scope:** `W0-KMS-S5` — record the Checkpoint 1 user decisions for Batches `A`–`I` exactly as given, with conditions, limitations, pending owner confirmations, and approval-effect boundaries. This report records design-direction decisions only; it grants no Gate 2 approval, Runbook v1.11 approval, `AUTH-01`, `AUTH-02`, Stage 3 acceptance, or authorization to materialize or execute SQL.  
**Date:** 2026-12-27  
**Authority consulted:** `AGENTS.md` change-control/ask-before-change protocol and delegated-permission rules; approved `MD-01`–`MD-08`, `DEC-01`–`DEC-07`; frozen `DB-CHG-007 v1.4.8`; frozen Stage A/B `007`–`009`; bootstrap `001`–`004`; proposed `001`–`006`; proposed Runbook v1.11; Reports `10`, `13`–`26`; `GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md`; Checkpoint 1 user decisions recorded in this session.  
**Status:** **DECISIONS RECORDED — CONDITIONAL DESIGN DIRECTION ONLY; ALL GATES REMAIN NOT APPROVED / NOT AUTHORIZED.** All six proposed migration specifications and Runbook v1.11 remain `PROPOSED — PENDING APPROVAL`. Gate 2 is **NOT APPROVED**; Stage 3 implementation remains **NOT ACCEPTED**; `AUTH-01` and `AUTH-02` remain **NOT AUTHORIZED**; Stage 3 blocker remains **ACTIVE**. No SQL, migration, manifest, bootstrap/image, DB/container/runtime action, commit, or push was performed.

---

## 1. Record Rules and Approval Boundary

1. **Exact recording only:** decisions below are recorded as provided at Checkpoint 1; no additional approval was inferred, and no option that was not selected is treated as approved.
2. **Decision scope limited to design direction:** conditional approvals approve the stated design directions and decision scope only. They are **not** formal Gate 2 approval, Runbook v1.11 approval, `AUTH-01`, `AUTH-02`, Stage 3 acceptance, or approval of unverified SQL/DB changes.
3. **Conditions remain binding:** every conditional approval requires the exact revised proposed specification and its independent verification before Gate 2; required responsible-owner confirmations remain pending and must be obtained separately. The responsible-owner status is assessed in Report 28.
4. **No silent baseline edits:** frozen/protected artifacts remain preserved; proposed documents remain `PROPOSED — PENDING APPROVAL`; frozen Runbook v1.10 remains effective. No protected/frozen file was edited in this stage.
5. **Architectural/security escape rule:** if an approved direction reveals a genuine architectural defect or unacceptable security weakness, the affected work must stop and report evidence rather than implement around it.

---

## 2. Checkpoint 1 Decision Record

### 2.1 Batch A — `001` owner/auditor policy standard, frozen-SQL exceptions, global/platform/relay policies

- **Decision:** `A-1` — **conditionally approved**.
- **Recorded design direction:**
  - Adopt the proposed owner/auditor policy standard.
  - `USING (true)` (and corresponding owner-global `WITH CHECK (true)`) is permitted only on `financial_operation_idempotency` and `outbox_events` owner policies, plus the separately approved narrow Batch B `sec_trust_anchor_owner` `FOR SELECT` policies.
  - No `BYPASSRLS` for any role.
  - Runtime roles remain denied global/platform rows (`school_id IS NULL`) fail-closed.
  - `internal_migrations` remains ACL-only; `sec_compliance_auditor` is `SELECT`-only on `backup_verification_logs`.
  - Preserve the proposed `background_jobs` ownership/tenant predicates; platform/maintenance-worker policy/grants remain pending exact approval.
  - Verify all grants, policies, and role attributes and compatibility with frozen `007`/`008`.
- **Pending before final/Gate 2 approval:** `B-SEC-01`, `B-SEC-03`, `B-COMP-01`, `B-DB-02` (all pending; Report 28) and independent verification of the exact revised `001` text.
- **Effect:** authorizes revision of the proposed `001` direction only; does not approve `001` text, Gate 2, or any protected/SQL change.

### 2.2 Batch B — `002` resolver ownership handoff and read path

- **Decisions:** `D-01=A`, `D-02=R1` — **conditionally approved**.
- **Recorded design direction:**
  - Ownership handoff Option A: narrow membership handoff `GRANT sec_trust_anchor_owner TO app_owner WITH INHERIT FALSE, SET TRUE;` with exact PostgreSQL 18 syntax verified.
  - Read path Option R1: column-scoped `SELECT` on `tenant_memberships (id, user_id, school_id, status)` and `school_tenants (id, status)`; narrowly scoped `FOR SELECT USING (true)` policies only for `NOLOGIN NOINHERIT sec_trust_anchor_owner`.
  - Preserve `MD-03` ownership boundaries; no `BYPASSRLS`; no broader `SELECT` or DML privilege; no policy for any other role.
  - Add fail-closed catalog assertions/preflight.
  - Prepare a separate required versioned bootstrap/`001` change proposal; no protected edit is authorized or performed here.
- **Pending before final/Gate 2 approval:** `B-SEC-02` (pending; Report 28), separate protected change approval, independent verification of exact PG 18 syntax/catalog assertions.
- **Effect:** approves design direction only; does not approve or implement the protected versioned bootstrap/`001` change, `002` text, Gate 2, or SQL.

### 2.3 Batch C — `B-01` `pgvector` image/bootstrap prerequisite, dimension, and index

- **Decision:** `C-1` — **approved** (design direction/scoped prerequisite only).
- **Recorded design direction:**
  - A separately versioned PostgreSQL 18 image/bootstrap prerequisite change is required for `pgvector`.
  - The `pgvector` package/version must be explicitly identified and reviewed.
  - `CREATE EXTENSION vector` is superuser-only (never `app_owner`/migration-role execution).
  - `1536` is **not** approved as the final embedding dimension; HNSW parameters/operator class are **not** validated.
  - Dimension/index remain dependent on `ADR-002` target-host benchmark evidence; `B-PERF-01` remains open until actual benchmark evidence exists.
- **Pending before final/Gate 2 approval/materialization:** `B-INFRA-01` (pending; Report 28); actual `ADR-002` target-host benchmark evidence (`B-PERF-01`: `BLOCKED — MISSING SOURCE`; Report 29); separate versioned protected change approval; independent verification.
- **Effect:** approves the prerequisite direction only; no image/bootstrap/Dockerfile edit, package installation, extension creation, or dimension/index finalization is authorized or performed.

### 2.4 Batch D — `001` base schema, consent revocation, direct-write posture, `R-01`

- **Decision:** `D-1` — **conditionally approved**.
- **Recorded design direction:**
  - Approve the proposed base schema direction and retain the `R-01` correction.
  - Specify exact consent revocation and repeated-revocation semantics, including whether clearing `revoked_at` is prohibited (proposed exact contract in revised `001` §6.2).
  - Confirm the exact direct-write table list.
  - Confirm the `school_settings` and `platform_role_assignments` mutation paths.
  - Verify compatibility with Batch A policies and downstream `003`/`004`.
- **Pending before final/Gate 2 approval:** `B-DB-02` and relevant security/domain confirmations (pending; Report 28); independent verification of exact revised `001` text.
- **Effect:** approves schema direction only; does not approve `001` text, Gate 2, platform-row access, or SQL.

### 2.5 Batch E — `003` finance contracts with explicit `D-11` deferral

- **Decision:** `E-1` with explicit `D-11` deferral — **conditionally approved**.
- **Recorded design direction:**
  - Approve the `student_external_ids` column-level rotation and supersession design.
  - Approve nullable `financial_ledger_entries.reference_id`, required `source_operation_id`, and `academic_years.status` default/enum (`'PLANNING'`).
  - Retain the `mig_003_*` helper contracts with exact bodies finalized during authorized SQL authoring.
  - `D-11` = **EXPLICIT FAIL-CLOSED UNIQUENESS DEFERRAL**: the proposed deterministic `normalize_payment_ref` fallback is not provider parity and must not underlie uniqueness; no active-reference uniqueness may be materialized on it. Preserve fail-closed behavior until authoritative provider-specific rules and finance-owner confirmation exist.
- **Pending before final/Gate 2 approval:** `B-DOM-02`, `B-DB-02`, `B-SEC-04` (pending; Report 28); provider-specific normalization rules/finance-owner confirmation remain missing (`D-11`: `BLOCKED — MISSING SOURCE`; Report 29); exact helper/trigger bodies at authorized SQL authoring; independent verification.
- **Effect:** approves design direction and explicit fail-closed deferral only; does not approve `003` text, Gate 2, or SQL.

### 2.6 Batch F — `004` academics/attendance, `R-02` database-state record, `INT-04` sixth function

- **Decisions:** `F1=Approve conditionally`; `F2=DB-state record`; `F3=sixth function`; `F4=Approve`.
- **Recorded design direction:**
  - Approve the proposed `004` schema direction subject to technical verification.
  - `R-02`: database-state approved amendment/reopen record validated under lock in the same transaction; reject plain client-settable GUC authorization.
  - `INT-04`: sixth controlled function `app_writes.manage_academic_setup(...)`.
  - Batch A owner-policy approval is a prerequisite.
  - Conditions: define exact state-record schema/lifecycle; validate actor, role, status, expiry, tenant, and affected roster; reject plain client-settable GUC authorization; define exact function signature, grants, ownership, and lock ordering; verify all five setup/exam tables are covered; preserve fail-closed behavior.
- **Pending before final/Gate 2 approval:** `B-DOM-01`, `B-SEC-04`, `B-DB-02` (pending; Report 28); exact function signature/enum/body and amendment trigger/lock contract verification at Gate 2; Batch A prerequisite; independent verification of revised `004`.
- **Effect:** approves design direction only; does not approve `004` text, Gate 2, or SQL. Proposed exact contracts are recorded in revised `004` §§4.5/5.1/5.2/6/9.2.

### 2.7 Batch G — `005` collaboration/workflow/notifications/transport/facilities, recipient model, history writer

- **Decisions:** `G1=Approve conditionally`; `G2=Defer pending domain confirmation`; `G3=INSERT+UPDATE history writer with validated actor`.
- **Recorded design direction:**
  - Approve the proposed `005` schema direction subject to recipient/history decisions; explicitly do **not** finalize a membership-only recipient identity.
  - `G2`: defer pending `B-DOM-03` on whether external guardians are in scope; prepare appropriate recipient-model alternatives based on the answer; no membership-only FK is finalized.
  - `G3`: approve the INSERT+UPDATE history-writer direction with a guaranteed initial `SUBMITTED` history row, trusted validated actor attribution, single-writer append-only history, and no direct runtime history-table write privileges.
  - Revise proposed `005` after exact contracts are established.
- **Pending before final/Gate 2 approval:** `B-DOM-03`, `B-SEC-04`, `B-DB-02` (pending; Report 28); exact validated-actor mechanism/trigger body/`FOR SHARE` or version-lock contract; selected recipient model; independent verification of revised `005`.
- **Effect:** approves schema/history-writer direction conditionally and defers recipient selection only; does not approve `005` text, a recipient model, Gate 2, or SQL. Proposed recipient alternatives and exact `G3` contract direction are recorded in revised `005` §§3/4.3/5/6/9.2.

### 2.8 Batch H — `006` knowledge/AI/reporting/storage, `R-03`, compliance function, worker paths

- **Decisions:** `H1=Approve conditionally`; `H2-1`; `H3=Conditional pending exact contract`.
- **Recorded design direction:**
  - Approve the proposed `006` schema direction conditionally.
  - `R-03`: extend lifecycle enforcement to `INSERT`, `UPDATE`, and `DELETE`; use an owner-controlled storage registration function; restrict direct runtime/worker insertion; enforce valid initial storage lifecycle state; prevent unauthorized `legal_hold`/retention/object-lock changes.
  - `H3`: approve the design direction for a narrow compliance-only function, but require exact signature, owner, ACL, audit behavior, and validation contract before final approval.
  - Define explicit worker paths and least-privilege grants; do not grant compliance-only capabilities to runtime/worker roles.
  - `B-01` remains a separate Batch C prerequisite; `1536`/HNSW are not validated.
- **Pending before final/Gate 2 approval:** `B-DOM-04`, `B-COMP-02`, `B-SEC-04`, `B-DB-02` (pending; Report 28); exact compliance-function contract; exact storage-registration function signature/ACL/body and worker-path approval; `B-INFRA-01`/`B-PERF-01` (Batch C; Report 29); independent verification of revised `006`.
- **Effect:** approves schema/lifecycle-guard direction conditionally; does not approve `006` text, the exact compliance function, Gate 2, or SQL. Proposed exact directions are recorded in revised `006` §§3/4.3/5/6/9.2.

### 2.9 Batch I — documentation reconciliation

- **Decision:** `I-1` — **approved** (design/authorization-scope direction only).
- **Recorded design direction:**
  - Authorize a separate versioned documentation reconciliation.
  - Preserve historical versions; no silent modification of frozen/approved documents; use a separate change record.
  - This documentation reconciliation is independent of SQL/DB implementation authorization.
- **Pending before execution:** `B-DOC-01` (pending; Report 28) and the separate versioned change authorization/record.
- **Effect:** approves a separate documentation-reconciliation direction only; no documentation reconciliation was executed in S5 and no frozen document was edited. `PENDING — AUTHORIZED EXECUTION REQUIRED` (Report 29).

---

## 3. Decisions Not Reopened / Settled Matters

The following remain settled and were not reopened by Checkpoint 1: `MD-01`–`MD-08`, `DEC-01`–`DEC-07`, `STK-DEC-*`, canonical `payment_allocations.amount_minor`, absence of `payment_allocations.batch_id`/`allocation_batch_id`, `INT-10`, `D-09` as settled by frozen `007`, `R-01` as corrected in the proposed `001` text only, and the prohibition on reading/moving/modifying `session_history*.json` (`DEC-07`). Frozen/protected artifacts remain preserved.

---

## 4. Proposed-Document Revision Status After Recording Decisions

All six proposed migration specifications were revised only to reflect the recorded conditional design directions and exact proposed contracts; all remain `PROPOSED — PENDING APPROVAL`.

| Proposed artifact | Post-S5 revision status | Current SHA-256 |
|---|---|---|
| `001-activity-3-2-base.proposed.md` | S5 conditional revisions applied (Batch A/B/D/E alignment; exact consent revocation; permission/policy/catalog assertions; `source_operation_id NOT NULL` alignment; `D-11` deferral note) | `8da3f6ccf3799a9fff42bfbd5ec7224214c87c0cf931fa6b801cab31ea649e25` |
| `002-db-chg-002-session-families.proposed.md` | S5 conditional revisions applied (`D-01=A` exact grant; `D-02=R1` column grants/policies; fail-closed assertions; pending `B-SEC-02`) | `1fafa4987b1fbafbece9e118837605e60d65ad66a3457e70c36d9ac60753bb61` |
| `003-db-chg-003-admissions-finance.proposed.md` | S5 conditional revisions applied (`student_external_ids` rotation/supersession; `PLANNING`; `D-11` fail-closed deferral; nullable `reference_id`/required `source_operation_id`; `mig_003_*` contract retention; status tables aligned) | `9e33d1cf9d1c4d5bdce05fad020995ca2636aba960e783737854d4ef4353f054` |
| `004-db-chg-004-academics-attendance.proposed.md` | S5 conditional revisions applied (`R-02` database-state `semester_roster_amendments` schema/lifecycle; GUC authorization removed; `INT-04` sixth function `app_writes.manage_academic_setup`; Batch A prerequisite; fail-closed) | `21394ec915df0ec56b12a8388c6e3606ec2575ca17f7d2c223a37c037f78afa9` |
| `005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md` | S5 conditional revisions applied (`G2` recipient deferral with alternatives A/B/C; `G3` `AFTER INSERT OR UPDATE OF status` history writer with validated actor; append-only/runtime `SELECT`-only; Batch A standard) | `bfdbdfa1a7f8cb32ce20525205b51972c7b16284c34d820fe3d4f9dbcf57a912` |
| `006-db-chg-006-knowledge-ai-reporting-storage.proposed.md` | S5 conditional revisions applied (`R-03` `BEFORE INSERT OR UPDATE OR DELETE` guard; owner-controlled `register_storage_object_version`; no runtime/worker INSERT; `H3` compliance function direction pending exact contract; explicit worker paths; Batch C/`B-PERF-01` placeholder status) | `d63c1e8e428745bc952a8b4f57e99daab520e5cf422c0c03c750971c25cbc5fe` |

Runbook v1.11 was not changed in S5: SHA-256 `79dca50bcd2e8963e8d82a9b4f23bf4927aa07b7f6b5566aed26a910853b8079`; it remains `PROPOSED — PENDING APPROVAL`; frozen v1.10 (`654a615699f56612ae8e2ca1fb5bbb8887c152f2d871491512e22be252e43e3d`) remains effective (Report 31).

---

## 5. Approval Effect and Prohibitions

| Governance item | Current status after S5 |
|---|---|
| Batches `A`–`H` | Conditional design-direction decisions recorded; exact proposed specs revised; owner confirmations pending; **not** Gate 2 approval |
| Batch `I` | Separate versioned documentation reconciliation direction approved; execution pending separate authorization/change record; no docs edited in S5 |
| Proposed `001`–`006` | Remain `PROPOSED — PENDING APPROVAL`; no freezing/adoption |
| Runbook v1.11 | Remain `PROPOSED — PENDING APPROVAL`; v1.10 remains effective |
| Gate 2 / `AUTH-03` | **NOT APPROVED** — classification in Report 34: `NOT READY — OWNER CONFIRMATION REQUIRED` (with evidence-blocked items) |
| `AUTH-01` / `APR-W0D2-01` | **NOT AUTHORIZED / BLOCKED** (Report 33) |
| `AUTH-02` / `APR-RUN-01` / `WP-06` | **NOT AUTHORIZED / NOT RUN** |
| Stage 3 implementation | **NOT ACCEPTED**; blocker **ACTIVE** |
| Protected/frozen changes | **NOT APPROVED / NOT IMPLEMENTED**; no SQL/materialization/manifest/bootstrap/Dockerfile/DB/container/runtime edit; no commit/push |

**Bottom line:** all Checkpoint 1 responses are recorded exactly, with conditional design direction and pending conditions explicit. They do not grant Gate 2, Runbook v1.11, `AUTH-01`, `AUTH-02`, Stage 3 acceptance, or any unverified SQL/DB execution. The next required checkpoint remains responsible-owner confirmation and Gate 2 resolution; work must not proceed to SQL/materialization/runtime now.
