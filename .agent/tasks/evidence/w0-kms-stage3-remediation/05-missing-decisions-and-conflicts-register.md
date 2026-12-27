# Phase 1 Deliverable 5 — Missing Decisions and Conflicts Register

- **Date:** 2026-12-26
- **Status:** **PHASE 1 READ-ONLY DISCOVERY — CONFLICTS RECORDED, NOT RESOLVED; NO NEW DESIGN DECISIONS**
- **Authority note:** Per `AGENTS.md` Ask-Before-Change Protocol, each conflict below is stated with exact source locations and implications. None is silently fixed. No baseline, SQL, manifest, or frozen document was modified in Phase 1.

---

## 1. Conflict Register (Observed Contradictions / Incompatibilities)

### C1 — Missing approved specifications and executable SQL for baseline entries `001`–`006`

| Aspect | Detail |
|---|---|
| **Conflict** | Manifest requires six baseline migrations (`ACT-3.2`, `DB-CHG-002`, `DB-CHG-003`, `DB-CHG-004`, `DB-CHG-005`, `DB-CHG-006`) with approved digests/identities, but no corresponding approved SQL files exist and no approved full specifications exist for `DB-CHG-004`/`005`/`006`. |
| **Evidence** | `db/migrations/stage-b-app/manifest.json` entries 1–6 (`sha256: null`, `digest_status: BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`); `db/migrations/stage-b-app/` contains only `007`–`009`; `docs/04-system-design/database/` contains only `physical-database-design-and-migration.md`, `DB-CHG-003...`, `DB-CHG-007 v1.4.8`, addendum v1.4.9; `phase-4-implementation-strategy.md` lines 54–55 name Wave 2 `DB-CHG-004` and Wave 3 `DB-CHG-006 v1.5.1` but those specs are absent; `.agent/tasks/evidence/w0-kms-stage3/corrective-baseline-sql-recovery-report.md` documents local search negative. |
| **Impact** | Stage B runner fails closed exit `2` (`migrate-stage-b.mjs` lines 86–92, 107); no full Stage B chain/audits `002`/`003`/worker runtime proof possible; requirements traceability incomplete. |
| **Conflict type** | Missing approved source / manifest requirement vs repository state. |
| **Resolution needed** | Explicit user direction in Phase 2 / W0-D2: supply authoritative source **or** approve Option B replacement specification/authoring scope and lineage rules. Not resolved in Phase 1. |

### C2 — `auth.resolve_tenant_membership` owner `auth_lookup_owner` vs bootstrap roles/schema ownership

| Aspect | Detail |
|---|---|
| **Conflict** | Physical design states `auth.resolve_tenant_membership` is `SECURITY DEFINER` owned by dedicated non-superuser `auth_lookup_owner`; cluster bootstrap does not create `auth_lookup_owner`, and `auth` schema is owned by `sec_trust_anchor_owner`. §13.1 canonical DDL also omits `ALTER FUNCTION ... OWNER TO auth_lookup_owner`. |
| **Evidence** | `docs/04-system-design/database/physical-database-design-and-migration.md` §12.3 line 487; §13.1 lines 538–548; `db/bootstrap/002_roles_and_privileges.sql` (role list lines 17–18/49–50; schema owner line 72 `ALTER SCHEMA auth OWNER TO sec_trust_anchor_owner`; `auth_lookup_owner` absent across `db/bootstrap/`). |
| **Impact** | Any baseline `002_db_chg_002.sql` implementing canonical DDL verbatim would fail `ALTER FUNCTION ... OWNER TO auth_lookup_owner` or create an owner inconsistent with bootstrap; without `ALTER OWNER`, function would be owned by `app_owner`/`sec_trust_anchor_owner`, violating intended security boundary. |
| **Resolution needed** | Decide whether bootstrap must add `auth_lookup_owner` (new role governance) or canonical DDL/owner boundary must be versioned to an existing role; requires explicit baseline-change approval. |

### C3 — `DB-CHG-003` references role `app_migrator` not present in bootstrap/runbook model

