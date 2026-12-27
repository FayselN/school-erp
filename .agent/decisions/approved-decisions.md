# Approved Decisions

**SSOT:** [`docs/09-project-management/decision-log.md`](../../docs/09-project-management/decision-log.md), [`docs/03-system-architecture/phase-3-architecture-baseline.md`](../../docs/03-system-architecture/phase-3-architecture-baseline.md#8-architecture-decision-record-adr-register-docsadr-tc-009)  
**Last Updated:** 2026-12-26

## Stakeholder Decisions (`STK-DEC`)

- `STK-DEC-001`–`003`: Unified teacher identity; multi-duty single account; dynamic optional roles (Academic Coordinator, IT Support).
- `STK-DEC-004`: Platform Operator strictly separate from School Admin.
- `STK-DEC-006`–`007`: In-App + Telegram Bot API as v1 notification channels.
- `STK-DEC-008`: Interchangeable transaction verification adapter + manual fallback.
- `STK-DEC-009`: Internal Student ID separate from optional 16-digit Fayda FAN.
- `STK-DEC-010`: Data-driven Ethiopian 6-2-4 curriculum & grade-access templates.
- `STK-DEC-013`: Human-in-the-loop AI; zero profiling of minors under 16.
- `STK-DEC-014`: Separate deterministic workflow automation from generative AI.
- `STK-DEC-015`: Provider-agnostic AI/OCR adapter + mandatory PII protection.
- `STK-DEC-016`: Library Management deferred to v2.

## Reconciled Runtime & Governance Decisions (2026-12-23)

- **Node.js:** `22.12+ LTS` locked (reconciling stray `Node.js 26` text in raw `revision-3.3-part2`).
- **Flutter / Dart (`P4-C01`):** `Flutter 3.27+` minimum; `Flutter 3.50 / Dart 3.14` pinned target pending `.fvmrc`.
- **PostgreSQL Login Roles:** **10 `LOGIN NOINHERIT` roles** per Doc 4.4 v1.10 (corrective revision; incl. `svc_compliance_auditor_login` and Stage 3 E1b `svc_kms_registry_login` → `kms_registry_provisioner`; historical 9-role baseline superseded 2026-12-26).
- **Migration Lineage:** `DB-CHG-003` kept separate as base DDL; `DB-CHG-007 v1.4.8` builds on and modifies it.

## Wave 0 D1 Corrective Approvals (2026-12-24)

- `CR-W0D1-001`: Preserve host `.secrets/` `0700` and secret files `0600`; use root-only container startup wrapper copying required secrets into ephemeral service-owned tmpfs before privilege drop.
- `CR-W0D1-002`: Correct PG18 Compose volume mount to `/var/lib/postgresql`.
- `CR-W0D1-003`: Replace indefinite readiness polling in `scripts/verify-pg18-image.sh` with bounded health/termination-aware verification, diagnostics, non-zero failure, and cleanup.
- `W0-D1-DEF-001`: Defer `kms-local` Dockerfile/stub; do not fabricate; full Compose boot remains unverified until specified/implemented.
- Overall W0-D1 runtime acceptance remains **BLOCKED** (PG18/Redis/secret runtime PASSED; full Compose boot deferred/blocked; PgBouncer pool health blocked on W0-D2 roles). See `docs/09-project-management/decision-log.md` §6.
- **Historical status before Stage 2 decision:** On 2026-12-25 prior to the Stage 2 decision, `CR-W0D1-004` (D1 v1.3 corrective documentation/evidence sync) was **PENDING APPROVAL** and `W0-D1-PROP-001` was **PROPOSED — NOT APPROVED — NOT IMPLEMENTED**. `CR-W0D1-004` was later **SUPERSEDED** (2026-12-26) by `W0-D1-PROP-001` Revision R1 and `PLAN-W0-KMS-S3-001`; see the Stage 2 KMS approvals below for the superseding decision on `W0-D1-PROP-001` and `CR-KMS-001`–`CR-KMS-006`. Existing v1.2 approvals `CR-W0D1-001`–`003` and deferral `W0-D1-DEF-001` remain as recorded.

## Wave 0 KMS Stage 2 Approvals — Historical Documentation-Only / Pending-Implementation State (2026-12-25; superseded by Stage 3 execution + corrective record)

- **Historical explicit user decision (2026-12-25, session messages #342/#353):** `W0-D1-PROP-001` Revision R1 (`docs/05-implementation/kms-local-service-specification.proposed.md`) was approved as **Documentation Only**; implementation was separately unauthorized at that time. `W0-D1-DEF-001` was then in force as to implementation. Implementation later followed under Stage 3 authorization (`PLAN-W0-KMS-S3-001`, executed 2026-12-26) and was subsequently decided **NOT ACCEPTED** by independent review; corrective scope followed under `PLAN-W0-KMS-S3-REMEDIATION-001`.
- `CR-KMS-001` — historical **APPROVED — PENDING IMPLEMENTATION (Option A1)**: new versioned migration binding expected `requestId` and `responseStatus = 'SUCCEEDED'` to PostgreSQL KMS evidence verification/transitions; never edit frozen `DB-CHG-007 v1.4.8` in place. Now **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC-CHECKED ONLY; STAGE 3 NOT ACCEPTED; RUNTIME `NOT RUN/BLOCKED`**.
- `CR-KMS-002` — historical **APPROVED — PENDING IMPLEMENTATION (Option A)**: new versioned migration adding strict `kms_deletion_effective_at` guards to cancellation/reconciliation functions while preserving `ALREADY_CANCELLED` idempotency. Now **IMPLEMENTED UNDER STAGE 3 (Stage B `008` SQL); CORRECTIVE STATIC-CHECKED ONLY; STAGE 3 NOT ACCEPTED; RUNTIME `NOT RUN/BLOCKED`**.
- `CR-KMS-003` — historical **APPROVED — PENDING IMPLEMENTATION (Option E1b)**: `sec_trust_anchor_owner`-owned hardened `SECURITY DEFINER` provisioning functions + dedicated provisioning principal; preserve zero runtime/worker table privileges; update Doc 4.4/4.3/4.5. Now **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC-CHECKED ONLY; STAGE 3 NOT ACCEPTED; RUNTIME `NOT RUN/BLOCKED`**.
- `CR-KMS-004` — historical **APPROVED — PENDING IMPLEMENTATION (Option F1)**: authenticated local-only `GetPublicKey` with strict per-workload allowlists; never Redis, never private keys. Now **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC-CHECKED ONLY; STAGE 3 NOT ACCEPTED; RUNTIME `NOT RUN/BLOCKED`**.
- `CR-KMS-005` — historical **APPROVED — PENDING IMPLEMENTATION (Option A)**: request/failure TTL floors `305s`/`905s`, defaults `600s`/`1200s`, startup validation, fail-closed Redis, strict separation of worker failure envelopes from DB-verifiable evidence. Now **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC-CHECKED ONLY; STAGE 3 NOT ACCEPTED; RUNTIME `NOT RUN/BLOCKED`**.
- `CR-KMS-006` — historical **APPROVED — PENDING IMPLEMENTATION (Option D1)**: accept local-dev-only single-process co-location risk; enforce `KMS_ENV=local-dev-only` fail-closed; ban staging/production use; keep `P4-C06` open for Stage 4 proof. Now **IMPLEMENTED UNDER STAGE 3; CORRECTIVE STATIC-CHECKED ONLY; STAGE 3 NOT ACCEPTED; RUNTIME `NOT RUN/BLOCKED`; `P4-C06` OPEN**.
- **Stage 3 implementation authorization (historical 2026-12-25 state):** **NOT GRANTED at Stage 2.** Subsequently **GRANTED 2026-12-26** for exact `PLAN-W0-KMS-S3-001` scope and executed (see Stage 3 section below); `CR-W0D1-004` is **SUPERSEDED** (2026-12-26) by `W0-D1-PROP-001` R1 and `PLAN-W0-KMS-S3-001`; `W0-D1-OPEN-005` was resolved by the Stage 2 decision.

For `ADR-001`–`ADR-014` conditions, see the SSOT linked above.

## Wave 0 KMS Stage 3 Historical Execution (Authorized & Executed — 2026-12-26; independently reviewed NOT ACCEPTED)

- **Explicit user authorization (historical):** exact scope of `.agent/tasks/wave-0-kms-stage3-implementation-plan.md` (`PLAN-W0-KMS-S3-001`). Implementation and scoped verification executed under explicit user authorization: Stage A `008` + Stage B `008` migrations, bootstrap `003`/`004` (`svc_kms_registry_login` → `kms_registry_provisioner`, 10 logins), local-dev-only `infra/kms-local/` + Dockerfile/secret wiring, `packages/kms-adapter`, `packages/jcs-vectors`, `apps/kms-worker`, `apps/maintenance-worker`, tests, audits, and versioned Docs 4.2 v1.2 / 4.3 v1.7 / 4.4 v1.9 / 4.5 v1.2 / 4.6 v1.3 + `DB-CHG-007-v1.4.9-kms-addendum.md`; frozen `DB-CHG-007 v1.4.8` and `007` files untouched. Scoped historical evidence in `.agent/tasks/evidence/w0-kms-stage3/`: static/Stage 1 gates, install/build/lint/typecheck/unit, real Redis 7.4 ACL protocol 7/7, disposable PG 18 bootstrap/Stage A `007`→`008`/audit `001`/contract SQL/DB harness, and real E1b provisioning flow `PASSED` (predates corrective edits; historical only). Stage B `001`–`006` manifest entries remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; runner fails closed exit 2 before DB connection; Stage B `008` runtime execution, audit `002`, transition SQL assertions, tamper/competing-runner tests, real PostgreSQL-driver worker path, and full Compose/MinIO boot remain `BLOCKED`/`NOT RUN`.
- **Independent review decision (2026-12-26):** Stage 3 implementation **`NOT ACCEPTED`** with findings `S3-01`–`S3-18` (17 confirmed in full/substance; `S3-12` partially confirmed with reviewer overstatement documented).
- **Historical CR statuses after Stage 3 (superseded by corrective status below):** `CR-KMS-001` A1 — IMPLEMENTED (Stage A/B `008`); `CR-KMS-002` A — IMPLEMENTED in SQL; `CR-KMS-003` E1b — IMPLEMENTED; `CR-KMS-004` F1 — IMPLEMENTED; `CR-KMS-005` A — IMPLEMENTED; `CR-KMS-006` D1 — IMPLEMENTED, `P4-C06` OPEN.

## Wave 0 KMS Stage 3 Corrective Approvals & Implementation (Explicit User Approval — 2026-12-26, `PLAN-W0-KMS-S3-REMEDIATION-001`)

- **Explicit user approval:** corrective scope `APR-CODE-01`–`03`, `APR-SQL-01`–`04` (including narrowly scoped Stage B `009` durable `internal_maintenance` pending/retry state, **Option A**), `APR-INFRA-01`, `APR-DOC-01`–`02`, `APR-FRZ-01`–`02`, `APR-USER-01`; decisions `DEC-01` Option 1 sequence `Stage A 007 → Stage B 001–007 → Stage A 008 → Stage B 008 → Stage B 009`; `DEC-02` server UTC authoritative/client `scheduledAt` rejected `400`/delay default `604800`; `DEC-03` uniform `403`/malformed URI `400`/default bind `127.0.0.1` with Compose `0.0.0.0` override; `DEC-04` Option A existence-only duplicate no-op + warning + adapter hardening; `DEC-05` truthful Doc 4.4 wording + complete four-function assertions; `DEC-06` superseded by `APR-SQL-04` approval; `DEC-07` preserve/exclude `session_history.json` only. D5 file preserves its historical planning-time awaiting-approval wording; actual approval recorded in [corrective-implementation-status.md](../../.agent/tasks/evidence/w0-kms-stage3/corrective-implementation-status.md) and governance registers (`decision-log.md` §10, `approval-register.md` §4).
- **Corrective implementation status:** `WP-01`, `WP-02`, `WP-05`, `WP-03`, `WP-04`, `WP-07` implemented in workspace; **static verifier/syntax checks only**. Stage B `009` `009_db_chg_007_stage_b_maintenance_state.sql` (`DB-CHG-007-KMS` `1.1.0`, digest `f36cf725a25f4b0c02a8b294c7063de7b452fbbdd6c97ff1cf7e91b71831ba5b`) adds `internal_maintenance.kms_pending_operations`, RLS, nine `app_owner`-owned hardened `SECURITY DEFINER` functions (`search_path = pg_catalog, pg_temp`), execute-only to `app_maintenance`, zero direct table DML/SELECT grants to runtime roles; manifest `9e238061...2aea48`; audit `002` `3e1b57f6...91412`; audit `003` `17b8a5c7...71dc8`. Corrective Docs 4.2 v1.3 / 4.3 v1.8 / 4.4 v1.10 / 4.5 v1.3 / 4.6 v1.4, D1 v1.3 corrective record, KMS spec §22, addendum v1.4.10 (`a9cc6786...2049c`) approved/frozen under `APR-FRZ-01`/`APR-FRZ-02` as **documentation only** (separate from Stage 3 acceptance).
- **CR statuses after corrective implementation:** `CR-KMS-001`–`CR-KMS-006` — **IMPLEMENTED UNDER STAGE 3; CORRECTIVE HARDENING STATIC-CHECKED ONLY; STAGE 3 NOT ACCEPTED; RUNTIME `NOT RUN/BLOCKED`; INDEPENDENT RE-REVIEW REQUIRED** (`CR-KMS-006` `P4-C06` remains OPEN).
- **Not authorized / deferred:** `APR-W0D2-01` baseline SQL `001`–`006` recovery/materialization **NOT AUTHORIZED — DEFERRED** (source not provided; no reconstruction/fabrication; entries 1–6 remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`); `APR-RUN-01` runtime verification / `WP-06` **NOT AUTHORIZED — NOT RUN/BLOCKED**. Work stops at `W0-D2-baseline` before `WP-06`.
- **Status/gate snapshot:** Stage 3 implementation **NOT ACCEPTED**; independent re-review required; W0-D1 **BLOCKED**; W0-D2 **NOT AUTHORIZED**; Wave 1 **NOT AUTHORIZED**; `P4-C06` **OPEN**; Final Gate 2 **PENDING**.
- **Authorization boundaries preserved:** no commits/pushes; frozen `DB-CHG-007 v1.4.8` (SHA-256 `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb`), frozen Stage A/B `007` SQL, and `infra/redis/users.acl.template` untouched; no baseline SQL fabricated/reconstructed; `session_history.json` untouched/excluded only; no secret values printed.
