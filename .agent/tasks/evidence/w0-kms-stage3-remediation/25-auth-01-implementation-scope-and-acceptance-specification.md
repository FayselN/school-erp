# Deliverable 25 — AUTH-01 Implementation Scope and Acceptance Specification

**Task / Scope:** `W0-KMS-S4` — define the exact proposed scope, functional/database/security requirements, prerequisites, sequence, boundaries, and acceptance criteria for a future `AUTH-01` / `APR-W0D2-01` materialization authorization. This is a preparation specification only; `AUTH-01` is **NOT AUTHORIZED** and implementation has **NOT STARTED**.  
**Date:** 2026-12-27  
**Authority consulted:** `AGENTS.md`; implementation/change-control/security/database rules; approved `MD-01`–`MD-08`, `DEC-01`–`DEC-07`; frozen `DB-CHG-007 v1.4.8`; frozen Stage A/B `007`–`009` SQL; bootstrap `001`–`004`; proposed `001`–`006` and Runbook v1.11; `db/runner/migrate-stage-a.mjs`, `migrate-stage-b.mjs`, `manifest.json`; evidence reports `13`–`24`; `GATE-2-INDEPENDENT-TECHNICAL-REVIEW.md`.  
**Status:** **SPECIFICATION ONLY — AUTH-01 NOT AUTHORIZED / BLOCKED.** All proposed documents remain `PROPOSED — PENDING APPROVAL`; Gate 2 **NOT APPROVED**; Stage 3 implementation **NOT ACCEPTED**; manifest `001`–`006` remain `sha256: null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; no `001`–`006` `.sql` exists. No SQL was materialized, no manifest was changed, no DB/container/runtime action was taken, and no commit/push occurred. Nothing in this report grants approval or authorization.

---

## 1. Purpose and Authorization Boundary

`AUTH-01` (existing governance identifier `APR-W0D2-01`) is the **materialization-only** authorization for the six proposed Stage B baseline migrations `001`–`006` of the Option B Implementation-of-Record (IoR) replacement baseline. It does not authorize database execution, runtime tests, bootstrap/image changes, frozen baseline edits, or acceptance. It becomes actionable only after all prerequisite decisions/confirmations, proposed-document revisions, protected versioned changes, and explicit Gate 2 approval (`AUTH-03`) are completed and evidenced (Report 26).

The prior governance status is unchanged: `APR-W0D2-01` is **DEFERRED / NOT AUTHORIZED** because the historical frozen `001`–`006` bytes are unavailable, no reconstruction/fabrication is permitted, and the approved replacement baseline/protected changes are not yet approved. This specification defines what a future authorized scope would cover and how it would be accepted; it does not move or waive the gate.

---

## 2. AUTH-01 In-Scope Artifacts and Actions

### 2.1 In scope (only if explicitly authorized later)

| Scope item | Exact path / object | Permitted action | Required authorization / prerequisite |
|---|---|---|---|
| Materialize `001` SQL | `db/migrations/stage-b-app/001_activity_3_2_base.sql` | Author an executable SQL migration faithful to the Gate 2-approved `docs/04-system-design/database/001-activity-3-2-base.proposed.md` (including approved Batch A/D revisions and corrected `R-01` predicates) | Gate 2 approval `AUTH-03` + Batch A/D decisions + explicit AUTH-01 |
| Materialize `002` SQL | `db/migrations/stage-b-app/002_db_chg_002.sql` | Author SQL faithful to approved `002-db-chg-002-session-families.proposed.md` including approved `D-01`/`D-02` resolver ownership/read-path preflights and protected changes | Gate 2 approval + Batch B + protected versioned bootstrap/`001` changes + AUTH-01 |
| Materialize `003` SQL | `db/migrations/stage-b-app/003_db_chg_003.sql` | Author SQL faithful to approved `003-db-chg-003-admissions-finance.proposed.md` including approved `D-10`–`D-12` contracts and `INT-11` exact helper bodies; preserve canonical `payment_allocations.amount_minor` / no `batch_id`/`allocation_batch_id` | Gate 2 approval + Batch A/E + helper contract approval + AUTH-01 |
| Materialize `004` SQL | `db/migrations/stage-b-app/004_db_chg_004.sql` | Author SQL faithful to approved `004-db-chg-004-academics-attendance.proposed.md` including approved `D-14`, `R-02` approved mechanism (not the unapproved GUC authorization premise), `INT-04` approved setup/exam write path, Batch A owner policies | Gate 2 approval + Batch A/F + `R-02`/`INT-04` decisions + AUTH-01 |
| Materialize `005` SQL | `db/migrations/stage-b-app/005_db_chg_005.sql` | Author SQL faithful to approved `005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md` including approved `D-15`, recipient model, `R-04` approved initial-history/actor contract, Batch A owner policies | Gate 2 approval + Batch A/G + recipient/`R-04` decisions + AUTH-01 |
| Materialize `006` SQL | `db/migrations/stage-b-app/006_db_chg_006.sql` | Author SQL faithful to approved `006-db-chg-006-knowledge-ai-reporting-storage.proposed.md` including approved `D-16`, `R-03` INSERT-lifecycle guard/insert contract, `B-01` dimension/index, compliance function/worker paths, Batch A owner policies | Gate 2 approval + Batch A/C/H + `B-01` protected image/bootstrap + benchmark + `R-03`/compliance/worker decisions + AUTH-01 |
| Update manifest entries 1–6 | `db/migrations/stage-b-app/manifest.json` entries `seq` 1–6 only | Set each `sha256` to the actual materialized file digest; replace `digest_status` value `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` with an approved verified/ready status per the authorized AUTH-01 plan; update P1 blocker wording only as approved; preserve immutable identity/predecessor/fingerprint fields | Existing approved SQL + Gate 2/AUTH-01; verify entries 7–9 byte-for-byte unchanged |
| Materialization verification | Evidence under `.agent/tasks/evidence/w0-kms-stage3-remediation/` (or authorized evidence location) | Run static/digest/dependency/reference/hash checks, runner CLI fail-closed probes without DB env/connection, and independent review of materialized SQL; record actual commands/outputs/exit codes | Read-only checks only; no runtime execution |
| Acceptance evidence package | Evidence report(s) under authorized evidence location | Document materialized file list/hashes, manifest diff, approved-decision traceability, check results, independent review findings/residual risks, and explicit unresolved/deferred items | No secrets/synthetic only; no runtime/acceptance claim beyond AUTH-01 scope |

### 2.2 Explicitly out of scope for AUTH-01 (unless separately authorized)

- Any **database execution**, migration run, `psql` execution, container start, DB connection, audit run, or runtime/performance/security test (these remain `AUTH-02`/`APR-RUN-01`/`WP-06`; **NOT AUTHORIZED / NOT RUN**).
- Editing or materializing frozen Stage A `007`/`008`, Stage B `007`/`008`/`009` SQL, `DB-CHG-007 v1.4.8`, frozen Runbook v1.10, `infra/redis/users.acl.template`, or `session_history*.json`/DEC-07 artifacts.
- Editing `db/bootstrap/001`–`004` or `infra/docker/postgres18-pgsodium.Dockerfile` under AUTH-01; these protected changes (`B-01` `pgvector`, `D-01`/`D-02` resolver ownership/read path) require their own separate versioned approvals and must be implemented/verified **before** AUTH-01 materialization as prerequisites (not hidden inside AUTH-01).
- Changing manifest entries `seq` 7–9 digests/identities/fields; changing/completing the `"verbatim"` wording is a separate Batch I documentation decision (`DOC-01`) unless explicitly included in the approved AUTH-01 wording change.
- Application code, workers, tests, infrastructure/Compose/config beside materialized SQL/manifest, secrets, or environment files.
- Approving/freezing proposed specs, updating approval/document-status/version-history/decision/change logs, Runbook v1.11 approval, or inventing evidence.
- Stage 3 acceptance, Gate 2 closure, independent re-review closure, Wave 1 start, commit, push, or publication — each requires separate explicit authorization.

---

## 3. Per-Migration Functional and Database Requirements

All six migrations must follow the approved shared execution contract: explicit `BEGIN; SET LOCAL ROLE app_owner; SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='5min'; SELECT pg_advisory_xact_lock(hashtextextended('internal_migrations.stage_b_lock',0));` post-lock predecessor/fingerprint revalidation; approved DDL/data changes; in-transaction `internal_migrations.migration_audit_logs` row; fail-closed preflight assertions before DDL/audit row; no superuser execution; no direct `CREATE EXTENSION` by `app_owner`.

| File / manifest identity | Approved source specification | Required functional/DB contents (subject to final approved revisions) | Required fail-closed preflights/assertions (minimum) |
|---|---|---|---|
| `001_activity_3_2_base.sql` — `ACT-3.2`/`1.4.0`; predecessor `EMPTY_BOOTSTRAPPED`; post `FP_ACT_3_2_BASE` | Approved `001-activity-3-2-base.proposed.md` (current proposed hash `2bddf05c…e9976df`) | Schemas/roles prerequisites asserted; `internal_migrations.migration_audit_logs`/`migration_batch_progress` owned by `app_owner`; public tenancy/identity/governance tables; academic hierarchy/staff/student/guardian base tables; finance base tables in pre-`003` shape; `outbox_events`; `background_jobs`; triggers/functions; RLS enabled+forced; grants/policies per approved Batch A/D and corrected `R-01` predicates; no `FRESH_DB_CHG_003` forbidden objects. | `session_user=svc_migrator_login` / `current_user=app_owner`; `EMPTY_BOOTSTRAPPED` prerequisites (required schemas/roles/extensions incl. pgsodium/pgaudit, Stage A committed, no application tables/audit log); exact owner/ACL/RLS/policy checks approved; audit row atomic and unique. |
| `002_db_chg_002.sql` — `DB-CHG-002`/`1.0.0`; predecessor `ACT-3.2`/`1.4.0`; post `FP_DB_CHG_002` | Approved `002-db-chg-002-session-families.proposed.md` (current proposed hash `a52af5aa…699433`) | `public.refresh_token_families`/`refresh_tokens` alterations/backfill/FK per approved spec; approved `auth.resolve_tenant_membership` canonical signature, `SECURITY DEFINER` fixed `search_path`, owned by `sec_trust_anchor_owner`; `D-01` approved ownership handoff and `D-02` approved read path/policies/grants; `INT-10` retained; no runtime table grants invented on `001` tables. | Predecessor audit row/pin; owner/membership handoff (`D-01`) and read path (`D-02`) assertions fail closed (`42501`/`23514`); resolver owner/ACL/prosecdef/search_path and no forbidden `BYPASSRLS`/broad `USING (true)`/DML; audit row atomic. |
| `003_db_chg_003.sql` — `DB-CHG-003`/`1.0.0`; predecessor `DB-CHG-002`/`1.0.0`; post `FP_DB_CHG_003` | Approved `003-db-chg-003-admissions-finance.proposed.md` (current proposed hash `8eaf5101…591e22c`) | Additive alterations to approved `001` tables; ETB-only finance constraints; canonical `payment_allocations.amount_minor` (no `allocated_amount_minor`/`batch_id`/`allocation_batch_id`); finance/admissions tables incl. `payment_reversals`, `payment_allocation_reversals`, `file_attachments`, counters/idempotency; approved `D-10` column-level rotation grant/trigger; approved `D-11` normalization contract or fail-closed scope; approved `D-12` nullable `reference_id`/status defaults/`INT-11` helper exact bodies; triggers/grants/RLS per approved Batch A/E; `FRESH_DB_CHG_003` guard. | Predecessor row/post-fingerprint; `FRESH_DB_CHG_003` guard asserts prohibited objects absent; column-grant/trigger/function/helper existence and owner/ACL/RLS assertions; `D-11` approved uniqueness semantics fail closed; helper bodies/privileges exact; audit row atomic. |
| `004_db_chg_004.sql` — `DB-CHG-004`/`1.0.0`; predecessor `DB-CHG-003`/`1.0.0`; post `FP_DB_CHG_004` | Approved `004-db-chg-004-academics-attendance.proposed.md` (current proposed hash `52149bc3…dca89c`) | Approved `004` academic structure/periods/timetable/grading/roster/exam/attendance tables, constraints, triggers and composite FKs; approved five `app_writes.*` functions + approved `INT-04` write path for the five setup/exam tables; approved `R-02` DB-state/owner-marker authorization mechanism replacing the unapproved GUC-only premise; Batch A owner policies on prerequisite tables read by `SECURITY DEFINER` writers; grants/RLS per approved Batch A/F. | Predecessor row/fingerprint; required prerequisite tables/owners/policies present; `app_writes.*`/approved setup-write function signatures, `SECURITY DEFINER`, fixed search_path, owner, grants and RLS assertions; `R-02` approved authorization/actor/lock assertions (no client-settable GUC as sole discriminator); audit row atomic. |
| `005_db_chg_005.sql` — `DB-CHG-005`/`1.0.0`; predecessor `DB-CHG-004`/`1.0.0`; post `FP_DB_CHG_005` | Approved `005-db-chg-005-collaboration-workflow-notifications-transport-facilities.proposed.md` (current proposed hash `81e5f013…25d023`) | Approved collaboration/workflow/approvals/notifications/transport/facilities tables, constraints, triggers, sequences/locking and circular-FK creation strategy; approved recipient identity model for `notification_delivery_logs`; approved `R-04` initial `SUBMITTED` history writer (`AFTER INSERT OR UPDATE OF status` or owner-controlled creation) with validated actor/version and fail-closed initial shape; runtime `approval_history` remains `SELECT`-only; Batch A owner policies; grants/RLS per Batch A/G. | Predecessor row/fingerprint; required tables/owner policies; `R-04` trigger/function/owner/ACL/history assertions; fail-closed rejection of missing/invalid actor or history/initial shape; approved recipient FK/schema; triggers/locking/seq assertions; audit row atomic. |
| `006_db_chg_006.sql` — `DB-CHG-006`/`1.5.1`; predecessor `DB-CHG-005`/`1.0.0`; post `FP_DB_CHG_006` | Approved `006-db-chg-006-knowledge-ai-reporting-storage.proposed.md` (current proposed hash `ff71b40b…24523a`) | Approved knowledge/AI/reporting/storage tables/constraints/triggers/functions; approved `B-01` embedding dimension/index (`vector(...)` exact approved dimension; approved index/opclass/params) and `pgvector` readiness; approved `R-03` `BEFORE INSERT OR UPDATE OR DELETE` lifecycle guard + approved restricted/owner-controlled insert contract; exact compliance-only `set_storage_object_hold_retention(...)` contract and approved worker write paths/grants; Batch A owner policies; grants/RLS per Batch A/C/H. | Predecessor row/fingerprint; fail-closed `to_regtype('vector')`/extension/approved dimension-index assertion (`42704`/`23514` before DDL/audit); `R-03` trigger/INSERT/rejection/grants owner/ACL assertions; compliance function owner/search_path/grants/audit and no runtime/worker direct hold/retention update; worker path assertions; audit row atomic. |

**Note:** columns above summarize the approved-source expectations; the final Gate 2-approved specification (after revisions for `R-02`–`R-04`, `D-01`/`D-02`, `B-01`, and selected Batch options) is controlling. AUTH-01 must not implement any option not explicitly approved, and must not fabricate historical frozen bytes or claim the materialized SQL is a verbatim recovery of missing historical `001`–`006`.

---

## 4. Cross-Cutting Database, Security, and Compatibility Requirements

### 4.1 Database / migration requirements

- PostgreSQL 18; Stage A `007` and Stage B order per `DEC-01`; migrations authored only for `001`–`006`; frozen `007`–`009` unchanged and hash-verified.
- Each migration has a unique immutable `(migration_id, migration_version)` matching manifest entries 1–9; exact predecessor/post-fingerprint continuity; per-file transaction and shared `internal_migrations.stage_b_lock` advisory lock; timeouts `10s`/`5min`; atomic in-transaction audit row.
- `001` creates/owns `internal_migrations.migration_audit_logs` (owned by `app_owner`, `sec_compliance_auditor` read-only `SELECT`, zero runtime/worker access) and `migration_batch_progress`; later migrations verify only.
- Preserve frozen `007` compatibility: six baseline tables present with canonical columns/constraints/FKs (`payment_allocations.amount_minor`, no `batch_id`/`allocation_batch_id`, `FRESH_DB_CHG_003` forbidden objects absent); no changes to frozen `007`–`009` or bootstrap files.
- `app_owner` migration role never gets `BYPASSRLS`/`CREATE EXTENSION`; `CREATE EXTENSION vector` remains superuser/bootstrap-only under separately approved `B-01` change.
- Materialized DDL/triggers/grants must satisfy approved Batch A owner/auditor/runtime policy standard; exact role/ACL/RLS assertions included as preflight/audit inside each migration where specified.

### 4.2 Security / privacy / compliance requirements

- Multi-tenant isolation (`BR-001`/ADR-007): `ENABLE`+`FORCE ROW LEVEL SECURITY` on tenant tables; tenant predicate `school_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`; composite `(school_id, id)` FKs; no unapproved cross-tenant policy; `USING (true)` and `WITH CHECK (true)` only in explicitly approved Batch A exceptions with exact role/table scope; no `BYPASSRLS` grants.
- `SECURITY DEFINER` functions (resolver, `app_writes.*`, compliance function if approved) owned by approved `app_owner`/owner, fixed `search_path`, explicit `REVOKE` from `PUBLIC`/runtime/workers, narrow `EXECUTE` grants, tenant/actor validation, no untrusted client GUC as sole authorization/actor proof (`R-02`/`R-04`), fail closed on missing/invalid context.
- Storage/legal-hold/retention (`R-03`): direct runtime/worker INSERT cannot create non-`STAGED`/deleted/held/restricted-retention rows; hold/retention/object-lock changes only via approved compliance path with audit; runtime/worker no DELETE/TRUNCATE on immutable/lifecycle records.
- Append-only audit/workflow history: `approval_history` runtime `SELECT`-only; initial `SUBMITTED` history and validated actor capture per `R-04`; migration audit rows atomic/non-duplicable; pgaudit `log_parameter=off` remains a runtime/bootstrap property unchanged here.
- Synthetic data only; no real student/guardian/staff/FAN data, credentials, passwords, seeds, or secrets in SQL, fixtures, logs, or evidence; no secret in argv/logs; no direct production data.

### 4.3 Compatibility requirements with approved baselines

- `MD-03` (`sec_trust_anchor_owner` resolver owner, `auth_lookup_owner` retired), `MD-04` (`svc_migrator_login → SET LOCAL ROLE app_owner`, `app_migrator` retired), `MD-07` ownership of migration logs/base objects, `MD-08` domain split (`004`/`005`/`006`).
- `DEC-01` order and phase-aware runner semantics; `DEC-07` session-history exclusion; `INT-10` retained; canonical `payment_allocations.amount_minor`; `NEW-01`/`NEW-05` owner-policy standard; `D-01`/`D-02`/`B-01` protected prerequisites; `R-02`–`R-04` approved resolutions.
- No edits to frozen/protected artifacts except manifest entries 1–6 under AUTH-01 scope and separately approved protected changes already completed/recorded as prerequisites.

---

## 5. Entry Prerequisites (Must Be Closed Before AUTH-01 Becomes Actionable)

| Prerequisite | Required evidence/record | Current state |
|---|---|---|
| P1 — All open user/Gate 2 decisions | Explicit answers/records for Batches A–H (and Batch I decision) from Report 21/22; no option inferred | **OPEN / NOT GRANTED** |
| P2 — All owner confirmations | `B-*` confirmations in Report 22, including security/compliance/DBA/infra/domain/operational; `B-PERF-01` benchmark and `D-11` parity evidence or explicit fail-closed scope | **PENDING; evidence blockers present** |
| P3 — Proposed-document revisions | Approved changes applied to `001`–`006` for selected options, including `R-02`–`R-04`; corrected `R-01` retained; static re-verification; docs remain proposed until Gate 2 approval | **NOT APPLIED (except R-01 correction); PENDING** |
| P4 — Protected versioned changes | `D-01`/`D-02` resolver ownership/read path in versioned bootstrap/`001`; `B-01` `pgvector` Dockerfile/bootstrap + dimension/index; Batch A policy/SQL changes; approved/implemented/verified with hash/diff evidence | **NOT APPROVED / NOT IMPLEMENTED** |
| P5 — Gate 2 approval `AUTH-03` | Explicit approval of proposed `001`–`006` (and Runbook v1.11 if adopted) under versioned governance; approval-register/document-status/version-history updates only if authorized | **NOT APPROVED / PENDING** |
| P6 — Explicit AUTH-01 authorization | Written authorization naming exact scope/outputs/acceptance, referencing this specification (or approved revision) and all prerequisite evidence | **NOT AUTHORIZED / BLOCKED** |
| P7 — No runtime authorization | `AUTH-02`/`APR-RUN-01`/`WP-06` separately remains NOT AUTHORIZED until after AUTH-01 acceptance | **NOT AUTHORIZED / NOT RUN** |

If any prerequisite is missing, contradictory, or evidence fails, AUTH-01 must not start and execution must stop/fail closed; no partial materialization or P1 removal is permitted.

---

## 6. Implementation Sequence (After Explicit AUTH-01 Authorization Only)

1. **Verify entry gates:** confirm P1–P6 records exist and no blocking decision/protected change remains; confirm frozen/protected hashes and current manifest state.
2. **Record scope:** capture exact AUTH-01 approval/scope and baseline hashes of approved source specs and protected changes.
3. **Author migrations in dependency order:** `001 → 002 → 003 → 004 → 005 → 006` from the approved specifications; include required preflights/assertions, canonical names, approved policies/triggers/grants, and comments/provenance distinguishing Option B IoR materialization from unavailable historical bytes.
4. **Static review before manifest update:** check SQL structure/preflight markers/dependency references/approved contracts; verify no `TODO`/`TBD`/placeholder/unapproved option remains; review `R-01`–`R-04`/`D-01`/`D-02`/`B-01` contract implementation text.
5. **Update manifest entries 1–6:** compute actual SHA-256 for each materialized file; populate `sha256`; set approved `digest_status`/remove P1 blocker only as authorized; confirm entries 7–9 and frozen artifact hashes unchanged. Do not edit manifest 7–9.
6. **Execute permitted static/hash/CLI probes:** run `node scripts/verify-kms-stage3-static.mjs` (must exit `0`), dependency/reference/hash/manifest/no-SQL-marker checks, and runner fail-closed probes with DB environment unset (no DB connection/container/runtime). Verify no P1 false pass/fabrication; valid-phase probes must fail closed on missing DB env (not proceed to connection).
7. **Independent review of materialized SQL:** verify fidelity to approved decisions, preflight/security contracts, manifest/digests, protected baseline integrity, and no out-of-scope changes; resolve/record findings.
8. **Report and stop:** produce AUTH-01 materialization evidence with actual commands/outputs/exit codes, file list/hashes/diff, residual risks, and explicit statement that runtime remains NOT RUN/BLOCKED; do not proceed to AUTH-02, acceptance, commit, or push without separate authorization.

---

## 7. Proposed Acceptance Criteria (AUTH-01 Scope)

These criteria are proposed for approval as part of AUTH-01 (or an approved revision). AUTH-01 acceptance status is currently **NOT APPLICABLE / NOT AUTHORIZED**; the criteria below are **NOT RUN / NOT CLAIMED PASSED**.

| ID | Acceptance criterion | Verification evidence required | Current status |
|---|---|---|---|
| `AC-01` | Explicit authorization record names AUTH-01 scope, exact files/manifest entries, approved source-spec versions/hashes, and prerequisite evidence references. | Authorization record and scope reference | **NOT MET — NOT AUTHORIZED** |
| `AC-02` | All blocking decisions/confirmations (Batches A–H, `B-PERF-01`/`D-11` evidence, `R-02`–`R-04`, `D-01`/`D-02`) are explicitly resolved/approved; no open blocking item remains. | Report 22 statuses + approved decision records + proposed-doc revisions | **NOT MET — OPEN** |
| `AC-03` | Protected prerequisites (`D-01`/`D-02` versioned bootstrap/`001`, `B-01` versioned image/bootstrap `pgvector`/dimension-index, Batch A policies) are separately approved/implemented/verified and recorded; AUTH-01 does not sneak edits into them. | Protected change approval/hash/diff evidence | **NOT MET — NOT APPROVED/IMPLEMENTED** |
| `AC-04` | Exactly six SQL files exist at the exact manifest `001`–`006` paths, non-empty, with migration identities/versions matching manifest entries 1–6; no `001`–`006` SQL fabricated/claimed as historical frozen bytes. | File list, sizes, manifest identity comparison, provenance note | **NOT MET — NO SQL EXISTS** |
| `AC-05` | Each SQL implements approved functional/DB contents and fail-closed preflight assertions of its approved spec, including shared transaction/role/lock/audit contract and per-migration assertions in §3 (`R-01` corrected predicates; `002` resolver prerequisites; `003` canonical/guard/helper/rotation/normalization contracts; `004` approved `R-02`/`INT-04`/owner policies; `005` approved recipient/`R-04` history/actor; `006` `pgvector` preflight/`R-03` INSERT guard/compliance/worker contracts). | Independent static/code review of SQL + targeted assertion checks | **NOT MET — NO SQL EXISTS** |
| `AC-06` | Security contract verified statically: approved RLS (`ENABLE`+`FORCE`), least-privilege grants/ACLs, narrow owner/auditor policies, no unapproved `USING (true)`/`BYPASSRLS`/broad DDL privileges; fixed `search_path`/owner/grants for approved `SECURITY DEFINER` functions; append-only/audit/legal-hold controls; synthetic-only/no secrets. | Security review checklist + static grep/assertions + report | **NOT MET — NO SQL EXISTS** |
| `AC-07` | `manifest.json` entries 1–6 have actual matching SHA-256 digests; `digest_status` no longer `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; P1 removed only under this authorization after approved SQL; entries 7–9 and frozen protected artifacts byte-identical. | Manifest diff + digest verification + frozen/protected hash/diff checks | **NOT MET — MANIFEST NULL/BLOCKED** |
| `AC-08` | `node scripts/verify-kms-stage3-static.mjs` exits `0` with all checks passing after authorized changes; dependency/reference/manifest/status/no-SQL-stub checks pass; no unresolved drafting/marker placeholders in materialized SQL; runner CLI probes show fail-closed behavior with no DB connection. | Captured actual commands/outputs/exit codes | **NOT RUN** |
| `AC-09` | Independent review of materialized SQL/diff is completed; findings are resolved or explicitly deferred with approval; reviewer records fidelity to approved decisions and residual risks. | Independent review report/sign-off | **NOT RUN** |
| `AC-10` | No out-of-scope action occurred: no runtime/DB/container/audit execution, no bootstrap/image/frozen baseline/approval-register edits outside approved scope, no application code/test changes, no commit/push, no Stage 3 acceptance/Gate 2 closure/Wave 1. | Git status/diff + command log + boundary attestation | **NOT MET — AUTH-01 NOT STARTED** |
| `AC-11` | Evidence package is archived in authorized evidence location with file hashes/manifest diff/commands/exit codes/review/approvals and unresolved items; no secrets/synthetic only; AUTH-02 remains NOT AUTHORIZED/NOT RUN. | Evidence report/index | **NOT MET — NO EVIDENCE YET** |

