# Project Decision Log

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Cross-Phase Governance (Phase 1–4)  
**Version:** 1.3  
**Status:** APPROVED — ACTIVE REGISTER  
**Last Updated:** 2026-12-26

---

## 1. Locked Stakeholder Decisions (`STK-DEC`)

| Decision ID | Decision | Status | Source Note |
| --- | --- | --- | --- |
| `STK-DEC-001` | Unified teacher identity supporting homeroom and subject assignments. | Approved | Phase 1 Baseline |
| `STK-DEC-002` | Multiple duties can be assigned to one account. | Approved | Preserved from reconstructed register |
| `STK-DEC-003` | Academic Coordinator and IT Support are dynamically enabled optional roles. | Approved | Preserved from reconstructed register |
| `STK-DEC-004` | Platform Operator and School Admin must remain separate. | Approved | Phase 1 Baseline |
| `STK-DEC-006` | In-App notifications are included in v1. | Approved | Phase 1 Baseline |
| `STK-DEC-007` | Telegram Bot API is the primary external notification channel in v1. | Approved | Preserved from reconstructed register |
| `STK-DEC-008` | Transaction verification uses an interchangeable adapter with manual fallback. | Approved | Phase 1 Baseline |
| `STK-DEC-009` | Internal Student ID is separate from optional Fayda FAN. | Approved | Phase 1 Baseline |
| `STK-DEC-010` | Ethiopian 6-2-4 curriculum and grade access must be data-driven. | Approved | Phase 1 Baseline |
| `STK-DEC-013` | AI must remain human-in-the-loop; automated profiling of minors under 16 is prohibited. | Approved | Phase 1 Baseline |
| `STK-DEC-014` | Deterministic workflow automation must remain separate from generative AI. | Approved | Phase 1 Baseline |
| `STK-DEC-015` | AI/OCR integration must use provider-agnostic adapters with mandatory PII protection. | Approved | Phase 1 Baseline |
| `STK-DEC-016` | Library Management is deferred to v2. | Approved | Phase 1 Baseline |

> **Note:** Decision IDs not present in the supplied baselines (`STK-DEC-005`, `011`, `012`) have not been invented. `STK-DEC-002`, `003`, and `007` are explicitly preserved from the approved reconstructed register.

## 2. Architecture Decision Records (`ADR-001`–`ADR-014`)

