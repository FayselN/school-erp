# Wave 0 KMS Stage 3 Corrective Approval Request (D5)

- **Plan ID:** `PLAN-W0-KMS-S3-REMEDIATION-001`
- **Date:** 2026-12-26
- **Status:** **AWAITING EXPLICIT USER APPROVAL — NOTHING AUTHORIZED BY THIS DOCUMENT**
- **Basis:** Independent review decision **`NOT ACCEPTED`**; validated findings `S3-01`–`S3-18` in D2 (`S3-12` partially confirmed/overstated; others confirmed)
- **Deliverables for review:** D1 corrective plan, D2 findings matrix, D3 baseline impact matrix, D4 baseline SQL recovery report, this D5 approval request

> **No blanket approval:** Each approval item below is a separate authority. Approving one item does **not** approve any other item, a later work package, baseline materialization, runtime execution, gate closure, commit/push, or implementation start. Silence, a general request to continue, or partial approval is not inferred as approval. Please explicitly name approved/denied item IDs and choices.

---

## 1. Current Gate and Status Snapshot

| Item | Current state |
| --- | --- |
| Stage 3 implementation | **NOT ACCEPTED** per independent review |
| W0-D1 | **BLOCKED** |
| W0-D2 | **NOT AUTHORIZED** |
| Wave 1 | **NOT AUTHORIZED** |
| `P4-C06` | **OPEN** |
| Final Gate 2 | **PENDING** |
| `CR-W0D1-004` | Remains **SUPERSEDED** by `W0-D1-PROP-001` R1 and `PLAN-W0-KMS-S3-001`; history preserved |
| Baseline SQL `001`–`006` | **ABSENT / UNRECOVERED LOCALLY**; manifest entries 1–6 `sha256:null`; W0-D2 source delivery required (D4) |
| Corrective implementation | **NOT STARTED / NOT AUTHORIZED** |
| Existing files/history | Preserved; no app/SQL/migration/Docker/Compose/docs/lockfile/manifest modifications made during planning; no containers/migrations/DB scripts/tests/dependency installs/commits/pushes run |

---

## 2. Required Design/Contract Decisions (Approve or Select)

These decisions determine implementation details and must be explicit before the affected work starts.

| Decision ID | Topic / finding | Options and impact | Recommendation | Required approval consequence |
| --- | --- | --- | --- | --- |
| `DEC-01` | `S3-01` fresh-install sequencing | **Option 1:** phase-aware order **Stage A `007` → Stage B `001`–`007` → Stage A `008` → Stage B `008`**, no edits to frozen `007`; update Doc 4.4/addendum. **Option 2:** approved transitional/compatibility migration mechanism (larger migration-governance/schema change). **Option 3:** edit Stage B `007` to accept 8-arg verifier — **rejected** (violates frozen SQL). | **Option 1** | Requires `APR-CODE-01` + `APR-FRZ-01` (formal documentation/sequence change) and later `APR-W0D2-01` + `APR-RUN-01`. |
| `DEC-02` | `S3-08` deletion timing contract | **Recommended:** server-authoritative `now`; reject client-supplied `scheduledAt` as invalid/unexpected security field; deletion delay configurable with default `604800` for local-dev, no hardcoded `1` in worker. Alternative: accept/validate future-only client timestamp (weaker; not recommended); retaining hardcoded 1s rejected. | Reject client `scheduledAt`; default `604800` configurable within bounds | `APR-CODE-03` + `APR-FRZ-01` for contract/spec wording alignment. |
| `DEC-03` | `S3-14` unknown/disallowed key response and bind default | **Recommended:** uniform denial for unknown key vs wrong-purpose lookup (recommended `403 KMS_ACCESS_DENIED` for both after workload operation authorization) with no existence disclosure; malformed percent-encoding `400`; bare-metal default bind `127.0.0.1` with Compose explicit `0.0.0.0`. Alternative: uniform `404` for both (also removes oracle; requires contract wording). | Uniform `403` + malformed encoding `400` + loopback default | `APR-CODE-03` + `APR-FRZ-01` revision if API/error contract wording changes. |
| `DEC-04` | `S3-15` duplicate provisioning-key semantics | **Option A (recommended):** preserve E1b least privilege; make duplicate registration an explicit documented existence-only no-op (clear warning/result: stored key equality not verified) + operator verification procedure; adapter fixes regardless. **Option B:** add narrowly scoped `SECURITY DEFINER` verification function to compare stored key bytes/fingerprint; requires separate SQL/migration/architecture change record and manifest/addendum updates. **Option C:** grant broad table `SELECT` — **rejected** (violates E1b least privilege). | Option A; Option B only under separate explicit SQL approval | `APR-CODE-03`; if Option B selected, additional `APR-SQL-*`/change-request authority must be requested before implementation. |
| `DEC-05` | `S3-12`/`S3-17` inaccurate runbook claim about `kms_deletion_effective_at` guard checking | **Recommended:** correct Doc 4.4 wording to actual audit/test coverage and document that transition-boundary SQL tests verify `<`/`=`/`>` guards; extend audit 002/test SQL grants/owner checks (per `S3-12` narrower confirmed scope). Alternative: attempt to add audit-002 guard-presence check (brittle source-text check; not recommended); do not silently leave inaccurate claim. | Correct wording truthfully + extend actual grant/owner assertions and boundary tests | `APR-FRZ-01` (Doc 4.4) + `APR-SQL-03` (audit/tests). |
| `DEC-06` | `S3-03` durable pending/reconciliation design | Proceed with bounded retries + state-derived reconciliation/durable state only within approved architecture. If satisfying restart-safe persistence requires **new tables/functions/schema or queue contract changes**, implementation must **stop** and request separate SQL/migration/architecture approval before creating them. No fabricated state/time; no Redis-only replacement for PostgreSQL authority. | Bound retries and use existing approved DB state if design confirms sufficient; otherwise stop for separate schema/architecture CR | `APR-CODE-02` limited to code-only design; any schema change is **not** approved by this request. |
| `DEC-07` | `S3-18` `session_history.json` handling | User must decide whether to relocate the untracked ~7.3 MB transcript outside the repo, keep it locally excluded via `.dockerignore`/git ignore, or remove it. **Planning handling:** not read, moved, deleted, or committed. | User-directed relocation outside repo (preserve until explicit instruction); never read contents | Separate `APR-USER-01`; `APR-INFRA-01` only adds ignore exclusion, not deletion. |

