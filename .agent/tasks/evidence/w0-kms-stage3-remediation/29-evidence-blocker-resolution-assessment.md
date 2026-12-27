# Deliverable 29 — Evidence Blocker Resolution Assessment

**Task / Scope:** `W0-KMS-S5` — reassess every evidence/decision blocker after the Checkpoint 1 decisions, classify each using the required taxonomy, and identify what remains missing, pending confirmation, or pending authorized execution. No approval, owner confirmation, execution, or evidence is fabricated by this report.  
**Date:** 2026-12-27  
**Authority consulted:** `AGENTS.md`; approved `MD-01`–`MD-08`, `DEC-01`–`DEC-07`; frozen `DB-CHG-007 v1.4.8`; frozen Stage A/B `007`–`009`; bootstrap `001`–`004`; proposed `001`–`006`; proposed Runbook v1.11; Reports `10`, `13`–`28`; local PostgreSQL 18.7 tool evidence; repository files read-only.  
**Status:** **EVIDENCE/DECISION ASSESSMENT COMPLETE — BLOCKERS REMAIN.** No item is claimed resolved without evidence or explicit approved disposition. Gate 2 is **NOT APPROVED**; all proposed documents remain `PROPOSED — PENDING APPROVAL`; `AUTH-01`/`AUTH-02` remain **NOT AUTHORIZED**.

---

## 1. Required Classification Taxonomy

| Classification | Meaning applied in this report |
|---|---|
| `RESOLVED — VERIFIED EVIDENCE` | A repository-verifiable source/fact settles the item; recorded with exact evidence. Does not substitute for Gate 2 adoption of proposed text. |
| `RESOLVED — APPROVED EQUIVALENT` | Missing primary source is replaced by an explicitly approved equivalent contract/evidence basis. |
| `PENDING — OWNER CONFIRMATION` | Specialist/responsible-owner confirmation is required and has not been obtained. |
| `PENDING — AUTHORIZED EXECUTION REQUIRED` | Direction/design is decided or prepared, but the item requires a separately authorized versioned change, proposal, or execution step (no such execution occurred in S5). |
| `BLOCKED — MISSING SOURCE` | Required authoritative source/artifact (benchmark, provider parity contract, package/version review) does not exist in the repository and cannot be invented. |
| `BLOCKED — TECHNICAL DEFECT` | A confirmed unresolved technical/architectural/security defect prevents safe progress. |

---

## 2. Blocker Classification Summary

