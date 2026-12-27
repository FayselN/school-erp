# Wave 0 KMS Stage 3 Missing Baseline SQL Recovery Report (D4)

- **Plan ID:** `PLAN-W0-KMS-S3-REMEDIATION-001`
- **Date:** 2026-12-26
- **Status:** **RECOVERY NOT COMPLETED — SOURCE NOT FOUND LOCALLY — W0-D2 NOT AUTHORIZED**
- **Related finding:** `S3-05` (missing Stage B baseline SQL `001`–`006`; see D2)
- **Manifest examined:** `db/migrations/stage-b-app/manifest.json` (SHA-256 `8754f161d76fc47962bcbcf8fcdf2571144a6c8a2774aa5e2ebe881aab3b80fa`; unchanged during planning)

> **Non-negotiation rule:** This report does not contain and must never be used to generate reconstructed, summarized, inferred, placeholder, or approximate SQL. The baseline files must be delivered **verbatim** from an authoritative approved source with provenance before any materialization or manifest digest update. No manifest hash was changed, no SQL was fabricated, and no migration was executed while investigating.

---

## 1. Recovery Outcome Summary

| Question | Result |
| --- | --- |
| Are `001_activity_3_2_base.sql`–`006_db_chg_006.sql` present in the current repository? | **NO.** Repository has no files with these names or equivalent baseline content under `db/migrations/stage-b-app/`; only `007` and `008` exist there. |
| Are they present in Git history, other branches/tags/stash, or reachable/unreachable objects? | **NO evidence found.** Repository has a single commit `5e1f713` on `master`/`origin/master`; no other branches/tags/stash or earlier history/objects provide the files. |
| Are they present in checked local archives/source folders? | **NO.** `archive/raw-sources/` is empty; home-wide filename search and checked Downloads archives did not yield the baseline SQL; the inspected `addistrack` archive contains documents/assets only, not these SQL files. |
| Are their approved SHA-256 digests known? | **NO.** Manifest entries 1–6 have `sha256: null`, `digest_status: BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`. No approved checksum record was found. |
| Can they be reconstructed from Markdown specifications? | **NO — prohibited.** Reconstruction would not be the approved frozen baseline bytes and would violate migration governance and `S3-05`. |
| Recovery status | **BLOCKED / UNRECOVERABLE FROM LOCAL SOURCES.** Requires authorized external source delivery under W0-D2. |

The manifest runner already fails closed (exit 2 before DB connection) on the null digests, which is correct behavior. Stage B `008`, audit `002`, transition/tamper/competing-runner tests, and real-PG worker proof remain blocked until both (a) verbatim approved baseline SQL is materialized under separate W0-D2 authorization and (b) the `S3-01`/`S3-02` sequencing/runner defects are corrected.

---

## 2. Expected Baseline Identities and Dependencies

The identities below are what existing governance artifacts require. They are **not** recovered file contents or checksums.

| Seq | Expected file | Migration identity / version | Expected predecessor | Expected post-fingerprint | Current digest status | Evidence of expected identity |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `001_activity_3_2_base.sql` | `ACT-3.2` / `1.4.0` | `EMPTY_BOOTSTRAPPED` | `FP_ACT_3_2_BASE` | `sha256: null` — `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING` | `manifest.json:7-17`; addendum §5 `:99-101`; runbook `:144,:154` |
| 2 | `002_db_chg_002.sql` | `DB-CHG-002` / `1.0.0` | `ACT-3.2` / `1.4.0` | `FP_DB_CHG_002` | `sha256: null` — blocked | `manifest.json:18-31`; addendum `:102`; runbook `:155` |
| 3 | `003_db_chg_003.sql` | `DB-CHG-003` / `1.0.0` | `DB-CHG-002` / `1.0.0` | `FP_DB_CHG_003` (runbook also notes `FRESH_DB_CHG_003` variant) | `sha256: null` — blocked | `manifest.json:32-45`; addendum `:103`; runbook `:156` |
| 4 | `004_db_chg_004.sql` | `DB-CHG-004` / `1.0.0` | `DB-CHG-003` / `1.0.0` | `FP_DB_CHG_004` | `sha256: null` — blocked | `manifest.json:46-59`; addendum `:104`; runbook `:157` |
| 5 | `005_db_chg_005.sql` | `DB-CHG-005` / `1.0.0` | `DB-CHG-004` / `1.0.0` | `FP_DB_CHG_005` | `sha256: null` — blocked | `manifest.json:60-73`; addendum `:105`; runbook `:158` |
| 6 | `006_db_chg_006.sql` | `DB-CHG-006` / `1.5.1` | `DB-CHG-005` / `1.0.0` | `FP_DB_CHG_006` | `sha256: null` — blocked | `manifest.json:74-87`; addendum `:106`; runbook `:159` |