---

## 3. Separated Approval Items

Approve only the items you intend. All paths/scopes are bounded; any change outside them requires a new request.

### 3.1 Documentation-only / derived governance approvals

| Item ID | Scope | Exact paths/artifacts (proposed) | Explicit exclusions | Dependencies |
| --- | --- | --- | --- | --- |
| `APR-DOC-01` | Update derived/management governance records and CR headers to reflect true Stage 3/review/correction state after approved work; preserve history; add evidence/status notes | `.agent/decisions/change-requests/CR-KMS-001.md`–`CR-KMS-006.md` status headers/traceability; `.agent/tasks/current-*.md`, `implementation-status.md`, `task-registry.yaml`, corrective plan/report status notes; `.agent/decisions/*` management records as needed; new evidence notes under `.agent/tasks/evidence/w0-kms-stage3/` | No editing approved/frozen docs under `docs/`; no rewriting historical evidence logs; no changing code/SQL/manifest/Compose | After/alongside implementation scope; may be approved now for status reconciliation. |
| `APR-DOC-02` | Add new sanitized evidence reports/notes for D1–D5 and future runs without modifying historical logs | New files under `.agent/tasks/evidence/w0-kms-stage3/`; existing D1–D5 corrective planning files marked as planning-only | No secret values; no overwriting existing logs; no claiming unexecuted tests passed | Can accompany `APR-RUN-01`; evidence creation only after execution for test results. |

### 3.2 Frozen-baseline / formal documentation approvals

| Item ID | Scope | Exact paths/artifacts (proposed) | Explicit exclusions | Dependencies |
| --- | --- | --- | --- | --- |
| `APR-FRZ-01` | Versioned formal documentation/governance revisions to resolve `S3-17` contradictions/stale claims and record approved sequencing/API-contract changes; formal change record and version/approval register updates preserving history | Next versioned revisions of approved Docs 4.2 (`repository-and-service-architecture.md`), 4.3 (`local-and-ci-environment-blueprint.md`), 4.4 (`database-bootstrap-and-migration-runbook.md`), 4.5 (`verification-and-test-harness-plan.md`), 4.6 (`coding-standards-and-contract-generation.md`), D1 scaffold (`wave-0-deliverable-1-scaffold.md`), KMS-local proposed spec if contract alignment required; Doc 4.4 line 312 wording correction per `DEC-05`; relevant status/approval/version registers and formal change record | **No edits to frozen `DB-CHG-007 v1.4.8` spec; no edits to frozen Stage A/B `007` SQL; no edits to `infra/redis/users.acl.template`; no silent rewrite of history** | Requires approved `DEC-01` sequencing and any approved contract decisions (`DEC-02`/`DEC-03`/`DEC-05`) before relevant wording is finalized; formal change-record authority. |
| `APR-FRZ-02` | Versioned `DB-CHG-007` addendum revision to record updated Stage A/B `008` digests/statements and change traceability if `SQL` corrections modify `008` files | `docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md` (new versioned revision/addendum, preserving historical content) and associated manifest digest references | No edits to frozen `v1.4.8` or frozen `007` SQL; no changes to manifest baseline entries 1–6 except approved W0-D2 materialization | Requires approved `APR-SQL-02` and/or `APR-SQL-03` changes to Stage A/B `008`; re-verification via `APR-RUN-01`. |

