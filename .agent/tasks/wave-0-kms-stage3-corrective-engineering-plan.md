# Wave 0 KMS Stage 3 Corrective Engineering Plan

- **Plan ID:** `PLAN-W0-KMS-S3-REMEDIATION-001`
- **Date:** 2026-12-26
- **Status:** **PLAN ONLY — CORRECTIVE IMPLEMENTATION NOT AUTHORIZED — NOT IMPLEMENTED**
- **Review basis:** Independent Antigravity Stage 3 review, finding IDs `S3-01`–`S3-18`, decision **`NOT ACCEPTED`**
- **Authority:** Repository governance (`AGENTS.md`), approved Phase 1–4 baselines, approved change records `W0-D1-PROP-001` R1 and `CR-KMS-001`–`CR-KMS-006`, and `PLAN-W0-KMS-S3-001` implementation history. This plan does not amend any approved baseline or change record.
- **Gate status at plan date:** Stage 3 implementation **NOT ACCEPTED**; W0-D1 **BLOCKED**; W0-D2 **NOT AUTHORIZED**; Wave 1 **NOT AUTHORIZED**; `P4-C06` **OPEN**; Final Gate 2 **PENDING**.
- **Change record status:** `CR-W0D1-004` remains **SUPERSEDED** by `W0-D1-PROP-001` R1 and `PLAN-W0-KMS-S3-001`; prior approvals and history are preserved.
- **Deliverable set (planning only):**
  - D1: this corrective engineering plan
  - D2: [18-finding traceability matrix](evidence/w0-kms-stage3/corrective-findings-matrix.md)
  - D3: [baseline/change impact matrix](evidence/w0-kms-stage3/corrective-baseline-impact-matrix.md)
  - D4: [baseline SQL recovery report](evidence/w0-kms-stage3/corrective-baseline-sql-recovery-report.md)
  - D5: [separated approval request](evidence/w0-kms-stage3/corrective-approval-request.md)

> **Planning-only boundary:** No code, SQL/migration, bootstrap, runner, manifest, audit/test SQL, Dockerfile/Compose, schema/role/privilege/configuration, frozen/approved document, credential, lockfile, commit, or push was created or modified while preparing this plan. No migration, database/audit script, container, test suite, dependency install, or server was executed. Existing uncommitted user work is preserved. `session_history.json` and other pre-existing untracked files were not read, deleted, or modified.

---

## 1. Executive Decision and Scope

The independent review correctly rejects Stage 3 implementation acceptance. Independent source/config/evidence inspection confirms **17 findings in full or in substance** and confirms **one finding (`S3-12`) only in narrower form** while documenting its overstated portion. No finding was manufactured, renamed, merged, or dropped. The original finding IDs `S3-01`–`S3-18` are preserved throughout D1–D5.

The most consequential defect is **`S3-01`**: under the current runners and approved execution order, Stage A `008` removes the old 6-argument verifier overloads that verbatim frozen Stage B `007` requires, while the Stage B runner refuses to recognize a fresh bootstrap without Stage A `008`'s 8-argument verifier. Because Stage B `001`–`006` are also absent (`S3-05`), the deadlock was masked. The second deterministic blocker is **`S3-02`**: the Stage B runner caches `hasAuditTable=false` at startup, so it cannot read the audit row created by `001`/`007` and fails closed on every fresh Stage B run.

### 1.1 Authorized planning scope (this task)

Permitted in this task: read-only repository/Git/review inspection, validation of each finding, design of corrections/alternatives, definition of work packages, tests, acceptance criteria, approvals, and creation of D1–D5 planning/evidence artifacts only.

### 1.2 Explicit non-goals and prohibitions (still in force)

Not authorized by this plan alone:

- Modifying application code, SQL migrations, bootstrap scripts, runners, manifests, audit/test SQL, Dockerfiles, Compose, `.dockerignore`, scripts, package/lock files, environment files, or any database schema/role/privilege/configuration.
- Editing approved/frozen baselines or documents (including Docs 4.2–4.6, D1 scaffold, `DB-CHG-007 v1.4.8`, or `infra/redis/users.acl.template`).
- Materializing, reconstructing, or fabricating `001_activity_3_2_base.sql`–`006_db_chg_006.sql` or changing `manifest.json` hashes.
- Running migrations, SQL/audit scripts, database/Redis containers, Docker builds, Compose, KMS services, test suites, or dependency installation.
- Deleting or moving untracked user files (including `session_history.json`), committing/pushing, starting W0-D2 work beyond separately approved baseline recovery/materialization, starting Wave 1, or closing W0-D1/`P4-C06`/Final Gate 2.
- Treating this plan, D2–D5, or the Stage 3 implementation as accepted.

