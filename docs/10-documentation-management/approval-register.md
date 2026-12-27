# Approval Register

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Cross-Phase Documentation Governance  
**Version:** 1.0  
**Status:** ACTIVE REGISTER  
**Last Updated:** 2026-12-26

---

## 1. Recorded Baseline Approvals

| Phase / Artifact | Title | Version | Recorded Status | Supersession / Notes |
| --- | --- | --- | --- | --- |
| Phase 1 (1.1) | Stakeholder Identification & Classification | 1.5 | APPROVED & LOCKED | Phase 1 Final Baseline |
| Phase 1 (1.2) | Stakeholder Analysis & Needs Identification | 1.1 | APPROVED & LOCKED | Phase 1 Final Baseline |
| Phase 1 (1.3–1.4) | Requirements, NFRs & Constraints | 1.1 | APPROVED & LOCKED | Phase 1 Final Baseline |
| Phase 1 (1.5–1.6) | MoSCoW Prioritization & Validation | 1.1 | APPROVED & LOCKED | 3-dev + AI-agent model |
| Phase 2 (2.1–2.3) | System Analysis Master Baseline | 1.3 | APPROVED — FROZEN | Supersedes all prior drafts |
| Phase 3 (3.1) | System Architecture | 1.2 | APPROVED — FROZEN | ADR-001–ADR-014 |
| Phase 3 (3.2) | Physical DB Design (`DOM-CHG-001`, `DB-CHG-002`) | 1.4.1 | APPROVED — FROZEN | Gate 2 pending |
| Phase 3 (3.3.1–3.3.2) | API Governance & Execution Pipeline | 1.1.2 | APPROVED — FROZEN | Gate 2 pending |
| Phase 3 (3.3.3 Pt 1) | IAM & Tenancy API Specifications | 1.4.7 | APPROVED — FROZEN | Consolidated v1.0–v1.4.7 |
| Phase 3 (3.3.3 Pt 2) | Admissions & Finance API + `DB-CHG-003` | 1.3.2 | APPROVED — FROZEN | Node.js reconciled to 22.12+ LTS |
| Phase 3 → 4 (`DB-CHG-007`) | Final Consolidated Migration (Stage A & B) | 1.4.8 | APPROVED — FROZEN (Spec) | Supersedes v1.4.2–v1.4.7; Gate 2 pending |
| Phase 4 (Doc 4.1) | Implementation Strategy | 1.1 | APPROVED | Supersedes v1.0; closes 4.1-01, 4.1-02 |
| Phase 4 (Doc 4.2) | Repository Architecture | 1.3 | APPROVED — FROZEN (v1.3 corrective revision approved under `APR-FRZ-01`; document status separate from Stage 3 **NOT ACCEPTED**; runtime `NOT RUN/BLOCKED`; re-review required) | Supersedes v1.2; `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01` |
| Phase 4 (Doc 4.3) | Local & CI Environment Blueprint | 1.8 | APPROVED — FROZEN (v1.8 corrective revision approved under `APR-FRZ-01`; document status separate from Stage 3 **NOT ACCEPTED**; runtime `NOT RUN/BLOCKED`; re-review required) | Supersedes v1.7; `PLAN-W0-KMS-S3-REMEDIATION-001` / `APR-FRZ-01` |
| Phase 4 (Doc 4.4) | Migration & Database Bootstrap Runbook | 1.10 | APPROVED — FROZEN (v1.10 corrective revision approved under `APR-FRZ-01`; document status separate from Stage 3 **NOT ACCEPTED**; runtime `NOT RUN/BLOCKED`; re-review required) | Supersedes v1.9; `DEC-01` order, Stage B `009` (`APR-SQL-04`), audits `001`–`003`; 10 logins |
| Phase 4 (Doc 4.5) | Verification & Test Harness Plan | 1.3 | APPROVED — FROZEN (v1.3 corrective revision approved under `APR-FRZ-01`; document status separate from Stage 3 **NOT ACCEPTED**; runtime `NOT RUN/BLOCKED`; re-review required) | Supersedes v1.2; corrected counts/static-only caveat; Stage 4 parity mandatory |
| Phase 4 (Doc 4.6) | Coding Standards, Contracts & PR Gates | 1.4 | APPROVED — FROZEN (v1.4 corrective revision approved under `APR-FRZ-01`; document status separate from Stage 3 **NOT ACCEPTED**; runtime `NOT RUN/BLOCKED`; re-review required) | Supersedes v1.3; corrective rules `DEC-01`–`DEC-05` / `APR-SQL-04` |
| Wave 0 (Deliv. 1) | Monorepo & Docker/Redis Infra Scaffold | 1.1 | APPROVED — FINAL | Closes W0-1–W0-6 |
| Wave 0 (Deliv. 1, corrective) | Monorepo & Docker/Redis Infra Scaffold | 1.2 | APPROVED — FINAL (corrective scope) | Supersedes v1.1; user-approved `CR-W0D1-001`–`003` (2026-12-24); `kms-local` deferred (`W0-D1-DEF-001`); runtime status partial/blocked |
| Wave 0 (Deliv. 1, corrective record) | Monorepo & Docker/Redis Infra Scaffold | 1.3 | APPROVED as corrective implementation-of-record under `APR-FRZ-01`; `CR-W0D1-004` **SUPERSEDED**; document record separate from Stage 3 **NOT ACCEPTED** | v1.3 records exact PG18 digest pin, pgsodium source ref/SHA-256, real Ed25519 checks, failure overrides, implemented corrective `WP-01`–`WP-05`/`WP-07` record; runtime `NOT RUN/BLOCKED`; no self-approval of Stage 3 acceptance |
| Wave 0 (KMS spec) | Local-dev `kms-local` stub specification (Revision R1 + corrective record §22) | R1 (not a frozen baseline; corrective revision approved/frozen as documentation under `APR-FRZ-01`) | **DOCUMENT APPROVED/FROZEN under `APR-FRZ-01`; Stage 3 implementation NOT ACCEPTED; corrective static checks only; runtime `NOT RUN/BLOCKED`; re-review required** (`W0-D1-PROP-001`, approved documentation-only 2026-12-25; Stage 3 authorized by `PLAN-W0-KMS-S3-001`; corrective by `PLAN-W0-KMS-S3-REMEDIATION-001`) | §22 corrective implementation record; §21 historical; §17–§20 historical Stage 2 records preserved; document freeze is separate from Stage 3 acceptance; Stage B runtime `BLOCKED` on P1; `P4-C06` OPEN |
| Wave 0 (KMS change requests) | `CR-KMS-001`–`CR-KMS-006` (F-01a–F-06 corrections; new versioned migrations + Doc 4.2–4.6 alignment + local KMS service) | Stage 3 implementation + corrective hardening (static only) | **IMPLEMENTED UNDER STAGE 3; CORRECTIVE IMPLEMENTATION STATIC-CHECKED ONLY; STAGE 3 NOT ACCEPTED; RUNTIME `NOT RUN/BLOCKED`; INDEPENDENT RE-REVIEW REQUIRED** (approved 2026-12-25; Stage 3 executed 2026-12-26; options A1 / A / E1b / F1 / A / D1; corrective scope approved 2026-12-26) | Frozen `DB-CHG-007 v1.4.8` untouched; versioned Stage A/B `008` + Stage B `009` (`APR-SQL-04`) + bootstrap `003`/`004` + `infra/kms-local/` + workers/adapter/JCS/tests/audits + Docs 4.2 v1.3–4.6 v1.4/addendum v1.4.10; static evidence `.agent/tasks/evidence/w0-kms-stage3/corrective-implementation-status.md`; historical Stage 3 logs predate corrective edits; Stage B runtime/audits `002`/`003`/tamper tests `BLOCKED` on P1/W0-D2 and `APR-RUN-01`; `P4-C06` OPEN; Final Gate 2 PENDING |
| Wave 0 (DB addendum) | `DB-CHG-007` v1.4.10 KMS Corrective Addendum (`DB-CHG-007-KMS` `1.0.0`/`1.1.0`) | v1.4.10 (versioned corrective revision of v1.4.9 addendum to frozen v1.4.8) | **VERSIONED CORRECTIVE REVISION APPROVED UNDER `APR-FRZ-02`; CORRECTIVE STATIC CHECKS ONLY; STAGE 3 NOT ACCEPTED; RUNTIME `NOT RUN/BLOCKED`** | Additive only; records Stage A/B `008` corrective digests, Stage B `009` (`APR-SQL-04`), `DEC-01` order; frozen `DB-CHG-007 v1.4.8` SHA-256 `e99b6493...19bbb` unchanged; [DB-CHG-007-v1.4.9-kms-addendum.md](../04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md) |

