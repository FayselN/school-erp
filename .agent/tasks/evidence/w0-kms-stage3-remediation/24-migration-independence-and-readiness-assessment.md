# Deliverable 24 — Migration Independence and Readiness Assessment

**Task / Scope:** `W0-KMS-S4` — inventory proposed Stage B baseline migrations `001`–`006` and proposed Runbook v1.11, analyze dependencies/independence, identify independent candidates, and classify readiness/blockers without authorizing materialization or execution.  
**Date:** 2026-12-27  
**Authority consulted:** `AGENTS.md`; approved `MD-01`–`MD-08`, `DEC-01`–`DEC-07`; frozen `DB-CHG-007 v1.4.8`; frozen Stage A `007`/`008` and Stage B `007`/`008`/`009` SQL; bootstrap `001`–`004`; proposed `001`–`006` and proposed Runbook v1.11; `db/runner/migrate-stage-a.mjs`, `db/runner/migrate-stage-b.mjs`, `db/migrations/stage-b-app/manifest.json`; evidence reports `10`, `13`–`21`.  
**Status:** **NOT READY FOR MATERIALIZATION / NOT READY FOR RUNTIME.** All six proposed migrations require explicit user/Gate 2 decisions and separate protected prerequisites; none is independently ready. No SQL exists for `001`–`006`, manifest entries 1–6 remain `sha256: null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`, and runner fails closed exit `2`. No approval, materialization, manifest edit, DB/container/runtime action, commit, or push was performed.

---

## 1. Classification Definitions Used

| Classification | Meaning |
|---|---|
| `INDEPENDENTLY READY` | No open decision, protected prerequisite, or predecessor blocker remains; could proceed to materialization under an explicit AUTH-01 authorization alone (none qualifies). |
| `CONDITIONALLY READY` | Specification/review is technically ready subject to explicitly named conditions (used for Runbook v1.11 governance artifact; not applicable to any proposed migration as a whole). |
| `AUTH-01 DEPENDENT` | Requires explicit `AUTH-01`/`APR-W0D2-01` authorization and manifest/P1 update; applies to all `001`–`006`, but is not sufficient alone because upstream decisions/protected prerequisites remain open. |
| `OWNER APPROVAL REQUIRED` | Specific specialist owner confirmation (security/compliance/DBA/infra/domain) is required before user/Gate 2 approval or materialization. |
| `USER APPROVAL REQUIRED` | Explicit project-owner/Gate 2 decision/approval of schema/policy/security contract or protected change is required. |
| `BLOCKED` | A concrete external/protected prerequisite or defect prevents materialization/execution; must be resolved before AUTH-01 can authorize SQL. |
| `DEFERRED` | Intentionally deferred to a separate versioned governance action (documentation reconciliation only). |

A migration can carry secondary labels in the table below; the "Primary classification" is the dominant reason it cannot proceed now.

---

## 2. Inventory and Readiness Classification

All files are under `docs/04-system-design/database/`; status marker in each is `PROPOSED — PENDING APPROVAL`.

