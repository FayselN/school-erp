# 006 — DB-CHG-006 Knowledge Base, AI, Reporting & Storage Object Versions (Option B IoR Replacement Baseline)

> **STATUS: `PROPOSED — PENDING APPROVAL` (Phase 2 documentation/specification only; no `.sql` file, manifest digest change, migration execution, or runtime claim is authorized).**

> **S5 Conditional Revision Notice (2026-12-27):** Checkpoint 1 decision for Batch H (Report 27) conditionally approved the proposed `006` schema direction (`H1`), recorded `H2-1`, and approved the **`R-03`** lifecycle-guard direction plus the **`H3`** design direction for a narrow compliance-only function pending exact signature/owner/ACL/audit/validation contract. `R-03` extends enforcement to `INSERT`, `UPDATE`, and `DELETE`; uses an owner-controlled storage registration function; restricts direct runtime/worker insertion; enforces valid initial storage lifecycle state; and prevents unauthorized `legal_hold`/`retention_until`/`object_lock_mode` changes. Vector/`pgvector` work remains the separate Batch C prerequisite (`B-01`; `B-PERF-01` benchmark open); `1536` is **not** approved as final dimension and HNSW parameters are **not** validated. This remains a **proposed** specification: it is **not** Gate 2 approval, Runbook v1.11 approval, `AUTH-01`, `AUTH-02`, or Stage 3 acceptance. Required owner confirmations (`B-DOM-04`, `B-COMP-02`, `B-SEC-04`, `B-DB-02`; plus separate `B-INFRA-01`/`B-PERF-01` for Batch C) remain **PENDING / NOT OBTAINED**.

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Baseline Slot:** Stage B manifest seq `6` — `db/migrations/stage-b-app/006_db_chg_006.sql`  
**Manifest Identity:** `DB-CHG-006` / `1.5.1`  
**Predecessor:** `DB-CHG-005` / `1.0.0` (`FP_DB_CHG_005`)  
**Fingerprints:** `FP_DB_CHG_005` → `FP_DB_CHG_006`  
**Domain / Wave:** Wave 3 — Knowledge Management (Module 12), AI Intelligence & Assistant (Module 13), Reporting/Analytics/Compliance (Module 18), Storage object-version lifecycle (`storage_object_versions`)  
**Date:** 2026-12-26

---

## 1. Provenance and Lineage (Option B IoR Replacement Baseline)

- **Option B Implementation-of-Record (IoR) Replacement Baseline** under approved `MD-01`/`MD-02`/`MD-08`; **not** recovered historical frozen SQL bytes.
- Reuses manifest slot `6`, file name `006_db_chg_006.sql`, identity `DB-CHG-006` / `1.5.1`, predecessor `DB-CHG-005` / `1.0.0`, and fingerprints `FP_DB_CHG_005` → `FP_DB_CHG_006`.
- Historical frozen bytes are unavailable (`manifest.json` entry 6 `sha256: null`, `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`).
- **Approved conflict resolution honored (`MD-08`):** `006` owns Knowledge Base, AI (`pgvector` `document_chunk_indexes` + `document_acls`), Reporting jobs/compliance exports, and `storage_object_versions`. Collaboration, workflow/approvals, notifications, transport, and facilities are owned by `005` under `MD-08` (resolving the conflicting derived `.agent/modules/communication.md` mapping).
- **Approved guardrail honored:** `FRESH_DB_CHG_003` still applies — `006` must not create any of the five forbidden closure/hold/signing objects listed in §8. No SQL file, manifest change, or migration execution occurs in Phase 2.
- **Authority gap stated explicitly:** No APPROVED — FROZEN `DB-CHG-006` schema or Part 4 API spec was located in `docs/` or `.agent/`. Approved sources fix entity names, composite FKs for `document_versions`/`document_chunk_indexes`/`document_acls`/`notification_delivery_logs`, the exactly-one-of `DocumentACL` rule, two-stage AI authorization (`BR-015`), reporting read-only rule (`BR-014`), storage lifecycle guards, and `pgvector` usage. Concrete column sets, enums, checks, trigger bodies, index names, and quotas below are **proposed for Gate 2 approval**.

### 1.1 Authoritative Sources Consulted

- `docs/04-system-design/database/physical-database-design-and-migration.md` v1.4.1 — §6.4 composite FK register (Knowledge/AI rows), §11 AI document authorization, §4–§5 privilege/RLS conventions.
- `docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md` v1.3 — Modules 12, 13, 18 entities; `BR-014`, `BR-015`, `BR-016`; 4-tier AI privacy model (`FR-AI-009`).
- `docs/03-system-architecture/phase-3-architecture-baseline.md` v1.2 — `pgvector`, `ADR-002`, §7.4 reporting read-only, §7.3 external isolation, object storage abstraction `ADR-010`.
- `docs/01-requirements/functional-requirements.md` v1.1 — `FR-AI-001`–`FR-AI-009`, `FR-WF-006`, `FR-ERP-010`, 4-tier privacy model.
- `docs/04-system-design/backend/api-and-integration-specifications.md` v1.4.7 — §10.3 object storage, §11 AI/OCR integration, §12 real-time.
- `docs/04-system-design/infrastructure/external-integrations-and-operations.md` v1.0 — AI/OCR adapters, object storage controls, outbox/queue.
- `docs/05-implementation/phase-4-implementation-strategy.md` v1.1 — Wave 3 scope (`3.3.3 Part 4 v1.1.2`, `3.3.4 / DB-CHG-006 v1.5.1`), `storage_object_versions` lifecycle guards.
- `docs/06-testing/verification-and-test-harness-plan.md` v1.3 — `P4-ST1`–`P4-ST8`, `P4-ALIGN-ST1`, `INT-ST1`–`INT-ST46`.
- Proposed replacement specs `001-activity-3-2-base.proposed.md`, `003-db-chg-003-admissions-finance.proposed.md`, `004-db-chg-004-academics-attendance.proposed.md`, `005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md` for prerequisite table/key names.
- `db/bootstrap/001_extensions_and_schemas.sql`, `db/bootstrap/002_roles_and_privileges.sql`, `db/runner/migrate-stage-b.mjs`, `db/migrations/stage-b-app/manifest.json`.

---

## 2. Execution Contract (Specification — NOT EXECUTED)

When later materialized and authorized under separate `APR-W0D2-01`:

1. `BEGIN; SET LOCAL ROLE app_owner; SET LOCAL lock_timeout = '10s'; SET LOCAL statement_timeout = '5min';`
2. `SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock', 0));`
3. Assert `session_user = 'svc_migrator_login'` and `current_user = 'app_owner'`.
4. Post-lock revalidation (fail closed `42501`/`23514`/`42P01`):
   - `internal_migrations.migration_audit_logs` exists, owned by `app_owner`; latest committed row is exactly `DB-CHG-005` / `1.0.0` with `metadata_jsonb->>'post_fingerprint' = 'FP_DB_CHG_005'`; no `DB-CHG-006` row exists.
   - Stage B `001`–`005` prerequisite tables exist and are owned by `app_owner`: `school_tenants`, `tenant_memberships`, `tenant_roles`, `departments`, `staff_profiles`, `file_attachments`, `outbox_events`, `background_jobs`, `approval_requests`, `notifications`, `notification_delivery_logs`, and `internal_migrations.migration_batch_progress`.
   - `auth` schema owner is `sec_trust_anchor_owner`; `006` makes no changes in `auth`.
   - No `DB-CHG-006` target objects pre-exist (all tables/functions/triggers/helpers in §§4–7; no pre-existing `vector` columns/indexes on these tables).
   - **Vector extension prerequisite (blocking; `B-01` / Batch C `C-1` separate prerequisite — do not claim readiness):** before any DDL or audit-row insertion, assert `SELECT to_regtype('vector') IS NOT NULL` and that the `vector` extension is installed in the target database. `CREATE EXTENSION vector` is a bootstrap/superuser responsibility (not an `app_owner` migration privilege); current `db/bootstrap/001_extensions_and_schemas.sql` and `infra/docker/postgres18-pgsodium.Dockerfile` install only `pgsodium` and `pgaudit`, with zero `pgvector` references. **Batch C `C-1` conditionally approved direction:** a **separate versioned PostgreSQL 18 image/bootstrap prerequisite change** must (a) identify and review the exact approved `pgvector` extension package/version in the PostgreSQL 18 image, (b) install extension `vector` in the target database via superuser-only `CREATE EXTENSION vector`, (c) leave the embedding dimension used in `document_chunk_indexes.embedding vector(<dimension>)` dependent on the `ADR-002` target-host benchmark evidence (currently `1536` only as an unapproved placeholder; not final), and (d) record `ADR-002` benchmark evidence comparing filtered HNSW (`vector_cosine_ops`) vs IVFFlat under tenant-filtered (`school_id`, published/non-deleted, live ACL join) query plans, including parameter choices and representative p95 latency/recall evidence against the approved targets (50 schools/50,000 students/500 concurrent users, p95 ≤ 500 ms; async trigger p95 ≤ 300 ms). **`B-INFRA-01`** and **`B-PERF-01`** remain pending/blocked until the image/bootstrap change and actual benchmark artifact exist. If `vector` is absent, dimension/extension/operator-class/index contract is unapproved, or benchmark evidence is missing, `006` must abort fail-closed (`42704`/`23514`) before any DDL/audit row and remains blocked until those approvals exist (see §9).
   - The five `FRESH_DB_CHG_003` forbidden objects remain absent (frozen `007` has not run yet).
   - No `app_migrator` role or `auth_lookup_owner` grants exist (`MD-03`, `MD-04`).