### 3.3 SQL / migration / audit / test-data approvals

| Item ID | Scope | Exact paths/artifacts (proposed) | Explicit exclusions | Dependencies |
| --- | --- | --- | --- | --- |
| `APR-SQL-01` | `S3-04`: harden bootstrap `004` whole-string hex validation and safe psql credential binding; no secret in argv/logs | `db/bootstrap/004_kms_registry_provisioner_login.sh`; bootstrap tests/evidence | No role/privilege expansion beyond E1b; no new secrets printed; no schema semantics change | Can proceed after approval independent of missing baseline for script tests; real-PG rerun under `APR-RUN-01`. |
| `APR-SQL-02` | `S3-12` (confirmed narrower scope) + `S3-16` SQL portions: harden/complete assertions in Stage A `008` and Stage B `008` (role membership/extra memberships/inherit flag, lowercase hex, explicit UTC/offset timestamp; all-four-function positive/unexpected grants/PUBLIC/owner checks) and update governed digests only for changed files | `db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql`; `db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql`; `db/migrations/stage-b-app/manifest.json` entry 8 SHA-256 **only if** `008` changes; associated contract/negative tests; addendum digest record via `APR-FRZ-02` | **Do not edit frozen `007` files or `v1.4.8`; do not populate manifest entries 1–6 here; no unapproved schema/function behavior change beyond assertions/strictness** | Requires `DEC-05` decision; real execution after `APR-W0D2-01` + `APR-RUN-01`; test updates under SQL/test approval. |
| `APR-SQL-03` | `S3-12` audit/test SQL correction: extend `002_kms_verifier_transition_contract.sql` and `008-kms-contract.test.sql` grant/owner assertions to all four transition functions/PUBLIC and add negative regression tests | `db/audits/sql/002_kms_verifier_transition_contract.sql`; `tests/db-verification/migrations/008-kms-contract.test.sql`; related DB test scripts | No edits to frozen `007`/`v1.4.8`/ACL template; no fabricated SQL; no weakening existing checks | Can be authored after approval; execution requires W0-D2 baseline materialization and `APR-RUN-01`; coordinates with `APR-SQL-02`. |
| `APR-SQL-04` *(conditional; not requested now)* | Only if `DEC-04` Option B or `DEC-06` requires new schema/functions: separate narrowly scoped SQL/migration/function change with full identity/lineage/audit/security review | To be specified in a new change request after design review | Not approved by this D5; no schema/function creation authorized now | Requires new explicit approval + migration governance; no reconstruction of existing baseline. |

### 3.4 Code / runner / application approvals