| Aspect | Detail |
|---|---|
| **Conflict** | `DB-CHG-003` §3.2 issues `GRANT USAGE ON SCHEMA internal_migrations TO app_migrator` and `GRANT SELECT, INSERT, UPDATE ON TABLE internal_migrations.migration_batch_progress TO app_migrator`; §3.4 also names `app_migrator` as executor of `mig_003_*` functions. Bootstrap/runbook define `svc_migrator_login` → `app_owner` and no `app_migrator` role. |
| **Evidence** | `docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md` lines 34, 51, 335, 355, 391; `db/bootstrap/002_roles_and_privileges.sql` role/login list; `docs/05-implementation/database-bootstrap-and-migration-runbook.md` §5.2 (`svc_migrator_login` → `SET LOCAL ROLE app_owner`). |
| **Impact** | Executing the documented DDL as written aborts on undefined role `app_migrator`; privilege/actor contract is ambiguous. |
| **Resolution needed** | Decide canonical actor/role name and privilege model in replacement baseline specs; requires user approval before any SQL authoring/revision. |

### C4 — Runbook v1.10 Stage B runner commands/flags incompatible with actual `migrate-stage-b.mjs`

| Aspect | Detail |
|---|---|
| **Conflict** | Runbook instructs `node db/runner/migrate-stage-b.mjs --only 007` (line 107), bare `node db/runner/migrate-stage-b.mjs` (line 112), and prose says `--only 001..007` (line 100). Actual runner accepts only explicit `--phase stage-b-baseline` or `--phase stage-b-008`; any other argument (including `--only`) or missing `--phase` exits `2`. |
| **Evidence** | `docs/05-implementation/database-bootstrap-and-migration-runbook.md` lines 100, 107, 112; `db/runner/migrate-stage-b.mjs` lines 23–32, 42–52, 97–105 (unknown arg/duplicate/blank phase exit 2; required `--phase`). `migrate-stage-a.mjs` supports `--only 007|008` per runbook line 115. |
| **Impact** | Following runbook commands as written fails before any migration; operators may misdiagnose as P1-only failure. |
| **Resolution needed** | Versioned runbook correction (frozen Doc 4.4 v1.10 revision) and/or runner alias decision under explicit change approval; not modified in Phase 1. |

### C5 — Runbook v1.10 Stage B `009` function names differ from actual SQL/addendum/consumers

| Aspect | Detail |
|---|---|
| **Conflict** | Runbook line 175 names nine Stage B `009` functions as: `upsert_kms_pending_operation`, `get_kms_pending_operation`, `mark_kms_pending_operation_in_flight`, `record_kms_pending_operation_success`, `record_kms_failed_attempt`, `list_due_kms_pending_operations`, `claim_kms_retry_operation`, `claim_kms_reconciliation_operation`, `dead_letter_kms_pending_operation`. Actual SQL `009`, addendum v1.4.10 §4A (lines 117–125), audit `003`, and `apps/maintenance-worker/src/db-transitions.ts` use: `record_kms_pending_operation`, `get_kms_pending_operation`, `record_kms_retryable_failure`, `mark_kms_reconciliation_pending`, `complete_kms_pending_operation`, `list_due_kms_pending_operations`, `claim_kms_pending_retry`, `claim_kms_pending_reconciliation`, `get_kms_disposition_state`. Only two names (`get_kms_pending_operation`, `list_due_kms_pending_operations`) overlap exactly. |
| **Evidence** | Runbook line 175; `db/migrations/stage-b-app/009_db_chg_007_stage_b_maintenance_state.sql` lines 122, 214, 250, 304, 329, 357, 407, 467, 543; addendum lines 117–125; `db/audits/sql/003_kms_maintenance_state_contract.sql` lines 5–13; `apps/maintenance-worker/src/db-transitions.ts` lines 50–66. |
| **Impact** | Runbook contract description is inaccurate for 7 of 9 functions; any future implementation following runbook would mismatch SQL/audit/worker. |
| **Resolution needed** | Versioned frozen-document correction (runbook/Doc 4.4 or addendum) under explicit approval; SQL/worker are already implemented/static-checked under prior approval and should not be unilaterally changed in Phase 1. |

### C6 — `DB-CHG-003` approved spec is not a complete executable SQL baseline