| Seq / intended file | Proposed specification & current SHA-256 / size | Proposed spec status | Primary classification | Secondary gates / blockers (verified) | Ready for AUTH-01 materialization? |
|---|---|---|---|---|---|
| **1 — `001_activity_3_2_base.sql`** | `001-activity-3-2-base.proposed.md`; `2bddf05c0422650bd03802f2043514143945c5acbfbdc4094076f0356e9976df`; 398 lines / 63,138 B (`R-01` corrected text) | `PROPOSED — PENDING APPROVAL` | `USER APPROVAL REQUIRED` | Batch A owner-policy standard/exceptions (`NEW-01`/`NEW-05`, `D-03`–`D-05`, `D-13`); Batch D schema/consent/write posture (`D-06`–`D-08`); `AUTH-01 DEPENDENT`; manifest P1 blocker | **NO** — upstream Batch A/D approvals, Gate 2 approval, AUTH-01, manifest materialization/P1 update required |
| **2 — `002_db_chg_002.sql`** | `002-db-chg-002-session-families.proposed.md`; `a52af5aa38b227d4c50c016ca5b48a89f146d6cb0a544264568898f824699433`; 216 lines / 20,185 B | `PROPOSED — PENDING APPROVAL` | `USER APPROVAL REQUIRED` | Batch B `D-01` ownership handoff + `D-02` read path; protected versioned bootstrap `002`/`004` and proposed `001` read-path/RLS change; `OWNER APPROVAL REQUIRED` (security/DBA); `AUTH-01 DEPENDENT`; P1 blocker | **NO** — resolver cannot execute under current bootstrap/FORCE RLS; Batch B/protected change/Gate 2/AUTH-01 required |
| **3 — `003_db_chg_003.sql`** | `003-db-chg-003-admissions-finance.proposed.md`; `8eaf510178e428877ac7b8daa818a06c143da097b18f7ae01ba2ae975591e22c`; 396 lines / 45,671 B | `PROPOSED — PENDING APPROVAL` | `USER APPROVAL REQUIRED` | Batch E `D-10`–`D-12` (finance domain owner confirmation incl. `D-11` parity evidence gap); Batch A owner-policy prerequisite; `INT-11` helper bodies at SQL authoring; `D-09` canonical contract settled by frozen `007`; `AUTH-01 DEPENDENT`; P1 blocker | **NO** — Batch E/A approvals, helper contracts, Gate 2/AUTH-01 required |
| **4 — `004_db_chg_004.sql`** | `004-db-chg-004-academics-attendance.proposed.md`; `52149bc31feaf67b5a536e9b0d9d19436245285f52ec042c21560780cddca89c`; 278 lines / 47,526 B | `PROPOSED — PENDING APPROVAL` | `USER APPROVAL REQUIRED` | Batch F `D-14`, `R-02` unresolved design gap (GUC authorization), `INT-04` five setup/exam tables write-path gap; Batch A owner policies; academic domain/security owner confirmation; `AUTH-01 DEPENDENT`; P1 blocker | **NO** — R-02/INT-04/D-14 must be decided/revised; Batch A/F approvals, Gate 2/AUTH-01 required |
| **5 — `005_db_chg_005.sql`** | `005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md`; `81e5f013f5b16293ecf63b72c2180533a7f5fe2929ae722bf4823fc41e25d023`; 339 lines / 55,189 B | `PROPOSED — PENDING APPROVAL` | `USER APPROVAL REQUIRED` | Batch G `D-15` schema/write posture; `R-04` confirmed defect (initial `SUBMITTED` history/actor gap); recipient identity model domain confirmation; Batch A owner policies; `AUTH-01 DEPENDENT`; P1 blocker | **NO** — R-04/recipient model/D-15 must be decided/revised; Batch A/G approvals, Gate 2/AUTH-01 required |
| **6 — `006_db_chg_006.sql`** | `006-db-chg-006-knowledge-ai-reporting-storage.proposed.md`; `ff71b40bf51675e742316691d590c0b52e4fb3ebb2515f31dc3ffc572624523a`; 339 lines / 57,484 B | `PROPOSED — PENDING APPROVAL` | `BLOCKED` | Batch C `B-01`: `pgvector` absent from `infra/docker/postgres18-pgsodium.Dockerfile` and `db/bootstrap/001_extensions_and_schemas.sql`; embedding dimension/index (`vector(1536)`/HNSW placeholder) unapproved and `ADR-002` benchmark evidence `BLOCKED — EVIDENCE`; Batch H `D-16`; `R-03` confirmed defect (INSERT lifecycle bypass); compliance function/worker contracts; Batch A owner policies; `AUTH-01 DEPENDENT`; P1 blocker | **NO** — external protected prerequisite `B-01` + R-03/D-16/H3 required; Gate 2/AUTH-01 required |
| **Governance artifact — proposed Runbook v1.11** | `docs/05-implementation/database-bootstrap-and-migration-runbook.v1.11.proposed.md`; `79dca50bcd2e8963e8d82a9b4f23bf4927aa07b7f6b5566aed26a910853b8079`; 374 lines / 56,101 B | `PROPOSED — PENDING APPROVAL` | `CONDITIONALLY READY` (independent review passed; formal approval pending `AUTH-03`) | Requires explicit Gate 2/project-owner approval to supersede frozen v1.10 (`654a6156…e3d` preserved); cannot unblock `001`–`006`; upstream decisions/protected changes and separate AUTH-01/AUTH-02 remain required | **N/A** — not SQL; conditional adoption only; no execution authorization |

**Frozen prerequisites (not materialization targets; hash-verified and binding):** Stage A `007` (`ca7d23…4aa5`), Stage A `008` (`c6fd2a…2aa1`), Stage B `007` (`838fdb…279d`), Stage B `008` (`82d999…daf0`), Stage B `009` (`f36cf7…ba5b`), `DB-CHG-007 v1.4.8`; frozen Runbook v1.10 (`654a61…e3d`). Manifest entries 1–6 are `sha256: null`; filesystem check confirms zero `001`–`006` `.sql` files exist.