## 2. Documentation Caveat

This register records the approval states documented in the supplied source artifacts. It does **not** independently certify execution of migrations, tests, PITR drills, staging KMS operations, Object Lock checks, or legal/ECA sign-off. Those require their own execution records and signed evidence under [evidence-archival-and-gate-2-closure.md](../06-testing/evidence-archival-and-gate-2-closure.md).

## 3. Stage 3 KMS Close-Out Record (2026-12-26)

**Authorization:** explicit user authorization for exact scope `PLAN-W0-KMS-S3-001` (`.agent/tasks/wave-0-kms-stage3-implementation-plan.md`); `CR-W0D1-004` superseded by `W0-D1-PROP-001` R1 and `PLAN-W0-KMS-S3-001`. Versioned Docs 4.2 v1.2 / 4.3 v1.7 / 4.4 v1.9 / 4.5 v1.2 / 4.6 v1.3 and `DB-CHG-007 v1.4.9` addendum applied under that authorization. **Historical Stage 3 status:** independent review subsequently decided **`NOT ACCEPTED`** (`S3-01`–`S3-18`; see §4). Historical scoped evidence `.agent/tasks/evidence/w0-kms-stage3/`: `PASSED` static/build/lint/unit/real Redis 7.4 ACL protocol/PG18 Stage A `007`→`008`/audit `001`/real E1b provisioning; `BLOCKED` Stage B baseline P1 and Stage B `008` runtime/audit `002`/transition/tamper/competing-runner tests; `NOT RUN` full Compose/MinIO boot and real PG-driver worker path. `P4-C06` remains **OPEN**; W0-D1 acceptance **BLOCKED**; Final Gate 2 **PENDING**.