| Item | Evidence / blocker | Classification after S5 | Effect / next required action |
|---|---|---|---|
| `D-09` canonical `payment_allocations.amount_minor`; no `batch_id`/`allocation_batch_id`; frozen `007` compatibility | Frozen Stage B `007` requires `amount_minor` and rejects/pre-owns allocation-batch columns; proposed `001`/`003` aligned; no forbidden `FRESH_DB_CHG_003` objects | **RESOLVED — VERIFIED EVIDENCE** | Not reopened; canonical contract retained; stale frozen-doc/API wording correction remains Batch I separate change |
| `INT-10` `002` `BOOL_AND`/`REVOKED` mapping | Verified against frozen physical design §13.1 in Reports `14`/`15`/`21` | **RESOLVED — VERIFIED EVIDENCE** | Retained without reopening; proposed `002` still requires Gate 2/Batch B protected change/materialization |
| `R-01` malformed predicate/undefined `current_tenant` in proposed `001` | Corrected in proposed `001` text earlier; S5 independent static/reference checks found no malformed occurrence; current `001` remains proposed | **RESOLVED — VERIFIED EVIDENCE** (proposed-text correction only) | Gate 2 must still approve the corrected proposed `001` text; no SQL open defect remains in the document text as reviewed |
| Batch B exact PG 18 privilege syntax (`GRANT ... WITH INHERIT FALSE, SET TRUE`) | Local `psql (PostgreSQL) 18.7`; `db/bootstrap/004_kms_registry_provisioner_login.sh` uses `WITH SET TRUE, INHERIT FALSE`; Stage A `008` asserts exact `INHERIT FALSE, SET TRUE, ADMIN FALSE` membership | **RESOLVED — VERIFIED EVIDENCE** (syntax pattern) | Protected change proposal/catalog assertions still `PENDING — AUTHORIZED EXECUTION REQUIRED`; `B-SEC-02` still `PENDING — OWNER CONFIRMATION` |
| `B-PERF-01` `ADR-002` target-host benchmark / embedding dimension / HNSW parameters | No target-host benchmark artifact exists; `1536` and HNSW/`vector_cosine_ops` remain placeholders in proposed `006` | **BLOCKED — MISSING SOURCE** | Must supply actual benchmark evidence and owner/architecture decision before dimension/index finalization; `006` remains fail-closed |
| Batch C exact `pgvector` image package/version review | `C-1` direction approved, but no reviewed/approved package/version artifact or protected image/bootstrap change exists | **BLOCKED — MISSING SOURCE** (package/version review) **and** `PENDING — OWNER CONFIRMATION` (`B-INFRA-01`) | Separately versioned protected change must identify/review package/version and install superuser-only `vector`; `B-01` prerequisite remains open |
| `D-11` payment-reference normalization / active-reference uniqueness | No authoritative provider-specific normalization contract/Module 15 registry source; `STK-OPEN-004` provider selection pending; deterministic fallback explicitly rejected as uniqueness basis; fail-closed deferral approved | **BLOCKED — MISSING SOURCE** | Keep uniqueness unmaterialized/fail-closed; obtain provider-specific rules + `B-DOM-02` finance-owner confirmation in a future versioned change; no active-reference unique index/index dependency |
| All `B-*` responsible-owner confirmations (`16` IDs) | No confirmation obtained; no verified named owner/RACI; `.github/CODEOWNERS` uses `@org/*` placeholders; no external communication authorized/sent | **PENDING — OWNER CONFIRMATION** | Responsible owners must provide explicit confirmations (Report 28); cannot infer from user decisions/silence |
| `D-01`/`D-02` protected versioned bootstrap/`001` change proposal (Batch B) | Design direction approved (`D-01=A`, `D-02=R1`) and exact grants/policies recorded in proposed `001`/`002`; actual protected change not yet prepared as an approved versioned change record, nor implemented/verified | **PENDING — AUTHORIZED EXECUTION REQUIRED** | Prepare/approve separate versioned protected change with rollback/catalog assertions, then implement/verify outside S5; `B-SEC-02` pending |
| Batch A owner/auditor policy/materialization changes | Direction conditionally approved; revised proposed `001`/`004`/`005`/`006` text carries policy standard/limit; no SQL or protected schema change executed | **PENDING — AUTHORIZED EXECUTION REQUIRED** | Explicit Gate 2 approval of revised specs + `AUTH-01` materialization; owner confirmations `B-SEC-01`/`B-SEC-03`/`B-COMP-01`/`B-DB-02` pending; no SQL executed |
| Batch F `R-02`/`INT-04`, Batch G `G2`/`G3`, Batch H `R-03`/`H3` exact contracts and trigger/function bodies | Design directions recorded and revised proposed specs authored; exact trigger/function bodies/enums/worker grants/compliance-function contract not yet independently verified/approved; no SQL exists | **PENDING — OWNER CONFIRMATION** (domain/security/DBA IDs) **and** `PENDING — AUTHORIZED EXECUTION REQUIRED` (exact contract verification + authorized SQL authoring) | Independent verification before Gate 2, then approved `AUTH-01` SQL authoring; `G2` recipient model selection pending `B-DOM-03`; `H3` exact contract pending; any defect triggers stop/report |
| Batch I versioned documentation reconciliation | `I-1` direction approved; separate versioned change record/execution not authorized/performed | **PENDING — AUTHORIZED EXECUTION REQUIRED** | Obtain `B-DOC-01` and separate versioned documentation authorization; preserve frozen/historical docs; independent of SQL/materialization authorization |
| `mig_003_*` exact helper bodies / exact SQL bodies and assertions | Approved retention of contracts with bodies finalized during authorized SQL authoring; no SQL authored | **PENDING — AUTHORIZED EXECUTION REQUIRED** | Finalize exact bodies under approved contracts during authorized `AUTH-01`; verify statically; no SQL now |
| Runbook v1.11 formal adoption/register updates | Independent technical review passed/recommended; formal approval not granted; v1.10 remains effective | **PENDING — AUTHORIZED EXECUTION REQUIRED** (explicit Gate 2/`AUTH-03` approval and versioned governance update) | User/Gate 2 must explicitly approve v1.11 (or revise/reject) and authorize register updates; `B-OPS-01`/`B-DOC-01` pending |
| `AUTH-01` SQL materialization / manifest update / P1 removal | Entry prerequisites unresolved; no authorization; no `001`–`006` SQL exists | **PENDING — AUTHORIZED EXECUTION REQUIRED** (after prerequisites; currently NOT AUTHORIZED/BLOCKED) | Gate 2 + explicit `AUTH-01` referencing Report 25; no manifest/P1 change now |
| `AUTH-02` runtime/DB/container/audit execution and Stage 3 acceptance | No runtime authorization; no DB connection/container/audit executed | **PENDING — AUTHORIZED EXECUTION REQUIRED** (currently NOT AUTHORIZED/NOT RUN) | Separate explicit `AUTH-02` after AUTH-01 acceptance; acceptance/Gate 2 closure/Wave 1 also separate |
| `RESOLVED — APPROVED EQUIVALENT` class | No missing primary evidence was replaced by an approved equivalent in S5 | **NONE ASSIGNED (0)** | Fail-closed deferral for `D-11` and placeholder deferral for `B-PERF-01` are dispositions, not equivalent evidence; neither resolves the missing source |
| `BLOCKED — TECHNICAL DEFECT` class | No known unresolved technical defect remains among the recorded revised proposed contracts after S5 revisions and independent verification; exact SQL/trigger correctness remains unexecuted | **NONE ASSIGNED (0)** | If independent exact-contract verification or authorized SQL authoring finds a genuine technical/security defect, affected work stops under `AGENTS.md` and the defect is reported |

