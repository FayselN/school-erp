# Phase 1 Deliverable 3 — Migration Dependency Graph

- **Date:** 2026-12-26
- **Status:** **PHASE 1 READ-ONLY DISCOVERY**
- **Basis:** `db/migrations/stage-b-app/manifest.json`, `db/runner/migrate-stage-b.mjs`, `db/runner/migrate-stage-a.mjs`, `db/bootstrap/*`, Stage A/B `007`/`008`/`009`, addendum v1.4.10, runbook v1.10. Edge labels are **observed** dependencies; `?` marks unknown dependency requiring a missing approved baseline.

---

## 1. Approved Fresh-Install Order (DEC-01 Option 1)

```mermaid
flowchart TD
  subgraph BOOT["Cluster Bootstrap (superuser)"]
    B001["db/bootstrap/001<br/>extensions + schemas"]
    B002["db/bootstrap/002<br/>roles + privileges (10 logins)"]
    B003["db/bootstrap/003<br/>kms_registry_provisioner role"]
    B004["db/bootstrap/004<br/>svc_kms_registry_login"]
    B001 --> B002 --> B003 --> B004
  end

  subgraph SA7["Stage A 007 (frozen v1.4.8)"]
    A7["auth.kms_evidence_verification_keys<br/>old 6-arg verifiers<br/>triggers"]
  end

  subgraph SBBASE["Stage B 001–007 (manifest)"]
    S1["001 ACT-3.2 / 1.4.0<br/>ABSENT — sha256:null"]
    S2["002 DB-CHG-002 / 1.0.0<br/>ABSENT — sha256:null"]
    S3["003 DB-CHG-003 / 1.0.0<br/>ABSENT — sha256:null"]
    S4["004 DB-CHG-004 / 1.0.0<br/>ABSENT — sha256:null"]
    S5["005 DB-CHG-005 / 1.0.0<br/>ABSENT — sha256:null"]
    S6["006 DB-CHG-006 / 1.5.1<br/>ABSENT — sha256:null"]
    S7["007 DB-CHG-007 / 1.4.8 (frozen)<br/>payment_allocation_batches + audit table<br/>auth.tenant_closure_*"]
    S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7
  end

  subgraph SA8["Stage A 008 (corrected)"]
    A8["provisioning functions<br/>8-arg verifiers; old overloads dropped"]
  end

  subgraph SBKMS["Stage B 008–009"]
    S8["008 DB-CHG-007-KMS / 1.0.0<br/>4 transition functions"]
    S9["009 DB-CHG-007-KMS / 1.1.0<br/>kms_pending_operations + 9 functions"]
    S8 --> S9
  end

  B004 --> A7
  A7 --> S1
  A7 --> A8
  S7 --> A8
  S7 --> S8
  A8 --> S8
  S8 --> S9

  classDef absent fill:#fdd,stroke:#c00,stroke-dasharray:5 5;
  class S1,S2,S3,S4,S5,S6 absent;
```

**Ordering constraints (facts):**

1. Bootstrap `001` → `002` → `003` → `004` precedes all migrations (schemas, roles, principals used in SQL preflight assertions).
2. Stage A `007` must commit before Stage B `001`–`007` (DEC-01; addendum; runner phases).
3. Stage B `001`–`006` run in strict manifest sequence before Stage B `007` because manifest predecessor/fingerprint continuity is validated and `007` requires a valid predecessor variant.
4. Stage B `007` must commit before Stage A `008` because frozen Stage B `007` requires old 6-arg verifiers that Stage A `008` drops (S3-01 root cause; resolved by DEC-01 order).
5. Stage A `008` must commit before Stage B `008` (Stage B `008` check 1–3 requires 8-arg verifiers + provisioning functions and absence of old overloads).
6. Stage B `008` must commit before Stage B `009` (Stage B `009` prereq check requires the four 6-arg transition functions and latest audit row `1.0.0`).

---

## 2. Runner-Enforced Phase Machine