5. Apply DDL in dependency order (§§4–7): knowledge tables → AI tables → `storage_object_versions` → reporting tables (FKs to storage) → triggers/functions → ownership/grants/RLS.
6. Insert exactly one atomic audit row (§8) and `COMMIT;`.

Any failed assertion aborts the whole transaction with no partial DDL and no audit row. `006` is a fresh-install baseline path; it does not backfill non-empty legacy knowledge/AI/reporting tables (those require separately approved staged migration procedures).

---

## 3. Global Table/Object Rules Applied by `006`

- **Schema/owner:** all `public.*` tables/functions/triggers owned by `app_owner`; no object created/changed in `auth` or `internal_migrations`. `pgvector` extension object is owned by bootstrap/superuser, not `app_owner`.
- **Identifiers/timestamps:** entity PKs `UUID PRIMARY KEY DEFAULT uuidv7()`; `TIMESTAMPTZ` UTC; AI cost quota stored as `BIGINT` micro-units (no floating point); vectors stored as `vector(<dimension>)` with dimension fixed at materialization after Gate 2 benchmark.
- **Tenant isolation:** every tenant table carries `school_id UUID NOT NULL REFERENCES public.school_tenants(id) ON DELETE RESTRICT` and defines `UNIQUE (school_id, id)` unless composite PK stated. Tenant-to-tenant relationships use composite `(school_id, target_id)` FKs; global `users.id`/`school_tenants.id` are the only single-column exceptions.
- **RLS:** `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY` on every tenant table with fail-closed predicate:
  `school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`.
  Policies: `pol_<table>_runtime_select FOR SELECT TO app_runtime USING (pred)`; explicit per-operation runtime policies where direct DML is proposed; `pol_<table>_owner_controlled FOR ALL TO app_owner USING (pred) WITH CHECK (pred)` (Batch A conditionally approved owner-policy direction, prerequisite; no `USING (true)`, no `BYPASSRLS`, no `app_controlled_writer` alternative approved); `pol_<table>_auditor_select FOR SELECT TO sec_compliance_auditor USING (pred)` where audit access is proposed. Worker policies are explicit least-privilege paths (derived-index worker and storage lifecycle worker) as defined in §6.
- **AI/reporting security rule:** `document_acls` is the single authoritative ACL source; `document_chunk_indexes` is derived and never an authorization authority. Retrieval must join chunks to `knowledge_documents` with `status = 'PUBLISHED'`, `deleted_at IS NULL`, and revalidate `document_acls` (`BR-015`). Module 18 reporting objects never write to or duplicate authoritative business tables (`BR-014`); report/export rows are job/package metadata only.
- **Storage lifecycle security (`R-03`, Batch H conditionally approved direction):** `storage_object_versions` inserts only through the owner-controlled registration function (`public.register_storage_object_version(...)`, exact signature/ACL/body contract at Gate 2; no direct runtime/worker `INSERT`), always producing a valid initial `STAGED` row with NULL verification/archive/deletion timestamps, `legal_hold = FALSE`, and NULL `retention_until`/`object_lock_mode`. `BEFORE INSERT OR UPDATE OR DELETE` trigger enforcement rejects invalid/unauthorized inserts/deletes and protects `legal_hold`/`retention_until`/`object_lock_mode` from runtime/worker/unauthorized changes. `H3` narrow compliance-only function design direction approved pending exact signature/owner/ACL/audit/validation contract; compliance capability is never granted to runtime/worker roles.
- **Append-only helper:** `public.prevent_append_only_mutation()` inherited from `001` is reused unchanged.
- **No secrets in config:** adapter/provider credentials are never stored in table columns; only non-secret references/config are allowed.

---

## 4. New Tables — Concrete Proposed DDL Contracts

All package columns below are **NOT NULL by default**. For brevity, table-row shorthand omits per-column nullable markers in several rows; the **authoritative nullable-column register below** lists every column that is nullable in the concrete DDL contract. SQL authoring must follow this register exactly and fail closed (do not guess) if a column is neither listed nullable nor `NOT NULL`. Every table includes `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` and, where mutable, `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`. `version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1)` is included where listed.

**Nullable-column register (proposed exact contract; any addition/removal is a Gate 2 decision):**

| Table | Nullable columns (all other columns NOT NULL) |
|---|---|
| `public.knowledge_documents` | `description`, `current_version_id`, `published_at`, `archived_at`, `deleted_at` |
| `public.document_versions` | none (all columns including `file_attachment_id` proposed NOT NULL) |
| `public.document_acls` | `tenant_role_id`, `department_id`, `membership_id` |
| `public.ocr_ingestion_jobs` | `extracted_text`, `error_code`, `reviewed_by_membership_id`, `reviewed_at` |
| `public.document_chunk_indexes` | none |
| `public.ai_sessions` | `title`, `last_activity_at` |
| `public.ai_interaction_logs` | `session_id`, `model_provider`, `model_id`, `prompt_hash`, `error_code` |
| `public.ai_quota_usage` | `membership_id`, `requests_limit`, `tokens_limit`, `cost_limit_micros` |
| `public.ai_approval_drafts` | `source_session_id`, `source_interaction_id`, `confirmed_by_membership_id`, `confirmed_at` |
| `public.storage_object_versions` | `object_lock_mode`, `retention_until`, `verified_at`, `archived_at`, `deleted_at`, `created_by_membership_id` *(nullable for worker/system-created objects; confirm Gate 2)* |
| `public.report_definitions` | `description` |
| `public.export_templates` | none |
| `public.report_access_policies` | `tenant_role_id`, `membership_id` |
| `public.scheduled_report_configs` | `export_template_id`, `next_run_at`, `last_run_at` |
| `public.report_generation_jobs` | `export_template_id`, `scheduled_config_id`, `requested_by_membership_id`, `output_storage_object_version_id`, `error_code`, `started_at`, `completed_at` |
| `public.report_execution_history` | `row_count`, `error_code`, `completed_at` |
| `public.compliance_export_packages` | `period_start`, `period_end`, `storage_object_version_id`, `checksum_sha256`, `generated_by_membership_id`, `generated_at`, `delivered_at` |