### 1.3 Validation method

Validation was read-only and source-level:

1. Extracted the independent review to `/tmp/opencode/antigravity-review.md` (outside the repository) and read all finding definitions.
2. Inspected the cited current source, configuration, SQL, docs, and evidence logs, recording actual line ranges where reviewer line numbers had shifted.
3. Independently checked governance/status sources, manifest entries/hashes, baseline SQL inventory, Git history/objects, and local archives for recovery evidence.
4. Did not run tests, migrations, audits, containers, builds, or dependency commands. Prior Stage 3 evidence logs were inspected as historical evidence only; no new PASS status is claimed.

The full per-finding record (validation result, exact references, behavior, defect, consequences, proposed correction, alternatives, recommendation, impacts, tests, acceptance criteria, dependencies, approval authority, classification) is in D2.

### 1.4 Finding validation overview

| Finding | Severity (review) | Independent validation | Primary corrective work package | Acceptance-blocking class |
| --- | --- | --- | --- | --- |
| `S3-01` | CRITICAL | CONFIRMED | `WP-01` | Stage 3 / W0-D2 blocker |
| `S3-02` | HIGH | CONFIRMED | `WP-01` | Stage 3 / W0-D2 blocker |
| `S3-03` | HIGH | CONFIRMED | `WP-03` | Stage 3 |
| `S3-04` | HIGH | CONFIRMED | `WP-02` | Stage 3 |
| `S3-05` | HIGH | CONFIRMED | `WP-01`/`WP-06` (with W0-D2 recovery) | W0-D2 / full DB proof blocker |
| `S3-06` | HIGH | CONFIRMED | `WP-06` | Full acceptance / Gate 2 |
| `S3-07` | MEDIUM | CONFIRMED | `WP-02` | Before any legacy adoption use |
| `S3-08` | MEDIUM | CONFIRMED | `WP-04` | Stage 3 KMS hardening |
| `S3-09` | MEDIUM | CONFIRMED | `WP-03` | Stage 3 |
| `S3-10` | MEDIUM | CONFIRMED | `WP-04` | Before Wave 1/4 hardening |
| `S3-11` | MEDIUM | CONFIRMED | `WP-06` | Stage 3 evidence adequacy |
| `S3-12` | MEDIUM | PARTIALLY CONFIRMED (reviewer overstated one claim) | `WP-02` | Before Stage B proof |
| `S3-13` | MEDIUM | CONFIRMED | `WP-05` | W0-D1 hygiene/security |
| `S3-14` | LOW | CONFIRMED | `WP-04` | Minor hardening |
| `S3-15` | LOW | CONFIRMED | `WP-04` | Minor hardening |
| `S3-16` | LOW | CONFIRMED (line shifts noted) | `WP-02`/`WP-04` | Minor hardening |
| `S3-17` | LOW | CONFIRMED | `WP-07` | Governance pass |
| `S3-18` | LOW | CONFIRMED | `WP-05`/`WP-06` | Hygiene/evidence cleanup |

---

## 2. Dependency Analysis

### 2.1 Corrective dependency graph

```mermaid
flowchart TD
  A[Planning approval D5] --> B[WP-01 Migration sequencing + runner]
  A --> C[WP-02 Bootstrap/DB security + SQL assertions]
  A --> E[WP-05 Infra hygiene]
  A --> F[WP-07 Governance docs]
  B --> D[WP-03 Maintenance worker correctness]
  B --> G[W0-D2 baseline SQL recovery/materialization]
  G --> H[WP-06 Runtime verification/evidence]
  C --> H
  D --> H
  E --> H
  F --> H
  H --> I[Re-review / W0-D1 decision]
  I --> J[W0-D2 full chain / later waves separately authorized]
```

### 2.2 Hard dependency edges

