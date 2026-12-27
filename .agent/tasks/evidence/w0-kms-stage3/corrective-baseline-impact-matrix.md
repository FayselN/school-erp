# Wave 0 KMS Stage 3 Corrective Baseline & Change Impact Matrix (D3)

- **Plan ID:** `PLAN-W0-KMS-S3-REMEDIATION-001`
- **Date:** 2026-12-26
- **Status:** **PLANNING ONLY — NO APPROVED BASELINE OR IMPLEMENTATION FILE MODIFIED**
- **Review basis:** Independent Antigravity Stage 3 review decision **`NOT ACCEPTED`**, findings `S3-01`–`S3-18` (validated in D2)
- **Related artifacts:** D1 plan, D2 findings matrix, D4 baseline SQL recovery report, D5 separated approval request

> **Authority rule:** This matrix identifies what would have to change and which approval authority each change needs. It does not approve, perform, or schedule any change. Approved/frozen documents and SQL remain unchanged unless a separate, explicit, versioned change approval is granted under repository governance.

---

## 1. Current Baseline Identity Snapshot (Read-Only Verification)

| Artifact | Current state / identity | Current SHA-256 (verified while planning) | Planning handling |
| --- | --- | --- | --- |
| `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` | `DB-CHG-007` / `1.4.8`, frozen specification | `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb` | **Protected.** Must remain byte-for-byte unchanged; no approval requested to edit it. |
| `db/migrations/stage-a-security/007_db_chg_007_stage_a.sql` | `DB-CHG-007` / `1.4.8`, verbatim frozen Stage A SQL | `ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5` | **Protected.** Never edit. |
| `db/migrations/stage-b-app/007_db_chg_007_stage_b.sql` | `DB-CHG-007` / `1.4.8`, verbatim frozen Stage B SQL | `838fdb9c59aec24e5f57c99d6e69be0805cbdeb2cc4e2475c0fb685f888d279d` | **Protected.** Never edit; manifest entry 7 must retain this digest. |
| `infra/redis/users.acl.template` | Local Redis ACL template (`redis_kms`/`redis_maintenance` include `+info`) | `2f8d091086b8ceb24a13e40ab806122ee3a86713ba038ac53cbabf1ae4e350bb` | **Protected in this plan.** No approval requested to modify; `S3-11` first re-verifies against unchanged template. |
| `db/migrations/stage-b-app/manifest.json` | Contiguous entries `001`–`008`; entries 1–6 `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`; entries 7–8 populated | `8754f161d76fc47962bcbcf8fcdf2571144a6c8a2774aa5e2ebe881aab3b80fa` | **Unchanged in planning.** Entries 1–6 may be populated only from verbatim approved baseline SQL under separate W0-D2/materialization approval; entry 8 digest update only if approved SQL correction changes Stage B `008`. |
| `db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql` | Versioned Stage A `007` companion (`DB-CHG-007-KMS` / `1.0.0`) | `f484ee3f6ae4b1693ca11ac9cf74e363da8ec097f1214a85f9b69898058dabcd` | Changeable only under approved SQL/migration scope; digest/addendum/documentation update required. |
| `db/migrations/stage-b-app/008_db_chg_007_stage_b_kms_contract.sql` | Versioned Stage B `007` companion (`DB-CHG-007-KMS` / `1.0.0`) | `9f991c8bd95825bdfa0fc58d8219e78118424415595ba12f63ffe7d762e071d4` | Changeable only under approved SQL/migration scope; manifest entry 8 + addendum digest update required if changed. |
| `docs/04-system-design/database/DB-CHG-007-v1.4.9-kms-addendum.md` | Versioned addendum recording Stage 3 contract, order, and evidence | `86e11b04f376ceb39f5be86726cedd8329f6833f15a3631c83ce69594e9867d0` | Versioned change-controlled revision needed if ordering/digests/contract statements change; do not silently rewrite. |
| `db/bootstrap/004_kms_registry_provisioner_login.sh` | Bootstrap script for `svc_kms_registry_login` | `690fe32fd7603efbe4a3df0e27e96ba1933d5a7ba454c99b29a301d76cf86b7a` | Changeable only under approved bootstrap/SQL/security scope. |
| Approved Docs 4.2 v1.2, 4.3 v1.7, 4.4 v1.9, 4.5 v1.2, 4.6 v1.3 | Approved/frozen Stage 3-aligned versions in conflict with `independent review pending` status metadata (`S3-17`) | Not hashed in this plan | Do not edit under implementation-only approval; versioned revision + formal frozen-baseline change approval required. |
| `docs/05-implementation/wave-0-deliverable-1-scaffold.md` | Stale v1.3 scaffold/status references (`S3-17`) | Not hashed in this plan | Versioned documentation/baseline change approval required. |
| `.agent/decisions/change-requests/CR-KMS-001.md`–`CR-KMS-006.md` | Management headers still `APPROVED — PENDING IMPLEMENTATION` (`S3-17`) | Not hashed in this plan | Management/derived documentation reconciliation under documentation-only approval, preserving history. |
| Historical Stage 3 evidence under `.agent/tasks/evidence/w0-kms-stage3/` | Existing `static-checks.log`, `build-lint-unit.log`, `redis-protocol-real.log`, `db-verification.log`, `audit-runner.log`, etc. | Preserved | **Do not rewrite history.** Add new corrected evidence files/reports; accurately label prior counts/gaps (`S3-18`). |