### 4.1 Knowledge Management (Module 12)

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.knowledge_documents` | `id UUID PK`; `school_id`; `title TEXT NOT NULL CHECK (btrim(title) <> '')`; `description TEXT`; `document_type TEXT NOT NULL CHECK (document_type IN ('POLICY','HANDBOOK','CALENDAR','SYLLABUS','CURRICULUM','GUIDELINE','OTHER'))`; `status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (status IN ('PENDING_REVIEW','PUBLISHED','ARCHIVED','DELETED'))`; `current_version_id UUID` *(nullable; FK added after `document_versions`)*; `owner_membership_id`; `published_at TIMESTAMPTZ`; `archived_at TIMESTAMPTZ`; `deleted_at TIMESTAMPTZ`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_kd_owner (school_id, owner_membership_id) → public.tenant_memberships(school_id, id) ON DELETE RESTRICT`; circular `fk_kd_current_version FOREIGN KEY (school_id, current_version_id) REFERENCES public.document_versions (school_id, id) MATCH SIMPLE` added after `document_versions` creation. CHECK `chk_kd_status_shape`: `(status = 'PENDING_REVIEW' AND published_at IS NULL AND archived_at IS NULL AND deleted_at IS NULL) OR (status = 'PUBLISHED' AND published_at IS NOT NULL AND archived_at IS NULL AND deleted_at IS NULL) OR (status = 'ARCHIVED' AND published_at IS NOT NULL AND archived_at IS NOT NULL AND deleted_at IS NULL) OR (status = 'DELETED' AND deleted_at IS NOT NULL)`. Indexes `(school_id, status, published_at DESC)`, `(school_id, document_type)`. |
| `public.document_versions` *(append-only content)* | `id UUID PK`; `school_id`; `document_id`; `version_number INTEGER NOT NULL CHECK (version_number >= 1)`; `file_attachment_id UUID`; `mime_type TEXT NOT NULL`; `checksum_sha256 TEXT NOT NULL CHECK (checksum_sha256 ~ '^[0-9a-f]{64}$')`; `uploaded_by_membership_id`; `source TEXT NOT NULL DEFAULT 'UPLOAD' CHECK (source IN ('UPLOAD','OCR','GENERATED'))`; `created_at`. `UNIQUE (school_id, id)`; `UNIQUE (school_id, document_id, version_number)`. FKs: `fk_dv_document (school_id, document_id) → public.knowledge_documents(school_id, id) ON DELETE RESTRICT`; `fk_dv_attachment (school_id, file_attachment_id) → public.file_attachments(school_id, id)`; `fk_dv_uploader (school_id, uploaded_by_membership_id) → public.tenant_memberships(school_id, id)`. Append-only bindings in §5; index `(school_id, document_id, version_number DESC)`. |
| `public.document_acls` | `id UUID PK`; `school_id`; `document_id`; `tenant_role_id UUID` *(nullable)*; `department_id UUID` *(nullable)*; `membership_id UUID` *(nullable)*; `access_level TEXT NOT NULL DEFAULT 'READ' CHECK (access_level IN ('READ','READ_EXPORT'))`; `created_by_membership_id`; `created_at`; `updated_at`. `UNIQUE (school_id, id)`. **Exactly-one-of constraint:** `CONSTRAINT chk_da_single_subject CHECK (((tenant_role_id IS NOT NULL)::int + (department_id IS NOT NULL)::int + (membership_id IS NOT NULL)::int) = 1)`. Composite FKs per physical §6.4: `fk_da_document (school_id, document_id) → public.knowledge_documents(school_id, id) ON DELETE RESTRICT`; `fk_da_role (school_id, tenant_role_id) → public.tenant_roles(school_id, id) MATCH SIMPLE ON DELETE RESTRICT`; `fk_da_department (school_id, department_id) → public.departments(school_id, id) MATCH SIMPLE ON DELETE RESTRICT`; `fk_da_membership (school_id, membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE ON DELETE RESTRICT`; `fk_da_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. Uniqueness `CONSTRAINT uq_da_subject UNIQUE NULLS NOT DISTINCT (school_id, document_id, tenant_role_id, department_id, membership_id, access_level)`; indexes `(school_id, document_id)`, `(school_id, tenant_role_id) WHERE tenant_role_id IS NOT NULL`, `(school_id, department_id) WHERE department_id IS NOT NULL`, `(school_id, membership_id) WHERE membership_id IS NOT NULL`. Live ACL revalidated before any LLM invocation (`BR-015`). |
| `public.ocr_ingestion_jobs` | `id UUID PK`; `school_id`; `document_id`; `document_version_id`; `provider_code TEXT NOT NULL`; `status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','PROCESSING','COMPLETED','FAILED'))`; `review_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (review_status IN ('PENDING','APPROVED','REJECTED'))`; `extracted_text TEXT` *(nullable; untrusted OCR data until reviewed)*; `error_code TEXT`; `attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0)`; `max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 20)`; `reviewed_by_membership_id UUID`; `reviewed_at TIMESTAMPTZ`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_oij_document (school_id, document_id) → public.knowledge_documents(school_id, id) ON DELETE RESTRICT`; `fk_oij_version (school_id, document_version_id) → public.document_versions(school_id, id) ON DELETE RESTRICT`; `fk_oij_reviewer (school_id, reviewed_by_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`. CHECK `chk_oij_review_shape CHECK ((review_status = 'PENDING' AND reviewed_at IS NULL AND reviewed_by_membership_id IS NULL) OR (review_status IN ('APPROVED','REJECTED') AND reviewed_at IS NOT NULL AND reviewed_by_membership_id IS NOT NULL))`; **CHECK `chk_oij_completed_text CHECK ((status IN ('QUEUED','PROCESSING','FAILED') AND extracted_text IS NULL AND review_status = 'PENDING') OR (status = 'COMPLETED' AND (review_status = 'PENDING' OR extracted_text IS NOT NULL)))`** *(explicit OCR review invariant per `INT-09`: only `COMPLETED` jobs may hold `extracted_text`; non-completed/failed jobs have NULL text and remain unreviewed; `APPROVED`/`REJECTED` review requires a completed job with non-null text; `PENDING` completed text remains untrusted and unindexed until approval)*. Indexes `(school_id, status, created_at)`, `(school_id, document_id, review_status)`. Mandatory Admin review before indexing/publishing (`FR-AI-002`, `BR-015`). |

