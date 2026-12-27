# `.agent/` — Coding-Agent Governance & Execution Workspace

**Project:** AI-Powered Multi-Tenant School Management, Collaboration, Knowledge Management & Intelligent Workflow Automation Platform  
**Status:** Active (Derived from Approved Phases 1–4 & Wave 0 Deliverable 1 Baselines)  
**Last Updated:** 2026-12-26

> **Authority Rule:** Approved project documents under [`docs/`](../docs/10-documentation-management/documentation-index.md) are the Single Source of Truth. `.agent/` contains derived summaries, operational rules, prompts, and templates — it **cannot silently override** an approved baseline. See [`AGENTS.md`](../AGENTS.md).

## Reading Order (Before Any Task)

1. [`AGENTS.md`](../AGENTS.md) — Repository authority order and ask-before-change protocol.
2. This file (`.agent/README.md`).
3. Relevant rules under `instructions/` (always read `security-rules.md` and `implementation-rules.md`).
4. Relevant system summaries under `context/`, `modules/`, and `decisions/`.
5. References under `references/` for links back to authoritative `docs/` SSOTs.
6. Active state in `tasks/` (`current-wave.md`, `current-deliverable.md`, `task-registry.yaml`).
7. The active prompt under `prompts/wave-0/`.

## Directory Layout

| Directory | Purpose |
| --- | --- |
| `instructions/` | Binding execution, architecture, security, DB, coding, testing, and change-control rules. |
| `context/` | Concise derived summaries of vision, scope, stack, architecture, modules, DB, API, security, and infra. |
| `tasks/` | Current wave/deliverable state, implementation status, YAML registry, and completed task log. |
| `prompts/` | Sequential, gate-checked coding-agent prompts starting with Wave 0. |
| `modules/` | Focused per-module notes for Wave 0–3 core domains. |
| `decisions/` | Approved decisions, active constraints, deferred items, and proposed change queue. |
| `references/` | Quick jump-tables linking `.agent/` back to authoritative `docs/` files + skill governance. |
| `templates/` | Standard Markdown templates for tasks, verification reports, technical issues, and change requests. |

## Current Project Gate State

- **Phases 1–3 & Phase 4 (Docs 4.1–4.6):** APPROVED — FROZEN; corrective Docs 4.2 v1.3 / 4.3 v1.8 / 4.4 v1.10 / 4.5 v1.3 / 4.6 v1.4 approved/frozen under `APR-FRZ-01` as corrective documentation (document freeze is **separate from Stage 3 acceptance**)
- **Wave 0 Deliverable 1:** v1.2 APPROVED — FINAL; v1.3 corrective implementation-of-record APPROVED under `APR-FRZ-01`; `CR-W0D1-004` **SUPERSEDED**; `W0-D1-PROP-001` R1 + `CR-KMS-001`–`CR-KMS-006` Stage 3 implementation was independently reviewed and decided **`NOT ACCEPTED`** (`S3-01`–`S3-18`; `S3-12` partially confirmed/overstated); corrective scope `PLAN-W0-KMS-S3-REMEDIATION-001` explicitly approved (including `APR-SQL-04` Option A narrowly scoped Stage B `009`, `APR-FRZ-01`/`APR-FRZ-02`, `DEC-01`–`DEC-07`) and **implemented in workspace (`WP-01`–`WP-05`, `WP-07`) with static checks only**; Stage 3 implementation **NOT ACCEPTED**, corrective runtime re-verification **`NOT RUN/BLOCKED`** (`APR-RUN-01`/`WP-06` not authorized); normal/historical PG18 verification with real Ed25519 checks and failure-path tests `PASSED` (historical, predates corrections); historical Redis/secret-isolation runtime `PASSED`; MinIO image pull `FAILED`/`BLOCKED` (upstream repository/image availability; runtime checks `NOT RUN`); full Compose boot `DEFERRED`/`NOT RUN`; overall W0-D1 runtime acceptance **`BLOCKED`**
- **Wave 0 — Foundation & Database Verification:** AUTHORIZED (W0-D1 runtime/acceptance `BLOCKED`; Stage 3 corrective static checks only — Stage 3 implementation NOT ACCEPTED; historical Stage 3 scoped KMS/DB/Redis verification `PASSED` predates corrections; Stage B baseline `001`–`006` P1 blocker (`APR-W0D2-01` deferred/not authorized) and full Compose/MinIO remain `BLOCKED`/`NOT RUN`; W0-D2 baseline materialization, full Stage B chain, and Wave 1 remain `NOT RUN`/`NOT AUTHORIZED`)
- **Final Gate 2 — Runtime Verification:** **PENDING** (closes at Wave 4 only; `P4-C06` OPEN)

