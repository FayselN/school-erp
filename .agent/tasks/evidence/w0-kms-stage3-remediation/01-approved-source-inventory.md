# Phase 1 Deliverable 1 — Approved Source Inventory

- **Plan / Task:** Option B replacement baseline for missing Stage B migrations `001`–`006` (Phase 1 read-only investigation)
- **Date:** 2026-12-26
- **Status:** **PHASE 1 READ-ONLY DISCOVERY — NO NEW DESIGN DECISIONS, NO SQL, NO MANIFEST/MIGRATION MODIFICATIONS**
- **Scope authority:** Explicit user Option B directive authorizing **Phase 1 only**; stop at Gate 1.
- **Authority order:** current user approval → approved/frozen baselines → `.agent/` derived summaries → agent inference.

> **Facts vs inference:** Every entry below was directly inspected in the repository during Phase 1. Statements labelled **FACT** are directly observed; items labelled **UNKNOWN** were not found and are not inferred. Derived `.agent/` notes are catalogued for traceability only and are **not** design authority.

---

## 1. Authoritative Approved / Frozen Baselines (SSOTs)

| # | Document | Version | Status | SHA-256 (if verified) | Phase 1 relevance |
|---|---|---|---|---|---|
| B1 | `docs/04-system-design/database/physical-database-design-and-migration.md` | Activity 3.2 v1.4.1 / `DB-CHG-002` | APPROVED — FROZEN | not hashed in Phase 1 | Global conventions (identifiers, timestamps, minor-unit money, tenant tables), privilege model, RLS, composite-FK register, financial integrity, outbox, `public.refresh_token_families`, `auth.resolve_tenant_membership`, `DB-CHG-002` canonical DDL (§13.1). **FACT:** does not contain complete executable base-table `CREATE TABLE` DDL for all Activity 3.2 tables; refers to Activity 3.2 v1.4 source. |
| B2 | `docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md` | `DB-CHG-003` v1.3.2 | APPROVED — FROZEN (superseded in part by `DB-CHG-007 v1.4.8`) | not hashed in Phase 1 | Admissions/finance alterations and new tables (`payment_reversals`, `payment_allocation_reversals`, `file_attachments`, `student_ledger_counters`, `school_student_code_counters`, `admission_operation_idempotency`, `internal_migrations.migration_batch_progress`). **FACT:** assumes Activity 3.2 v1.4 baseline tables exist; §3.2 contains placeholder/comment-only policy/trigger attachment instructions and references role `app_migrator`; not a complete executable script. |
| B3 | `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` | `DB-CHG-007` v1.4.8 | APPROVED — FROZEN | `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb` | Frozen Stage A `007` + Stage B `007` migration specification and verbatim SQL; defines prerequisites, fingerprints, audit contract. **UNMODIFIED.** |
| B4 | `docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md` | `DB-CHG-007` v1.4.10 corrective addendum | VERSIONED CORRECTIVE REVISION APPROVED UNDER `APR-FRZ-02` | `a9cc6786516aa6171d091b2cd209c80fdc54b008b3ad45c5495ea2520ab2049c` | Versioned Stage A `008`/Stage B `008`/Stage B `009` contract, `DEC-01` fresh-install order, manifest entries `001`–`009`, digests, §4A nine maintenance functions. |
| B5 | `docs/05-implementation/database-bootstrap-and-migration-runbook.md` | Doc 4.4 v1.10 | APPROVED — FROZEN under `APR-FRZ-01` (document status separate from Stage 3 **NOT ACCEPTED**) | not hashed in Phase 1 | Principals/roles, cluster bootstrap, manifest chain table, per-file transaction/lock model, Stage A/B commands, adoption exclusions, contract descriptions for Stage B `008`/`009`. |
| B6 | `docs/03-system-architecture/phase-3-architecture-baseline.md` | v1.2 | APPROVED — FROZEN (Gate 2 runtime PENDING) | not hashed in Phase 1 | Technology stack, modular monolith, cross-cutting architecture, ADR register; declares `DB-CHG-003` and `DB-CHG-007 v1.4.8` as supplementary artifacts. |
| B7 | `docs/05-implementation/phase-4-implementation-strategy.md` | v1.1 | APPROVED — FROZEN | not hashed in Phase 1 | Wave mapping: Wave 2 = `3.3.3` Part 3 v1.4.2, `DB-CHG-004`; Wave 3 = `3.3.3` Part 4 v1.1.2, `DB-CHG-006 v1.5.1`. **FACT:** does not map `DB-CHG-005` to a located approved spec. |
| B8 | `docs/01-requirements/functional-requirements.md` | v1.1 | APPROVED — FROZEN | not hashed in Phase 1 | `FR-ERP-001`–`010`, `FR-COL-001`–`009`, `FR-WF-001`–`006`, `FR-AI-001`–`009`, four-tier AI privacy model, MoSCoW. |
| B9 | `docs/01-requirements/non-functional-requirements.md` | v1.1 | APPROVED — FROZEN | not hashed in Phase 1 | `NFR-001`–`010` (incl. `NFR-001` no cross-module DB joins/direct repo imports; `NFR-002` async retry 3x + DLQ). |
| B10 | `docs/09-project-management/requirements-traceability-matrix.md` | RTM | APPROVED baseline (status as recorded) | not hashed in Phase 1 | Stakeholder decisions → requirements, use case → requirements summary, test traceability. |
| B11 | `docs/10-documentation-management/approval-register.md` | living register | authoritative approval record | not hashed in Phase 1 | Approved baseline list; explicit corrective approvals (`APR-*`, `DEC-01`–`DEC-07`); `APR-W0D2-01` deferred/not authorized; `APR-RUN-01`/`WP-06` not authorized; `P4-C06` OPEN; Final Gate 2 PENDING. |
| B12 | `docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md` | v1.3 | APPROVED — FROZEN | not hashed in Phase 1 | Domain/module map, logical entities per module (e.g., Module 1–11, collaboration/collaboration domains), business rules referenced by module notes. |
| B13 | `docs/04-system-design/backend/api-and-integration-specifications.md` | Activity 3.3.3 Pt 1 v1.4.7 | APPROVED — FROZEN | not hashed in Phase 1 | IAM/tenancy API, PostgreSQL-authoritative session validation, R7/R10 serialization, `__Host-` cookies. |
| B14 | `docs/04-system-design/backend/admissions-and-finance-api-spec.md` | Activity 3.3.3.3 / Pt 2 v1.3.2 | APPROVED — FROZEN | not hashed in Phase 1 | Admissions/finance API contracts tied to `DB-CHG-003` / `DB-CHG-007`. |