## 4. Stage 3 Corrective Approval & Implementation Record (2026-12-26, `PLAN-W0-KMS-S3-REMEDIATION-001`)

**Independent review decision:** Stage 3 implementation **`NOT ACCEPTED`** with validated findings `S3-01`–`S3-18` (17 confirmed in full/substance; `S3-12` partially confirmed/overstated portion documented). D5 approval request preserved as historical planning-time record (`AWAITING EXPLICIT USER APPROVAL`); actual explicit user approval is recorded here, in [decision-log.md](../09-project-management/decision-log.md) §10, and in [corrective-implementation-status.md](../../.agent/tasks/evidence/w0-kms-stage3/corrective-implementation-status.md).

**Explicit user approval (2026-12-26):** `APR-CODE-01`–`03`; `APR-SQL-01`–`04` including **narrowly scoped Stage B `009` `internal_maintenance` durable maintenance pending/retry state schema, Option A**; `APR-INFRA-01`; `APR-DOC-01`–`02`; `APR-FRZ-01`–`02`; `APR-USER-01`; decisions `DEC-01` Option 1, `DEC-02` server UTC/`604800` default, `DEC-03` uniform `403`/malformed `400`/loopback default with Compose override, `DEC-04` Option A existence-only duplicate warning, `DEC-05` truthful runbook + complete four-function assertions, `DEC-06` superseded by `APR-SQL-04` approval, `DEC-07` preserve/exclude `session_history.json` only.

**Not authorized / deferred:** `APR-W0D2-01` baseline SQL `001`–`006` recovery/materialization (**DEFERRED/NOT AUTHORIZED**; authoritative source not available; no reconstruction/fabrication; manifest entries 1–6 remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`); `APR-RUN-01` runtime verification / `WP-06` (**NOT AUTHORIZED — NOT RUN/BLOCKED**). Work stops at `W0-D2-baseline` before `WP-06`.

**Corrective implementation status:** `WP-01`, `WP-02`, `WP-05`, `WP-03`, `WP-04`, `WP-07` implemented in workspace files; **static verifier/syntax checks only**; no migrations, audits, containers, builds, or test suites run after corrective edits (prior Stage 3 `PASSED` logs predate corrections and are historical only). Document revisions (Docs 4.2 v1.3, 4.3 v1.8, 4.4 v1.10, 4.5 v1.3, 4.6 v1.4, D1 scaffold v1.3 corrective record, KMS spec §22, addendum v1.4.10) are approved/frozen under `APR-FRZ-01`/`APR-FRZ-02` as **corrective documentation only**; this freeze is **separate from Stage 3 acceptance**, which remains **NOT ACCEPTED** and requires independent re-review. Frozen `DB-CHG-007 v1.4.8` (`e99b6493...19bbb`), frozen `007` SQL, and `infra/redis/users.acl.template` remain untouched; `session_history.json` preserved untouched; no commits/pushes. `P4-C06` **OPEN**; W0-D1 **BLOCKED**; W0-D2 **NOT AUTHORIZED**; Wave 1 **NOT AUTHORIZED**; Final Gate 2 **PENDING**.
