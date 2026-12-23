# Open Questions & Cross-Document Consistency Clarifications

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Cross-Phase Governance (Phases 1–4)  
**Version:** 1.1  
**Status:** ACTIVE REGISTER *(Clarifications and tracking items; not automatic baseline amendments)*  
**Last Updated:** 2026-12-23

---

## 1. Phase 1 Open Questions Tracker (`STK-OPEN-001`–`012`)

| ID | Topic | Status | Resolution / Next Action |
| --- | --- | --- | --- |
| `STK-OPEN-001` | HR in v1? | **Closed** | Confirmed **Yes** (Lightweight v1). |
| `STK-OPEN-002` | Library in v1? | **Closed** | Confirmed **No** — deferred to v2 (`STK-DEC-016`). |
| `STK-OPEN-003` | Transport in v1? | **Closed** | Confirmed **Yes** (Lightweight v1 — bus rosters + pickup auth). |
| `STK-OPEN-004` | Payment Verification API | **Partially Closed** | Workflow fit confirmed; specific provider selection pending. |
| `STK-OPEN-005` | Fayda / NSID Workflow | **Closed** | Manual Excel workflow confirmed; 16-digit `fayda_fan` + masked views + NSID export. |
| `STK-OPEN-006` | EMIS Report Formats | **Open** | Obtain blank sample Excel/paper EMIS form from pilot school prior to export implementation. |
| `STK-OPEN-007` | Guardian & Minor Data | **Partially Closed** | Operational rule confirmed (2 legal guardians + ID pickup); formal ECA legal review ongoing pre-launch. |
| `STK-OPEN-008` | Student Grade Access | **Closed** | Parent-dependent (typically Grade 5–6+, some Grade 4); configurable per school/grade. |
| `STK-OPEN-009` | Telegram Adoption | **Closed** | Confirmed ~90% adoption; Telegram + In-App locked as v1 channels. |
| `STK-OPEN-010` | Knowledge Base Docs | **Closed** | Photo-to-digital OCR + mandatory Admin review workflow confirmed. |
| `STK-OPEN-011` | Workflow Bottlenecks | **Closed** | All 6 core deterministic workflows confirmed. |
| `STK-OPEN-012` | AI Model Selection | **Deferred** | Provider-agnostic adapter locked; specific model selection pending. |

## 2. Phase 4 Cross-Document Consistency Register (`P4-C01`–`C06`)

| ID | Observation | Required Handling | Gate Impact |
| --- | --- | --- | --- |
| `P4-C01` | Phase 3 pins **Flutter 3.50 / Dart 3.14**; Document 4.3 says **Flutter 3.27+ stable**. | Treat 3.27+ as minimum only; target pinned **Flutter 3.50 / Dart 3.14** in `.fvmrc` / toolchain / lockfile and verify CI uses them. | Configuration check; not architecture blocker. |
| `P4-C02` | Document 4.6's description of post-lock check 7 could be read as checking drift before lock acquisition. | Follow Document 4.4 v1.8: acquire shared advisory transaction lock first, then recompute live catalog fingerprint inside the locked transaction. | Implementation correctness requirement. |
| `P4-C03` | Document 4.5's Wave 3 pass-gate wording mentions Stages 1–4, while Document 4.6 reserves Stage 4 for main/release/staging rather than PR merge. | Distinguish wave/release completion from PR merge gates. Stage 4 is required for Wave 3 release sweep, not every PR. | Planning clarification. |
| `P4-C04` | Document 4.2 describes isolated workers; Document 4.3's identity matrix adds API and notes KMS worker has no DB login. | Preserve process-level credential isolation and the exact per-process identity matrix in deployment manifests. | Security implementation check. |
| `P4-C05` | Redis ACL cannot enforce directional producer/consumer authorization for shared maintenance/KMS queues. | Preserve cryptographic request/result verification, PostgreSQL state-machine authorization, reconciliation, and monitor shared-queue DoS exposure. | Recorded implementation risk. |
| `P4-C06` | Local MinIO Object Lock and `kms-local` are simulations/stubs. | Do not treat local success as production assurance; run real staging provider and Object Lock tests in Stage 4. | Gate 2 evidence requirement. |

## 3. Reconciled Baseline Notes (2026-12-23 Documentation Audit)

| ID | Item | Resolution / Status |
| --- | --- | --- |
| `DOC-NOTE-001` | **Node.js LTS discrepancy:** Raw `revision-3.3-part2` L52 referenced `Node.js 26 LTS`, whereas Phase 3 Part 1, Docs 4.2/4.3, and Phase 4 docs specify **`Node.js 22 LTS (22.12+)`**. | **Resolved (User Approved 2026-12-23):** **`Node.js 22.12+ LTS`** is locked as the authoritative baseline across all docs. Discrepancy retained here for traceability. |
| `DOC-NOTE-002` | **PostgreSQL login role count:** Raw Doc 4.3 listed 8 login roles (omitting `svc_compliance_auditor_login`), whereas Doc 4.4 v1.8 and Wave 0 list 9. | **Resolved (User Approved 2026-12-23):** Doc 4.4 v1.8 (**9 login roles** incl. `svc_compliance_auditor_login`) is authoritative; Doc 4.3 annotated and aligned. |
| `DOC-NOTE-003` | **`docs/AGENTS.md` references `.agent/`**, which did not exist in this repository. | **Resolved (2026-12-23 remediation):** Root [`AGENTS.md`](../../AGENTS.md) is the single authoritative governance file; `.agent/` is present as a derived workspace; broken `docs/AGENTS.md` references were updated to the root file. |

## 4. Explicit Unresolved Implementation Checks

- Confirm the actual pinned Flutter/Dart toolchain matches across local setup, CI, generated clients, and release build.
- Ensure all seven post-lock checks execute in order inside the same Stage B transaction.
- Ensure the migration runner's pre-execution digest verification and in-transaction revalidation cannot be bypassed.
- Verify CI Stage 3 and Stage 4 trigger semantics match PR vs. release responsibilities.
- Verify real staging KMS, storage Object Lock, and PITR behavior.
- Preserve the 9 separate DB login roles (plus DB-less `svc_kms_worker` process identity).
- Monitor shared Redis queue DoS exposure.
- Confirm final `ADR-010` production object storage provider and `STK-OPEN-004` / `STK-OPEN-006` / `STK-OPEN-007`.

## 5. Change Control

Source baselines are approved/frozen. This register does not silently alter them. Genuine architectural defects discovered during implementation require formal change control.