| Order | Upstream | Downstream | Why |
| --- | --- | --- | --- |
| 1 | D5 approvals (separated categories) | All implementation/runtime work | Governance requires explicit scope approval; no blanket authority. |
| 2 | `WP-01` sequencing decision + runner corrections (`S3-01`,`S3-02`) | Any fresh-install Stage B execution | Current runner/order deterministically fails even with `001`–`006` present. |
| 3 | `WP-01`/W0-D2 materialization of verbatim `001`–`006` | Stage B `001`–`008`, audit `002`, transition/tamper/competing-runner tests, real PG worker path | Baseline SQL is absent; manifest entries are `sha256:null`; reconstruction is forbidden. |
| 4 | `WP-02` SQL/audit assertion corrections (`S3-12`, `S3-16`) | Stage B proof/audit `002` acceptance | Assertions would otherwise miss grant/owner regressions and strictness gaps; modifying Stage B `008` requires manifest digest update before runner execution. |
| 5 | `WP-03` maintenance-worker corrections (`S3-03`,`S3-09`) | Worker acceptance and re-verification | Unbounded retry, in-memory pending/fabricated reconciliation, and missing pgaudit assertion are correctness/security blockers. |
| 6 | `WP-04` KMS/worker/key-lifecycle hardening (`S3-08`,`S3-10`,`S3-14`,`S3-15`,`S3-16`) | Worker/key lifecycle acceptance; before Wave 1/4 hardening | Contract/security hardening; some items are lower severity but must be closed in the corrective pass. |
| 7 | `WP-05` infrastructure hygiene (`S3-13`,`S3-18`) | W0-D1 hygiene/recertification; clean build context | `.dockerignore`, secret mount/environment hardening, evidence/test-count correction. Full Compose boot remains blocked on `W0-D1-OPEN-003`/`W0-D1-OPEN-002`. |
| 8 | `WP-07` governance/status reconciliation (`S3-17`) | Re-review / status closure; not implementation logic | Resolves contradictory frozen/review-pending labels, stale D1 note, inaccurate runbook claim, and CR statuses. |
| 9 | `WP-06` runtime verification evidence | Stage 3/W0-D1 re-acceptance decision; Gate 2 remains pending | Must actually execute approved suites and archive sanitized evidence; no claim without logs. |

### 2.3 Critical path and blocker resolution order

**Critical path:** `D5 approval` → `WP-01` sequencing/runner design + approval of migration-order baseline change → `W0-D2 baseline SQL recovery/materialization` → `WP-02` SQL/audit corrections integrated and manifest updated → execute disposable PG 18 Stage A/B chain and audit/transition/competing-runner suites → real Redis ACL suite and real `pg` protocol worker suite → evidence/WP-06 review → re-review and gate decision.

`S3-05` and `S3-01`/`S3-02` are coupled but distinct: even after authorized recovery delivers `001`–`006`, the current order/runner cannot execute them; conversely fixing the runner without baseline SQL still cannot run Stage B. Both must be satisfied before any claim of Stage B runtime proof.

---

## 3. Work Packages (Provisional; Refined by Findings and Dependencies)

Each work package is proposed for separate explicit approval via D5. None is authorized for implementation by this plan.

### WP-01 — Migration sequencing and Stage B runner correctness (`S3-01`, `S3-02`; enables `S3-05`)

- **Scope:** Define and obtain change-control approval for a valid fresh-install sequence without editing frozen `007` files. Preferred sequence: **Stage A `007` → Stage B `001`–`007` → Stage A `008` → Stage B `008`**. Make runners phase-aware/fail-closed (`migrate-stage-a.mjs`, `migrate-stage-b.mjs`); do not rely on implicit default order. Fix `hasAuditTable` caching so `readCommitted()` re-evaluates after `001`/`007`; remove dead `auth.sec` query (`void ok`). Update manifest/runner compatibility checks only as approved; do not change entries `001`–`006` hashes until verbatim baseline delivery, and do not edit frozen `007`.
- **Deliverables:** Corrected runner scripts; revised migration execution order documented in a change-controlled Doc 4.4 revision and addendum revision (WP-07 coordination); tests for fresh bootstrap, partial prefix, resume, competing runner, post-lock revalidation, and digest tamper; evidence after approved runtime execution.
- **Dependencies:** Approval of migration-sequencing baseline/change change (`WP-07`/D5), runner code approval, runtime verification approval, and W0-D2 baseline materialization.
- **Exit criteria:** A fresh disposable PG 18 run in the approved order reaches Stage B `008` cleanly with `FP_DB_CHG_007_KMS_V1_0_0`; re-run/idempotency/competing-runner checks pass; no frozen `007`/v1.4.8 edits.