### 4.2 AI Intelligence & Assistant (Module 13; `pgvector`)

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.document_chunk_indexes` *(derived index; not authoritative ACL)* | `id UUID PK`; `school_id`; `document_id`; `document_version_id`; `chunk_sequence INTEGER NOT NULL CHECK (chunk_sequence >= 1)`; `chunk_text TEXT NOT NULL CHECK (btrim(chunk_text) <> '')`; `embedding vector(1536) NOT NULL` *(**placeholder only — Batch C/`B-01` separate prerequisite; `1536` is NOT approved as final dimension; dimension/index remain dependent on `ADR-002` target-host benchmark evidence (`B-PERF-01`) and approved embedding model; `006` fails closed if dimension/extension unapproved**)*; `acl_metadata_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb` *(Stage-1 filter snapshot; still revalidated live)*; `content_sha256 TEXT NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$')`; `is_active BOOLEAN NOT NULL DEFAULT TRUE`; `created_at`; `updated_at`. `UNIQUE (school_id, id)`; `UNIQUE (school_id, document_version_id, chunk_sequence)`. FKs: `fk_dci_document (school_id, document_id) → public.knowledge_documents(school_id, id) ON DELETE RESTRICT`; `fk_dci_version (school_id, document_version_id) → public.document_versions(school_id, id) ON DELETE RESTRICT`. Indexes: `CREATE INDEX idx_dci_school_active ON public.document_chunk_indexes (school_id) WHERE is_active`; `CREATE INDEX idx_dci_embedding_hnsw ON public.document_chunk_indexes USING hnsw (embedding vector_cosine_ops)` **(placeholder index direction — HNSW parameters/operator class NOT validated; HNSW/IVFFlat benchmark required by `ADR-002`; filtered HNSW latency/recall Gate 2 validation; `B-PERF-01` remains open until actual benchmark artifact exists)**; optional GIN on acl metadata proposed only if benchmarked. Chunks may be inserted/updated/purged by the explicit derived-index worker path (`app_event_consumer` per §6.1/§6.2); retrieval always joins `knowledge_documents` (`status='PUBLISHED'`, `deleted_at IS NULL`) and live `document_acls`. |
| `public.ai_sessions` | `id UUID PK`; `school_id`; `membership_id`; `title TEXT`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED'))`; `last_activity_at TIMESTAMPTZ`; `version`; timestamps. `UNIQUE (school_id, id)`. FK `fk_ais_membership (school_id, membership_id) → public.tenant_memberships(school_id, id) ON DELETE RESTRICT`. Index `(school_id, membership_id, last_activity_at DESC)`. |
| `public.ai_interaction_logs` *(append-only)* | `id UUID PK`; `school_id`; `session_id UUID` *(nullable)*; `membership_id`; `privacy_tier SMALLINT NOT NULL CHECK (privacy_tier BETWEEN 1 AND 4)`; `status TEXT NOT NULL CHECK (status IN ('SUCCEEDED','FAILED','BLOCKED'))`; `model_provider TEXT`; `model_id TEXT`; `prompt_hash TEXT`; `input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (input_tokens >= 0)`; `output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0)`; `cost_micros BIGINT NOT NULL DEFAULT 0 CHECK (cost_micros >= 0)`; `grounding_document_ids_jsonb JSONB NOT NULL DEFAULT '[]'::jsonb`; `tool_invocations_jsonb JSONB NOT NULL DEFAULT '[]'::jsonb`; `error_code TEXT`; `created_at`. `UNIQUE (school_id, id)`. FKs: `fk_ail_session (school_id, session_id) → public.ai_sessions(school_id, id) MATCH SIMPLE`; `fk_ail_membership (school_id, membership_id) → public.tenant_memberships(school_id, id)`. CHECK **`chk_ail_tier4 CHECK (privacy_tier <> 4 OR (status = 'BLOCKED' AND input_tokens = 0 AND output_tokens = 0 AND cost_micros = 0 AND model_provider IS NULL AND model_id IS NULL))`** *(Tier 4 prohibited processing `FR-AI-009`; a Tier 4 attempt is logged only as `BLOCKED` with no model provider/id and zero tokens/cost, so no model invocation or token generation can be recorded; any other Tier 4 row shape is rejected. `prompt_hash`/error attribution may be recorded for the blocked attempt without raw sensitive data; actual runtime non-invocation remains an application/worker control verified under `APR-RUN-01`)*. Append-only bindings in §5; indexes `(school_id, membership_id, created_at DESC)`, `(school_id, created_at DESC)`, `(school_id, status)`. Never stores raw sensitive student identifiers or secrets; prompt/response storage limited to approved pseudonymized summaries. |
| `public.ai_quota_usage` | `id UUID PK`; `school_id`; `membership_id UUID` *(nullable = tenant-wide quota)*; `window_start TIMESTAMPTZ NOT NULL`; `window_end TIMESTAMPTZ NOT NULL`; `requests_used INTEGER NOT NULL DEFAULT 0 CHECK (requests_used >= 0)`; `tokens_used BIGINT NOT NULL DEFAULT 0 CHECK (tokens_used >= 0)`; `cost_micros BIGINT NOT NULL DEFAULT 0 CHECK (cost_micros >= 0)`; `requests_limit INTEGER CHECK (requests_limit IS NULL OR requests_limit >= 0)`; `tokens_limit BIGINT CHECK (tokens_limit IS NULL OR tokens_limit >= 0)`; `cost_limit_micros BIGINT CHECK (cost_limit_micros IS NULL OR cost_limit_micros >= 0)`; `updated_at`; `created_at`. `UNIQUE (school_id, id)`; `CONSTRAINT uq_aiq_window UNIQUE NULLS NOT DISTINCT (school_id, membership_id, window_start, window_end)`. FK `fk_aiq_membership (school_id, membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`. CHECK `chk_aiq_window CHECK (window_end > window_start)`. Index `(school_id, membership_id, window_start DESC)`. Enforcement/rollover of quotas is application/worker logic against these counters (proposed; exact semantics open Gate 2). |
| `public.ai_approval_drafts` | `id UUID PK`; `school_id`; `requested_by_membership_id`; `draft_type TEXT NOT NULL CHECK (draft_type IN ('ANNOUNCEMENT','NOTICE','QUIZ','OTHER'))`; `source_session_id UUID`; `source_interaction_id UUID`; `content_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PENDING_HUMAN_CONFIRMATION','CONFIRMED','DISCARDED'))`; `confirmed_by_membership_id UUID`; `confirmed_at TIMESTAMPTZ`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_aad_requester (school_id, requested_by_membership_id) → public.tenant_memberships(school_id, id)`; `fk_aad_session (school_id, source_session_id) → public.ai_sessions(school_id, id) MATCH SIMPLE`; `fk_aad_interaction (school_id, source_interaction_id) → public.ai_interaction_logs(school_id, id) MATCH SIMPLE`; `fk_aad_confirmer (school_id, confirmed_by_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`. CHECK `chk_aad_confirmed_shape CHECK ((status = 'CONFIRMED' AND confirmed_by_membership_id IS NOT NULL AND confirmed_at IS NOT NULL) OR (status <> 'CONFIRMED' AND confirmed_by_membership_id IS NULL AND confirmed_at IS NULL))`. No autonomous send/save: human confirmation required (`FR-AI-004`, `FR-AI-005`). |

### 4.3 Storage Object Versions (`storage_object_versions`)

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.storage_object_versions` | `id UUID PK`; `school_id`; `purpose TEXT NOT NULL CHECK (purpose IN ('EXAM_PAPER','POLICY_SCAN','EXPORT_PACKAGE','ATTACHMENT','AUDIT_ARCHIVE','OTHER'))`; `storage_backend TEXT NOT NULL`; `bucket_name TEXT NOT NULL`; `object_key TEXT NOT NULL` *(must be tenant-prefixed by application/S3 policy; DB CHECK `object_key LIKE school_id::text || '/%'` proposed — open Gate 2 if provider key format differs)*; `provider_version_id TEXT NOT NULL`; `mime_type TEXT NOT NULL`; `size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0)`; `checksum_sha256 TEXT NOT NULL CHECK (checksum_sha256 ~ '^[0-9a-f]{64}$')`; `lifecycle_status TEXT NOT NULL DEFAULT 'STAGED' CHECK (lifecycle_status IN ('STAGED','VERIFIED','ARCHIVED','DELETED'))`; `object_lock_mode TEXT CHECK (object_lock_mode IS NULL OR object_lock_mode IN ('GOVERNANCE','COMPLIANCE'))`; `retention_until TIMESTAMPTZ`; `legal_hold BOOLEAN NOT NULL DEFAULT FALSE`; `verified_at TIMESTAMPTZ`; `archived_at TIMESTAMPTZ`; `deleted_at TIMESTAMPTZ`; `created_by_membership_id UUID`; `version`; timestamps. `UNIQUE (school_id, id)`; `UNIQUE (school_id, object_key, provider_version_id)`. FK `fk_sov_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`. CHECK `chk_sov_lifecycle_shape`: `(lifecycle_status = 'STAGED' AND verified_at IS NULL AND archived_at IS NULL AND deleted_at IS NULL) OR (lifecycle_status = 'VERIFIED' AND verified_at IS NOT NULL AND archived_at IS NULL AND deleted_at IS NULL) OR (lifecycle_status = 'ARCHIVED' AND verified_at IS NOT NULL AND archived_at IS NOT NULL AND deleted_at IS NULL) OR (lifecycle_status = 'DELETED' AND deleted_at IS NOT NULL)`; CHECK `chk_sov_retention CHECK (retention_until IS NULL OR retention_until > created_at)`. Indexes `(school_id, lifecycle_status)`, `(school_id, purpose, created_at DESC)`, partial `(school_id, object_key) WHERE lifecycle_status <> 'DELETED'`, partial `(legal_hold) WHERE legal_hold = TRUE`. **Initial-state and write contract (`R-03`):** all rows are inserted only through the owner-controlled storage registration function (§5 item 6) with `lifecycle_status = 'STAGED'`, `verified_at/archived_at/deleted_at IS NULL`, `legal_hold = FALSE`, `retention_until IS NULL`, `object_lock_mode IS NULL`; no direct runtime/worker `INSERT` grant/policy. `created_by_membership_id` nullable only for separately approved system/worker registration path (exact actor contract pending `B-SEC-04`/`B-DOM-04`), otherwise validated actor/tenant required. Lifecycle guards in §5; no physical `DELETE` by any runtime/worker/compliance path; object storage deletion also blocked while `legal_hold`/retention applies. Compliance columns (`legal_hold`, `retention_until`, `object_lock_mode`) are never granted to runtime/worker roles and change only through the approved `H3` compliance-only function contract. |

### 4.4 Reporting, Analytics & Government Compliance (Module 18 — Read-Only Source Consumption)

| Table | Columns, Keys, FKs, Indexes |
|---|---|
| `public.report_definitions` | `id UUID PK`; `school_id`; `report_code TEXT NOT NULL`; `name TEXT NOT NULL`; `description TEXT`; `report_category TEXT NOT NULL CHECK (report_category IN ('ATTENDANCE','FINANCE','ACADEMIC','EMIS','NSID','COMPLIANCE','CUSTOM'))`; `definition_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb` *(declarative query/report metadata; never arbitrary SQL)*; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED'))`; `created_by_membership_id`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, report_code)`. FK `fk_rd_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. |
| `public.export_templates` | `id UUID PK`; `school_id`; `template_code TEXT NOT NULL`; `name TEXT NOT NULL`; `format TEXT NOT NULL CHECK (format IN ('XLSX','CSV','PDF'))`; `template_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED'))`; `created_by_membership_id`; `version`; timestamps. `UNIQUE (school_id, id)`, `UNIQUE (school_id, template_code)`. FK `fk_et_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. |
| `public.report_access_policies` | `id UUID PK`; `school_id`; `report_definition_id`; `tenant_role_id UUID`; `membership_id UUID`; `permission_scope TEXT NOT NULL DEFAULT 'READ' CHECK (permission_scope IN ('READ','EXPORT'))`; `created_by_membership_id`; `timestamps`. `UNIQUE (school_id, id)`. CHECK `chk_rap_single_subject CHECK (((tenant_role_id IS NOT NULL)::int + (membership_id IS NOT NULL)::int) = 1)`; `CONSTRAINT uq_rap_subject UNIQUE NULLS NOT DISTINCT (school_id, report_definition_id, tenant_role_id, membership_id, permission_scope)`. FKs: `fk_rap_definition (school_id, report_definition_id) → public.report_definitions(school_id, id) ON DELETE RESTRICT`; `fk_rap_role (school_id, tenant_role_id) → public.tenant_roles(school_id, id) MATCH SIMPLE`; `fk_rap_membership (school_id, membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`; `fk_rap_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. Index `(school_id, report_definition_id)`. |
| `public.scheduled_report_configs` | `id UUID PK`; `school_id`; `report_definition_id`; `export_template_id UUID`; `schedule_cron TEXT NOT NULL`; `timezone TEXT NOT NULL DEFAULT 'Africa/Addis_Ababa'`; `parameters_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `is_active BOOLEAN NOT NULL DEFAULT TRUE`; `next_run_at TIMESTAMPTZ`; `last_run_at TIMESTAMPTZ`; `created_by_membership_id`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_src_definition (school_id, report_definition_id) → public.report_definitions(school_id, id) ON DELETE RESTRICT`; `fk_src_template (school_id, export_template_id) → public.export_templates(school_id, id) MATCH SIMPLE`; `fk_src_creator (school_id, created_by_membership_id) → public.tenant_memberships(school_id, id)`. Index `(school_id, is_active, next_run_at)`. Cron validity is application-validated (proposed). |
| `public.report_generation_jobs` | `id UUID PK`; `school_id`; `report_definition_id`; `export_template_id UUID`; `scheduled_config_id UUID`; `requested_by_membership_id UUID` *(nullable for scheduled jobs)*; `status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED','CANCELLED'))`; `parameters_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `output_storage_object_version_id UUID` *(nullable)*; `error_code TEXT`; `attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0)`; `max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 20)`; `started_at TIMESTAMPTZ`; `completed_at TIMESTAMPTZ`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_rgj_definition (school_id, report_definition_id) → public.report_definitions(school_id, id)`; `fk_rgj_template (school_id, export_template_id) → public.export_templates(school_id, id) MATCH SIMPLE`; `fk_rgj_schedule (school_id, scheduled_config_id) → public.scheduled_report_configs(school_id, id) MATCH SIMPLE`; `fk_rgj_requester (school_id, requested_by_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`; `fk_rgj_output (school_id, output_storage_object_version_id) → public.storage_object_versions(school_id, id) MATCH SIMPLE`. CHECK `chk_rgj_success_output CHECK (status <> 'SUCCEEDED' OR output_storage_object_version_id IS NOT NULL)`; CHECK `chk_rgj_completed CHECK (status IN ('QUEUED','RUNNING') OR completed_at IS NOT NULL)`; CHECK `chk_rgj_attempts CHECK (attempt_count <= max_attempts)`. Indexes `(school_id, status, created_at)`, `(school_id, report_definition_id, created_at DESC)`. Jobs never mutate authoritative business tables (`BR-014`). |
| `public.report_execution_history` *(append-only)* | `id UUID PK`; `school_id`; `report_generation_job_id`; `attempt_number INTEGER NOT NULL CHECK (attempt_number >= 1)`; `status TEXT NOT NULL CHECK (status IN ('SUCCEEDED','FAILED','CANCELLED'))`; `parameters_snapshot_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `row_count BIGINT CHECK (row_count IS NULL OR row_count >= 0)`; `error_code TEXT`; `started_at TIMESTAMPTZ NOT NULL`; `completed_at TIMESTAMPTZ`; `created_at`. `UNIQUE (school_id, id)`; `UNIQUE (school_id, report_generation_job_id, attempt_number)`. FK `fk_reh_job (school_id, report_generation_job_id) → public.report_generation_jobs(school_id, id)`. Append-only bindings in §5; index `(school_id, report_generation_job_id, attempt_number DESC)`. |
| `public.compliance_export_packages` | `id UUID PK`; `school_id`; `report_definition_id UUID`; `export_type TEXT NOT NULL CHECK (export_type IN ('EMIS','NSID','GOVERNMENT_OTHER','INTERNAL_AUDIT'))`; `period_label TEXT NOT NULL`; `period_start DATE`; `period_end DATE`; `status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','GENERATED','DELIVERED','ARCHIVED'))`; `storage_object_version_id UUID`; `checksum_sha256 TEXT`; `generated_by_membership_id UUID`; `generated_at TIMESTAMPTZ`; `delivered_at TIMESTAMPTZ`; `metadata_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb`; `version`; timestamps. `UNIQUE (school_id, id)`. FKs: `fk_cep_definition (school_id, report_definition_id) → public.report_definitions(school_id, id) MATCH SIMPLE`; `fk_cep_storage (school_id, storage_object_version_id) → public.storage_object_versions(school_id, id) MATCH SIMPLE`; `fk_cep_generator (school_id, generated_by_membership_id) → public.tenant_memberships(school_id, id) MATCH SIMPLE`. CHECK `chk_cep_dates CHECK (period_end IS NULL OR period_start IS NULL OR period_end >= period_start)`; CHECK `chk_cep_checksum CHECK (checksum_sha256 IS NULL OR checksum_sha256 ~ '^[0-9a-f]{64}$')`; CHECK `chk_cep_generated_shape CHECK (status = 'DRAFT' OR (storage_object_version_id IS NOT NULL AND generated_at IS NOT NULL AND checksum_sha256 IS NOT NULL))`; CHECK `chk_cep_delivered CHECK (status <> 'DELIVERED' OR delivered_at IS NOT NULL)`. Index `(school_id, export_type, period_label)`. |

