# Deferred Decisions & Open Items

**SSOT:** [`docs/09-project-management/open-questions.md`](../../docs/09-project-management/open-questions.md)  
**Last Updated:** 2026-12-26

| ID | Item | Status | Notes |
| --- | --- | --- | --- |
| `STK-OPEN-004` | Final Transaction Verification API provider | Partially Closed | Workflow fit confirmed; provider selection pending. |
| `STK-OPEN-006` | Sample EMIS export forms from pilot school | Open | Needed before finalizing export schemas. |
| `STK-OPEN-007` | Formal ECA / legal review (minor data & consent) | Partially Closed | Required before production launch (`CR-76` / `G2-03`). |
| `STK-OPEN-012` | Specific AI / LLM & OCR model selection | Deferred | Provider-agnostic adapter approved; model TBD. |
| `ADR-010` | Production S3-compatible object storage provider | Open | Candidates: R2, S3, MinIO. |
| `P4-C01` | Exact `.fvmrc` Flutter/Dart pin verification | Open Config Check | `3.27+` min / `3.50` + `3.14` target. |
| `P4-C06` | Real staging KMS & Object Lock parity | **OPEN — Gate 2 Pending** | Local stubs do not prove production parity. `CR-KMS-006` Option D1 (approved 2026-12-25; implemented under Stage 3; corrective static-checked only; Stage 3 **NOT ACCEPTED**) accepts local-dev-only co-location risk only; Stage 4 real-provider/trust-boundary proof remains mandatory; `P4-C06` remains OPEN. |
| `W0-D1-DEF-001` | Local `kms-local` Dockerfile/stub | Deferred originally (2026-12-24); superseded as to implementation by Stage 3 execution (2026-12-26; independently reviewed **NOT ACCEPTED**) and corrective implementation (`PLAN-W0-KMS-S3-REMEDIATION-001`, static checks only; runtime `NOT RUN/BLOCKED`; re-review required) | Historical: not fabricated on 2026-12-24; `W0-D1-PROP-001` Revision R1 (`docs/05-implementation/kms-local-service-specification.proposed.md`) approved documentation-only 2026-12-25 with `CR-KMS-001`–`CR-KMS-006` pending implementation. Later implemented under explicit Stage 3 authorization `PLAN-W0-KMS-S3-001`; independent review **NOT ACCEPTED**; corrective implementation in workspace with static checks only (`WP-03` Stage B `009` `APR-SQL-04` + Stage A/B `008`/audit `002`/`003`/`WP-04`/`WP-05`/`WP-07`); corrective runtime `NOT RUN/BLOCKED`; full Compose boot not claimed. |
| `APR-W0D2-01` | Baseline SQL `001`–`006` recovery/materialization | **DEFERRED / NOT AUTHORIZED** | Authoritative approved source/provenance not available locally; no SQL reconstructed/fabricated; manifest entries 1–6 remain `sha256:null` / `BLOCKED_P1_W0_D2_BASELINE_SQL_MISSING`. Requires separate explicit authorization and verbatim source delivery; blocks `WP-06`/full Stage B runtime chain. |
| `APR-RUN-01` | Corrective runtime verification (`WP-06`) | **DEFERRED / NOT AUTHORIZED — NOT RUN/BLOCKED** | No corrective runtime migrations/audits/containers/builds/tests run; prior Stage 3 `PASSED` logs predate corrections and are historical only. Work stops at `W0-D2-baseline` before `WP-06`. |
| `W0-D1-OPEN-003` | MinIO/MinIO-init image pull/availability | **BLOCKED** (upstream repository/image availability; environment cannot pull) | Exact pulls denied; Quay 401; Docker Hub API 404; anonymous manifest 401 `insufficient_scope`; upstream README states Source-Only Distribution; upstream git tag exists; daemon has no proxy/mirrors. Residual uncertainty: authenticated registry/mirror/from-source build untested. No image refs/credentials changed; MinIO runtime checks `NOT RUN`; evidence `.agent/tasks/evidence/w0-d1/minio-investigation.log`. |

## Deferred Capabilities (v1.1 / v2+)

- **v1.1:** `FR-COL-008`, `FR-AI-005`, `FR-AI-007`, Module 8 (Events), Module 11 (Partnerships), equipment/maintenance assets.
- **v2.0+:** `FR-COL-006`, `FR-COL-007`, `FR-COL-009`, `FR-AI-006`, Full Super Admin Web Console, Library Management (`STK-DEC-016`), full payment gateways, paid SMS gateways, biometric devices.