### WP-02 — Bootstrap/DB security, SQL assertions, and legacy adoption hardening (`S3-04`, `S3-07`, `S3-12`, `S3-16` DB portions)

- **Scope:**
  - `S3-04`: whole-string hex validation (Bash `[[ ... =~ ^[0-9a-fA-F]{32,}$ ]]` or equivalent rejecting newlines/CR/NUL), eliminate direct shell interpolation into `ALTER ROLE ... PASSWORD`; pass secret to psql without argv/logging/secret exposure.
  - `S3-07`: compute live catalog fingerprint inside the locked DB transaction instead of trusting `LEGACY_LIVE_FINGERPRINT`; enforce HTTPS and configured host allowlist for approval URL; replace string interpolation/`.replaceAll` escaping with safe binding/parameterization; keep fail-closed behavior.
  - `S3-12`: complete grant/owner assertions for all four Stage B transition functions in `db/audits/sql/002_kms_verifier_transition_contract.sql`, `tests/db-verification/migrations/008-kms-contract.test.sql`, and Stage B `008` self-assertions; add explicit PUBLIC/role checks and audit-table owner check in Check 5.
  - `S3-16` DB portions: tighten Stage A `008` preflight to require required membership with `inherit_option = false` and no extra memberships; require lowercase hex signature; enforce explicit UTC/offset timestamp regex/parsing independent of session timezone.
- **Constraints:** Do not modify frozen `DB-CHG-007 v1.4.8` or `007` SQL. If Stage B `008` or Stage A `008` source changes, update the corresponding recorded SHA-256/manifest entry under separate SQL/migration approval and re-run verification; preserve history via addendum/change record.
- **Exit criteria:** Audit/test SQL detect injected grant regressions across all four functions; owner check catches altered owner; bootstrap script rejects multiline/embedded-quote payloads and never exposes secret in process list/logs; legacy adoption has no env-trusted fingerprint/no-op/no HTTPS bypass; strictness tests pass.

### WP-03 — Maintenance-worker retry, pending state, reconciliation, and startup pgaudit check (`S3-03`, `S3-09`)

- **Scope:**
  - `S3-03`: bound retry attempts/backoff for retryable KMS failures (durable/persisted attempt state or bounded job attempts within approved architecture); replace in-memory-only `pending` as sole source of truth with PostgreSQL/persistent/queryable state as approved (no fabricated state); make scheduled reconciliation derive actual state and effective time without fabricating `KMS_DELETION_SCHEDULED`/`effectiveAt=now`; preserve fail-closed/no unauthorized DB mutation behavior.
  - `S3-09`: add `SHOW pgaudit.log_parameter` assertion to `assertMaintenanceStartupChecks` and fail closed unless value is exactly `off`, matching Doc 4.3 v1.7 and Doc 4.6 v1.3.
- **Design caution:** Changing pending/reconciliation persistence touches DB/worker contracts/architecture; if it requires new tables/functions/migration, stop and request schema/change approval separately under D5; alternatively use existing authorized PostgreSQL state/functions only after design review. Do not fabricate DB evidence.
- **Exit criteria:** retryable failures terminate at configured bound with evidence; restart/recovery path does not silently drop pending operations; reconciliation calls only state-derived operations and never fabricates effective time/state; startup fails closed when `pgaudit.log_parameter` is not `off`; unit/integration tests pass.

### WP-04 — KMS protocol, key lifecycle, cache, adapter, and local KMS hardening (`S3-08`, `S3-10`, `S3-14`, `S3-15`, `S3-16` TS portion)

- **Scope:**
  - `S3-08`: server-authoritative `scheduledAt` in `infra/kms-local/lifecycle.mjs` (reject/ignore client backdating; use server UTC now); make deletion delay configurable with default `604800`, not hardcoded `1`, in worker/config; preserve explicit local-dev tests only with safe bounds; update API/types/tests/docs/spec under approval.
  - `S3-10`: restrict `PublicKeyCache`/`EvidencePublicKeyCache` fetches to configured/allowlisted kids (`KMS_MAINTENANCE_REQUEST_KEY_IDS`, `KMS_EVIDENCE_VERIFICATION_KEY_ID`/rotation allowlist); add bounded TTL/eviction/invalidation for rotation/revocation; fail closed on unknown/disallowed/revoked keys; no Redis public-key path.
  - `S3-14`: eliminate key-existence oracle by uniform response for disallowed/unknown lookups per approved behavior; catch `URIError` from malformed `%` encoding as `400`; default `KMS_LOCAL_BIND_HOST` to `127.0.0.1` with Compose explicitly setting `0.0.0.0` (already present) if approved.
  - `S3-15`: fix/verify duplicate registration semantics under E1b least privilege (document existence-only no-op or add narrowly approved SECURITY DEFINER verification function); remove dead branch; add `privateKeyBase64` forbidden check; validate `keyUsage` enum; enforce bounded streaming response byte cap before buffering full body.
  - `S3-16` TS portion: fail closed if adapter omits `awsRequestId` instead of synthesizing `local-aws-<requestId>`.
