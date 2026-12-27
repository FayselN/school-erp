# Phase 1 Deliverable 6 — Risk Register

- **Date:** 2026-12-26
- **Status:** **PHASE 1 READ-ONLY DISCOVERY — IDENTIFIED RISKS; NO MITIGATION EXECUTED**
- **Scoring:** Likelihood/Impact qualitative (`Low`/`Medium`/`High`/`Critical`) based on observed Phase 1 evidence only. “Status” reflects current state, not mitigation.

---

## 1. Risk Register

| ID | Risk | Likelihood | Impact | Current status | Evidence / driver | Required governance action (not executed) |
|---|---|---|---|---|---|---|
| `R-01` | **Migration lineage/authoring conflict:** Option B replacement baselines `001`–`006` are authored under the same manifest identities/versions/fingerprints currently declaring historical frozen baselines; risk of misrepresenting replacement SQL as historical recovery or breaking audit/fingerprint continuity. | High | Critical | Open | Manifest entries 1–6 metadata; `corrective-baseline-sql-recovery-report.md` non-negotiation rule; addendum §5; manifest predecessor chain | Explicit Phase 2 decision on lineage/provenance (`MD-02`); versioned change record; never claim historical recovery; preserve existing manifest until authorized materialization |
| `R-02` | **Fabrication / gap-filling risk:** Missing schemas for `ACT-3.2`, `DB-CHG-002`, `003`, `004`, `005`, `006`; DB-CHG-003 probes have placeholder/comment-only DDL and undefined `mig_003_*` functions. Authors may invent columns/constraints/functions or produce non-executable specs. | High | Critical | Open | C1/C6/C7; `DB-CHG-003` lines 253–267, 293–296, 335, 355, 391 | Phase 2 spec completeness/acceptance criteria; independent review; explicitly flag unknown details rather than inventing; require approved source or explicit Option B design decisions |
| `R-03` | **Security boundary drift (role/owner conflicts):** `auth_lookup_owner` absent; `app_migrator` undefined; `auth` schema owned by `sec_trust_anchor_owner`; `DB-CHG-007` and Stage B `008`/`009` enforce exact owner/grant assertions. Replacement baseline may create inconsistent function ownership/ACL or fail later migrations. | High | High | Open | C2/C3; bootstrap `002`; Stage B `008` check 2/3; Stage B `009` owner checks; physical design §12.3/§13.1 | User decision on role model (`MD-03`, `MD-04`); security review; align replacement specs with frozen Stage A/B contract checks |
| `R-04` | **Runner / operational command mismatch:** Runbook v1.10 instructs commands/flags rejected by `migrate-stage-b.mjs` (`--only`, bare invocation). Operators could misdiagnose failures or attempt workarounds. | Medium | High | Open | C4; runbook lines 100/107/112; runner lines 42–52, 97–105 | Versioned runbook correction under explicit change approval; no silent doc edit |
| `R-05` | **Contract documentation mismatch (Stage B `009` names):** Runbook line 175 names 7 non-existent functions; audits/workers use actual names. Future implementation/testing referencing docs may create wrong objects or false tests. | Medium | High | Open | C5; runbook line 175 vs SQL/addendum/audit 003/worker | Versioned doc correction; keep audit `003`/tests authoritative for current implementation until corrected |
| `R-06` | **Manifest/runner fail-closed blocks all Stage B validation:** Entries 1–6 null so `migrate-stage-b.mjs` always exits 2; Stage B `008`/`009`, audit `002`/`003`, worker integration, and liveness of full chain unverified. | Certain | High | **Blocked (current)** | Manifest entries 1–6; runner lines 86–92; corrective status note | Do not bypass fail-closed; requires authorized materialization (`APR-W0D2-01`) + runtime authorization (`APR-RUN-01`/`WP-06`) |
| `R-07` | **Unverified assumptions in replacement specs:** `FR-ERP-004/005/007/009`, `FR-ERP-010`, `FR-COL-*`, `FR-AI-*` have no located physical schema specs; `DB-CHG-005` completely unlocated. Replacement may silently miss requirements. | High | High | Open | Deliverable 4 gaps; absence of `004`/`005`/`006` docs | Phase 2 scope must state requirements in/out; traceability review; user/custodian confirmation; no inferred schema |
| `R-08` | **Frozen Stage A/B ordering fragility:** Stage B `007` requires old 6-arg verifiers; Stage A `008` drops them; wrong execution order breaks frozen Stage B `007` or `008`. | Medium | Critical | Controlled by `DEC-01` but not runtime-tested | `007` lines 33–34; Stage A `008` (drops old overloads); `migrate-stage-b.mjs` phase enforcement; DEC-01 | Preserve phase-aware order in any new baseline docs/tests; runtime proof only under authorized `WP-06` |
| `R-09` | **Tenant isolation/RLS regression:** Replacement `001`–`006` must implement RLS/`FORCE ROW LEVEL SECURITY`, composite FKs, `school_id` leading indexes, least privilege. Partial/incorrect specs could leave cross-tenant leakage. | Medium | Critical | Open | B1 §3.4/§5/§6; DB-CHG-003 placeholder policies; `SB-007` requires base tables | Phase 2 security-focused spec checklist; independent review; runtime RLS tests (must be authorized later) |
| `R-10` | **Audit/fingerprint chain break:** Replacement baseline may create objects not matching `FP_ACT_3_2_BASE`..`FP_DB_CHG_006` or audit rows expected by Stage B `007`/`008`/`009` prefix checks. | Medium | High | Open | Manifest fingerprints; `007` lines 53–72; `008` lines 63–98; `009` lines 36–69; `adopt-legacy-baseline.mjs` | Define fingerprints/audit rows in Phase 2 specs; validate via manifest-runner tests only after approval |
| `R-11` | **False completion claims / unexecuted tests:** Corrective state has static checks only; historical logs predate corrective edits. Phase 2 specs are not runtime proof. | Medium | High | Open | Corrective status §3; `AGENTS.md` security/reporting rules | Report labels `NOT RUN`/`BLOCKED` vs `PASSED`; independent re-review; no runtime claims without archived logs |
| `R-12` | **Governance breach via silent changes:** Editing frozen `DB-CHG-007 v1.4.8`, frozen `007` SQL, protected ACL template, manifest, or removing P1 blocker without approval would violate AGENTS.md. | Low–Medium | Critical | Controlled in Phase 1 | `AGENTS.md`; impact matrix §5; Phase 1 modifications only new evidence docs | Keep protected files untouched; explicit user approval per phase; change records |
| `R-13` | **Repository disturbance / personal data exposure:** Untracked `session_history.json` exists; unrelated user modifications exist; accidentally reading/committing/exposing it or removing user files. | Low | High | Controlled (not touched) | `DEC-07`; `.gitignore`/`.dockerignore` exclusions; `git status` dirty workspace | Do not read/move/modify `session_history.json`; preserve unrelated modifications; no commits |
| `R-14` | **MinIO/PgBouncer/W0-D1 blockers persist:** Even after baseline SQL exists, full Compose/MinIO/pool health for W0-D1 remains blocked unless separately addressed. | Certain | Medium | Known blocker | W0-D1-OPEN-002/003; corrective status §4 | Do not fold W0-D1 acceptance or Gate 2 closure into Option B baseline work without separate authorization |

---

## 2. Risk Categories Summary

| Category | Risks | Notes |
|---|---|---|
| Migration lineage/reproducibility | `R-01`, `R-06`, `R-10` | Core to Option B; must define provenance/identity policy before authoring |
| Correctness/completeness of specs | `R-02`, `R-07` | No fabricated schema; must use explicit approved scope/decisions |
| Security/tenant isolation/privilege | `R-03`, `R-09` | Role conflicts must be resolved before spec approval |
| Documentation/contract consistency | `R-04`, `R-05` | Versioned frozen-doc revisions required |
| Verification honesty | `R-08`, `R-11` | Runtime remains NOT RUN/BLOCKED until authorized |
| Governance/workspace hygiene | `R-12`, `R-13`, `R-14` | Protect frozen resources, user files, unrelated blockers |

---

## 3. Risks Intentionally Not Resolved or Mitigated in Phase 1

- No SQL/specification corrections were made.
- No manifest digest/fingerprint changes were made.
- No `session_history.json` access occurred.
- No runtime command, container boot, or database execution occurred.
- No `APR-W0D2-01` or `APR-RUN-01` authorization was requested beyond Gate 1 decision framing in Deliverable 7.