## Stage 3 KMS Historical Execution Record (2026-12-26, `PLAN-W0-KMS-S3-001`)

**Stage 3 KMS Implementation (2026-12-26, historical record; predates corrective edits):** implementation and scoped verification executed under explicit user authorization: Stage A `008` + Stage B `008` migrations, bootstrap `003`/`004` (`svc_kms_registry_login` → `kms_registry_provisioner`, 10 logins), local-dev-only `infra/kms-local/` + Dockerfile/secret wiring, `packages/kms-adapter`, `packages/jcs-vectors`, `apps/kms-worker`, `apps/maintenance-worker`, tests, audits, and versioned Docs 4.2 v1.2 / 4.3 v1.7 / 4.4 v1.9 / 4.5 v1.2 / 4.6 v1.3 + `DB-CHG-007-v1.4.9-kms-addendum.md`; frozen `DB-CHG-007 v1.4.8` and `007` files untouched. Scoped evidence in `.agent/tasks/evidence/w0-kms-stage3/`: static/Stage 1 gates, install/build/lint/typecheck/unit, real Redis 7.4 ACL protocol 7/7, disposable PG 18 bootstrap/Stage A `007`→`008`/audit `001`/contract SQL/DB harness, and real E1b provisioning flow `PASSED`. Stage B `001`–`006` manifest entries remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; runner fails closed exit 2 before DB connection; Stage B `008` runtime execution, audit `002`, transition SQL assertions, tamper/competing-runner tests, real PostgreSQL-driver worker path, and full Compose/MinIO boot remain `BLOCKED`/`NOT RUN`. `P4-C06` stays **OPEN**; Final Gate 2 remains **PENDING**; W0-D1 acceptance remains **BLOCKED**. Independent review subsequently decided Stage 3 **NOT ACCEPTED** (`S3-01`–`S3-18`; `S3-12` partially confirmed). No commits/pushes.

## Stage 3 Corrective Implementation Record (2026-12-26, `PLAN-W0-KMS-S3-REMEDIATION-001`) — Current

Independent review of Stage 3 decided **`NOT ACCEPTED`**. User explicitly approved corrective scope `APR-CODE-01`–`03`, `APR-SQL-01`–`04` (including narrowly scoped Stage B `009` durable `internal_maintenance` state, Option A), `APR-INFRA-01`, `APR-DOC-01`–`02`, `APR-FRZ-01`–`02`, `APR-USER-01`, and `DEC-01`–`DEC-07` (D5 preserved as historical planning-time request; actual approval in [corrective-implementation-status.md](tasks/evidence/w0-kms-stage3/corrective-implementation-status.md)). `WP-01`, `WP-02`, `WP-05`, `WP-03`, `WP-04`, and `WP-07` are implemented in workspace files with **static verifier/syntax checks only**. Corrective docs approved/frozen under `APR-FRZ-01`/`APR-FRZ-02`: Docs 4.2 v1.3, 4.3 v1.8, 4.4 v1.10, 4.5 v1.3, 4.6 v1.4, D1 scaffold v1.3, KMS spec §22, addendum v1.4.10, governance/registers — document approval/freeze is **separate from Stage 3 acceptance**. **Stage 3 implementation remains NOT ACCEPTED**; corrective runtime re-verification `NOT RUN/BLOCKED` (`APR-RUN-01`/`WP-06` not authorized); `APR-W0D2-01` baseline SQL `001`–`006` deferred/not authorized (no reconstruction; entries 1–6 remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`); work stopped at `W0-D2-baseline` before `WP-06`. W0-D1 **BLOCKED**; W0-D2 **NOT AUTHORIZED**; Wave 1 **NOT AUTHORIZED**; `P4-C06` **OPEN**; Final Gate 2 **PENDING**; independent re-review required. Frozen `DB-CHG-007 v1.4.8`, frozen `007` SQL, and `infra/redis/users.acl.template` untouched; `session_history.json` preserved/excluded only; no commits/pushes.

Plan: `.agent/tasks/wave-0-kms-stage3-implementation-plan.md` (historical) and `.agent/tasks/wave-0-kms-stage3-corrective-engineering-plan.md`; addendum: `docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md` (v1.4.10).