- **Exit criteria:** backdated client timestamp cannot shorten deletion; default delay is `604800` with configurable bounded override; unknown/revoked kids fail without arbitrary outbound fetches beyond allowlist and rotation can invalidate cache; malformed URL encoding returns `400`; bind default is loopback; adapter rejects forbidden fields/keyUsage/unbounded responses; missing `awsRequestId` fails closed; tests updated.

### WP-05 — Infrastructure and repository hygiene (`S3-13`, `S3-18` infra/test-evidence portions)

- **Scope:**
  - `S3-13`: add root `.dockerignore` excluding `.secrets/`, `.env`, `.git/`, `node_modules/`, `session_history.json`, and other unnecessary sensitive/build artifacts; ensure `verify-pg18-image.sh` and Compose contexts cannot ship secrets. Relocate/remove `session_history.json` only with explicit user direction; preserve until then.
  - `S3-18`: correct test invocation/reporting so `test-helpers.mjs` is not counted as a passed subtest and repeated suites are not double-counted (explicit test globs or exclude helper; accurate unique test count); harden Compose secret mounts from whole `.secrets/` directory to per-file mounts/service-needed secrets as approved; evaluate safer handling of `KMS_REGISTRY_DB_PASSWORD` env for postgres init without breaking approved bootstrap flow; preserve full Compose/MinIO blockers.
- **Exit criteria:** build context excludes secrets/irrelevant files; sanitized evidence confirms; test counts reproducible/accurate; Compose tests and static checks updated; no secret values printed/copied to repo; full Compose boot remains subject to separate runtime authorization/blockers.

### WP-06 — Runtime verification and evidence (`S3-05`, `S3-06`, `S3-11`, `S3-12`, `S3-18` evidence)

- **Scope:** Execute approved disposable PG 18 bootstrap/Stage A/Stage B `001`–`008` chain and audits/transition/tamper/competing-runner/zero-mutation tests; real Redis 7.4 suite using ACL materialized from `infra/redis/users.acl.template` via approved init flow (not synthetic unarchived ACL), including `redis_worker`/`redis_api`/`redis_outbox` positive/negative checks; real `pg` driver worker protocol suite against PG 18 + Stage B `008`; rerun static/build/lint/unit/real E1b provisioning as needed; archive sanitized logs with explicit PASSED/FAILED/BLOCKED/NOT RUN labels. Do not claim tests that were not executed.
- **Dependencies:** WP-01/02/03/04/07 implementation approvals and W0-D2 baseline SQL materialization; separate runtime authorization; existing MinIO/PgBouncer blockers remain.
- **Exit criteria:** All required Stage 3 corrective acceptance tests actually run and pass with durable evidence; no `BLOCKED` required tests remain for Stage 3 acceptance; full Compose/MinIO status accurately reported (not claimed PASSED while blocked); `P4-C06` remains OPEN and Gate 2 PENDING unless separately closed by authorized process.

### WP-07 — Documentation/governance reconciliation (`S3-17`, plus doc impacts from WP-01/02/04/05)

- **Scope:** Resolve contradictory status labels (`APPROVED — FROZEN` + `independent review pending`) in Docs 4.2 v1.2, 4.3 v1.7, 4.4 v1.9, 4.5 v1.2, 4.6 v1.3 via approved versioned revisions; update stale D1 scaffold section 7 (Dockerfile/code/tokens/compose claims) and `CR-W0D1-004` status references; correct Doc 4.4 line 312 claim unless audit guard check is actually added under WP-02; align `CR-KMS-001`–`006` statuses and management records with actual Stage 3 review state after implementation/verification; document approved migration sequencing from WP-01 and key-lifecycle/API changes from WP-04. Preserve history, no silent rewrite of baselines.
- **Approval split:** Documentation-only changes to management/derived records vs formal frozen-baseline versioned changes (see D3/D5).
- **Exit criteria:** No contradictory status labels; baseline versions/approvals/change records traceable; docs accurately state implemented vs verified vs blocked; no claim that unexecuted tests passed; frozen v1.4.8 and Redis ACL template untouched.