**Approved/frozen-but-not-located in Phase 1 (UNKNOWN):** complete end-to-end specifications for `DB-CHG-004`, `DB-CHG-005`, `DB-CHG-006` are **not present** under `docs/04-system-design/database/` (only B1–B4 exist there; no `*DB-CHG-004*`, `*DB-CHG-005*`, `*DB-CHG-006*` files anywhere under `docs/`). This is consistent with the existing recovery report. **No substitute specification is inferred.**

---

## 2. Approved Corrective / Governance Records (binding constraints for Option B)

| # | Artifact | Status / fact | Relevance |
|---|---|---|---|
| G1 | `.agent/tasks/evidence/w0-kms-stage3/corrective-implementation-status.md` | Corrective implementation status note; static checks only; Stage 3 **NOT ACCEPTED**; `APR-W0D2-01` deferred; `APR-RUN-01`/`WP-06` not authorized | Records explicit 2026-12-26 approvals and actual implemented state. |
| G2 | `.agent/tasks/evidence/w0-kms-stage3/corrective-baseline-impact-matrix.md` | Planning record; protected baselines; approval categories (`DOC`/`FRZ`/`SQL`/`CODE`/`INFRA`/`W0D2`/`RUN`/`USER`) | Defines no-go changes, e.g. never edit frozen `007` SQL or fabricate baseline SQL. |
| G3 | `.agent/tasks/evidence/w0-kms-stage3/corrective-baseline-sql-recovery-report.md` | `RECOVERY NOT COMPLETED — SOURCE NOT FOUND LOCALLY — W0-D2 NOT AUTHORIZED` | Existing evidence that `001`–`006` are absent from repo/Git/local archives; required W0-D2 recovery acceptance criteria. |
| G4 | `.agent/tasks/wave-0-kms-stage3-corrective-engineering-plan.md` | Planning record `PLAN-W0-KMS-S3-REMEDIATION-001` | Corrective plan context. |
| G5 | `.agent/tasks/wave-0-kms-stage3-implementation-plan.md` | Historical Stage 3 plan `PLAN-W0-KMS-S3-001` | Historical authorization; implementation independently reviewed NOT ACCEPTED. |
| G6 | `.agent/tasks/wave-0-d1-corrective-verification-report.md` | Current D1 runtime evidence note; W0-D1 acceptance `BLOCKED` | Historical/pre-corrective runtime evidence boundaries. |
| G7 | `.agent/decisions/approved-decisions.md`, `.agent/decisions/active-constraints.md` | Derived summaries of approved decisions/constraints | Derived; authoritative source is `docs/`. |
| G8 | `.agent/instructions/{database-rules,security-rules,change-control,coding-agent-role,implementation-rules,testing-and-verification,architecture-rules}.md` | Derived rules | Derived; used to follow repository rules. |
| G9 | `.agent/prompts/wave-0/00-...`, `02-database-foundation-and-verification.md` | Wave 0 prompts | Prompt context. |