---

## 5. Triggers, Functions, and Proposed Domain Invariants

All trigger functions below `LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp`, owned by `app_owner`, fully schema-qualified, explicit `USING ERRCODE`.

1. **`public.enforce_knowledge_document_lifecycle() RETURNS TRIGGER`** — `BEFORE INSERT OR UPDATE ON public.knowledge_documents FOR EACH ROW`:
   - Lifecycle transitions only `PENDING_REVIEW → PUBLISHED`, `PUBLISHED → ARCHIVED`, `PUBLISHED → DELETED`, `ARCHIVED → DELETED`; `DELETED` terminal (proposed; exact deletion transition open Gate 2). Reject others with `23514`.
   - `PUBLISHED` requires `current_version_id IS NOT NULL`; if an `ocr_ingestion_jobs` row exists for that version, it must have `review_status = 'APPROVED'` (`FR-AI-002`, `BR-015`). Sets `published_at = COALESCE(NEW.published_at, NOW())`.
   - `ARCHIVED` requires prior `PUBLISHED`; sets `archived_at = COALESCE(NEW.archived_at, NOW())`, preserves `published_at`.
   - `DELETED` sets `deleted_at = COALESCE(NEW.deleted_at, NOW())`, preserves prior timestamps; no un-delete.
   - On update enforce `NEW.version = OLD.version + 1`.
2. **Append-only bindings (reuse `public.prevent_append_only_mutation()` from `001`)**:
   - `public.document_versions`: `trg_dv_no_update_delete BEFORE UPDATE OR DELETE FOR EACH ROW`, `trg_dv_no_truncate BEFORE TRUNCATE FOR EACH STATEMENT` (content/version rows immutable; new version inserts new row).
   - `public.ai_interaction_logs`: `trg_ail_no_update_delete BEFORE UPDATE OR DELETE FOR EACH ROW`, `trg_ail_no_truncate BEFORE TRUNCATE FOR EACH STATEMENT`.
   - `public.report_execution_history`: `trg_reh_no_update_delete BEFORE UPDATE OR DELETE FOR EACH ROW`, `trg_reh_no_truncate BEFORE TRUNCATE FOR EACH STATEMENT`.
3. **`public.enforce_chunk_index_published_document() RETURNS TRIGGER`** — `BEFORE INSERT OR UPDATE ON public.document_chunk_indexes FOR EACH ROW`: requires referenced `knowledge_documents` to have `status = 'PUBLISHED'` and `deleted_at IS NULL`, requires `document_version_id` to belong to the document, rejects chunking unreviewed OCR content/unpublished documents with `23514` (`BR-015` Stage 1/2). Deletes/purge of derived chunks are permitted to derived-index workers (no delete block); retrieval additionally joins published/non-deleted docs and revalidates live `document_acls`.
4. **`public.enforce_ocr_review_state() RETURNS TRIGGER`** — `BEFORE INSERT OR UPDATE ON public.ocr_ingestion_jobs FOR EACH ROW`: `review_status` transitions `PENDING → APPROVED | REJECTED`; one-way, no reopening without new job/version; `APPROVED`/`REJECTED` require reviewer membership/`reviewed_at` (shape CHECK plus trigger sets `reviewed_at = COALESCE(NEW.reviewed_at, NOW())`); `status` transitions `QUEUED → PROCESSING → COMPLETED | FAILED`; `attempt_count` non-decreasing and bounded by `max_attempts`; enforce `version + 1` on update.
5. **`public.enforce_ai_approval_draft_state() RETURNS TRIGGER`** — `BEFORE UPDATE ON public.ai_approval_drafts FOR EACH ROW`: allowed `DRAFT → PENDING_HUMAN_CONFIRMATION → CONFIRMED | DISCARDED` (`DRAFT → DISCARDED` allowed); `CONFIRMED`/`DISCARDED` terminal; `CONFIRMED` requires `confirmed_by_membership_id` non-null and sets `confirmed_at = COALESCE(NEW.confirmed_at, NOW())`; enforce `version + 1`. No autonomous send/commit; confirmation is a human action (`FR-AI-004`).
6. **`public.enforce_storage_object_version_lifecycle() RETURNS TRIGGER`** — **`BEFORE INSERT OR UPDATE OR DELETE ON public.storage_object_versions FOR EACH ROW`** (`R-03` Batch H conditionally approved direction, Report 27):
   - **`DELETE` in SQL always rejected** (`23514`/`42501`) for every role including owner; lifecycle uses logical status only. `TRUNCATE` blocked by revoke/no grant and no truncate path.
   - **`INSERT` guard (initial lifecycle):** inserts are accepted only from the owner-controlled storage registration function context (`current_user = 'app_owner'` via `SECURITY DEFINER` function, with direct runtime/worker `INSERT` grants/policies absent); reject direct/non-owner inserts and any insert whose initial state is not the valid initial state: `lifecycle_status = 'STAGED'`, `verified_at IS NULL`, `archived_at IS NULL`, `deleted_at IS NULL`, `legal_hold = FALSE`, `retention_until IS NULL`, `object_lock_mode IS NULL`; any other initial values raise `23514`. The trigger must not trust a client-settable GUC for provenance; the registration function validates actor/tenant/parameters and writes the initial row, and catalog assertions verify no runtime/worker `INSERT` grant or insert policy exists.
   - **Allowed lifecycle transitions (`UPDATE`):** `STAGED → VERIFIED`, `VERIFIED → ARCHIVED`, `VERIFIED → DELETED`, `ARCHIVED → DELETED`; no backward transitions; `DELETED` terminal. Set `verified_at`/`archived_at`/`deleted_at` consistently; reject any shape violating `chk_sov_lifecycle_shape` with `23514`.
   - Transition to `DELETED` requires `OLD.lifecycle_status IN ('VERIFIED','ARCHIVED')`, `NOT OLD.legal_hold`, and `(OLD.retention_until IS NULL OR NOW() >= OLD.retention_until)`; otherwise raise `23514`.
   - Immutable identity/content fields (`school_id`, `bucket_name`, `object_key`, `provider_version_id`, `purpose`, `checksum_sha256`, `size_bytes`, `mime_type`, and `created_by_membership_id`/`created_at`) cannot be changed; `object_lock_mode` and `retention_until` cannot be changed except through the approved compliance-only function contract; enforce `version + 1` on state updates.
   - **Legal-hold / retention isolation (`NEW-04`; `R-03`):** `app_runtime` and `app_event_consumer` (and any worker role) receive **no** privilege on `legal_hold`, `retention_until`, or `object_lock_mode` — no table-level or column-level `UPDATE`, and no direct `INSERT`/`UPDATE` path to set them. The trigger rejects any change to `legal_hold`/`retention_until`/`object_lock_mode` by any role except through the approved **`H3` narrow compliance-only function** contract; unauthorized/plain direct updates raise `42501`/`23514`. **`H3` design direction conditionally approved (exact contract required before final approval):** a single narrow compliance-only `SECURITY DEFINER` function (placeholder contract `public.set_storage_object_hold_retention(...)`) that (a) has an explicitly approved exact signature/owner role/ACL (never granted to runtime or worker roles; owner likely a dedicated narrowly scoped compliance role or approved `app_owner` contract), (b) validates the compliance actor/role/tenant/object identity, allowed operation, mandatory non-empty reason, current state, and prohibition on unauthorized release/shortening (unless contract permits), (c) writes a mandatory immutable audit record in the same transaction, (d) updates only `legal_hold`/`retention_until`/`object_lock_mode` and version metadata, and (e) fails closed on invalid input/actor/state. Exact function name/signature/owner/ACL/audit target/validation rules and how the trigger distinguishes its invocation from other owner writes (without trusting a plain client-settable GUC) must be specified and approved at Gate 2; until then the function is not created, not granted, and compliance-column changes remain impossible/fail-closed. Direct owner/migration fixes must still obey the same tenant predicate and audit requirement.

