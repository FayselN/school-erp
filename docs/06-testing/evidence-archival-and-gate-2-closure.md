# Evidence Archival and Final Gate 2 Closure

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform  
**Phase:** Phase 4 — Implementation Preparation / Gate 2 Closure Contract  
**Version:** 1.1 (Aligned with Docs 4.1 v1.1, 4.5 v1.1, 4.6 v1.2, and `DB-CHG-007` v1.4.8)  
**Status:** APPROVED — FROZEN (Closure contract; **Gate 2 runtime verification PENDING**)  
**Last Updated:** 2026-12-23

---

## 1. What Routine CI Does Not Prove

PR and main-branch CI continuously validate implementation, but routine CI success does **not** close Gate 2. Final closure occurs only at Wave 4 after required Wave 0–4 runtime suites and operational evidence have been executed, cryptographically signed, verified, and archived in `release-baseline-manifest.json`.

## 2. Pending Mandatory Gate 2 Runtime Verification Suites

| Suite Group | Status | Scope / Source |
| --- | --- | --- |
| `ST-1`–`ST-7` | **PENDING** | Core database/security smoke tests (`DB-CHG-007` v1.4.8) |
| `P2/P3/P4-ALIGN-ST1` | **PENDING** | Cross-phase baseline alignment verification |
| `P3-ST1`–`P3-ST10` | **PENDING** | Phase 3 architectural, RLS, outbox, and API verification |
| `P4-ST1`–`P4-ST8` | **PENDING** | Phase 4 migration, manifest, bootstrap, and contract checks |
| `INT-ST1`–`INT-ST49` | **PENDING** | End-to-end integration & tenant-isolation suites |
| `DB-CR22`–`DB-CR30` | **PENDING** | Database catalog, lock-order, append-only & KMS checks |
| `UI-ST1`–`UI-ST14` | **PENDING** | Web & Flutter client contract/UI/reconnect verification |
| `OPS-ST1`–`OPS-ST13` | **PENDING** | Process identity, staging KMS, Object Lock, PITR & DR |

## 3. Authoritative Closure Contract (Doc 4.5 v1.1 §6)

Routine CI runs on PRs and `main`-branch merges validate code continuously but do not close Gate 2. Final Gate 2 Closure (Wave 4) requires sealing and signing `release-baseline-manifest.json` with:

1. **Immutable Build & Dependency Digests:**

    - Exact Git commit SHA.

    - `pnpm-lock.yaml` SHA-256 digest.

    - `apps/mobile/pubspec.lock` SHA-256 digest.

    - `db/migrations/stage-b-app/manifest.json` SHA-256 digest.

    - Container image SHA-256 digests for all runtime services.

2. **Signed Suite Execution Reports & Bidirectional Traceability Report:**

    - JUnit/JSON execution reports and SHA-256 digests for every mandatory suite across Waves 0–4 (`DB-CHG-007 v1.4.8`, `ST-1–ST-7`, `P2/P3/P4-ALIGN-ST1`, `P3-ST1–P3-ST10`, `P4-ST1–P4-ST8`, `INT-ST1–INT-ST49`, `UI-ST1–UI-ST14`, `OPS-ST1–OPS-ST13`, plus Stage 1 unit and Stage 2 contract/JCS reports).

    - Automated bidirectional traceability report confirming 100% coverage of all frozen Phase 3/4 requirement/test IDs and zero unmapped or drifted test tags.

3. **Cryptographic Signing & Verification:**

    - Every archived report bundle and `release-baseline-manifest.json` is signed in CI using a non-exportable release-signing key (CI OIDC / KMS-backed detached signature or dedicated Ed25519 release key stored in protected CI secrets), recording key ID, signing algorithm, timestamp, and detached `.sig` file.

    - Stage 4 executes an automated signature-and-digest verification step that fails Gate 2 closure if any report digest, lockfile digest, or detached signature fails verification.

4. **Staging DR, KMS, Storage & Legal Sign-Off Records:**

    - Staging `OPS-ST5` PITR restore-drill record (backup ID, WAL archive continuity, LSN/timestamp target, verified restore output) and real staging KMS / production-parity Object Lock verification logs.

    - Recorded Ethiopian legal-counsel sign-off references (`CR-76` & `G2-03`).

## 4. Required Per-Artifact Evidence Metadata

Every archived suite result must record:

- Execution environment / PostgreSQL 18 & extension version inventory
- Starting catalog fingerprint & `DB-CHG-007` Stage A / Stage B execution logs
- Migration audit records, constraint/trigger & RLS/privilege verification outputs
- Test case identifier (matching frozen requirement IDs bidirectionally), result, logs/artifacts
- Failed-test investigations & corrective revisions (if any)
- Reviewer sign-off and execution date

## 5. Related Documents

- [verification-and-test-harness-plan.md](verification-and-test-harness-plan.md)
- [database-bootstrap-and-migration-runbook.md](../05-implementation/database-bootstrap-and-migration-runbook.md)
- [DB-CHG-007-v1.4.8-migration-specification.md](../04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md)
- [document-status-register.md](../10-documentation-management/document-status-register.md)