| Aspect | Detail |
|---|---|
| **Conflict** | `DB-CHG-003` is labelled “Complete Dependency-Ordered Physical DDL” but (a) only supplies `ALTER`/`CREATE` fragments assuming Activity 3.2 v1.4 base tables that are not defined in the spec; (b) RLS policies for six new tenant tables are provided only as a comment “Example tenant predicate…” (lines 261–263), not executable `CREATE POLICY` statements; (c) trigger attachment for append-only/principal-immutability triggers is comment-only (lines 293–296); (d) §3.4 references `internal_migrations.mig_003_backfill_student_ledger_batch` and `mig_003_reconcile_ledger_under_freeze` that are not defined in §3.2. |
| **Evidence** | `docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md` lines 20–24 (assumes Activity 3.2 tables), 29 (`-- [Executable DDL...]`), 253–267, 293–296, 335, 355, 391. |
| **Impact** | Even a plain extraction of §3.2 cannot execute as a self-contained migration; baseline `001`/`003` cannot be authored by transcription from the approved Markdown alone. |
| **Resolution needed** | Under Option B Phase 2 approval, author missing specification/SQL per approved scope; do not present as historical recovery. |

### C7 — Dependency-attribution labels inconsistent between Stage B `007` error and baseline ownership registers

| Aspect | Detail |
|---|---|
| **Conflict** | Stage B `007` lines 39–46 abort message labels required relations as “missing DB-CHG-003 baseline tables”, but `DB-CHG-003` §3.1 register describes several of these (`school_tenants`, `tenant_memberships`, etc.) as pre-existing Activity 3.2 / `DB-CHG-002` baseline tables, and manifest predecessor is `DB-CHG-006` / `1.5.1`. Also `public.outbox_events` creator is not established in any located approved document. |
| **Evidence** | `db/migrations/stage-b-app/007_db_chg_007_stage_b.sql` lines 39–46; `DB-CHG-003` §3.1 lines 18–25; manifest entries 1–7; physical design §9 (outbox rules, no located DDL). |
| **Impact** | Cannot verify which of entries 1–6 must create each relation; future replacement baselines risk duplicate/missing objects. |
| **Resolution needed** | Establish exact object-to-baseline ownership in Phase 2 specs, with approved mapping. |

### C8 — Predecessor/fingerprint state labels partly ambiguous

| Aspect | Detail |
|---|---|
| **Conflict** | Manifest entry 1 `predecessor = EMPTY_BOOTSTRAPPED` / `pre_fingerprint = null` and entry 3 result fingerprint is `FP_DB_CHG_003`; runbook §5.1 table writes `FP_DB_CHG_003 (FRESH_DB_CHG_003)`. Stage B `007` recognizes six starting variants (`FRESH_DB_CHG_003`, `V1_0`–`V1_4_EQUIVALENT`) based on catalog flags. The mapping of `FRESH_DB_CHG_003` to a specific manifest state after `001`–`006` is not explicitly defined in the approved specs beyond runner code/adoption rule. |
| **Evidence** | Manifest entries 1–7; runbook line 165; `007` lines 53–69; `migrate-stage-b.mjs` lines 219, 408–446; runbook lines 269, 303. |
| **Impact** | Fingerprint expectations for replacement baseline implementations need exact catalog-state definitions; guessing may break `migrate-stage-b.mjs` and adoption detection. |
| **Resolution needed** | Confirm/define catalog fingerprints in Phase 2 spec (or verify existing runner logic) under approved scope. |

---

## 2. Missing Decisions Register (For Gate 1 User Decision)

> These are **open decisions**, not made by this Phase 1 report. No work proceeds on them until explicit user approval.