7. **`public.register_storage_object_version(...) RETURNS ...` — owner-controlled storage registration contract (`R-03`, Proposed exact direction; exact signature/ACL/body at Gate 2):**
   - Proposed signature (exact parameter names/types/defaults subject to Gate 2 and `B-DOM-04`/`B-SEC-04`/`B-DB-02`): `public.register_storage_object_version(p_school_id UUID, p_actor_membership_id UUID, p_purpose TEXT, p_storage_backend TEXT, p_bucket_name TEXT, p_object_key TEXT, p_provider_version_id TEXT, p_mime_type TEXT, p_size_bytes BIGINT, p_checksum_sha256 TEXT) RETURNS public.storage_object_versions` (alternative explicit return row/`UUID` allowed only by approved exact contract).
   - Owner `app_owner`, schema `public` (or approved `app_writes` schema; exact location pending Gate 2), `SECURITY DEFINER`, `SET search_path = pg_catalog, pg_temp`; `REVOKE ALL ... FROM PUBLIC, app_owner, app_runtime, app_event_consumer, app_platform_runtime, app_outbox_relay, app_maintenance, app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner;` then `GRANT EXECUTE ... TO app_runtime` plus an explicitly approved storage-worker caller only if approved (exact grantee set pending Gate 2/`B-SEC-04`; `sec_compliance_auditor` never granted execute).
   - Validates: caller/session boundary and tenant context equals `p_school_id`; `p_actor_membership_id` is an active `tenant_memberships` member of the same tenant with authorized role; `p_purpose` allowed CHECK values; non-empty backend/bucket/key/provider/mime; `size_bytes >= 0`; checksum regex; tenant-prefixed `object_key` rule; inserts exactly one `storage_object_versions` row derived/forced by the function with `lifecycle_status = 'STAGED'`, `verified_at/archived_at/deleted_at = NULL`, `legal_hold = FALSE`, `retention_until = NULL`, `object_lock_mode = NULL`, `version = 1`, `created_by_membership_id = p_actor_membership_id`, timestamps; any attempt to pass compliance columns/initial status is impossible/ignored and rejected; appends required audit/outbox rows where contract requires; returns the created row/version (or ID per exact contract).
   - **Fail-closed:** if this function contract is not approved/exactly specified before materialization, no `storage_object_versions` row can be inserted (direct runtime/worker `INSERT` is revoked and trigger-rejected) and `006` materialization blocks for storage-dependent tables/operations; `006` must abort (`42501`/`23514`) if direct runtime/worker `INSERT` grants/policies exist or initial lifecycle constraints are missing.
8. **`public.enforce_report_generation_job_state() RETURNS TRIGGER`** — `BEFORE UPDATE ON public.report_generation_jobs FOR EACH ROW`: `QUEUED → RUNNING → SUCCEEDED | FAILED | CANCELLED` (retry/re-queue rules proposed); terminal states immutable; `SUCCEEDED` requires `output_storage_object_version_id` and sets/keeps `completed_at`; `FAILED`/`CANCELLED` set `completed_at`; `attempt_count` non-decreasing and `<= max_attempts`; enforce `version + 1`. Reporting never writes authoritative tables (`BR-014`); output objects are recorded through the owner-controlled storage registration function into `storage_object_versions`.
9. **`public.enforce_compliance_export_package_state() RETURNS TRIGGER`** — `BEFORE UPDATE ON public.compliance_export_packages FOR EACH ROW`: transitions `DRAFT → GENERATED → DELIVERED → ARCHIVED` (proposed; `GENERATED → ARCHIVED` allowed); `GENERATED` requires storage object/generated_at/checksum (shape CHECK plus trigger); `DELIVERED` sets `delivered_at = COALESCE(NEW.delivered_at, NOW())`; `ARCHIVED` terminal; enforce `version + 1`.

---

## 6. Ownership, Grants, and RLS Matrix

### 6.1 Ownership & Table/Function Grants (Proposed Executable Contracts)

```sql
-- Ownership (all 006 tables/functions/triggers)
ALTER TABLE public.knowledge_documents, public.document_versions,
  public.document_acls, public.ocr_ingestion_jobs,
  public.document_chunk_indexes, public.ai_sessions, public.ai_interaction_logs,
  public.ai_quota_usage, public.ai_approval_drafts,
  public.storage_object_versions,
  public.report_definitions, public.export_templates,
  public.report_access_policies, public.scheduled_report_configs,
  public.report_generation_jobs, public.report_execution_history,
  public.compliance_export_packages
  OWNER TO app_owner;

REVOKE ALL ON TABLE
  public.knowledge_documents, public.document_versions,
  public.document_acls, public.ocr_ingestion_jobs,
  public.document_chunk_indexes, public.ai_sessions, public.ai_interaction_logs,
  public.ai_quota_usage, public.ai_approval_drafts,
  public.storage_object_versions,
  public.report_definitions, public.export_templates,
  public.report_access_policies, public.scheduled_report_configs,
  public.report_generation_jobs, public.report_execution_history,
  public.compliance_export_packages
  FROM PUBLIC, app_runtime, app_event_consumer,
       app_platform_runtime, app_outbox_relay, app_maintenance,
       app_controlled_writer, sec_compliance_auditor, kms_registry_provisioner;

-- Knowledge: mutable lifecycle/ACL/job tables; content versions append-only
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.knowledge_documents, public.document_acls, public.ocr_ingestion_jobs
  TO app_runtime;
GRANT SELECT, INSERT ON TABLE public.document_versions TO app_runtime;
-- Derived index: runtime reads; event consumer/worker syncs/purges
GRANT SELECT ON TABLE public.document_chunk_indexes TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.document_chunk_indexes TO app_event_consumer;

-- AI: session/drafts/quota mutable; interaction log append-only
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.ai_sessions, public.ai_quota_usage, public.ai_approval_drafts
  TO app_runtime;
GRANT SELECT, INSERT ON TABLE public.ai_interaction_logs TO app_runtime;

-- Storage lifecycle (`R-03` Batch H direction): NO direct INSERT to runtime/worker; registration function only; no compliance-column privileges to runtime/worker
GRANT SELECT ON TABLE public.storage_object_versions TO app_runtime;
GRANT SELECT ON TABLE public.storage_object_versions TO app_event_consumer;
GRANT UPDATE (lifecycle_status, verified_at, archived_at, deleted_at, version, updated_at)
  ON TABLE public.storage_object_versions TO app_event_consumer; -- explicit storage lifecycle worker path only; legal_hold/retention_until/object_lock_mode excluded and never granted to runtime/worker; worker updates only under tenant RLS
-- Runtime/service registration uses the owner-controlled SECURITY DEFINER function (exact contract/signature/ACL at Gate 2):
--   REVOKE ALL ON FUNCTION public.register_storage_object_version(...) FROM PUBLIC, ... ; GRANT EXECUTE ... TO app_runtime [, approved storage worker];
-- Compliance-only function (H3 design direction; exact contract NOT approved; restart fail-closed if absent):
--   public.set_storage_object_hold_retention(...) owned by approved narrowly scoped role/app_owner, SECURITY DEFINER, revoked from PUBLIC/runtime/worker; execute only to approved compliance role;
--   no runtime/worker/compliance-column grant; exact signature/owner/ACL/audit/validation contract required before creation/use.

-- Reporting metadata/jobs; history append-only
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.report_definitions, public.export_templates, public.report_access_policies,
  public.scheduled_report_configs, public.report_generation_jobs,
  public.compliance_export_packages
  TO app_runtime;
GRANT SELECT, INSERT ON TABLE public.report_execution_history TO app_runtime;

-- Auditing/compliance reads (selected tables)
GRANT SELECT ON TABLE public.knowledge_documents, public.document_acls,
  public.ocr_ingestion_jobs, public.document_chunk_indexes,
  public.ai_interaction_logs, public.ai_quota_usage,
  public.storage_object_versions, public.report_definitions,
  public.report_generation_jobs, public.report_execution_history,
  public.compliance_export_packages
  TO sec_compliance_auditor;
```

