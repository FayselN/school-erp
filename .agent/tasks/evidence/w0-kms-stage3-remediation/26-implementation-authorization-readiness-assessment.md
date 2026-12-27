# Deliverable 26 — Implementation Authorization Readiness Assessment

**Task / Scope:** `W0-KMS-S4` — assess whether implementation authorization (`AUTH-01` / `APR-W0D2-01`) is ready after decision resolution and approval-register preparation; record the classification and nine coverage points without granting any approval/authorization.  
**Date:** 2026-12-27  
**Authority consulted:** `AGENTS.md`; change-control/security/database/implementation rules; approved `MD-01`–`MD-08`, `DEC-01`–`DEC-07`; frozen `DB-CHG-007 v1.4.8`; frozen Stage A/B `007`–`009`; bootstrap `001`–`004`; proposed `001`–`006` and Runbook v1.11; reports `10`, `13`–`25`; `GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md`; manifest/runners/static verifier.  
**Status:** **NOT READY — USER DECISION REQUIRED.** `AUTH-01` is **NOT AUTHORIZED / BLOCKED**; `AUTH-02` is **NOT AUTHORIZED / NOT RUN**; `AUTH-03`/Gate 2 is **NOT APPROVED**; Stage 3 implementation remains **NOT ACCEPTED**; Stage 3 blocker **ACTIVE**. All proposed docs remain `PROPOSED — PENDING APPROVAL`; manifest `001`–`006` remain `sha256: null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; no `001`–`006` `.sql` exists. No SQL materialization, DB/container/runtime action, protected/frozen edit, commit, push, or acceptance was performed.

---

## 1. Overall Readiness Classification

**Primary classification: `NOT READY — USER DECISION REQUIRED`.**

Secondary flags:
- **`OWNER CONFIRMATION REQUIRED`:** specialist security/compliance/DBA/infrastructure/domain/operational confirmations in Report 22 Part B remain pending (all `B-*` rows).
- **Evidence prerequisites pending:** `B-PERF-01` (`ADR-002` target-host benchmark for embedding dimension/index) and `D-11` provider-parity contract (unless explicit fail-closed deferral approved) are `BLOCKED — EVIDENCE`.
- **`AUTH-01` gate status:** NOT AUTHORIZED / BLOCKED.
- **Not classified as `CONDITIONALLY READY`:** no condition set can substitute for explicit Batches A–H policy/schema/security decisions, protected versioned changes (`D-01`/`D-02`, `B-01`, Batch A), proposed-doc revisions (`R-02`–`R-04`, etc.), and explicit Gate 2 approval (`AUTH-03`). Conditioning on unapproved decisions would bypass change-control.
- **Not classified solely as `TECHNICAL BLOCKER`:** the dominant blockers are explicit user/Gate 2 decisions and owner confirmations, not a single unresolvable technical defect; technical/evidence prerequisites are real but tied to owner decisions and protected changes.

**Why not ready:** every proposed migration `001`–`006` is classified not ready in Report 24 (none independently ready; `006` additionally `BLOCKED` on `B-01`). Batches A–H require explicit user/Gate 2 choices; owner confirmations are pending; `R-02`/`R-03`/`R-04` are unresolved design gaps requiring approval and proposed-doc revisions; `D-01`/`D-02` and `B-01` require protected versioned bootstrap/`001`/Dockerfile changes; manifest P1 blocks runner execution; Runbook v1.11 is technically reviewed but not approved (authority not exercised); `AUTH-01`, `AUTH-02`, and acceptance are separately gated.

---

## 2. Nine Authorization Readiness Coverage Points

| # | Coverage point | Required coverage | Assessment / verified status | Primary evidence | Gate/blocking effect |
|---|---|---|---|---|---|
| **1** | **Decision resolution completeness (Batches A–I)** | Every open `D-*`/`B-01`/`R-*`/`NEW-*`/policy item enumerated once, evidence-checked, assigned status and next action; no silent resolution. | **COVERED — OPEN DECISIONS REMAIN.** Batches A–H have explicit statuses (`USER APPROVAL REQUIRED` / `OWNER CONFIRMATION REQUIRED`; `006` also blocked); `D-09` and `INT-10` are evidence-settled; `R-01` text corrected; Batch I docs deferred; `D-11`/`B-01` evidence gaps. | Report 21 (matrix); Report 22; Report 19; reports 10/13–20. | AUTH-03/AUTH-01 blocked until explicit decisions; no option selected. |
| **2** | **Approval authority and owner-confirmation register** | All user/Gate 2 approvals separately routed from specialist owner confirmations and agent-resolvable items; exact scope/traceability; no inferred approval. | **COVERED — NOTHING GRANTED.** Part A lists all pending explicit user/Gate 2 requests; Part B lists pending `B-SEC`/`B-COMP`/`B-DB`/`B-INFRA`/`B-PERF`/`B-DOM`/`B-OPS`/`B-DOC` confirmations; Part C lists only agent-resolvable/closed items. | Report 22 Parts A–C and §5 traceability; Report 21. | All request statuses `NOT GRANTED / PENDING`; no owner confirmation provided; approvals still required. |
| **3** | **Finding and blocker verification (`R-01`–`R-04`, `D-01`, `D-02`, `B-01`)** | Verify each reported finding against repository bytes; distinguish confirmed defect, partially confirmed/unresolved design, evidence-settled, and effect on Runbook/approvals. | **COVERED — CONFIRMED/UNRESOLVED AS CLASSIFIED.** `R-01` confirmed defect corrected in proposed `001` (text only; pending Gate 2); `R-02` partially confirmed/unresolved (`004` GUC claim unsupported); `R-03` confirmed defect (`006` INSERT lifecycle bypass); `R-04` confirmed defect (`005` initial `SUBMITTED` history/actor gap); `D-01`/`D-02` confirmed unresolved (`002` membership/read-path); `B-01` confirmed absent (`pgvector` not in Dockerfile/bootstrap); `NEW-01`/`NEW-05` owner-policy dependency verified. | Report 18; Reports 21/24; reports 13–16; frozen/bootstrap/Dockerfile/proposed evidence. | All remain blocking except `R-01` text (proposed text still Gate 2 approval); `004`/`005`/`006`/`002`/`006` readiness blocked; Runbook text accurately reflects prerequisites so no Runbook text blocker. |
| **4** | **Runbook v1.11 independent review and approval status** | Verify technical correctness/consistency/digests/commands/fail-closed behavior; determine approval under authority; preserve v1.10 history. | **COVERED — REVIEW PASSED; FORMAL APPROVAL NOT GRANTED.** Static verification: v1.11 `79dca50b…b8079`, 374 lines / 56,101 B, `PROPOSED — PENDING APPROVAL`; runners/SQL/digests/commands/function names/P1 preflight consistent; v1.10 frozen `654a6156…3e3d` unchanged; approval authority condition not satisfied (needs explicit Gate 2/owner `AUTH-03`; registers remain at v1.10). | Report 23; Report 18 §3; Report 26 §6 fresh verification. | v1.11 cannot be effective yet; frozen v1.10 remains effective; Runbook approval alone cannot unblock `001`–`006` or authorize execution. |
| **5** | **Migration independence and readiness (`001`–`006`, proposed Runbook)** | Inventory with hashes/status, dependency analysis, independent candidates, per-migration classification and blockers. | **COVERED — NONE INDEPENDENTLY READY.** `001`–`005` primary `USER APPROVAL REQUIRED`; `006` `BLOCKED` (`B-01` + Batch H/R-03); all also `AUTH-01 DEPENDENT` and P1-blocked; `002` requires protected bootstrap/`001`; Runbook v1.11 governance artifact `CONDITIONALLY READY` for approval only; no `001`–`006` SQL exists; manifest null/blocked; runner fail-closed exit `2`. | Report 24; Report 20; manifest/runners; fresh verification §6. | No migration materializable now; AUTH-01 blocked; no independent candidate. |
| **6** | **Protected/frozen baseline integrity and prerequisite changes** | Verify frozen/protected hashes and no unintended diffs; identify protected changes required with separate approval. | **COVERED — INTEGRITY VERIFIED; PREREQUISITES NOT APPROVED/APPLIED.** Frozen `DB-CHG-007 v1.4.8`, Stage A/B `007`–`009`, v1.10, redis ACL, `001`–`004` bootstrap/Dockerfile unchanged (protected paths diff empty); required protected changes `D-01`/`D-02` (bootstrap/`001`), `B-01` (`pgvector` Dockerfile/bootstrap + benchmark), Batch A owner policies remain separately unapproved/unimplemented. | Report 15 §2; Report 20 §4.5; Report 24 §3.2; fresh verification §6. | AUTH-01 cannot start until protected changes approved/implemented/verified; frozen baselines remain binding and unmodified. |
| **7** | **AUTH-01 scope and acceptance specification readiness** | Exact in-scope artifacts/actions, per-migration functional/DB requirements, security requirements, dependencies, sequence, boundaries, acceptance criteria/exclusions prepared. | **COVERED — SPECIFICATION DRAFTED; NOT AUTHORIZABLE.** Report 25 defines six SQL files `001`–`006`, manifest entries 1–6 update/P1 removal only, static verification/independent review, entry prerequisites P1–P7, sequence, 11 draft acceptance criteria `AC-01`–`AC-11` (all NOT MET/NOT RUN), and explicit exclusions; no authorization or implementation occurred. | Report 25; Report 20 §3; Reports 22/24. | AUTH-01 NOT AUTHORIZED / BLOCKED; must wait for all entry prerequisites and explicit authorization referencing approved scope. |
| **8** | **Authorization separation and boundary compliance** | Confirm no conflation of Gate 2 spec approval, AUTH-01 materialization, AUTH-02 runtime, and acceptance/closure; verify no prohibited action occurred. | **COVERED — BOUNDARIES HONORED.** Gate 2/`AUTH-03` NOT APPROVED; `AUTH-01` NOT AUTHORIZED; `AUTH-02`/`APR-RUN-01`/`WP-06` NOT AUTHORIZED/NOT RUN; Stage 3 NOT ACCEPTED; Gate 2 PENDING; `P4-C06` OPEN; W0-D1 BLOCKED; Wave 1 NOT AUTHORIZED. No SQL/manifest/bootstrap/Dockerfile/frozen edit, DB/container/runtime test, commit, or push occurred in W0-KMS-S4. | Reports 20–25; git status/diff and fresh verification §6; approval/status registers. | All downstream gates remain closed; any authorization request must be explicit and separate; no silent escalation. |
| **9** | **Residual risks, dependencies, and required next actions** | Identify unresolved risks, owners/mitigations, dependencies, and exact ordered next actions with no misleading claim of completion. | **COVERED — OPEN ITEMS ASSIGNED.** Decision/evidence blockers, owner confirmations, protected changes, benchmark/parity evidence, manifest P1, runbook approval authority, runtime unexecuted, Stage 3 not accepted, and `R-02`–`R-04`/`D-01`/`D-02`/`B-01` gaps are documented with owners in Reports 21–25; next action is owner responses to Report 22 Part A/B followed by revisions/protected changes/Gate 2/AUTH-01. | Reports 21–25; Report 23 §5 residual risks. | No authorization inferred; work must stop pending explicit owner decisions and approvals. |

**Coverage result:** all nine coverage points are addressed with evidence and explicit open status. No coverage point results in a grant of approval/authorization.

---

## 3. What Is Confirmed vs What Remains Open

### 3.1 Confirmed in W0-KMS-S4 (read-only evidence/documentation work)

- Decision matrix and consolidated approval/owner-confirmation register authored/verified (Reports 21–22), with traceability across every open item and existing governance identifiers.
- `R-01` correction verified in proposed `001` (text only, SHA-256 `2bddf05c…e9976df`, pending Gate 2); `R-02`–`R-04`/`D-01`/`D-02`/`B-01` independently verified as confirmed/unresolved blockers with exact evidence.
- Runbook v1.11 independently reviewed: static consistency/digests/commands/SQL names/fail-closed behavior verified; formal approval **not granted** (authority condition), v1.10 preserved.
- Migration inventory/readiness assessment completed; no independent candidates; none ready for materialization; `006` `BLOCKED` on `B-01`.
- AUTH-01 proposed scope/requirements/acceptance specification prepared (Report 25), with no authorization or implementation.
- Frozen/protected baseline integrity, manifest P1/null status, absence of `001`–`006` SQL, and static verifier/runner fail-closed behavior verified read-only (see §6).

### 3.2 Not ready / still open

- Batches A–H explicit user/Gate 2 decisions; Batch I documentation authorization decision; all owner confirmations in Report 22 Part B.
- Proposed-doc revisions for selected Batch options and `R-02`–`R-04`; `D-11` parity evidence (or approved fail-closed deferral); `B-01` versioned image/bootstrap and benchmark/dimension/index.
- Protected versioned changes (`D-01`/`D-02`, `B-01`, Batch A policies); Gate 2 approval (`AUTH-03`) of proposed `001`–`006` and Runbook v1.11; explicit `AUTH-01` authorization.
- Materialized `001`–`006` SQL, manifest digest/status updates, P1 removal, independent SQL review, explicit `AUTH-02` runtime verification, Stage 3 re-review/acceptance/Gate 2 closure/Wave 1/commit/push.

---

## 4. Ordered Path to Readiness (Not Authorized Now)

1. **Owner/user responds** to Report 22 Part A (Batches A–H; Batch I decision; Runbook v1.11/spec approvals only when ready). Record decisions with exact option/scope; no inferred approval.
2. **Owner confirmations** (`B-*`) provided, including `B-PERF-01` benchmark and `D-11` parity evidence or explicit deferral; security/compliance/DBA/domain/operational confirmations recorded.
3. **Proposed-doc revisions** for approved options and `R-02`–`R-04`/`D-01`/`D-02`/`B-01` contracts; re-run static/reference checks; keep proposed until Gate 2.
4. **Protected versioned changes** approved/implemented/verified: resolver ownership/read path (`D-01`/`D-02`), `pgvector` Dockerfile/bootstrap + benchmark/dimension/index (`B-01`), Batch A policy/SQL prerequisites; preserve frozen baselines/history.
5. **Gate 2 (`AUTH-03`)** explicit approval/adoption of proposed `001`–`006` (and Runbook v1.11 if approved), with versioned governance/register updates only if authorized.
6. **Explicit AUTH-01 authorization** referencing approved Report 25 scope; materialize SQL, update manifest 1–6/P1, static verification/independent review; then stop.
7. **Explicit AUTH-02** runtime verification/audits; **explicit** Stage 3 acceptance/Gate 2 closure/Wave 1/commit/push only after evidence passes.

If the user stops, rejects, or does not answer, the current baseline remains unchanged and no implementation/authorization proceeds.

---

## 5. Key Governance and Evidence References

| Topic | Evidence file / record |
|---|---|
| Decision batch matrix (Batches A–I) | `.agent/tasks/evidence/w0-kms-stage3-remediation/21-decision-batch-resolution-matrix.md` |
| Consolidated approval/owner confirmation register | `.agent/tasks/evidence/w0-kms-stage3-remediation/22-consolidated-approval-and-owner-confirmation-register.md` |
| Runbook v1.11 independent review/approval | `.agent/tasks/evidence/w0-kms-stage3-remediation/23-runbook-v1-11-independent-review-and-approval.md` |
| Migration independence/readiness | `.agent/tasks/evidence/w0-kms-stage3-remediation/24-migration-independence-and-readiness-assessment.md` |
| AUTH-01 scope/acceptance specification | `.agent/tasks/evidence/w0-kms-stage3-remediation/25-auth-01-implementation-scope-and-acceptance-specification.md` |
| Prior decision/finding/readiness evidence | Reports `10`, `13`–`20` under `.agent/tasks/evidence/w0-kms-stage3-remediation/`; `GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md` |
| Proposed docs reviewed | `docs/04-system-design/database/001`–`006` `.proposed.md`; `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md` |
| Frozen/protected baselines | `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md`; Stage A/B `007`–`009` SQL; `docs/05-implementation/database-bootstrap-and-migration-runbook.md`; `infra/redis/users.acl.template`; `db/migrations/stage-b-app/manifest.json` |
| Approval/status governance | `docs/10-documentation-management/approval-register.md`; `document-status-register.md`; `version-history.md`; `docs/09-project-management/decision-log.md` |

---

## 6. Final Fresh Verification Evidence

All verification below was read-only in `/home/faysel/02_projects/01_complete_fullstack/school-erp` on 2026-12-27 after Reports 21–25 were authored. No DB connection, container action, SQL execution, protected edit, commit, or push occurred. Results are actual observed outputs/exit codes.

### 6.1 Static verifier

| Command | Observed result |
|---|---|
| `node scripts/verify-kms-stage3-static.mjs` | exit `0`; `30 PASS` / `0 FAIL`; final line `KMS Stage 3 static verification passed.` |

### 6.2 Independent read-only assertion harness (`/tmp/opencode/w0_s4_verify.mjs`, temporary, not committed)

| Check group | Observed result |
|---|---|
| All 7 proposed docs hash + `PROPOSED — PENDING APPROVAL` marker; all 7 frozen/protected files hash; Runbook commands; Stage B `008` (4) and `009` (9) function names in SQL and Runbook; Runbook inline digests; no drafting markers; no malformed `R-01` predicates/undefined `current_tenant`; manifest 9 contiguous entries, entries `001`–`006` `sha256:null` + `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`, entries `007`–`009` digest match actual files; zero `001`–`006` SQL files; runner phase definitions/`endSeq` 7 & 9/P1 fail-closed text; approval register still records only Doc 4.4 v1.10 approved/frozen; Reports 21–26 exist | exit `0`; `67 PASS` / `0 FAIL` (`SUMMARY: 67 PASS, 0 FAIL`) |

### 6.3 Current proposed/frozen hashes (SHA-256, verified)

| Artifact | SHA-256 |
|---|---|
| `docs/04-system-design/database/001-activity-3-2-base.proposed.md` | `2bddf05c0422650bd03802f2043514143945c5acbfbdc4094076f0356e9976df` |
| `docs/04-system-design/database/002-db-chg-002-session-families.proposed.md` | `a52af5aa38b227d4c50c016ca5b48a89f146d6cb0a544264568898f824699433` |
| `docs/04-system-design/database/003-db-chg-003-admissions-finance.proposed.md` | `8eaf510178e428877ac7b8daa818a06c143da097b18f7ae01ba2ae975591e22c` |
| `docs/04-system-design/database/004-db-chg-004-academics-attendance.proposed.md` | `52149bc31feaf67b5a536e9b0d9d19436245285f52ec042c21560780cddca89c` |
| `docs/04-system-design/database/005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md` | `81e5f013f5b16293ecf63b72c2180533a7f5fe2929ae722bf4823fc41e25d023` |
| `docs/04-system-design/database/006-db-chg-006-knowledge-ai-reporting-storage.proposed.md` | `ff71b40bf51675e742316691d590c0b52e4fb3ebb2515f31dc3ffc572624523a` |
| `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md` | `79dca50bcd2e8963e8d82a9b4f23bf4927aa07b7f6b5566aed26a910853b8079` |
| `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` (frozen) | `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb` |
| `infra/redis/users.acl.template` (protected) | `2f8d091086b8ceb24a13e40ab806122ee3a86713ba038ac53cbabf1ae4e350bb` |
| `docs/05-implementation/database-bootstrap-and-migration-runbook.md` (frozen v1.10) | `654a615699f56612ae8e2ca1fb5bbb8887c152f2d871491512e22be252e43e3d` |
| `db/migrations/stage-b-app/manifest.json` (protected) | `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48` |
| Stage A `007` SQL | `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5` |
| Stage A `008` SQL | `c6fd2a41b14a0686e6421f74bc81cc54c6f84d2ed0c56871b5969f989d422aa1` |
| Stage B `007` SQL | `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d` |
| Stage B `008` SQL | `82d99989d89fea6ac202bd6d2fcf3bdd33b0cafb4855bccc05daecefd578daf0` |
| Stage B `009` SQL | `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b` |
| `db/bootstrap/001_extensions_and_schemas.sql` (protected; lacks `pgvector`) | `7f02269dedddc76d5be87dd30e37856d344b89c278785c444609356675bb4e62` |
| `infra/docker/postgres18-pgsodium.Dockerfile` (protected; lacks `pgvector`) | `d8b1e417e7f72f72e789909309e4e68d8b1e63b5bc63a9e38923f50280e4cef1` |

### 6.4 Protected/frozen diff, manifest, and SQL-file checks

| Check | Observed result |
|---|---|
| `git diff --name-only --` over the 11 protected/frozen paths listed in §6.3 (DB-CHG v1.4.8, v1.10 Runbook, redis ACL, manifest, frozen Stage A/B `007`–`009`, bootstrap `001`, Dockerfile) | empty output; exit `0` (no tracked diff) |
| `grep -c '"sha256": null' db/migrations/stage-b-app/manifest.json` | `6` (entries 1–6) |
| `ls db/migrations/stage-b-app/00[1-6]*.sql` | no such file (zero files) |
| Manifest entries 7–9 digest match | `3/3` verified by harness (§6.2) |

### 6.5 Runner fail-closed probes (DB env unset; no DB connection)

| Command | Observed exit / message |
|---|---|
| `node db/runner/migrate-stage-a.mjs` | exit `2`; `ERROR: Explicit --phase is required: stage-a-007 \| stage-a-008 (approved order: ...)` |
| `node db/runner/migrate-stage-a.mjs --phase stage-a-007` | exit `2`; `ERROR: SEC_ANCHOR_DB_URL is required (svc_sec_anchor_login, direct 5432)` |
| `node db/runner/migrate-stage-a.mjs --phase stage-a-007 --phase stage-a-008` | exit `2`; `ERROR: Duplicate --phase argument` |
| `node db/runner/migrate-stage-b.mjs` | exit `2`; `ERROR: Explicit --phase is required: stage-b-baseline \| stage-b-008 (approved order: ...)` |
| `node db/runner/migrate-stage-b.mjs --phase unknown` | exit `2`; `ERROR: Unknown --phase: unknown (expected stage-b-baseline \| stage-b-008)` |
| `node db/runner/migrate-stage-b.mjs --phase stage-b-baseline` | exit `2`; `BLOCKED: prerequisite P1 unresolved — 001_activity_3_2_base.sql is missing (sha256=null); materialize approved frozen baseline SQL verbatim before Stage B execution.` |
| `node db/runner/migrate-stage-b.mjs --phase stage-b-008` | exit `2`; same P1 fail-closed message |

### 6.6 Working-tree boundary check

| Check | Observed result |
|---|---|
| `git status --short` | Only expected pre-existing W0-KMS Stage 3 proposed-doc/report work and this stage's six new Reports `21`–`26` present: modified `.agent/.../09-correction-traceability-matrix.md` and proposed `001`–`006` + Runbook v1.11 (pre-existing); deleted `session-ad9a8b9a-...md` (pre-existing, not touched by W0-KMS-S4); untracked Reports `13`–`26` and pre-existing `session_history3.json` (untouched, per `DEC-07`). No modification to any protected/frozen path, bootstrap/Dockerfile, manifest, SQL, runner, application code, or governance register. No commit/push created. |
| Deliverables authored | Reports `21`–`26` under `.agent/tasks/evidence/w0-kms-stage3-remediation/` (line/byte counts: 21 — 145/51,604; 22 — 130/30,849; 23 — 117/19,536; 24 — 130/20,750; 25 — 155/29,571; 26 — this file). |

---

## 7. Final Determination

**Overall classification: `NOT READY — USER DECISION REQUIRED`** (with `OWNER CONFIRMATION REQUIRED` and pending evidence prerequisites for `B-PERF-01`/`D-11`). All nine coverage points are documented and evidence-backed; no decision, owner confirmation, baseline approval, Runbook approval, materialization, runtime test, or acceptance is granted by this report. The next action belongs to the user/Gate 2 and named owners: respond to Report 22 Part A/B, authorize proposed-doc revisions and protected changes, then separately authorize Gate 2/AUTH-01; do **not** start `AUTH-01` implementation now.