**FACT (governance state):** no approved `DB-CHG-004`, `DB-CHG-005`, or `DB-CHG-006` change/specification record exists in `docs/10-documentation-management/approval-register.md`; `DB-CHG-004`/`006` appear only as future Wave 2/Wave 3 references and `DB-CHG-005` owner is not located.

---

## 3. Implementation Artifacts Inspected (Evidence Only — Not Design Authority)

| # | Artifact | Observed fact |
|---|---|---|
| I1 | `db/migrations/stage-b-app/manifest.json` | 9 entries contiguous (`001`–`009`); entries 1–6 `sha256:null` + `digest_status: BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; entries 7–9 have real digests; manifest SHA-256 `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48`. |
| I2 | `db/migrations/stage-b-app/007_db_chg_007_stage_b.sql` | Frozen/verbatim Stage B `007` (SHA-256 `838fdb9c...d279d`), creates `public.payment_allocation_batches`, alters allocation/idempotency, depends on six base tables and Stage A old 6-arg verifiers. |
| I3 | `db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql` | Stage B `008` (SHA-256 `82d99989...78daf0`), 7 post-lock checks, 4 transition functions, audit row `DB-CHG-007-KMS`/`1.0.0`. |
| I4 | `db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql` | Stage B `009` (SHA-256 `f36cf725...31ba5b`), `internal_maintenance.kms_pending_operations`, 9 functions, audit row `DB-CHG-007-KMS`/`1.1.0`. |
| I5 | `db/migrations/stage-a-security/007_db_chg_007_stage_a.sql` | Frozen Stage A `007` (SHA-256 `ca7d23ef...24aa5`), `auth.kms_evidence_verification_keys` + verifier functions + triggers. |
| I6 | `db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql` | Stage A `008` (SHA-256 `c6fd2a41...22aa1`), provisioning functions + new 8-arg verifier overloads; drops old overloads. |
| I7 | `db/bootstrap/001_extensions_and_schemas.sql`, `002_roles_and_privileges.sql`, `003_kms_registry_provisioner.sql`, `004_kms_registry_provisioner_login.sh` | Cluster bootstrap: schemas, role model, 10 logins, KMS registry provisioner. |
| I8 | `db/runner/migrate-stage-a.mjs`, `migrate-stage-b.mjs`, `adopt-legacy-baseline.mjs` | Phase-aware runners; `migrate-stage-b.mjs` requires `--phase stage-b-baseline|stage-b-008`, fails closed exit 2 on null digest; manifest validation; fingerprint detection. |
| I9 | `db/audits/run-audits.mjs`, `db/audits/sql/001`–`003` | Audit runner + KMS provisioner/verifier/maintenance-state contract audits. |
| I10 | `apps/maintenance-worker/src/db-transitions.ts`, `config.ts`, `reconciliation.ts`, `main.ts`; `apps/kms-worker/src/*`; `packages/kms-adapter/src/*`; `infra/kms-local/*` | Consumers relying on the nine Stage B `009` functions and KMS contract. |
| I11 | `tests/db-verification/migrations/008-kms-contract.test.sql` / `.mjs`; `tests/integration/kms-local/*`; `tests/integration/kms-protocol/*`; `tests/lint-boundaries/kms-isolation.test.mjs`; `scripts/verify-kms-stage3-static.mjs` | Verification assets; syntax/static only for corrective state; runtime not run. |
| I12 | `db/migrations/stage-b-app/001`–`006` | **ABSENT — no such files exist.** |

---

## 4. Derived `.agent/` Records Reviewed

- `AGENTS.md`, `.agent/README.md`, `.agent/context/*`, `.agent/decisions/*`, `.agent/instructions/*`, `.agent/modules/*`, `.agent/references/wave-0-reference.md`, `.agent/tasks/{current-deliverable,current-wave,implementation-status,task-registry}.yaml`.
- `.agent/modules/attendance.md` and `.agent/modules/academics.md` record Wave 2 → `DB-CHG-004` (`3.3.3` Part 3 v1.4.2); `.agent/modules/communication.md` records Wave 3 → `DB-CHG-006` (`3.3.3` Part 4 v1.1.2); `.agent/context/database-overview.md` records lineage `DB-CHG-002 → DB-CHG-003 → DB-CHG-004–006 → DB-CHG-007 v1.4.8`.
- **FACT:** these notes assert existence/ownership of `DB-CHG-004`/`005`/`006` but provide no approved source documents or SQL; they are non-authoritative summaries.

---

## 5. Summary of Source Availability (Facts)

| Baseline needed by manifest | Approved source located? | SQL file located? | Approved digest known? |
|---|---|---|---|
| Entry 1 `ACT-3.2 / 1.4.0` | **NO** (Activity 3.2 v1.4.1 partial design doc B1 only; no complete executable DDL; no v1.4.0 artifact) | **NO** | **NO** |
| Entry 2 `DB-CHG-002 / 1.0.0` | **PARTIAL** (B1 §13.1 canonical `refresh_token_families` + membership function, but not complete executable baseline file) | **NO** | **NO** |
| Entry 3 `DB-CHG-003 / 1.0.0` | **PARTIAL** (B2 §3.2 DDL has placeholders/comment instructions and undefined `app_migrator`; assumes Activity 3.2 tables) | **NO** | **NO** |
| Entry 4 `DB-CHG-004 / 1.0.0` | **NO** (only Wave 2 reference / module note) | **NO** | **NO** |
| Entry 5 `DB-CHG-005 / 1.0.0` | **NO** (not located at all) | **NO** | **NO** |
| Entry 6 `DB-CHG-006 / 1.5.1` | **NO** (only Wave 3 reference; spec `v1.5.1` named but not present) | **NO** | **NO** |

**Conclusion (fact):** the approved-source inventory cannot supply verbatim baseline SQL/digests for any of entries 1–6. This is the P1 blocker (`BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`). No source was fabricated, reconstructed, or inferred.