- No `TRUNCATE` grants to any non-owner role; no `DELETE` on authoritative/append-only tables; `report_execution_history`, `document_versions`, `ai_interaction_logs` have no UPDATE/DELETE grant to runtime. **Explicit worker paths (least privilege; `H1`/`R-03` conditionally approved direction):** (1) derived-index worker `app_event_consumer` has `SELECT, INSERT, UPDATE, DELETE` only on derived cache `document_chunk_indexes` (never authoritative ACL/document tables) under tenant RLS; (2) storage lifecycle worker `app_event_consumer` has `SELECT` and column-scoped `UPDATE (lifecycle_status, verified_at, archived_at, deleted_at, version, updated_at)` only on `storage_object_versions`, no `INSERT`, no `DELETE`, and no `legal_hold`/`retention_until`/`object_lock_mode` privilege; (3) runtime has `SELECT` only on `storage_object_versions` and registers new objects through the owner-controlled function. `app_event_consumer` derived-index DELETE is limited to `document_chunk_indexes` (derived cache), subject to RLS. No compliance-only capability is granted to runtime or worker roles. No grants to retired `app_migrator`/nonexistent `auth_lookup_owner`.

### 6.2 RLS Policies (Proposed Exact Pattern)

For every tenant table `T` in §4, policies are **grant-aligned** (a policy never substitutes for a missing table grant; `FORCE RLS` remains fail-closed):

```sql
ALTER TABLE public.<T> ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.<T> FORCE ROW LEVEL SECURITY;
CREATE POLICY pol_<T>_runtime_select ON public.<T> FOR SELECT TO app_runtime USING (<pred>);
-- Where §6.1 grants INSERT to app_runtime:
CREATE POLICY pol_<T>_runtime_insert ON public.<T> FOR INSERT TO app_runtime WITH CHECK (<pred>);
-- Where §6.1 grants UPDATE to app_runtime:
CREATE POLICY pol_<T>_runtime_update ON public.<T> FOR UPDATE TO app_runtime USING (<pred>) WITH CHECK (<pred>);
-- Append-only tables (document_versions content, ai_interaction_logs, report_execution_history)
-- receive runtime_select + runtime_insert only; no UPDATE/DELETE policy or grant.
CREATE POLICY pol_<T>_owner_controlled ON public.<T> FOR ALL TO app_owner USING (<pred>) WITH CHECK (<pred>);
CREATE POLICY pol_<T>_auditor_select ON public.<T> FOR SELECT TO sec_compliance_auditor USING (<pred>); -- only where §6.1 grants SELECT
```

For the derived-index worker (`app_event_consumer`) and `storage_object_versions`:
`CREATE POLICY pol_dci_worker_select ON public.document_chunk_indexes FOR SELECT TO app_event_consumer USING (<pred>);`
`CREATE POLICY pol_dci_worker_write ON public.document_chunk_indexes FOR ALL TO app_event_consumer USING (<pred>) WITH CHECK (<pred>);`
The `document_chunk_indexes` worker `FOR ALL` policy is paired only with the explicit `SELECT, INSERT, UPDATE, DELETE` grant on that derived cache; `document_chunk_indexes` has no UPDATE/DELETE grant to `app_runtime` (read-only runtime policy). **`R-03` storage policies:** no runtime or worker `INSERT` policy/grant exists on `storage_object_versions`; runtime has `pol_sov_runtime_select FOR SELECT TO app_runtime USING (<pred>)` only. The explicit storage lifecycle worker path (`app_event_consumer`) has `pol_sov_worker_select FOR SELECT TO app_event_consumer USING (<pred>)` and `pol_sov_worker_update FOR UPDATE TO app_event_consumer USING (<pred>) WITH CHECK (<pred>)`, paired only with column-scoped lifecycle `UPDATE` (no `legal_hold`/`retention_until`/`object_lock_mode`, no INSERT/DELETE); **if this worker path is not approved before materialization, remove the worker grants/policies and fail closed** (storage verification/archival worker unavailable, `006` storage operations blocked). The owner-controlled registration function inserts under `pol_sov_owner_controlled` (`app_owner` tenant-predicate policy); no runtime/worker insert policy. No worker/runtime/owner SQL `DELETE` on `storage_object_versions` (trigger rejects); compliance columns change only through the approved `H3` compliance-only `SECURITY DEFINER` function contract (exact signature/owner/ACL/audit/validation pending Gate 2; never granted to runtime/worker; fail-closed until approved).

where `<pred>` is `school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`. Missing/blank tenant fails closed. Auditor reads also require tenant context; `document_chunk_indexes` never bypasses live ACL revalidation in application retrieval queries. Proposed `app_owner` policy supports owner/SECURITY DEFINER paths under FORCE RLS; open Gate 2 item confirms this or an alternative `app_controlled_writer` design. No `DELETE` policy/grant exists on authoritative/append-only tables.

---

## 7. FRESH_DB_CHG_003 Guard and Compatibility Requirements