**Acceptance rule:** AUTH-01 is accepted only if all `AC-*` criteria are evidenced as PASS and explicit owner/reviewer acceptance is recorded; partial completion does not authorize runtime or P1 removal beyond approved SQL, and acceptance is never implied by static verifier success alone.

---

## 8. Boundaries, Exclusions, and Stop Conditions

- **Prohibited until explicit authorizations:** SQL materialization/manifest update/P1 removal (`AUTH-01`); DB/bootstrap/container/migration execution/runtime tests (`AUTH-02`); protected bootstrap/Dockerfile/frozen edits (separate change control); Stage 3 acceptance/Gate 2 closure/Wave 1/commit/push.
- **Stop and return for approval if:** any prerequisite decision/confirmation is unapproved or contradictory; any protected artifact is missing/unsafe; an approved option cannot be implemented without changing an approved baseline; a security/tenant/RLS invariant would be weakened; SQL would require inventing historical bytes or silently changing accepted contracts; any static/hash/lineage/manifest check fails; any out-of-scope edit is needed; a gate is skipped.
- **No silent fallback:** cannot substitute direct `psql -f` execution or manual bootstrap edits for approved runner/migration governance; cannot bypass `B-01`/`D-01`/`D-02`/`R-02`–`R-04` via placeholders or removed preflights; cannot claim runtime passed.

---

## 9. Current Authorization Status and Next Actions

- **AUTH-01 / `APR-W0D2-01`:** **NOT AUTHORIZED / BLOCKED**; no SQL or manifest action permitted. This report is a proposed scope/acceptance specification for future explicit authorization, not an authorization.
- **Required before authorization:** explicit user/Gate 2 answers to Report 21 Batches A–H (and Batch I decision), owner confirmations in Report 22 (`B-*`, including missing benchmark/parity evidence), proposed-doc revisions (`R-02`–`R-04`, chosen options), protected changes (`D-01`/`D-02`, `B-01`, Batch A policies), Gate 2 approval of proposed `001`–`006`/Runbook v1.11 (`AUTH-03`), then explicit AUTH-01 approval referencing this spec.
- **Not authorized now:** AUTH-02/`APR-RUN-01`/`WP-06`, runtime tests/audits, bootstrap/image changes, DB/container actions, Stage 3 acceptance, Gate 2 closure, Wave 1, commit, push. None was performed.

**Bottom line:** AUTH-01's future scope and acceptance criteria are fully specified and bounded, but the gate is **NOT READY / NOT AUTHORIZED**; Report 26 records the overall readiness classification and coverage.