### 1.1 Baseline SQL not present (prerequisite)

`db/migrations/stage-b-app/001_activity_3_2_base.sql`, `002_db_chg_002.sql`, `003_db_chg_003.sql`, `004_db_chg_004.sql`, `005_db_chg_005.sql`, and `006_db_chg_006.sql` are absent from the current repository, Git history, and checked local archives. Their approved bytes/checksums are unknown. See D4. **No reconstruction, placeholder SQL, or manifest hash invention is permitted or proposed.**

---

## 2. Approval Categories Used in This Matrix

| Code | Approval category | Typical scope | Does not include |
| --- | --- | --- | --- |
| `DOC` | Documentation-only / derived governance records | `.agent` task/status/CR headers, management records, evidence notes; preserving history | Editing approved/frozen baseline documents |
| `FRZ` | Frozen-baseline / formal documentation change | Versioned revisions to Docs 4.2–4.6, D1 scaffold, Doc 4.4 runbook, DB addendum, version/approval registers; formal CR/change record | Editing `DB-CHG-007 v1.4.8`, frozen `007` SQL, or `infra/redis/users.acl.template` (no approval requested for those) |
| `SQL` | SQL/migration/audit/test/runner-data changes | Stage A/B `008`, bootstrap `004`, audit `002`, DB test SQL, manifest digest updates tied to approved code/SQL changes, runner sequencing scripts where classified with migration execution | Reconstructing missing baseline `001`–`006`; unapproved schema/semantics change |
| `CODE` | Application/worker/KMS protocol/adapter code | `db/runner` scripts, `apps/maintenance-worker`, `apps/kms-worker`, `packages/kms-adapter`, `infra/kms-local`, `scripts/provision-*` | New schema/DB functions without separate `SQL` approval; dependency/lockfile installs (separate) |
| `INFRA` | Infrastructure/repository hygiene | `.dockerignore`, Compose secret mounts/env, secret-init scripts, test invocation/reporting scripts | Printing/copying secrets; deleting untracked user files without user direction |
| `W0D2` | W0-D2 baseline recovery/materialization authorization | User/custodian supplies verbatim approved `001`–`006` with provenance; materialize files and update manifest entries 1–6 digests under approved process | Fabricating/reconstructing SQL; starting Wave 1; closing W0-D1/Gate 2 |
| `RUN` | Runtime verification execution & evidence archival | Disposable PG 18 migrations/audits/tests, Redis 7.4 scoped suite, real `pg` worker suite, approved static/build/unit/container checks; sanitized logs | Full Compose/MinIO boot blocked by `W0-D1-OPEN-003`/`W0-D1-OPEN-002` unless separately resolved/authorized; claiming unexecuted tests passed |
| `USER` | Explicit user file-handling direction | `session_history.json` relocation/removal decision; other untracked user files | Silent read/delete/commit of user files |

---

## 3. Finding-by-Finding Baseline/Change Impact Matrix