`006` must leave absent all five forbidden objects expected absent before frozen `007`: `public.payment_allocation_batches`, `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, `auth.financial_idempotency_legal_holds`, `auth.kms_evidence_signing_keys`. It must not alter `auth.*`, `public.payment_allocations` (`batch_id`/`allocation_batch_id`), `public.verified_payments`, `public.financial_operation_idempotency`, `public.outbox_events`, `public.background_jobs`, or any `003`/`004`/`005` objects beyond read-only composite FK references.

`006` must remain compatible with frozen `007` prerequisites (`school_tenants`, `tenant_memberships`, `payment_allocations`, `verified_payments`, `financial_operation_idempotency`, `outbox_events`) and with `pgvector` availability (extension installed outside `006`; see §2/§9). No `CREATE EXTENSION` is executed by `app_owner`.

---

## 8. Audit Row / Fingerprint Contract

Atomic audit row inserted before `COMMIT`:

- `migration_id = 'DB-CHG-006'`
- `migration_version = '1.5.1'`
- `migration_run_id = uuidv7()`
- `starting_schema_variant = 'AT_DB_CHG_005'`
- `synthetic_batch_headers_created = 0`
- `legacy_allocation_rows_assigned = 0`
- `metadata_jsonb`:

```json
{
  "pre_fingerprint": "FP_DB_CHG_005",
  "post_fingerprint": "FP_DB_CHG_006",
  "implementation_of_record": "Option B IoR Replacement Baseline",
  "provenance": {
    "slot": 6,
    "file": "006_db_chg_006.sql",
    "identity": "DB-CHG-006/1.5.1",
    "historical_frozen_bytes_claimed": false
  },
  "cr_refs": ["MD-01", "MD-02", "MD-07", "MD-08"]
}
```

Runner `liveFingerprint()` must observe `FP_DB_CHG_006` after `006` commits; no SQL/digest is updated in Phase 2.

---

## 9. Traceability, Divergences, and Open Gate 2 Items

### 9.1 Requirements / Invariants Covered

- `FR-AI-001`–`FR-AI-009` (knowledge repository, OCR review gate, role-aware assistant, assistive drafts requiring human confirmation, quotas/cost logging, 4-tier privacy), `FR-ERP-010` (MoE NSID/EMIS exports), `FR-WF-006` (scheduled reports), `BR-014` (reporting read-only/authoritative source), `BR-015` (two-stage AI authorization/live ACL revalidation/prompt-injection defense), `BR-016` (external isolation), `NFR-001`/`NFR-005`.
- Physical §6.4 composite FK rows for `document_versions`, `document_chunk_indexes`, `document_acls`; §11 exactly-one-of ACL and live revalidation; `ADR-002` `pgvector` validation/benchmark; `ADR-010` object storage; Phase 4 Wave 3 `storage_object_versions` lifecycle guards.

### 9.2 Divergences / Unapproved-Source Gaps to Resolve

| Gap / Divergence | Evidence | Treatment in this spec | Status |
|---|---|---|---|
| No APPROVED — FROZEN `DB-CHG-006` schema or Part 4 API spec located | `docs/` has no `DB-CHG-006` spec; Phase 4 strategy names `DB-CHG-006 v1.5.1` Wave 3 | Batch H `H1` conditionally approved the proposed `006` schema direction (`H2-1` recorded); all columns/enums/checks/triggers remain proposed for Gate 2 | **Conditionally approved direction (`H1`); pending `B-DOM-04`/`B-COMP-02`/`B-SEC-04`/`B-DB-02` + Gate 2** |
| `pgvector` extension not installed by bootstrap `001` | `db/bootstrap/001_extensions_and_schemas.sql` creates only `pgsodium` and `pgaudit`; `ADR-002` conditional on validating `pgvector` | **Batch C `C-1` conditionally approved separate prerequisite:** separately versioned PG18 image/bootstrap change with package/version explicitly identified/reviewed; superuser-only `CREATE EXTENSION vector`; `006` asserts `vector` exists and fails closed; `B-01` remains separate Batch C prerequisite; `B-INFRA-01` pending | **BLOCKED — separate Batch C prerequisite / `B-INFRA-01`; fail-closed** |
| Embedding dimension and index type (HNSW vs IVFFlat) | Not fixed in approved docs; `ADR-002` requires filtered HNSW target-host benchmark | `vector(1536)` and HNSW/`vector_cosine_ops` are **placeholders only**; `1536` NOT approved final dimension; HNSW parameters NOT validated; dimension/index depend on `ADR-002` benchmark evidence; `B-PERF-01` remains open | **BLOCKED — MISSING SOURCE (`B-PERF-01` target-host benchmark); fail-closed** |
| OCR text/retrieval storage and PII scrubbing details | `BR-015`/`FR-AI-008`/`FR-AI-009` require PII pseudonymization and untrusted OCR handling; no physical schema | Proposed `extracted_text`/`chunk_text` tenant RLS; exact PII filtering, prompt-injection sanitization, and retention/purge mechanics need approval (`B-DOM-04`/`B-SEC-04`) | **Conditionally approved schema direction; details pending owner confirmation + Gate 2** |
| Storage lifecycle/object-lock/provider key format | Phase 4 names lifecycle guards; exact statuses/retention/legal-hold roles and `storage_object_versions` columns not specified | **`R-03` conditionally approved direction:** `BEFORE INSERT OR UPDATE OR DELETE` trigger + owner-controlled `public.register_storage_object_version(...)` function (no direct runtime/worker INSERT; valid initial `STAGED` state; compliance columns never granted to runtime/worker); `H3` compliance-only function design direction approved pending exact signature/owner/ACL/audit/validation contract; provider prefix/legal-hold authority/file_attachments linkage pending `B-DOM-04`/`B-COMP-02`/`B-SEC-04`/`B-DB-02` + Gate 2 | **`R-03` conditionally approved direction; `H3` pending exact contract; owner confirmations + Gate 2 pending** |
| Controlled-write function posture for knowledge/AI/reporting/storage | No `app_writes.*` names found for Part 4 | Batch H conditionally approved proposed schema direction; RLS-gated `app_runtime` DML for non-storage tables remains proposed subject to Gate 2; storage registration is owner-function-only (`R-03`); explicit worker paths defined in §6.1/§6.2; no compliance capability to runtime/worker | **Conditionally approved direction; exact contracts/grants pending Gate 2** |
| AI quota unit semantics and enforcement | `FR-AI-008` requires token/cost governance; no physical unit defined | Proposed micro-unit `BIGINT` counters with app/worker rollover; confirm currency/cost unit and quota enforcement boundary | **Open Gate 2** |
| Reporting metadata model/scheduled cron validation and EMIS/NSID output packages | Only entity names and read-only rule fixed | Proposed definitions/templates/policies/schedules/jobs/history/packages; confirm exact EMIS/NSID fields and export package lifecycle | **Open Gate 2** |
| `lock-order-inventory.yaml` canonical names and `communication.md` Wave 3 conflict | `docs/lock-order-inventory.yaml`; `.agent/modules/communication.md` vs approved `MD-08` | Follow `MD-08`; future versioned doc corrections under Batch I reconciliation (not edited in S5) | **Resolved by `MD-08`; docs correction Batch I separate** |
| FORCE RLS/owner vs controlled-writer policy design | 001/003/004/005 propose FORCE RLS | Batch A conditionally approved tenant-predicated `app_owner` policy standard (prerequisite); no `USING (true)`/`BYPASSRLS`/`app_controlled_writer` alternative; explicit worker policies defined | **Conditionally approved direction (Batch A prerequisite); pending `B-SEC-04`/`B-DB-02` + Gate 2** |
| No SQL file, manifest digest change, P1 blocker removal, migration, or runtime execution in Phase 2 | Governance `APR-W0D2-01`, `APR-RUN-01` | Remain **NOT AUTHORIZED/NOT RUN** | Verified |

**Unresolved decision details (consequences and minimum information needed before materialization):**

- **`pgvector` bootstrap prerequisite/dimension/index (`B-01` / Batch C; `H2-1`):** Batch C `C-1` conditionally approved a separate versioned PG18 image/bootstrap prerequisite with exact `pgvector` package/version identified and reviewed, superuser-only `CREATE EXTENSION vector`, and `006` failing closed until present. `vector(1536)` + HNSW `vector_cosine_ops` remain **placeholders**: `1536` is not approved final dimension and HNSW parameters are not validated. Dimension/index depend on `ADR-002` target-host benchmark evidence (`B-PERF-01` open/blocked missing source; no benchmark artifact exists). Minimum information: approved image/bootstrap/package/version, approved embedding dimension, index type/parameters, and actual benchmark evidence (p95 latency/recall) on target host; `B-INFRA-01`/`B-PERF-01` pending.
- **Storage lifecycle/legal-hold authority/provider key format (`R-03`/`H3`):** Batch H conditionally approved `R-03` direction: `BEFORE INSERT OR UPDATE OR DELETE` trigger, owner-controlled registration function creating valid initial `STAGED` row with forced `legal_hold = FALSE`/NULL retention/object-lock, no direct runtime/worker `INSERT`, explicit least-privilege worker lifecycle path, and no compliance-column capacity for runtime/worker. `H3` design direction for narrow compliance-only function is approved conditionally pending exact signature/owner/ACL/audit/validation contract (placeholder `public.set_storage_object_hold_retention(...)`; exact contract/role not approved; no compliance capability granted to runtime/worker). Provider key prefix `object_key LIKE school_id::text || '/%'` and whether `003` `file_attachments` links to versions remain pending `B-DOM-04`/`B-COMP-02`/`B-SEC-04`/`B-DB-02` and Gate 2; incorrect assumptions could permit premature deletion or block valid retention. Minimum information: approved registration function exact contract, exact compliance-only function signature/owner/ACL/audit/validation, lifecycle states/transitions confirmation, which role(s) may set/release `legal_hold`, retention/deletion authority, provider key format/prefix rule, and `file_attachments` linkage.
- **AI quota unit semantics/enforcement boundary:** proposed `BIGINT` micro-unit counters (`cost_micros`) and application/worker rollover; mismatched currency/cost units or enforcement ownership would produce incorrect quotas/billing metadata. Minimum information: approved unit (micros vs other), window/rollover semantics, and whether enforcement is DB-trigger or application/worker only.
- **Reporting/EMIS/NSID metadata and export package lifecycle:** proposed definitions/templates/policies/schedules/jobs/history/packages and `EMIS`/`NSID` export types; exact government indicator/package fields and lifecycle transitions are absent from approved sources. Minimum information: approved exact EMIS/NSID export schemas/fields, schedule/cron validation contract, export package state machine, and compliance delivery/retention rules.
- **Notification/collaboration dependency boundary:** `006` relies on `005` tables (`notifications`, `notification_delivery_logs`, `approval_requests`) and `003` `file_attachments` only through approved composite FKs/read references; any renaming or circular-FK change in `005` requires coordinated versioned correction.
- **Controlled-write function posture:** no approved `app_writes.*` names exist for `006`; Batch H conditionally approved the proposed schema direction (`H1`). Non-storage tables retain proposed RLS-gated direct `app_runtime` DML with append-only triggers and no DELETE/TRUNCATE subject to Gate 2; `storage_object_versions` inserts are owner-registration-function-only (`R-03`) and compliance columns are compliance-function-only (`H3`, exact contract pending); derived-index and storage-lifecycle worker paths are explicit in §6.1/§6.2. If Gate 2 requires controlled-write functions for other mutations, grants/RLS/function contracts must be added before SQL authoring.
- **Nullable-column register:** the §4 register is proposed; any mismatch with approved schemas will change DDL constraints and CHECK compatibility (e.g., lifecycle/review/report/storage optional fields must be nullable as registered); Batch H schema direction conditionally approved subject to exact contract review and owner confirmations.
- **FORCE RLS owner/worker policy design:** Batch A conditionally approved tenant-predicated `app_owner` policy standard (no `USING (true)`/`BYPASSRLS`); explicit worker policies: derived-index `app_event_consumer` on `document_chunk_indexes` and storage lifecycle `app_event_consumer` `SELECT`/column-scoped `UPDATE` on `storage_object_versions` (no INSERT, no compliance columns). If worker path not approved, remove grants/policies and fail closed. Minimum information: Gate 2 approval of owner policy and worker scope/policies.
- **No SQL file, manifest digest change, P1 blocker removal, migration, or runtime execution in Phase 2:** remains **NOT AUTHORIZED/NOT RUN** pending `APR-W0D2-01`/`APR-RUN-01` and Gate 2 approval.