---

## 4. Corrective Design Decisions Requiring Explicit Approval

### 4.1 `S3-01` migration sequencing — recommended option

- **Current approved documentation/implementation order:** Stage A `007` → Stage A `008` → Stage B `001`–`008` (Doc 4.4 v1.9 / addendum v1.4.9 lines 26–31).
- **Why it cannot work:** Stage A `008` drops 6-arg verifiers required by frozen Stage B `007`; the Stage B runner also demands 8-arg verifiers before recognizing `EMPTY_BOOTSTRAPPED`.
- **Recommended option (Option 1):** Change execution order to **Stage A `007` → Stage B `001`–`007` → Stage A `008` → Stage B `008`**, with phase-aware fail-closed runners (`--phase`/explicit stop-and-resume state), no edits to frozen `007` files, and a new versioned Doc 4.4/addendum revision documenting the order. Why: preserves both frozen migrations' prerequisites and establishes baseline tables before `007`; maintains separation of Stage A/B principals; avoids changing frozen `007`.
- **Alternative (Option 2):** Add a separately approved change-controlled transitional/forward migration or runner-only compatibility mechanism (e.g., defer verifier removal to a post-Stage-B-007 migration revision). Trade-off: larger migration-governance/schema change, possible temporary duplicate/old verifier availability; must not weaken fail-closed security or edit frozen `007`.
- **Alternative (Option 3):** Edit Stage B `007` to accept the 8-arg verifier or remove prerequisite check. Rejected: violates frozen `007` immutability and weakens historical sequencing contract.
- **Decision needed:** Explicit approval of Option 1 (or another option) before WP-01 implementation; associated Doc 4.4/addendum revisions require frozen-baseline/documentation approval in D5.

### 4.2 `S3-04` secret handling

Validate whole string in Bash and ensure the secret is never expanded into SQL text as a shell-interpolated literal. Preferred implementation uses psql's safe variable handling without argv/log exposure (e.g., psql `\getenv`/stdin-safe variable binding or approved safe quoting pattern) while preserving no-secret-logging guarantee. Exact psql mechanism must be security-reviewed in the change implementation; this plan does not authorize running it.

### 4.3 `S3-03` pending/reconciliation persistence

The minimal fix may require persistent pending-operation state in PostgreSQL or another approved durable store. Because new tables/functions/queue contracts are architectural/database changes, the implementation plan must stop and request separate SQL/migration and architecture approval if existing authorized schema cannot satisfy fail-closed persistence/reconciliation. No fabricated state, no unauthorized DB mutation, no in-memory-only silent loss.

### 4.4 `S3-15` E1b duplicate semantics

E1b least-privilege withholds `SELECT` on `auth.kms_evidence_verification_keys`; therefore exact public-key equality verification at duplicate registration cannot be done by the provisioning login without a narrowly scoped SECURITY DEFINER function or an operator-run verification. Recommended approach: document and surface explicit "already exists; equality not verified" semantics for the service-account path, evaluate an approved SECURITY DEFINER verify/metadata function only if acceptable under CR-KMS-003 least-privilege intent; add adapter hardening regardless.

---

## 5. Required Test and Acceptance Strategy (Post-Approval, Not Executed Now)

### 5.1 Test categories required by work package