### 2.1 Known required dependency context (not a substitute for source files)

Existing frozen/dependent artifacts establish these constraints:

- **Sequential chain:** entries `001` → `002` → `003` → `004` → `005` → `006` must precede Stage B `007` (`DB-CHG-007` / `1.4.8`, predecessor `DB-CHG-006` / `1.5.1`) and Stage B `008` (`DB-CHG-007-KMS` / `1.0.0`, predecessor `DB-CHG-007` / `1.4.8`). See `manifest.json:6-115` and addendum `:24-31,:97-110`.
- **Audit table:** `001_activity_3_2_base.sql` is expected to ensure `internal_migrations.migration_audit_logs` exists (owned by `app_owner`, read-only granted to `sec_compliance_auditor`, with uniqueness guards); each Stage B migration inserts its completion row in the same transaction. See runbook `:140-161`; Stage B `007`/`008` also require the audit table and committed audit rows (`007:33-46,258-264`; `008:53-85,433-445`).
- **Base relations consumed by Stage B `007`:** frozen `007_db_chg_007_stage_b.sql:39-41` expects presence of `public.school_tenants`, `public.verified_payments`, `public.tenant_memberships`, `public.payment_allocations`, `public.financial_operation_idempotency`, and `public.outbox_events`; `:101-123` alters `payment_allocations`/`financial_operation_idempotency`. The exact migration that creates each relation cannot be verified without the missing baseline files.
- **Relations consumed by Stage B `008`:** `008_db_chg_007_stage_b_kms_contract.sql:53-85` and addendum `:70-78` expect prerequisite `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, and `public.outbox_events` plus the audit table and latest audit row `DB-CHG-007`/`1.4.8`. Their exact baseline creator(s) cannot be verified from the absent files.
- **Verifier sequencing dependency (`S3-01`):** frozen Stage B `007:33-34` requires old 6-argument `auth.verify_kms_evidence_live`/`historical` functions, while Stage A `008` removes them (`008:220-225`) and Stage B runner requires the new 8-argument verifier for `EMPTY_BOOTSTRAPPED` (`migrate-stage-b.mjs:88-104`). Baseline SQL recovery alone cannot resolve this; WP-01 sequencing correction is also required.
- **Actors/transactions:** Stage B migrations run as `svc_migrator_login` → `SET LOCAL ROLE app_owner` on direct `5432`, each file owning its `BEGIN ... COMMIT` and shared advisory lock. See addendum `:31,:70` and runbook `:146,:169-175`.
- **Unknown portions:** exact DDL/body, comments, grants/RLS/policies, functions, tests, source release identity, and full dependency details for `001`–`006` remain unknown until authoritative source delivery. Do not infer them.

---

## 3. Search Evidence and Limitations

Read-only checks performed while preparing D1–D5:

1. **Repository inventory:** Recursively enumerated `db/`, migrations, bootstrap, audits, tests, scripts, and docs for the six expected filenames and related identifiers (`001_activity_3_2_base`, `002_db_chg_002`–`006_db_chg_006`, `FP_ACT_3_2`, `FP_DB_CHG_002`–`006`). Only references in manifest/addendum/runbook/change records and the present bootstrap `001`–`004`, Stage A `007`/`008`, Stage B `007`/`008`, audit `001`/`002`, and test SQL were found; the six baseline SQL files themselves are absent.
2. **Git inspection:** Confirmed current branch `master` at initial commit `5e1f713`, remote tracking `origin/master`, and no other branches, tags, stashes, earlier commit history, or stored baseline SQL blobs.
3. **Archive/source folders:** `archive/raw-sources/` is empty. Checked local Downloads archives (including the inspected `addistrack` zip) contain documentation/assets only, not the baseline SQL.
4. **Local filename search:** Searched home directories for the expected baseline filenames; no matching SQL copies were found.
5. **Documentation/governance references:** Manifest, DB addendum, runbook, status/approval/change registers, and existing Stage 3 evidence all confirm the same P1 missing-prerequisite state and do not embed the missing SQL bytes/digests.

**Limitations:** This was a local workspace, local Git, and checked local-archive search only. It did not query external organization repositories, private drives, backups, or a records-management system, and no network/cloud source was contacted. A source may exist outside this environment; only an authorized custodian can supply and certify it.

---

## 4. Required Recovery Procedure (Not Authorized/Not Executed)

Recovery must occur under a **separate explicit W0-D2 authorization** after the user/authorized custodian supplies the approved source. Proposed steps (for approval, not execution):

1. **Authoritative source identification:** User/custodian identifies the approved origin of `001`–`006` (for example approved repository/release/tag/archive/artifact record with commit or immutable release identifier and custodian confirmation), including why those bytes are the frozen approved baseline.
2. **Source delivery:** Deliver all six SQL files verbatim, without transformation, plus provenance metadata (origin path/URL, commit/release/tag/signed digest, delivery date, custodian/approver identity, and any approved baseline checksum manifest). Never place credentials or secrets in the files or delivery notes.
3. **Independent verification:** Compute SHA-256 of each delivered file; compare against authoritative approved checksums/records if provided; verify file names, contiguous order, `migration_id`/`migration_version`, predecessor/expected fingerprint metadata, and required identity declarations in each file. If no authoritative checksum exists, record that explicitly and treat checksum approval as part of the materialization change control rather than inventing a historical digest.
4. **Conflict handling:** If any delivered bytes, identity, fingerprint, digest, dependency, or ordering conflict with manifest/addendum/governance, **STOP** and submit a formal baseline/change-control question; do not edit the files, manifest, or frozen docs silently.
5. **Materialize verbatim:** Copy the verified bytes into `db/migrations/stage-b-app/` with byte-for-byte integrity verification; do not normalize line endings or edit comments/transactions.
6. **Manifest update under approved change:** Update `db/migrations/stage-b-app/manifest.json` entries 1–6 `sha256` values from the verified files and update `digest_status`/blocker note only as approved; preserve append-only traceability and record before/after manifest hash. Do not modify entries 7–8 except under any separately approved `S3-12`/`S3-16` change.
7. **Re-verify and execute:** After WP-01 sequencing/runner correction and WP-02 SQL assertions are also approved/implemented, run the approved disposable PG 18 full chain (`WP-06`) with actual logs, manifest verification, audit `002`, transition/tamper/competing-runner/zero-mutation tests, and Stage B `008` post-fingerprint `FP_DB_CHG_007_KMS_V1_0_0`.
8. **Evidence and governance:** Archive sanitized provenance/checksum/materialization evidence under approved paths, update status/version/change records, and submit for independent re-review. Do not claim Stage B verification until it executes and passes.

### 4.1 Recovery acceptance criteria

- Six files are present verbatim with documented authoritative source/provenance and verified SHA-256 values (or explicitly approved checksum record if historical checksums were unavailable).
- Manifest entries 1–6 contain verified non-null digests and correct identities/predecessors/post-fingerprints; manifest remains contiguous and runner validation passes.
- No SQL content is reconstructed/edited; no frozen `007`/v1.4.8/ACL template changes.
- Full Stage B execution and required tests actually run on disposable PG 18 with sanitized archived evidence and accurate PASS/FAIL/BLOCKED labels.
- Governance records trace the W0-D2 authorization, source delivery, materialization change, and resulting digests.

---

## 5. Current State and Request to User

- **Current state:** `S3-05` remains **CONFIRMED / OPEN**. Baseline SQL `001`–`006` remain absent; manifest entries 1–6 remain `sha256: null`; `manifest.json` SHA-256 remains `8754f161d76fc47962bcbcf8fcdf2571144a6c8a2774aa5e2ebe881aab3b80fa`; Stage B runtime verification remains **BLOCKED**; W0-D2 remains **NOT AUTHORIZED**.
- **Requested user action:** Provide or identify the authorized custodian/source and approve (separately in D5) whether W0-D2 source-delivery/materialization work may proceed once the source is available. This planning task does not request or authorize reconstruction from documentation, and does not authorize running migrations yet.
- **Stop condition:** Until verbatim source delivery and explicit approvals occur, no one may populate baseline hashes, create substitute baseline SQL, or claim Stage B runtime proof.