```mermaid
stateDiagram-v2
  [*] --> ManifestValidation
  ManifestValidation --> BLOCKED_EXIT2: any entry sha256:null or file missing
  ManifestValidation --> PhaseRequired: all entries non-null
  BLOCKED_EXIT2 --> [*]: prints P1 missing baseline; no DB connection
  PhaseRequired --> RejectUnknownArgs: missing/unknown/duplicate --phase (exit 2)
  PhaseRequired --> StageBBaseline: --phase stage-b-baseline
  PhaseRequired --> StageB008: --phase stage-b-008
  StageBBaseline --> StageA7Required: verify live fingerprint EMPTY_BOOTSTRAPPED + Stage A 007 registry
  StageA7Required --> Run001to007: executes entries seq 1..7
  Run001to007 --> [*]: commits through 007 / FP_DB_CHG_007_V1_4_8
  StageB008 --> StageA8Required: requires Stage B 001–007 committed + Stage A 008 committed
  StageA8Required --> Run008to009: executes entries seq 8..9
  Run008to009 --> [*]: commits through 009 / FP_DB_CHG_007_KMS_V1_1_0
```

**FACT:** `migrate-stage-b.mjs` accepts only `--phase stage-b-baseline` or `--phase stage-b-008`; bare invocation, `--only`, or any other arg exits `2` (lines 42–52, 97–105). `migrate-stage-b.mjs` `loadManifest()` exits `2` on entry 1 null digest before reading DB env/connecting (lines 54–95). `migrate-stage-a.mjs` supports `--only 007|008` as a legacy/approved alias per runbook line 115.

**FACT (current operational state):** the phase machine is **unreachable past `ManifestValidation`** in the current workspace because entries 1–6 have `sha256: null`.

---

## 3. Dependency Edges for Missing Baseline Files (What Each Consumer Requires)

| Dependent | Requires from missing entries `001`–`006` | Evidence | Verifiable now? |
|---|---|---|---|
| Stage B `007` preflight | `auth.kms_evidence_verification_keys` (Stage A 007 registry), old 6-arg verifiers; six tables with exact names; one of 6 starting catalog variants | `007` lines 10–72 | Table existence only asserted there; actual creator not verifiable |
| Stage B `007` FK/DDL | `public.school_tenants(id)`, `public.verified_payments(school_id,id)`, `public.tenant_memberships(school_id,id)`, `public.payment_allocations` columns, `public.financial_operation_idempotency` columns, `public.outbox_events` | `007` lines 102–275 | Column-level definitions of base tables **UNKNOWN** |
| Stage B `007` audit | `internal_migrations.migration_audit_logs` unique constraints/owner; `001` expected to establish; `007` has `CREATE IF NOT EXISTS` fallback | `007` lines 85–99; runbook §5.1 line 153 | Partially known; owner/privileges per runbook |
| Stage A `008` | Stage A `007` objects/triggers; bootstrap roles; no dependency on `001`–`006` beyond Stage A/B ordering | `stage-a/008`; runbook §4.2 | Verified in SQL |
| Stage B `008` | `auth.tenant_closure_peppers`, `auth.tenant_closure_disposition_events`, `public.outbox_events`; audit table owner `app_owner`; latest audit row `DB-CHG-007`/`1.4.8` | `008` lines 53–98 | Creator of tenant closure tables **UNKNOWN** (probably `007` or missing baseline; `007` fingerprint code treats them as prior state) |
| Stage B `009` | Stage B `008` four functions + audit row `1.0.0` | `009` lines 28–69 | Verified in SQL |
| `adopt-legacy-baseline.mjs` | fingerprints `V1_0`–`V1_4_EQUIVALENT`; audit table; catalog verification; refuses `FRESH_DB_CHG_003` | runner; runbook §5 | Depends on missing files/chain |
| Audits `002`/`003`, tests `008-kms-contract` | Stage A `008`, Stage B `008`, `009`, audit table | audit/test files | Runtime BLOCKED |

---

## 4. Runtime/Verification Dependency DAG

```mermaid
flowchart LR
  P1["P1: verbatim approved<br/>baseline SQL 001–006<br/>(BLOCKED / absent)"]
  MAN["manifest entries 1–6<br/>digests populated<br/>(BLOCKED)"]
  RUN["migrate-stage-b<br/>--phase stage-b-baseline<br/>(NOT RUN)"]
  A8["Stage A 008<br/>(corrected SQL)"]
  B8["Stage B 008<br/>(SQL)"]
  B9["Stage B 009<br/>(SQL)"]
  AUD["audits 002/003<br/>(NOT RUN)"]
  TST["008-kms-contract + worker tests<br/>(NOT RUN)"]
  WP6["WP-06 / APR-RUN-01<br/>(NOT AUTHORIZED)"]

  P1 --> MAN --> RUN --> A8 --> B8 --> B9
  B8 --> AUD
  B9 --> AUD
  B9 --> TST
  AUD --> WP6
  TST --> WP6
  RUN --> WP6

  classDef blocked fill:#fdd,stroke:#c00;
  class P1,MAN,RUN,A8,B8,B9,AUD,TST,WP6 blocked;
```