All Phase 3 architectural decisions, statuses, and mandatory acceptance conditions (`ADR-001`–`ADR-014`) are maintained authoritatively in [phase-3-architecture-baseline.md](../03-system-architecture/phase-3-architecture-baseline.md#8-architecture-decision-record-adr-register-docsadr-tc-009).

## 3. Additional Locked Architectural and Governance Constraints

1. Modular Monolith architecture (`TC-001`).
2. Asynchronous background jobs with PostgreSQL transactional outbox (`ADR-003`, `ADR-006`).
3. Event-driven deterministic workflow handlers (`STK-DEC-014`).
4. Explicit module service interfaces (`*.facade.ts`, `TC-008`).
5. Specification-driven implementation (`TC-006`).
6. Automated CI architectural guardrails (`TC-008`).
7. Architecture Decision Records for major structural decisions (`TC-009`).
8. **Locked Runtime Baseline:** `Node.js 22.12+ LTS` (reconciled 2026-12-23; stray `Node.js 26 LTS` text in raw `revision-3.3-part2` logged in [open-questions.md](open-questions.md)).
9. **Locked Database Login Principals:** 10 `LOGIN NOINHERIT` roles per Doc 4.4 v1.10 (including `svc_compliance_auditor_login` and Stage 3 E1b `svc_kms_registry_login`; historical 9-role count in Doc 4.4 v1.8 superseded 2026-12-26).

## 4. Release Decisions

- **v1.0 MVP:** Core ERP, essential collaboration, deterministic workflows, and foundational AI.
- **v1.1:** Selected advanced collaboration and AI capabilities (`FR-COL-008`, `FR-AI-005`, `FR-AI-007`).
- **v2.0:** Additional collaboration and AI capabilities (`FR-COL-006`, `007`, `009`, `FR-AI-006`).
- Biometric devices, paid SMS, and full payment gateways are deferred.
- Automated minor profiling is permanently prohibited.

## 5. Decision Governance

Future changes to approved decisions must record: Decision ID, original decision, proposed change, reason for change, architectural impact, approval status, affected documents/requirements, and effective version.

## 6. Wave 0 Deliverable 1 Corrective Decisions (Explicit User Approval — 2026-12-24)

| Decision ID | Decision | Status | Scope / Evidence |
| --- | --- | --- | --- |
| `W0-D1-DEC-001` | Preserve host `.secrets/` mode `0700` and host secret files mode `0600`; do not make secrets world-readable. Provide secure container-side access via root-only startup wrapper `infra/docker/container-secret-init.sh` that copies only required secrets from read-only host bind mount `/run/sp-host-secrets` into ephemeral service-owned tmpfs `/run/sp-secrets` (mode `0400` file, `0700` dir) before dropping privileges/exec'ing original entrypoint. | Approved | `CR-W0D1-001`; `docs/05-implementation/wave-0-deliverable-1-scaffold.md` v1.2; runtime secret-isolation checks passed for postgres/redis/pgbouncer. |
| `W0-D1-DEC-002` | Mount PG18 data volume at `/var/lib/postgresql` (not `/var/lib/postgresql/data`) to match official `postgres:18` `PGDATA=/var/lib/postgresql/18/docker`. | Approved | `CR-W0D1-002`; `docs/05-implementation/wave-0-deliverable-1-scaffold.md` v1.2; runtime PGDATA/persistence check passed. |
| `W0-D1-DEC-003` | Replace indefinite readiness polling in `scripts/verify-pg18-image.sh` with bounded, health/termination-aware checks, container-log diagnostics, non-zero exit on failure, and reliable trap cleanup. | Approved | `CR-W0D1-003`; `docs/05-implementation/wave-0-deliverable-1-scaffold.md` v1.2; script executed successfully end-to-end. |
| `W0-D1-DEC-004` | Defer `infra/docker/kms-local.Dockerfile` / local KMS stub; do not create or improvise an implementation. Continue independent infrastructure verification without claiming full Compose boot passed. | Approved (Deferred) | `W0-D1-DEF-001`; recorded in [open-questions.md](open-questions.md); `kms-local` remains absent. |
| `W0-D1-DEC-005` | W0-D1 overall runtime acceptance remains **BLOCKED** (not accepted as PASSED) while PG18 image/Redis/secret isolation runtime checks pass, because full Compose boot is deferred/blocked (`kms-local`, MinIO image pull denial) and PgBouncer pool health depends on W0-D2 role bootstrap. W0-D2, migrations, and Wave 1 remain **NOT RUN**. | Governance status | See `.agent/tasks/wave-0-d1-corrective-verification-report.md`; Final Gate 2 remains PENDING. |

## 7. Wave 0 Deliverable 1 — Corrective Evidence Consolidation & Proposed KMS Stub (2026-12-25)

| Decision / Record ID | Item | Status | Scope / Evidence |
| --- | --- | --- | --- |
| `CR-W0D1-004` | Corrective documentation/evidence consolidation (exact PG18 digest pin, pgsodium source reference/SHA-256, real Ed25519 sign/verify checks, disposable failure-path overrides) | **PENDING APPROVAL (historical 2026-12-25; later SUPERSEDED 2026-12-26 by `W0-D1-PROP-001` R1 and `PLAN-W0-KMS-S3-001`)** | Recorded in [proposed-changes.md](../../.agent/decisions/proposed-changes.md); D1 v1.3 corrective revision in [wave-0-deliverable-1-scaffold.md](../05-implementation/wave-0-deliverable-1-scaffold.md). v1.2 remains approved final and v1.3 corrective record was later approved under `APR-FRZ-01` (document record separate from Stage 3 **NOT ACCEPTED**); no self-approval. |
| `W0-D1-PROP-001` | Local-dev-only `kms-local` stub specification (Revision R1) | **Historical 2026-12-25 status: APPROVED — DOCUMENTATION ONLY; IMPLEMENTATION PENDING SEPARATE AUTHORIZATION — NOT IMPLEMENTED** (later implemented under Stage 3; independently reviewed `NOT ACCEPTED`; corrective revision approved/frozen under `APR-FRZ-01`; see §§9–10) | [kms-local-service-specification.proposed.md](../05-implementation/kms-local-service-specification.proposed.md); approved together with `CR-KMS-001`–`CR-KMS-006` (see §8). `W0-D1-DEF-001` applied to implementation at that time; no KMS service/Dockerfile/tokens/credentials/migrations created at proposal time. |
| `W0-D1-DEC-006` | Runtime/evidence governance status after 2026-12-25 consolidation | Governance status | Normal PG18 verification `PASSED` (real Ed25519 assertions before/after restart); disposable failure-path tests `PASSED` as expected negative tests; MinIO image pull failure classified as primary upstream repository/image availability (source-only distribution; anonymous registry denial; no local daemon/proxy/mirror issue found), with residual uncertainty unresolved; MinIO runtime checks `NOT RUN`; PgBouncer pool health `BLOCKED` on W0-D2 roles; full Compose boot `DEFERRED`/`BLOCKED`; overall W0-D1 acceptance remains **`BLOCKED`**; W0-D2/migrations/audits/Wave 1 `NOT RUN`; Final Gate 2 `PENDING`. Evidence: [wave-0-d1-corrective-verification-report.md](../../.agent/tasks/wave-0-d1-corrective-verification-report.md). |

## 8. Wave 0 KMS Stage 2 Approval Decisions (Explicit User Approval — 2026-12-25)

**Historical 2026-12-25 approval statuses; implementation followed under Stage 3 (`PLAN-W0-KMS-S3-001`) and corrective scope (`PLAN-W0-KMS-S3-REMEDIATION-001`). Stage 3 implementation remains `NOT ACCEPTED`; current status in §10.**

| Decision ID | Approved Decision | Status | Scope / Evidence |
| --- | --- | --- | --- |
| `W0-D1-PROP-001` | Revision R1 of local-dev-only `kms-local` specification | **APPROVED — DOCUMENTATION ONLY** (implementation pending separate authorization) | Explicit user decision 2026-12-25; [kms-local-service-specification.proposed.md](../05-implementation/kms-local-service-specification.proposed.md) §§17/20; no service/Dockerfile/code/token/credential/migration created. |
| `CR-KMS-001` | Option A1 — new versioned migration binding expected `requestId` and `responseStatus = 'SUCCEEDED'` to PostgreSQL KMS evidence verification/transitions; never edit frozen `DB-CHG-007 v1.4.8` in place | **Historical 2026-12-25: APPROVED — PENDING IMPLEMENTATION** (later implemented under Stage 3; Stage 3 NOT ACCEPTED; see §10) | [CR-KMS-001](../../.agent/decisions/change-requests/CR-KMS-001.md); Doc 4.3/4.5/tests alignment in Stage 3. |
| `CR-KMS-002` | Option A — new versioned migration adding strict `kms_deletion_effective_at` guards to cancellation/reconciliation functions while preserving `ALREADY_CANCELLED` idempotency | **Historical 2026-12-25: APPROVED — PENDING IMPLEMENTATION** (later implemented under Stage 3; Stage 3 NOT ACCEPTED; see §10) | [CR-KMS-002](../../.agent/decisions/change-requests/CR-KMS-002.md). |
| `CR-KMS-003` | Option E1b — `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions + dedicated provisioning principal; preserve zero runtime/worker table privileges; update Doc 4.4/4.3/4.5 | **Historical 2026-12-25: APPROVED — PENDING IMPLEMENTATION** (later implemented under Stage 3; Stage 3 NOT ACCEPTED; see §10) | [CR-KMS-003](../../.agent/decisions/change-requests/CR-KMS-003.md). |
| `CR-KMS-004` | Option F1 — authenticated local-only `GetPublicKey` with strict per-workload allowlists; never Redis, never private keys | **Historical 2026-12-25: APPROVED — PENDING IMPLEMENTATION** (later implemented under Stage 3; Stage 3 NOT ACCEPTED; see §10) | [CR-KMS-004](../../.agent/decisions/change-requests/CR-KMS-004.md). |
| `CR-KMS-005` | Option A — request/failure TTL floors `305s`/`905s`, defaults `600s`/`1200s`, startup validation, fail-closed Redis, strict separation of worker failure envelopes from DB-verifiable evidence | **Historical 2026-12-25: APPROVED — PENDING IMPLEMENTATION** (later implemented under Stage 3; Stage 3 NOT ACCEPTED; see §10) | [CR-KMS-005](../../.agent/decisions/change-requests/CR-KMS-005.md). |
| `CR-KMS-006` | Option D1 — accept local-dev-only single-process co-location risk; enforce `KMS_ENV=local-dev-only` fail-closed; ban staging/production use; keep `P4-C06` open for Stage 4 proof | **Historical 2026-12-25: APPROVED — PENDING IMPLEMENTATION** (later implemented under Stage 3; Stage 3 NOT ACCEPTED; see §10) | [CR-KMS-006](../../.agent/decisions/change-requests/CR-KMS-006.md). |
| `W0-D1-DEC-007` | Stage 3 KMS execution authorization | **NOT GRANTED** | Exact implementation plan: [wave-0-kms-stage3-implementation-plan.md](../../.agent/tasks/wave-0-kms-stage3-implementation-plan.md). At Stage 2 time (historical status) no migration, SQL/DDL, container boot, code/infra/baseline edit, token, credential, commit, or push executed. At Stage 2 time `CR-W0D1-004` remained pending approval; it was later **SUPERSEDED** 2026-12-26 by `W0-D1-PROP-001` R1 and `PLAN-W0-KMS-S3-001`. |

## 9. Wave 0 KMS Stage 3 Authorization & Implementation Record (Explicit User Authorization — 2026-12-26; Historical Record — Independent Review Decided `NOT ACCEPTED`)

| Decision ID | Decision | Status | Scope / Evidence |
| --- | --- | --- | --- |
| `W0-D1-DEC-007` | Stage 3 KMS execution authorization under exact scope of `PLAN-W0-KMS-S3-001` (superseding `CR-W0D1-004` via `W0-D1-PROP-001` R1) | **AUTHORIZED AND EXECUTED — 2026-12-26** | Exact plan: [wave-0-kms-stage3-implementation-plan.md](../../.agent/tasks/wave-0-kms-stage3-implementation-plan.md). Implemented Stage A/B `008`, bootstrap `003`/`004`, `infra/kms-local/`, adapter/workers/tests/audits, versioned Docs 4.2 v1.2 / 4.3 v1.7 / 4.4 v1.9 / 4.5 v1.2 / 4.6 v1.3 + `DB-CHG-007 v1.4.9` addendum. Frozen `DB-CHG-007 v1.4.8` untouched; no commits/pushes. |
| `CR-KMS-001`–`CR-KMS-006` | Approved options A1 / A / E1b / F1 / A / D1 | **Historical Stage 3 record — IMPLEMENTED; scoped verification documented (predates corrective edits); independent review subsequently decided `NOT ACCEPTED`; current corrective status in §10** | `CR-KMS-001`/`002`: SQL implemented (Stage A contract/audit `001` passed; Stage B runtime/audit `002`/transition tests `BLOCKED` on P1). `CR-KMS-003`: real disposable PG 18 provisioning flow `PASSED`. `CR-KMS-004`/`005`/`006`: historical tests `PASSED` (historically reported 35 `kms-local` including helper/duplicate worker-replay; corrective accurate count 37 excluding helper, 7 protocol real Redis 7.4 ACL, 7 boundary, 6 JCS). `.agent/tasks/evidence/w0-kms-stage3/` (historical). |
| `W0-D1-DEC-008` | Stage B baseline prerequisite P1 and gate status | Governance status / blocker | Approved frozen baseline SQL `001_activity_3_2_base.sql`–`006_db_chg_006.sql` unavailable; manifest entries `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; runner fails closed exit 2; SQL never fabricated. Stage B `008` runtime, audit `002`, tamper/competing-runner tests `BLOCKED`. Overall W0-D1 acceptance **BLOCKED**; `P4-C06` **OPEN**; Final Gate 2 **PENDING**; real PG-driver worker path and full Compose/MinIO boot `NOT RUN`. |

`W0-D1-DEC-007` row in §8 records the historical Stage 2 status ("NOT GRANTED") prior to the 2026-12-26 Stage 3 authorization; §9 supersedes it. The Stage 3 implementation status recorded in §9 was subsequently reviewed independently and decided **`NOT ACCEPTED`**; §10 records the corrective decisions and current status.

## 10. Stage 3 Corrective Decisions, Approvals & Implementation Record (Explicit User Approval — 2026-12-26)

Independent review of the Stage 3 implementation decided **`NOT ACCEPTED`** with findings `S3-01`–`S3-18` (17 confirmed in full or substance; `S3-12` partially confirmed with the reviewer's overstated portion documented; no finding dropped or renamed). Planning deliverables D1–D5 were recorded under `PLAN-W0-KMS-S3-REMEDIATION-001`. The D5 approval request file preserves its historical planning-time "awaiting approval" status; actual explicit user approval is recorded here and in the new corrective status note `.agent/tasks/evidence/w0-kms-stage3/corrective-implementation-status.md`.

| Decision / Record ID | Approved Decision | Status | Scope / Evidence |
| --- | --- | --- | --- |
| `PLAN-W0-KMS-S3-REMEDIATION-001` scope | Explicit user approval of corrective scope items `APR-CODE-01`–`03`, `APR-SQL-01`–`04` (including narrowly scoped Stage B `009` `internal_maintenance` durable pending/retry state, Option A), `APR-INFRA-01`, `APR-DOC-01`–`02`, `APR-FRZ-01`–`02`, `APR-USER-01` | **APPROVED — IMPLEMENTED IN WORKSPACE; STATIC CHECKS ONLY; RUNTIME NOT RUN/BLOCKED** | [corrective status note](../../.agent/tasks/evidence/w0-kms-stage3/corrective-implementation-status.md); `WP-01`/`WP-02`/`WP-05`/`WP-03`/`WP-04`/`WP-07` files updated; no commits/pushes. |
| `DEC-01` (`S3-01`) | Option 1 fresh-install order: **Stage A `007` → Stage B `001`–`007` → Stage A `008` → Stage B `008` → Stage B `009`**; phase-aware fail-closed runners; no edits to frozen `007` | Approved; implemented statically | `db/runner/migrate-stage-a.mjs`, `migrate-stage-b.mjs`; Docs 4.2–4.6/addendum; runtime execution `NOT RUN/BLOCKED`. |
| `DEC-02` (`S3-08`) | Reject client `scheduledAt` (`400`); server UTC now authoritative; deletion delay configurable with default `604800` and bounds | Approved; implemented statically | `infra/kms-local/config.mjs`, `lifecycle.mjs`, `server.mjs`, adapter/worker/tests, Compose `KMS_LOCAL_DELETION_DELAY_SECONDS: 604800`; runtime tests `NOT RUN`. |
| `DEC-03` (`S3-14`) | Uniform `403 KMS_ACCESS_DENIED` for unknown/disallowed key lookups; malformed percent-encoding `400`; default bind `127.0.0.1` with Compose override `0.0.0.0` | Approved; implemented statically | `infra/kms-local/server.mjs`, `config.mjs`, Compose, tests; runtime tests `NOT RUN`. |
| `DEC-04` (`S3-15`) | Option A — preserve E1b least privilege; duplicate provisioning registration is an explicit existence-only no-op with warning that stored public-key equality was not verified; adapter hardening | Approved; implemented statically | `scripts/provision-local-kms-verification-keys.mjs`, `packages/kms-adapter/src/local-http-client.ts`, tests/docs; runtime tests `NOT RUN`. |
| `DEC-05` (`S3-12`/`S3-17`) | Correct inaccurate runbook claim truthfully; extend actual four-function grant/owner/PUBLIC assertions and boundary tests; document the narrower confirmed `S3-12` scope | Approved; implemented statically | `db/audits/sql/002_kms_verifier_transition_contract.sql`, `tests/db-verification/migrations/008-kms-contract.test.sql`, Stage B `008`, Doc 4.4 v1.10; runtime audit/tests `NOT RUN/BLOCKED`. |
| `DEC-06` (`S3-03`) | Bound retries/backoff and use durable state-derived reconciliation within approved architecture; if new schema/functions required, stop for separate SQL/architecture approval | Superseded by explicit approval of `APR-SQL-04` Option A narrowly scoped Stage B `009` schema/functions | Stage B `009` + maintenance-worker durable pending/retry/reconciliation; runtime PG proof `NOT RUN/BLOCKED`. |
| `DEC-07` (`S3-18`) | Preserve untracked `session_history.json`; exclude it in `.gitignore`/`.dockerignore` only; never read/commit/move/delete it | Approved; implemented statically | Root `.gitignore`/`.dockerignore` exclusions only; file contents not read or modified. |
| `APR-SQL-04` | Prefix scope now explicitly approved as Option A: versioned Stage B `009` `009_db_chg_007_stage_b_maintenance_state.sql` (`DB-CHG-007-KMS` `1.1.0`) adding `internal_maintenance.kms_pending_operations`, RLS, 9 `app_owner`-owned hardened `SECURITY DEFINER` functions (`search_path = pg_catalog, pg_temp`), execute-only to `app_maintenance`, zero direct table DML/SELECT grants to `app_maintenance`/`app_runtime`/runtime roles, manifest entry 9, audit `003`, tests, addendum v1.4.10 | **APPROVED & IMPLEMENTED IN WORKSPACE; STATIC CHECKS ONLY; RUNTIME NOT RUN/BLOCKED** | Stage B `009` SHA-256 `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b`; manifest `9e238061...2aea48`; audit `003` `17b8a5c7...71dc8`; no direct runtime/grant weakening. |
| `APR-W0D2-01` | Receive/materialize verbatim approved `001`–`006` and update manifest entries 1–6 | **NOT AUTHORIZED — DEFERRED** | Authoritative source/provenance not provided; baseline SQL not reconstructed/fabricated; entries 1–6 remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; work stops at `W0-D2-baseline`. |
| `APR-RUN-01` / `WP-06` | Execute corrective runtime migrations/audits/containers/builds/tests and archive sanitized evidence | **NOT AUTHORIZED — NOT RUN/BLOCKED** | No migrations, audits, containers, builds, or test suites executed after corrective edits; prior Stage 3 `PASSED` logs predate corrections and are historical only. |
| Corrective document revisions (`APR-FRZ-01`/`APR-FRZ-02`) | Versioned Docs 4.2 v1.3, 4.3 v1.8, 4.4 v1.10, 4.5 v1.3, 4.6 v1.4; D1 scaffold v1.3 corrective record; KMS spec §22; DB addendum v1.4.10; CR-KMS/governance registers | Approved/frozen as corrective documentation under `APR-FRZ-01`/`APR-FRZ-02`; this doc freeze is **separate from Stage 3 acceptance** | Document approval/freeze does **not** accept Stage 3 implementation. Stage 3 implementation remains **NOT ACCEPTED**; runtime re-verification **NOT RUN/BLOCKED**; independent re-review required. Frozen `DB-CHG-007 v1.4.8` (`e99b6493...19bbb`), frozen `007` SQL, and `infra/redis/users.acl.template` untouched. |

**Current gate/status after corrective implementation:** Stage 3 implementation **NOT ACCEPTED**; W0-D1 **BLOCKED**; W0-D2 **NOT AUTHORIZED**; Wave 1 **NOT AUTHORIZED**; `P4-C06` **OPEN**; Final Gate 2 **PENDING**; corrective runtime re-verification **NOT RUN/BLOCKED**; independent re-review required. No commits/pushes; `session_history.json` preserved untouched.