---

## 3. Dependency Analysis

### 3.1 Execution order and manifest/audit chain

Approved `DEC-01` order is fixed and may not be skipped or parallelized past prerequisites:

```text
Bootstrap 001–004 (superuser) → Stage A 007 (svc_sec_anchor_login → SET LOCAL ROLE sec_trust_anchor_owner)
  → Stage B 001 → 002 → 003 → 004 → 005 → 006 → 007 (frozen; svc_migrator_login → SET LOCAL ROLE app_owner)
  → Stage A 008 → Stage B 008 → Stage B 009
```

- **Manifest contiguous-prefix/predecessor chain:** `001` predecessor `EMPTY_BOOTSTRAPPED` → `ACT-3.2` post-fingerprint `FP_ACT_3_2_BASE`; `002` expects `ACT-3.2`/1.4.0; `003` expects `DB-CHG-002`/1.0.0; `004` expects `DB-CHG-003`/1.0.0; `005` expects `DB-CHG-004`/1.0.0; `006` expects `DB-CHG-005`/1.0.0; frozen `007` expects `DB-CHG-006`/1.5.1 (`FP_DB_CHG_006`) or verified Legacy Baseline Adoption; `008` expects `007`; `009` expects `008`.
- **Per-file transaction/audit contract:** each proposed spec §2 requires `BEGIN; SET LOCAL ROLE app_owner; SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='5min'; SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock',0));` post-lock validation of predecessor/fingerprint, and an in-transaction audit row. `001` creates `internal_migrations.migration_audit_logs`; later migrations verify it and their predecessor row. No migration may self-skip or fabricate predecessor state.
- **Runner fail-closed dependency:** `migrate-stage-b.mjs loadManifest()` rejects `sha256:null`/missing `001`–`006` files and exits `2` before reading `MIGRATOR_DB_URL`, so **no Stage B phase can start while P1 remains**. Removing P1 is permitted only under AUTH-01 after approved SQL exists.

### 3.2 Cross-migration and protected-prerequisite dependencies