| Item ID | Scope | Exact paths/artifacts (proposed) | Explicit exclusions | Dependencies |
| --- | --- | --- | --- | --- |
| `APR-CODE-01` | `S3-01`/`S3-02`/`S3-07`: phase-aware fail-closed Stage A/B migration runners; re-evaluate audit table visibility; remove dead `auth.sec` query; harden legacy adoption (in-transaction catalog fingerprint, HTTPS/allowlist, safe parameterized binding); runner/unit tests | `db/runner/migrate-stage-a.mjs`; `db/runner/migrate-stage-b.mjs`; `db/runner/adopt-legacy-baseline.mjs`; runner/adoption tests | No edits to frozen `007`/`v1.4.8`; no runtime execution until `APR-RUN-01`; no changing manifest 1–6 digests (W0-D2); no bypassing fail-closed checks | Requires `DEC-01` Option 1 + `APR-FRZ-01` sequence/docs change; full tests need `APR-W0D2-01` and `APR-RUN-01`. |
| `APR-CODE-02` | `S3-03` + `S3-09`: bounded retry/backoff; remove in-memory-only pending fragility and fabricated reconciliation state/time; `SHOW pgaudit.log_parameter = 'off'` fail-closed startup assertion; tests | `apps/maintenance-worker/src/main.ts`; `apps/maintenance-worker/src/processor.ts`, `reconciliation.ts`, `db-transitions.ts` and related config/tests as needed | **No new DB schema/functions/table changes without separate SQL/architecture approval (`DEC-06`)**, no fabricated DB evidence, no unauthorized mutation, no dependency/lockfile changes | Can implement code-only pieces after approval; any schema dependency stops for separate approval; real-PG proof needs `APR-W0D2-01` + `APR-RUN-01`. |
| `APR-CODE-03` | `S3-08`/`S3-10`/`S3-14`/`S3-15` (Option A default)/`S3-16` TS portion: KMS deletion timing contract, allowlisted public-key cache fetch + TTL/rotation invalidation, uniform denial/malformed URI 400/loopback bind default, provisioning duplicate semantics/dead branch + adapter validation/streaming cap/forbidden private field, fail-closed missing `awsRequestId`; tests | `infra/kms-local/lifecycle.mjs`, `server.mjs`, `config.mjs`, `auth.mjs` and related files; `apps/kms-worker/src/processor.ts`, `public-key-cache.ts`, config/tests; `apps/maintenance-worker/src/response-verifier.ts`; `packages/kms-adapter/src/local-http-client.ts`; `scripts/provision-local-kms-verification-keys.mjs`; related tests | No Redis public-key path; no E1b privilege widening; no `privateKeyBase64`/secret exposure; no dependency install without separate approval; no production parity claim (`P4-C06` stays OPEN) | Requires decisions `DEC-02`/`DEC-03`/`DEC-04`; docs alignment via `APR-FRZ-01`; tests via `APR-RUN-01`; Option B would need separate SQL approval. |

### 3.5 Infrastructure / repository hygiene approvals

| Item ID | Scope | Exact paths/artifacts (proposed) | Explicit exclusions | Dependencies |
| --- | --- | --- | --- | --- |
| `APR-INFRA-01` | `S3-13` + `S3-18` infrastructure/test-invocation portions: add root `.dockerignore` (secrets/env/git/node_modules/session history/logs excluded); replace whole `.secrets/` directory mounts with service-specific individual read-only secret file mounts; evaluate/remove `KMS_REGISTRY_DB_PASSWORD` from service environment via approved secret-delivery mechanism without breaking bootstrap; correct test globs/count reporting; update static isolation tests | New root `.dockerignore`; `infra/docker-compose.yml`; `infra/docker/container-secret-init.sh` and related Compose/secret scripts as approved; `scripts/init-local-secrets.sh` if required; test invocation/scripts and static isolation tests; associated docs via `APR-FRZ-01`/`APR-DOC-01` | **No secret printing/copying into repo or evidence; no deleting/reading `session_history.json`; no changing Redis ACL template; no full Compose/MinIO boot without separate runtime authorization/resolved blockers; no dependency/lockfile change** | `APR-RUN-01` for build/container checks; `APR-USER-01` for `session_history.json`; preserve historical evidence logs. |

### 3.6 W0-D2 baseline SQL delivery/materialization approval (separate gate)

| Item ID | Scope | Exact requirements | Explicit exclusions | Dependencies |
| --- | --- | --- | --- | --- |
| `APR-W0D2-01` | Authorize **only** receiving and materializing `001_activity_3_2_base.sql`–`006_db_chg_006.sql` verbatim from an authoritative approved source supplied/identified by user/custodian, verifying provenance/checksums/identities, then updating `manifest.json` entries 1–6 digests under approved change control | Must follow D4 §4: authoritative source identity, verbatim delivery, independent SHA-256 verification, identity/order verification, conflict stop rule, before/after manifest hash record; all six files and provenance/evidence sanitized | **No reconstruction/fabrication from docs; no placeholder SQL; no guessed hashes; no Wave 1; no full Stage B runtime proof under this item alone; no edits to frozen `007`/v1.4.8/ACL template** | User must first provide/identify the authoritative source and provenance; `APR-SQL-02`/`APR-CODE-01` integration; execution still requires `APR-RUN-01`. |

### 3.7 Runtime verification and evidence execution approval