| Finding | Validation | Correction scope (summary) | Artifacts expected to change | Required approval categories | Protected baselines / special conditions |
| --- | --- | --- | --- | --- | --- |
| `S3-01` | CONFIRMED | Adopt phase-aware fresh-install order: Stage A `007` → Stage B `001`–`007` → Stage A `008` → Stage B `008`; phase-aware fail-closed runners; update documented order | `db/runner/migrate-stage-a.mjs`, `migrate-stage-b.mjs`; Doc 4.4/addendum/order text; related tests | `CODE` + `FRZ` (sequencing baseline change; Doc 4.4/addendum) + `RUN` | No edits to frozen Stage A/B `007` or v1.4.8. Sequencing change needs formal change record. |
| `S3-02` | CONFIRMED | Re-evaluate `hasAuditTable`/audit visibility per call; remove dead `auth.sec` query | `db/runner/migrate-stage-b.mjs`; runner tests/evidence | `CODE` + `RUN` | No baseline/SQL schema change. |
| `S3-03` | CONFIRMED | Bound retry/backoff; durable/authoritative pending state; state-derived reconciliation with no fabricated schedule/effective time | `apps/maintenance-worker/src/main.ts`, `processor.ts`/`reconciliation.ts` (as applicable), config/tests; possibly DB schema/functions if design requires | `CODE` + `RUN`; **if new schema/functions are required, separate `SQL`/architecture approval must be requested before implementation** | No unauthorized DB mutation. Worker must not fabricate audit evidence. |
| `S3-04` | CONFIRMED | Whole-string hex validation; safe non-interpolated psql credential binding; no secret in argv/logs | `db/bootstrap/004_kms_registry_provisioner_login.sh`; bootstrap tests/evidence | `SQL` (bootstrap script) + `RUN` | No secret output. Role/privilege semantics remain E1b least-privilege. |
| `S3-05` | CONFIRMED | Recover verbatim approved baseline `001`–`006` under W0-D2; populate manifest digests; run full Stage B proof | Six baseline SQL files (absent), `db/migrations/stage-b-app/manifest.json` entries 1–6; Stage B tests/evidence | `W0D2` + `SQL` (manifest digest materialization under approved process) + `RUN` | **No fabrication/reconstruction.** Manifest unchanged until source delivered and approved. |
| `S3-06` | CONFIRMED | Add/execute real `pg` driver integration against disposable PG 18 Stage B `008`; retain fake suite only as clearly labeled unit proof | `tests/integration/kms-protocol/` (real-PG suite/config); evidence | `CODE` (test code) + `RUN`; dependency/lockfile approval only if a new dependency is needed | Requires `S3-05` and `WP-01` readiness. |
| `S3-07` | CONFIRMED | Compute/verify live catalog fingerprint inside locked transaction; enforce HTTPS + allowlist; safe parameter binding | `db/runner/adopt-legacy-baseline.mjs`; runbook/adoption docs; tests | `CODE`/`SQL` (runner/DB transaction script) + `FRZ` if adoption contract/runbook changes + `RUN` | Preserve fail-closed one-time adoption semantics; no v1.4.8 edit. |
| `S3-08` | CONFIRMED | Server-authoritative deletion timing; configurable default `604800` delay; no hardcoded 1s worker behavior | `infra/kms-local/lifecycle.mjs`, `apps/kms-worker/src/processor.ts`, config/types; KMS spec/Doc 4.3/4.6 alignment if contract wording changes; tests | `CODE` + `FRZ` (if approved API/spec docs revised) + `RUN` | Local-dev-only boundary and `P4-C06` OPEN remain; no production parity claim. |
| `S3-09` | CONFIRMED | Enforce `SHOW pgaudit.log_parameter = 'off'` in maintenance-worker startup fail-closed checks | `apps/maintenance-worker/src/main.ts`, possibly helper/tests; evidence | `CODE` + `RUN` | Matches Doc 4.3 v1.7/Doc 4.6 v1.3 requirement; no frozen doc edit for implementation. |
| `S3-10` | CONFIRMED | Restrict public-key fetch to configured allowlists; add bounded TTL/refresh/invalidation for rotation/revocation | `apps/kms-worker/src/public-key-cache.ts`, `apps/maintenance-worker/src/response-verifier.ts`, configs/workloads/tests; spec wording if changed | `CODE` + `RUN`; `FRZ` only if contract docs need versioned change | No Redis public-key path; CR-KMS-004 F1 intent preserved. |
| `S3-11` | CONFIRMED | Re-run Redis 7.4 suite against ACL materialized from unchanged checked-in template; add broader role-denial checks; archive sanitized evidence | Test harness/config if needed; new evidence log; Doc 4.5/evidence notes under versioned update if needed | `CODE` (test harness) + `RUN`; `FRZ` only if Doc 4.5 substantive contract changes; separate ACL/baseline approval only if root cause requires template change (not requested now) | `infra/redis/users.acl.template` unchanged first; no unarchived temporary ACL proof accepted. |
| `S3-12` | **PARTIALLY CONFIRMED / OVERSTATED** | Extend audit 002/test SQL grant checks to all four transition functions + explicit PUBLIC; extend Stage B `008` positive checks/all functions + owner check; correct overstatement/runbook claim | `db/audits/sql/002_kms_verifier_transition_contract.sql`, `tests/db-verification/migrations/008-kms-contract.test.sql`, Stage B `008` SQL (if approved), manifest entry 8 digest, addendum/runbook docs, negative tests/evidence | `SQL` + `FRZ` (addendum/runbook/audit claim correction) + `RUN`; manifest digest update tied to `SQL` approval | Do not repeat reviewer overstatement; Stage B `008` already checks unexpected grants across all four functions/roles. No v1.4.8 edit. |
| `S3-13` | CONFIRMED | Add root `.dockerignore` excluding secrets/untracked transcript/build artifacts; verify build contexts | `.dockerignore` (new), possibly build-context tests/docs; `session_history.json` handling | `INFRA` + `RUN` (build-context checks if authorized) + `USER` for file handling | Do not read/print/delete `session_history.json`; full Compose/MinIO blockers remain. |
| `S3-14` | CONFIRMED | Uniform denial for unknown/disallowed key lookup; map malformed percent-encoding to `400`; default bind `127.0.0.1` | `infra/kms-local/server.mjs`, `config.mjs`/auth/tests; KMS spec/Doc 4.6 wording if contract changes | `CODE` + `FRZ` (API/contract doc alignment) + `RUN` | Compose explicit `0.0.0.0` container bind keeps intended networking; no production claim. |
| `S3-15` | CONFIRMED | Explicit duplicate-registration semantics; remove dead branch; adapter rejects `privateKeyBase64`, validates `keyUsage`, streams with enforced size cap | `scripts/provision-local-kms-verification-keys.mjs`, `packages/kms-adapter/src/local-http-client.ts`, tests; ops/doc caveat | `CODE` + `RUN`; `FRZ`/`DOC` for ops/spec wording; **separate `SQL` approval only if a narrowly scoped SECURITY DEFINER verification function is chosen** | Preserve E1b least privilege; do not grant broad table SELECT. |
| `S3-16` | CONFIRMED | Tighten Stage A `008` role-membership preflight, lowercase hex, explicit UTC/offset timestamps; fail closed when `awsRequestId` missing | Stage A `008` SQL, `apps/kms-worker/src/processor.ts`, tests; addendum digest/version note if Stage A `008` changes | `SQL` (Stage A `008`) + `CODE` + `FRZ` (addendum/digest record) + `RUN` | No frozen `007`/v1.4.8 edit; Stage A `008` digest update and re-verification required. |
| `S3-17` | CONFIRMED | Versioned status/governance reconciliation; stale scaffold note; inaccurate runbook audit claim; CR headers/status | Docs 4.2–4.6, D1 scaffold, Doc 4.4 runbook, CR-KMS-001–006, registers/management records; evidence/status notes | `DOC` (derived/management/CR statuses, non-frozen records) + `FRZ` (approved/frozen docs versioned revisions) | Preserve history; do not silently rewrite frozen baselines. Coordinate runbook claim with actual `S3-12` audit behavior. |
| `S3-18` | CONFIRMED | Accurate unique test invocation/counts; per-file Compose secret mounts; remove secret from env where approved; preserve/report historical logs | Test invocation/reporting/scripts; `infra/docker-compose.yml`, secret-init/entrypoint scripts, static tests; new evidence notes; `session_history.json` user handling | `INFRA` (Compose/secret scripts/test scripts) + `DOC` (evidence notes) + `RUN` + `USER` (`session_history.json`) | No secret values printed. Full Compose boot remains blocked/not run unless separately authorized and blockers resolved. Preserve historical logs. |