| Dependency | Required by | Evidence / state | Effect if unresolved |
|---|---|---|---|
| Batch A owner-policy standard/narrow exceptions (`NEW-01`/`NEW-05`, `D-03`/`D-04`/`D-05`/`D-13`) | `001` directly; `003`–`006` owner policies and `004` `SECURITY DEFINER` prerequisite reads; frozen `007`/`008` legal-hold/outbox checks | Proposed `001` §3/§9.3; reports 14/15/19/21; `NEW-01` shows missing policy makes legal-hold `EXISTS` silently false | `001`/`004` materialization fails or is unsafe; frozen `007`/`008` behavior fails | 
| `001` created tables/audit logs (`school_tenants`, `verified_payments`, `tenant_memberships`, `payment_allocations`, `financial_operation_idempotency`, `outbox_events`, `internal_migrations.migration_audit_logs`) | `002`–`006`; frozen `007` requires the six DB-CHG-003 baseline tables | Manifest predecessor chain; reports 02/20; `001` absent/no SQL | All later migrations cannot satisfy fingerprint/audit chain | 
| `002` resolver ownership handoff (`D-01`) + read path (`D-02`) | `002` execution; authentication/tenant resolution; any later auth/session use | Bootstrap `002`/`004` lack membership/`SET`; no `SELECT`/RLS path for `sec_trust_anchor_owner`; `001` FORCE RLS | `002` cannot execute as proposed (`42501`/zero rows); auth outage risk; protected bootstrap/`001` change required | 
| Batch B protected versioned bootstrap `002`/`004` + `001` read-path/RLS change | `002` materialization; `001` policy/ACL consistency | Reports 14/16/21; no change authorized/applied | `002` remains blocked even if allowed by Gate 2 text approval | 
| Batch D base schema/consent/write posture (`D-06`–`D-08`) | `001` materialization; `003`/`004` prerequisite columns/grants | Report 19 Batch D; proposed `001` §5–§9 | `001` cannot be safely authored/approved | 
| Batch E finance contracts (`D-10`–`D-12`; `D-09` settled) + `INT-11` helper bodies | `003` materialization; `007` compatibility | Proposed `003` §4–§7/§9; frozen `007` canonical `amount_minor`; `D-11` parity evidence absent | `003` uniqueness/rotation/ledger/helper behavior unapproved | 
| `003` created `file_attachments` and related tables + `001` base tables | `004`–`006` references/foreign keys | Proposed `003` §5.3; reports 02/20 | `004`–`006` cannot materialize/reference absent tables | 
| Batch F decisions (`D-14`, `R-02`, `INT-04`) + Batch A owner policies | `004` materialization | Proposed `004`; Report 18 §2.2; `R-02` GUC mechanism unexecutable as specified; five setup/exam tables lack write path | `004` not safe/executable/complete; wrong authorization allows forgeable post-publication marks | 
| `004` created academic/attendance tables/functions | `005`/`006` references; `007`? | Proposed `004` §4; reports 02/20 | later migrations dependency gap | 
| Batch G decisions (`D-15`, recipient model, `R-04`) + Batch A owner policies | `005` materialization | Proposed `005`; Report 18 §2.4; `R-04` initial INSERT emits no `SUBMITTED` history and actor GUC untrusted | `005` workflow/audit integrity broken if materialized as proposed | 
| `005` tables (collaboration/workflow/notifications/transport/facilities) | `006` references where applicable; `MD-08` domain split | Proposed `005`; approved `MD-08` | later dependency gap | 
| Batch C `B-01`: protected Dockerfile/bootstrap `pgvector` install + embedding dimension/index + `ADR-002` benchmark | `006` materialization; Stage B progression past `005`; Stage B `008`/`009` runtime prerequisite validation | Dockerfile/bootstrap `001` lack `pgvector`; proposed `006` §4.2 `vector(1536)`/HNSW placeholder; `006` fails closed `42704`/`23514`; no benchmark evidence | `006` blocked; Stage B baseline cannot complete to `007` | 
| Batch H decisions (`D-16`, `R-03`, compliance function/worker paths) + Batch A owner policies | `006` materialization | Proposed `006`; Report 18 §2.3; `R-03` INSERT bypass of lifecycle/legal hold | `006` security/compliance contract incomplete/unsafe | 
| Frozen Stage B `007` and `DB-CHG-007 v1.4.8` | Requires `001`–`006` committed/verified; creates allocation batches/audit logs; consumes `outbox_events`/`financial_operation_idempotency` | Frozen SQL digest `838fdb…279d`; report 02; manifest entry 7 | Cannot be edited; `001`–`006` must match frozen assumptions exactly | 
| Stage A `008` and Stage B `008`/`009` | Stage A `008` after Stage B `007`; `008`/`009` depend on Stage A `008`/Stage B `007` contracts | Frozen Stage A `008` `c6fd2a…2aa1`; Stage B `008` `82d999…daf0`; `009` `f36cf7…ba5b`; runbook v1.11; report 02 | Versioned KMS contracts/audits remain untestable until `001`–`006` exist and P1 resolved | 
| Manifest/P1 materialization | All `001`–`006` execution | Manifest entries 1–6 null; `loadManifest()` fail-closed; AUTH-01 not authorized | Runner exits `2` before DB connection; no partial workaround permitted | 

### 3.3 Dependency graph (summary)

```text
Gate 2 decisions: Batch A (owner policy) ─┬─► 001 ──► 002 ──► 003 ──► 004 ──► 005 ──► 006 ──► 007 (frozen) ──► 008 (Stage A) ──► 008/009 (Stage B)
Batch D (001 schema) ──────────────────────┤       ▲        ▲        ▲        ▲        ▲
Batch B D-01/D-02 + protected bootstrap/001┘       │        │        │        │
Batch E D-10–D-12 + INT-11 helper bodies ───────────┘        │        │        │
Batch F D-14/R-02/INT-04 + Batch A ───────────────────────────┘        │        │
Batch G D-15/recipient/R-04 + Batch A ─────────────────────────────────┘        │
Batch C B-01 pgvector + benchmark + Batch H D-16/R-03/H3 + Batch A ─────────────┘
Manifest P1 (AUTH-01) gates ALL 001–006; proposed doc Gate 2 approval (AUTH-03) gates ALL.
```

No ordering edge can be bypassed by approving a later document or by static checks.

---

## 4. Independent Candidates

**Independent candidates for materialization: NONE.** An "independent candidate" would be a migration that can be materialized/approved without unresolved owner decisions or protected prerequisites; no `001`–`006` qualifies:

- `001` is earliest/least-dependent (only Batch A/D decisions and AUTH-01/P1), but still requires explicit Gate 2 decisions on owner-policy/schema/consent/write posture and proposed-text approval; it is not independently ready.
- `002` depends on `001` plus unresolved Batch B and a protected bootstrap/`001` change; not independent.
- `003` depends on `001`/`002`, Batch E, and `INT-11` helper contracts; not independent.
- `004` depends on `001`–`003`, Batch A/F, `D-14`, `R-02`, `INT-04`; not independent.
- `005` depends on `001`–`004`, Batch A/G, `D-15`, `R-04`, recipient model; not independent.
- `006` depends on `001`–`005`, Batch A/C/H, `B-01`, `D-16`, `R-03`, compliance/worker contracts; additionally externally blocked by missing `pgvector` and benchmark evidence.
- Runbook v1.11 is not a migration; its technical review passed but formal adoption is pending explicit Gate 2 approval and it cannot unblock anything downstream.

**Earliest conditional path after approvals (not authorized):** after Batches A and D and corrected `001` Gate 2 approval, `001` could become the first materialization candidate under AUTH-01; `002` cannot follow until Batch B + protected bootstrap/`001` changes are approved/implemented; `003`–`006` follow in order as their batches/protected changes close (`006` last, requiring `B-01`).

---

## 5. Aggregate Blockers

| Blocker category | Specific verified blockers | Required resolution | Owner/authority |
|---|---|---|---|
| **Policy/spec decisions** | Batches A–H open: `NEW-01`/`NEW-05`, `D-03`–`D-08`, `D-10`–`D-16`, `R-02`, `R-04`, `R-03`, recipient model, `INT-04`, compliance function/worker paths, `B-01` dimension/index | Explicit owner decisions/resolutions in Reports 21/22; revise proposed docs where options differ; Gate 2 `AUTH-03` approval | Project owner/Gate 2 + security/compliance/domain owners |
| **Confirmed defects/open gaps in proposed specs** | `R-02` (`004` GUC authorization untenable as specified); `R-03` (`006` INSERT bypass); `R-04` (`005` missing initial `SUBMITTED` history/actor) | Select approved mechanisms; revise proposed `004`/`005`/`006`; re-verify statically; approve at Gate 2 | Gate 2/security/domain owners |
| **Protected prerequisite changes (not authorized/applied)** | `D-01`/`D-02` versioned bootstrap/`001` resolver ownership/read-path; `B-01` versioned PostgreSQL 18 image/bootstrap `pgvector` install; Batch A owner policies in `001`/`004`; any approved schema changes | Approve and implement versioned protected changes under separate governance; verify hashes/lineage; no silent edits | Project owner/Gate 2 + infra/DB/security owners |
| **Missing evidence** | `B-01` embedding dimension/index `ADR-002` target-host benchmark; `D-11` provider-specific normalization parity source (unless explicit fail-closed deferral approved); runtime evidence NOT RUN | Produce/review benchmark and provider parity evidence or explicitly approve fail-closed limited scope; runtime tests only under AUTH-02 after materialization | Infra/perf/finance domain owners + Gate 2 |
| **Manifest/materialization authorization** | Manifest entries 1–6 `sha256:null`/`BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; no `001`–`006` `.sql`; runner fails closed exit `2`; `AUTH-01`/`APR-W0D2-01` not authorized | Only after all above + Gate 2 approval: explicit AUTH-01 authorization; materialize SQL from approved Option B specs; update manifest digests/status; remove P1 only then; independent review | Project owner/Gate 2 |
| **Runtime/environment** | AUTH-02/APR-RUN-01/WP-06 NOT AUTHORIZED; no PostgreSQL/container/bootstrap, migration, audit, legal-hold/RLS/resolver test executed; pgvector image absent | Later explicit AUTH-02 authorization; disposable PG 18 environment; execute approved runner sequence and required negative/security tests; record actual outputs | Project owner/Gate 2 + DBA/ops |
| **Governance/approval** | Runbook v1.11 proposed, formal approval pending; Stage 3 NOT ACCEPTED; Gate 2 NOT APPROVED; `P4-C06` OPEN; W0-D1 BLOCKED | Explicit Gate 2 decisions on v1.11/proposed specs; separate acceptance/re-review; no implied acceptance/authorization | Project owner/Gate 2 |

---

## 6. Conclusion

No migration `001`–`006` is independently ready, conditionally ready in a way that permits materialization, or executable. Readiness order requires: (1) explicit user/Gate 2 decisions and owner confirmations in Report 22; (2) proposed-document revisions and re-verification for approved options (`R-02`–`R-04`, etc.); (3) protected versioned changes (`D-01`/`D-02`, `B-01`, Batch A policies) implemented and verified; (4) explicit Gate 2 approval of proposed `001`–`006` (and v1.11 if adopted); (5) explicit AUTH-01 materialization/manifest authorization; then (6) separate AUTH-02 runtime verification. Until then manifest P1 remains, no SQL exists, and no execution is authorized.