| Work package | Required tests / evidence |
| --- | --- |
| `WP-01` | Fresh disposable PG 18 in approved sequence; Stage A `007` only → Stage B `001`–`007` → Stage A `008` → Stage B `008`; phase flags/fail-closed on wrong phase; rerun idempotency; partial-chain resume; digest tamper rejection; absent baseline exit 2; competing-runner commit/rollback; post-lock revalidation; audit row prefix validation; post fingerprint `FP_DB_CHG_007_KMS_V1_0_0`. |
| `WP-02` | `004` bootstrap rejects multiline/quote/control payloads and accepts valid hex, no secret in argv/logs/output; legacy adoption rejects env-faked fingerprint, non-HTTPS/disallowed URL, injection attempts, and verifies live catalog in locked tx; audit `002`/test SQL/Stage B `008` detect grant changes on all four transition funcs, explicit PUBLIC/runtime role grants, and owner mismatch; Stage A `008` preflight rejects `inherit_option=true`/extra membership/uppercase hex/timezone-ambiguous timestamp; all assertions pass/fail appropriately on disposable PG 18. |
| `WP-03` | Bounded retry on persistent throttled/unavailable (attempt cap/backoff/terminal state); restart/recovery does not lose pending binding; timeout reconciliation uses actual state/effective time and never fabricates schedule state; `KMS_KEY_ALREADY_DELETED` path remains safe; missing/incorrect `pgaudit.log_parameter` startup fails closed; correct role/pgaudit check passes. |
| `WP-04` | Client backdated `scheduledAt` rejected/ignored; default effective delay is 7 days (`604800`) and configurable bounded override; unknown/disallowed/revoked kid cannot trigger arbitrary outbound fetch beyond allowlist and cache rotates/evicts; malformed `%` path returns 400 not 500; default bind host loopback with Compose explicit override; duplicate registration caveat/behavior tested; adapter rejects `privateKeyBase64`, invalid `keyUsage`, oversized streaming response; missing `awsRequestId` fails closed. |
| `WP-05` | `.dockerignore` effective for root/Compose contexts (sensitive names excluded without printing values); `docker compose config --quiet` passes; Compose static isolation tests updated; direct `node --test` excludes helper and reports accurate counts; per-file secret mount validation in approved container runtime if authorized. |
| `WP-06` | Full Stage B `001`–`008` execution, audit `002` = 0, transition SQL assertions (`requestId`/`responseStatus`, `<`/`=`/`>` effective-time guards, zero mutation, `ALREADY_CANCELLED`), tamper and competing-runner tests; real Redis 7.4 ACL suite materialized directly from unchanged `users.acl.template` with sanitized archived proof and `redis_worker`/`redis_api`/`redis_outbox` denials; real `pg` driver worker protocol suite against PG 18 + Stage B `008`; rerun Stage A/audit `001`/provisioning flow if modified; accurate status table. |
| `WP-07` | Documentation/status diff review; no remaining contradictory frozen/review-pending labels; stale claims corrected or resolved; CR/status/approval/history traceability verified; frozen v1.4.8 and Redis ACL template diffs zero; no unexecuted test claimed passed. |

### 5.2 Global Stage 3 corrective acceptance criteria

1. Every finding `S3-01`–`S3-18` has an implemented correction (or approved justified disposition) traceable to source and tests; `S3-12` is fixed for the confirmed narrower scope and its overstated statement is documented.
2. A fresh disposable PG 18 execution under the approved sequencing reaches Stage B `008`, audit `002` returns `0`, and transition/tamper/competing-runner/zero-mutation tests execute (not skipped) and pass.
3. Stage B baseline SQL `001`–`006` are present verbatim from approved source, manifest digests are populated and verified under separately authorized W0-D2 materialization, and manifest/entries remain contiguous/traceable; no fabricated SQL.
4. All required runtime suites have actual archived sanitized evidence with explicit PASS/FAIL/BLOCKED labels; nothing is marked passed without execution.
5. Governance/status documents are consistent and versioned; frozen `DB-CHG-007 v1.4.8`, `007` files, and `infra/redis/users.acl.template` remain byte-for-byte unchanged unless a separate explicit baseline change approval says otherwise (none requested for v1.4.8/template).
6. `P4-C06` remains OPEN, W0-D1 status and Gate 2 are not closed by this plan; any acceptance/gate decision requires separate authorized review.

---

## 6. Baseline and Change Impact Summary

Full matrix: D3. Key rules:

- **Do not edit:** `docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md` (SHA-256 `e99b6493c82773d23798e440333084ebbccc83d2cf2bdaef2c59e5a72a919bbb`), frozen `007` Stage A/B SQL, `infra/redis/users.acl.template` (`2f8d091086b8ceb24a13e40ab806122ee3a86713ba038ac53cbabf1ae4e350bb`), and existing approved historical evidence.
- **Versioned/change-controlled updates required for:** Docs 4.2 v1.2 / 4.3 v1.7 / 4.4 v1.9 / 4.5 v1.2 / 4.6 v1.3 status/claim fixes and migration-order documentation; DB addendum revision for changed Stage A/B `008` digests/semantics; CR-KMS status/approval management records; D1 scaffold stale note; `.agent` status records.
- **Manifest:** `db/migrations/stage-b-app/manifest.json` current SHA-256 `8754f161d76fc47962bcbcf8fcdf2571144a6c8a2774aa5e2ebe881aab3b80fa`; entries `001`–`006` remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` unchanged in planning. Entry `008` digest (`9f991c8b...071d4`) must be updated only if approved corrections change Stage B `008`; entry `001`–`006` digests must be populated only from verbatim approved baseline files via separately authorized W0-D2 materialization.
- **Stage A `008`:** current SHA-256 `f484ee3f6ae4b1693ca11ac9cf74e363da8ec097f1214a85f9b69898058dabcd`; any approved WP-02/WP-04 SQL change requires addendum/recorded digest update and re-verification.
- **No gate closure:** No approval requested to close W0-D1, W0-D2, Wave 1, `P4-C06`, or Gate 2.

---

## 7. Risks, Assumptions, and Unresolved Decisions

| Risk / decision | Detail | Proposed handling |
| --- | --- | --- |
| `S3-01` sequencing is a baseline/architecture change | Recommended order differs from approved Doc 4.4/addendum order; changing it needs formal change control | Approve Option 1 in D5; update versioned docs and addendum; never edit frozen `007`. |
| Missing `001`–`006` recovery source | Not found in repo, Git history, docs, or local archives; cannot be reconstructed | User/authorized custodian must supply verbatim approved SQL + provenance/checksums under W0-D2; see D4; manifest hashes unchanged until approved materialization. |
| `S3-03` persistence/architecture scope | Real reconciliation may require DB schema/state changes beyond minimal code edit | Require design review; if schema/function changes needed, stop for separate SQL/migration approval; no fabricated write path. |
| `S3-15` E1b least privilege vs key-equality verification | Exact equality check conflicts with no `SELECT` privilege | Accept/document existence-only caveat or approve narrowly scoped SECURITY DEFINER metadata/verify function; do not broadly grant table SELECT. |
| Local KMS co-location (`P4-C06`) | Still accepted only local-dev-only and remains OPEN | Keep OPEN; Stage 4 real-provider/staging proof mandatory; do not claim production parity. |
| Runtime environment blockers | MinIO image availability (`W0-D1-OPEN-003`), PgBouncer pool health (`W0-D1-OPEN-002` on W0-D2), full Compose boot | Keep blocked/not run; do not alter image refs/credentials or claim full boot; run only authorized scoped tests. |
| Frozen/derived doc contradictions (`S3-17`) | Status labels conflict; some doc statements inaccurate | WP-07 change-controlled versioned updates; separate documentation-only vs frozen-baseline approvals; preserve history. |
| Unintended user-file loss | `session_history.json` and numerous uncommitted Stage 3/user changes exist | Preserve all; do not read/delete/commit; relocation only by explicit user instruction/approval. |
| Test count/evidence inflation | Prior "35" count included helper/repeats | WP-05/WP-06 recompute unique counts and archive exact commands/logs. |
| All-or-nothing clarification | D5 separates approval classes; approving one does not authorize others | Explicit user must select categories; no inferred approval from silence/general continue. |

---

## 8. Recommended Sequence and Stop Point

1. User reviews D1–D5 and explicitly approves selected separated categories in D5 (including preferred `S3-01` Option 1 and `S3-15` direction).
2. On approval only: implement approved WP-01/WP-02/WP-03/WP-04/WP-05/WP-07 scopes in small change-controlled increments, preserving frozen artifacts and running only approved static checks if included in approval.
3. Obtain separate W0-D2 authorization for delivery/materialization of verbatim `001`–`006` and manifest digest update (D4).
4. Obtain separate runtime-verification authorization, then execute the approved disposable PostgreSQL 18 / Redis 7.4 / worker protocol suites and archive sanitized evidence (WP-06).
5. Submit evidence for independent re-review; only then consider Stage 3/W0-D1 acceptance decisions. Do not start Wave 1 or close `P4-C06`/Gate 2 as part of this effort.

**Current stop point:** Planning deliverables D1–D5 only. No corrective implementation, baseline recovery/materialization, runtime execution, or gate change has been performed or is authorized until explicit user approval is received.