| Item ID | Scope | Proposed execution scope (sanitized evidence only) | Explicit exclusions | Dependencies |
| --- | --- | --- | --- | --- |
| `APR-RUN-01` | Authorize disposable/scoped runtime verification of approved corrections and archive sanitized logs; no secret output; explicit PASS/FAIL/BLOCKED/NOT RUN labeling | Disposable PostgreSQL 18: bootstrap `001`–`004` (including hardened `004`), Stage A/B chain in approved sequence after W0-D2 materialization, audit `001`/`002`, Stage B `008` contract/transition boundary/zero-mutation/tamper/competing-runner tests, real `pg` driver worker protocol suite; real Redis 7.4 suite against ACL materialized from unchanged `infra/redis/users.acl.template` including role-denial checks; static/build/lint/typecheck/unit tests and approved harmless Docker build/container secret-mount checks if infra scope approved | **No full Compose/MinIO boot** while `W0-D1-OPEN-003`/`W0-D1-OPEN-002` remain unresolved/blocked (unless separately authorized after resolution); no production/staging claims; no commits/pushes; no secret exposure; no unexecuted test marked passed; no closing W0-D1/P4-C06/Gate 2 | Requires corresponding code/SQL/infra approvals and `APR-W0D2-01` for Stage B tests; `DEC-*` decisions; dependency changes (if any) need separate approval first. |

### 3.8 User file-handling approval

| Item ID | Scope | Options | Constraints |
| --- | --- | --- | --- |
| `APR-USER-01` | Handling of untracked repository-root `session_history.json` (~7,316,678 bytes) | (a) Relocate outside repo preserving file (recommended); (b) keep in place and exclude via `.dockerignore`/ignore rules; (c) remove only on explicit user confirmation. | Contents were **not read**; do not commit or print; no automatic deletion/move without explicit instruction. |

---

## 4. Not Requested / Explicitly Not Authorized by D5

Even if multiple approval items are approved, D5 does **not** authorize:

1. Editing frozen `DB-CHG-007 v1.4.8`, frozen Stage A/B `007` SQL, or `infra/redis/users.acl.template` (no approval is requested for those edits).
2. Reconstructing/fabricating baseline SQL `001`–`006` or inventing/changing manifest digests outside `APR-W0D2-01` approved materialization.
3. Starting Wave 1, closing W0-D1, closing `P4-C06`, or closing Final Gate 2; acceptance requires later independent re-review and gate governance.
4. Deleting, moving, reading, or committing `session_history.json` (solely `APR-USER-01` with explicit direction).
5. Changing dependencies/lockfiles (separate approval required if a test/tool needs one).
6. Full Compose/MinIO boot or any production/staging operation; existing blockers remain.
7. Executing migrations/SQL/containers/tests before corresponding approvals (`APR-RUN-01` and prerequisites) are granted.
8. Committing or pushing any change.

---

## 5. Recommended Approval Sequence (Minimal Safe Order)

1. **Review/accept planning deliverables D1–D5** and select all `DEC-*` decisions, especially `DEC-01` Option 1 and `DEC-04` Option A.
2. Approve **scoped implementation** after decisions:
   - `APR-CODE-01` + `APR-FRZ-01` (sequence/runner/docs) and `APR-SQL-01` (bootstrap hardening);
   - `APR-SQL-02` + `APR-SQL-03` + `APR-FRZ-02` (SQL assertions/digests) as appropriate;
   - `APR-CODE-02` and `APR-CODE-03` (workers/KMS hardening, stopping before any new schema);
   - `APR-INFRA-01` (hygiene/secret-mount test-invocation changes) + `APR-USER-01` direction;
   - `APR-DOC-01`/`APR-DOC-02` for status/evidence maintenance.
3. Deliver the **authoritative source for `001`–`006`** (D4) and approve **`APR-W0D2-01`** to materialize verbatim and update manifest entries 1–6.
4. Approve **`APR-RUN-01`** and execute the scoped sanitized verification suites; archive evidence without rewriting historical logs.
5. Submit corrected implementation/evidence for **independent re-review**; only then consider W0-D1/Stage 3 acceptance decisions. W0-D2 full chain, Wave 1, `P4-C06`, and Gate 2 remain separately governed.

---

## 6. How to Respond

Please reply with explicit item-level decisions, for example:

```text
Approved: DEC-01=Option 1, DEC-02=..., DEC-03=..., DEC-04=Option A, DEC-05=..., DEC-07=relocate,
APR-CODE-01, APR-FRZ-01, APR-SQL-01, APR-RUN-01...
Denied/deferred: ...
Additional constraints: ...
```

Any item not explicitly approved remains **NOT AUTHORIZED**. No work will begin and no files will be modified on the basis of this planning deliverable without your explicit response and applicable governance change records.