---

## 4. Work-Package to Artifact / Approval Map

| Work package | Findings addressed | Primary artifacts | Approval categories | Baseline/change record needs |
| --- | --- | --- | --- | --- |
| `WP-01` Migration sequencing + Stage B runner | `S3-01`, `S3-02` (enables `S3-05`) | `db/runner/migrate-stage-a.mjs`, `migrate-stage-b.mjs`; sequencing docs/tests | `CODE` + `FRZ` (order change) + `RUN` | Formal change record for new fresh-install order; Doc 4.4/addendum revision; no frozen `007`/v1.4.8 edit. |
| `WP-02` Bootstrap/DB security + SQL assertions + legacy adoption | `S3-04`, `S3-07`, `S3-12`, `S3-16` SQL portions | `004` bootstrap script; Stage A `008`; Stage B `008`; audit `002`; DB test SQL; `adopt-legacy-baseline.mjs`; tests | `SQL` + `CODE` + `FRZ` (addendum/runbook docs) + `RUN` | Stage A/B `008` or bootstrap changes require digest/addendum updates; Stage B `008` change requires manifest entry 8 digest update; audit/test changes require re-run evidence; adoption contract doc update. |
| `WP-03` Maintenance-worker correctness | `S3-03`, `S3-09` | `apps/maintenance-worker/src/*`, tests; possible DB schema/functions only if separately approved | `CODE` + `RUN`; `SQL`/architecture if design requires new DB state | No unapproved schema changes; if persistence requires new tables/functions, stop and submit separate change request with migration identity/lineage. |
| `WP-04` KMS protocol/key lifecycle/cache/adapter/local KMS | `S3-08`, `S3-10`, `S3-14`, `S3-15`, `S3-16` TS portion | `infra/kms-local/*`, `apps/kms-worker/*`, `apps/maintenance-worker/src/response-verifier.ts`, `packages/kms-adapter/*`, provisioning script, tests | `CODE` + `FRZ` (API/spec doc revisions as needed) + `RUN`; `SQL` only if adopting new verification function for `S3-15` | Versioned KMS spec/Doc wording updates if API/contract changes; no frozen v1.4.8/ACL template edit; preserve E1b. |
| `WP-05` Infrastructure and repository hygiene | `S3-13`, `S3-18` infra/test-invocation portions | `.dockerignore`; `infra/docker-compose.yml`; `infra/docker/container-secret-init.sh`; `scripts/*`; tests/evidence notes | `INFRA` + `DOC` + `RUN` + `USER` | Infrastructure change record/evidence; no secret values; preserve user files until directed. |
| `WP-06` Runtime verification and evidence | `S3-05`, `S3-06`, `S3-11`, `S3-12` proof, `S3-18` evidence | New sanitized evidence logs; real-PG protocol test harness; Redis materialized-ACL test; corrected test reporting | `RUN` + `CODE` (test harness only) + `W0D2` prerequisite | Evidence files new/appended without rewriting historical logs; explicit PASSED/FAILED/BLOCKED/NOT RUN labels; no unexecuted claims. |
| `WP-07` Documentation/governance reconciliation | `S3-17` + docs impacts of WP-01/02/04/05 | Docs 4.2–4.6 versions, D1 scaffold, Doc 4.4 runbook, DB addendum, CR-KMS-001–006, status/approval/change registers, `.agent` tasks | `DOC` + `FRZ` | Versioned revisions preserving history; formal frozen-baseline change record; separate from implementation approval. |