---

## 3. Material Evidence Detail for Remaining Missing Sources

### 3.1 `B-PERF-01` — missing target-host benchmark source

- Authoritative requirement: `ADR-002` requires target-host benchmark evidence for filtered HNSW vs IVFFlat (tenant filter plus published/non-deleted/live-ACL joins), including parameter choices and p95 latency/recall against the approved scale/targets (50 schools / 50,000 students / 500 concurrent users; p95 ≤ 500 ms; async trigger p95 ≤ 300 ms).
- Observed evidence: no `ADR-002` benchmark artifact/results exist in the repository; proposed `006` retains `vector(1536)` and HNSW `vector_cosine_ops` only as placeholders.
- Classification: **`BLOCKED — MISSING SOURCE`** (and confirmation of the dimension/index owner decision remains `PENDING — OWNER CONFIRMATION` via `B-PERF-01`). No thresholds, dimensions, or results were invented.

### 3.2 `D-11` — missing provider-specific normalization source

- Authoritative/API evidence: API spec states payment references are normalized via Module 15 registry/provider-specific rules; `STK-OPEN-004` provider selection remains pending; no provider-specific normalization contract or parity source exists.
- Checkpoint 1 disposition (approved): **explicit fail-closed uniqueness deferral** — proposed deterministic `normalize_payment_ref` (uppercase/strip-separator fallback) is not provider parity and must not underlie uniqueness; `uq_payment_submission_active_ref` is not materialized and no active-reference unique index/dependency may use the fallback.
- Classification: **`BLOCKED — MISSING SOURCE`**; the approved deferral resolves the design decision (fail-closed) but does not supply evidence or approve parity. Provider-specific rules and finance-owner confirmation (`B-DOM-02`) remain required for any future active-reference uniqueness change.

### 3.3 Batch C `C-1` — package/version and evidence separation

- Approved direction: separate versioned PostgreSQL 18 image/bootstrap prerequisite, package/version explicitly identified/reviewed, superuser-only `CREATE EXTENSION vector`.
- Observed: current Dockerfile/bootstrap `001` lack `pgvector`; no approved package/version artifact yet; benchmark/dimension/index finalization blocked by `B-PERF-01`.
- Classification: package/version evidence **`BLOCKED — MISSING SOURCE`** pending reviewed image/package change; implementation approval/execution **`PENDING — OWNER CONFIRMATION`** (`B-INFRA-01`) and **`PENDING — AUTHORIZED EXECUTION REQUIRED`** (separate protected change). `006` remains fail-closed.

---

## 4. Bottom Line

- **Resolved by verified evidence:** `D-09` canonical contract, `INT-10`, `R-01` proposed-text correction, Batch B PG 18 syntax pattern (syntax only).
- **Resolved by approved equivalent:** none.
- **Pending owner confirmation:** all 16 `B-*` confirmations (including `B-PERF-01`/`B-DOM-02` with missing evidence).
- **Pending authorized execution:** Batch B protected bootstrap/`001` change, Batch A/SQL materialization, exact `004`/`005`/`006` contract verification/SQL authoring, `mig_003_*` bodies, Batch I documentation reconciliation, Runbook v1.11 adoption/register updates, `AUTH-01`, `AUTH-02`, and closure actions.
- **Blocked missing source:** `B-PERF-01` benchmark, `D-11` provider normalization, Batch C package/version review.
- **Blocked technical defect:** none currently known/unresolved in the revised proposed text; exact SQL/trigger correctness remains unverified and cannot be claimed until authorized authoring/verification.
- Gate 2 is **NOT APPROVED**; no blocker was silently waived or fabricated, and no execution/owner communication occurred.