**FACT:** even if `001`–`006` arrived, `Stage A 008`, `Stage B 008`, `Stage B 009`, audits `002`/`003`, and tests remain **NOT RUN** because `APR-RUN-01`/`WP-06` is not authorized and no runtime was executed after corrective edits.

---

## 5. Schema-Level Functional Dependency Graph (Approved Evidence Only)

```mermaid
flowchart TD
  TEN["public.school_tenants(id)<br/>creator UNKNOWN — 001 absent"]
  TM["public.tenant_memberships(school_id,id)<br/>creator UNKNOWN — 001 absent"]
  USR["public.users(id)<br/>creator UNKNOWN — 001 absent"]
  RTF["public.refresh_token_families<br/>B1 §13.1 canonical DDL"]
  MEMF["auth.resolve_tenant_membership(uuid,uuid)<br/>B1 §13.1 — owner conflict C2"]
  A7["auth.kms_evidence_verification_keys<br/>Stage A 007"]
  A8["Stage A 008 provisioning + 8-arg verifiers"]
  B8["Stage B 008 4 transition functions<br/>+ audit row 1.0.0"]
  B9["Stage B 009 kms_pending_operations<br/>+ 9 functions + audit row 1.1.0"]
  VP["public.verified_payments<br/>creator UNKNOWN"]
  PA["public.payment_allocations<br/>creator UNKNOWN"]
  PAB["public.payment_allocation_batches<br/>Stage B 007"]
  AUDL["internal_migrations.migration_audit_logs<br/>expected 001; ensured by 007"]
  OUT["public.outbox_events<br/>creator UNKNOWN"]
  TCP["auth.tenant_closure_peppers<br/>creator UNKNOWN"]
  TCD["auth.tenant_closure_disposition_events<br/>creator UNKNOWN"]

  USR --> RTF
  TEN --> TM
  TM --> MEMF
  TEN --> MEMF
  TEN --> VP
  VP --> PA
  PA --> PAB
  TEN --> PAB
  TM --> PAB
  PAB --> AUDL
  S7["Stage B 007"] --> PAB
  S7 --> AUDL
  S7 --> B8
  S7 --> TCP
  S7 --> TCD
  TCP --> B8
  TCD --> B8
  OUT --> B8
  A7 --> A8 --> B8 --> B9
  A7 --> PAB

  classDef unknown fill:#fdd,stroke:#c00,stroke-dasharray:5 5;
  class TEN,TM,USR,VP,PA,OUT,TCP,TCD unknown;
```

**Reading note:** red/dashed nodes are relations whose *exact creator/DDL* is unverified because `001`–`006` are absent. Presence of a name in a frozen dependent migration does not establish the owner baseline or its columns/constraints.

---

## 6. Unresolved Unknowns in the Graph (Recorded, Not Resolved)

1. Exact ownership split of `ACT-3.2`, `DB-CHG-002`, `DB-CHG-003`, `DB-CHG-004`, `DB-CHG-005`, `DB-CHG-006` DDL across entries 1–6.
2. Whether `public.school_tenants`, `public.tenant_memberships`, `public.users`, `public.outbox_events`, `auth.tenant_closure_*`, and finance tables are created in entry 1 (`ACT-3.2`) or later entries; Stage B `007` error message calls six tables “DB-CHG-003 baseline tables” while `DB-CHG-003` register treats several as Activity 3.2 baseline.
3. Whether `DB-CHG-005` corresponds to a real approved spec at all; it is named only in the manifest/runbook/addendum/evidence, not located in `docs/`.
4. Whether `FRESH_DB_CHG_003` state maps to post-`006` or post-`003` in runner fingerprint logic; this is defined in code, not Phase 1-assessed runtime.
5. Exact role to use for any future materialization (must remain `svc_migrator_login → app_owner` per runbook/Stage B SQL; `DB-CHG-003` `app_migrator` conflict recorded separately).