| ID | Decision required | Why it is needed | Options / notes (no recommendation adopted) |
|---|---|---|---|
| `MD-01` | Authorize Phase 2 Option B specification authoring scope (which of the six baselines are covered, in what order, with what deliverables) | Phase 1 only authorized; no SQL/spec authoring yet | e.g., author six replacement baseline specifications; or subset; or await external W0-D2 source |
| `MD-02` | Establish provenance/lineage model for replacement baselines | Option B replacement is not historical recovery; manifest currently declares historical identities/versions/predecessors/fingerprints | Reuse manifest identities/versions vs introduce new versioned identities and update manifest under approved change; must decide how audit rows/fingerprints map |
| `MD-03` | Resolve C2 (`auth_lookup_owner` vs bootstrap roles/auth schema owner) | Affects `DB-CHG-002`/`001` role/ownership DDL and security boundary | Add dedicated bootstrap role vs reassign owner vs other approved model — requires security/baseline approval |
| `MD-04` | Resolve C3 (`app_migrator` vs `svc_migrator_login`/`app_owner`) | Affects `DB-CHG-003` grants/actors and `mig_003_*` executor wording | Decide canonical role/privilege semantics |
| `MD-05` | Resolve C4 (runbook runner commands/flags) | Frozen Doc 4.4 v1.10 conflicts with actual runner contract | Versioned runbook revision vs runner compatibility alias — requires explicit change approval |
| `MD-06` | Resolve C5 (Stage B `009` function-name listing in runbook) | Frozen runbook line 175 conflicts with approved SQL/addendum/audits/worker | Versioned runbook/addendum correction preserving history; no silent rewrite |
| `MD-07` | Resolve C6/C7 (complete executable schema details and object ownership mapping for entries 1–6) | Approved DB-CHG-003 spec has placeholders/undefined helper functions; ownership of `school_tenants`/`outbox_events`/tenant closure tables unclear from located sources | Must be specified in Phase 2 replacement specs with explicit scope/acceptance; requires user approval |
| `MD-08` | Decide `DB-CHG-005` scope/owner (no spec located anywhere) | Manifest entry 5 requires `DB-CHG-005 / 1.0.0`; no wave/module/doc maps to it | User/custodian must identify expected domain/spec or confirm replacement scope |
| `MD-09` | Decide whether/when to authorize `APR-W0D2-01` (materialization/manifest digest updates) and `APR-RUN-01`/`WP-06` (runtime verification) | Separate authorities; currently deferred/not authorized | Do not infer from Phase 2 approval |
| `MD-10` | Decide disposition of existing P1 blocker label and `Stage B 001–006` manifest blocker after replacement specs (only after later authorization) | Must not remove `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` during specification preparation per task rules | Defer until materialization/change-control phase |

---

## 3. Side Observations (Non-Blocking, Recorded for Traceability)

1. **Historical evidence SHA drift:** `corrective-baseline-sql-recovery-report.md` records manifest SHA `8754f161d76fc47962bcbcf8fcdf2571144a6c8a2774aa5e2ebe881aab3b80fa` at its 2026-12-26 planning time; current manifest (after Stage B `009` entry addition and Stage B `008` digest update in later corrective implementation) is `9e23806143d91cae0a07774286f617b1e1bbc80e70a1c68f5ccbdd01702aea48`. This reflects the documented sequence (manifest changed after D4), not an unresolved contradiction; historical report should be read as historical.
2. **Frozen Stage B `007` requires old Stage A verifier overloads while Stage A `008` drops them.** This tension was already resolved by approved `DEC-01` Option 1 order (Stage A `007` → Stage B `001–007` → Stage A `008` → Stage B `008` → Stage B `009`); no new decision needed. Recorded because any replacement baseline must preserve that order.
3. **`DB-CHG-003` line 54–59 names ETB-only CHECK constraints; `physical-database-design-and-migration.md` §3.3 says `amount_minor BIGINT` + `currency_code CHAR(3)` default `'ETB'`.** Not treated as conflict (aligned), noted for replacement spec consistency.
4. **No `docs/04-system-design/database/` spec exists for `DB-CHG-004`/`005`/`006`.** `requirements-traceability-matrix.md` maps use cases to `DB-CHG-007` and `DB-CHG-003` only; no missing-spec traceability contradiction found, but requirement coverage gaps remain (Deliverable 4).

---

## 4. Conflict Summary Count

| ID | Short title | Blocks Phase 2 spec? | Blocks SQL authoring? |
|---|---|---|---|
| C1 | Missing baseline specs/SQL `001`–`006` | Yes (scope decision MD-01) | Yes |
| C2 | `auth_lookup_owner` role absent/owner mismatch | Yes (MD-03) | Yes |
| C3 | `app_migrator` undefined role | Yes (MD-04) | Yes |
| C4 | Runbook runner command mismatch | No for specs (docs fix later) | No, but must fix before operational use |
| C5 | Runbook Stage B `009` function names mismatch | No (SQL/addendum/worker aligned; docs correction later) | No |
| C6 | `DB-CHG-003` non-executable placeholders / undefined helpers | Yes (MD-07) | Yes |
| C7 | Object-baseline ownership attribution ambiguity | Yes (MD-07) | Yes |
| C8 | Fingerprint/state mapping ambiguity | Yes (MD-02/MD-07) | Yes |

**Explicit statement:** Phase 1 has not resolved any conflict, has not modified any approved/frozen baseline or SQL, and has not made any design decision.