---

## 5. Baseline Preservation Rules and No-Go Changes

1. **Do not modify `DB-CHG-007 v1.4.8`** or frozen Stage A/B `007` SQL. No approval for that is requested by this plan.
2. **Do not modify `infra/redis/users.acl.template`** in the first corrective pass; `S3-11` requires proving the unchanged template via approved materialization first. Any template change would need a separate baseline change request and is not requested here.
3. **Do not reconstruct or invent baseline SQL `001`–`006`** or populate manifest hashes without approved verbatim source delivery.
4. **Do not silently edit version history or historical evidence logs**; use versioned revisions, new evidence files, and explicit change records preserving old state.
5. **Do not commit/push** or change dependencies/lockfiles under this planning task; dependency changes require separate approval.
6. **Do not close `P4-C06` or Gate 2, start Wave 1, or declare Stage 3/W0-D1 accepted** through corrective implementation alone; independent re-review and gate governance remain required.
7. **No blanket approval:** `DOC`, `FRZ`, `SQL`, `CODE`, `INFRA`, `W0D2`, `RUN`, and `USER` are separate authorities (see D5).

---

## 6. Change-Control Evidence Required When Approved

For every approved work package, implementation must record: exact approved scope/category, changed file paths and before/after SHA-256 for governed artifacts, updated manifest/addendum/version records, tests/commands actually executed with results, sanitized evidence paths, unresolved blockers/risks, and a clear statement of what was not run or remains blocked. No implementation may begin from this matrix alone; explicit approval in D5 is required.
