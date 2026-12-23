# Phase 4: Implementation Preparation — Document 4.1: Implementation Strategy (v1.1)

**Project:** AI-Powered Multi-Tenant School Management, Collaboration & Intelligent Workflow Platform

**Phase:** Phase 4 — Implementation Preparation (Document 1 of 6)  
**Last Updated:** 2026-12-23

**Version:** 1.1 (Supersedes v1.0; closes Findings 4.1-01 and 4.1-02)

**Status:** **APPROVED**

> **Gate Boundary Notice:** All Phase 2 (v1.3) and Phase 3 (3.1–3.5, DB-CHG-007 v1.4.8) baselines are **APPROVED — FROZEN** and are not reopened here. Gate 2 Runtime Verification remains **PENDING** and is tracked separately from Phase 4 documentation preparation. No application code is written until the six Phase 4 preparation documents are reviewed and approved.

## Revision Summary (v1.0 → v1.1)

|**Finding**|**Resolution Applied**|
|---|---|
|**4.1-01**|Renamed Wave 0 to _Foundation & Database Verification_ (removing all references to Gate 2 closure in Wave 0) and added an explicit milestone distinction between **Wave 0 — Database Foundation Verification** and **Final Gate 2 Closure (Wave 4)**.|
|**4.1-02**|Clarified AWS KMS as a staging/deployment implementation of the provider-independent KMS adapter under the frozen Phase 3 KMS integration contract, added the mandatory contract-preservation statement, and recorded verification of `svc_kms_worker` against the approved service-identity and privilege model.|

## 1. Purpose & Requirement Provenance

This document defines the practical, dependency-ordered strategy for implementing and verifying the frozen Phase 3 architecture without introducing scope drift or unnecessary process overhead.

To keep engineering trade-offs transparent, implementation decisions distinguish between two requirement sources:

|**Provenance Category**|**Definition**|**Examples in This Project**|
|---|---|---|
|**Research-Based Requirements**|Domain, regulatory, and operational constraints derived from Ethiopian education/legal context and target-market research.|ETB-only `BIGINT` minor-unit accounting; Fayda FAN envelope encryption & audited unmasking; MoE NSID/EMIS export schemas; offline-resilient attendance/sync for intermittent connectivity; statutory vs. operational retention separation (Proclamations 1243/2021, 983/2016, 1321/2024).|
|**Practitioner-Validated Requirements**|Engineering, security, and database controls established through Phase 3 technical reviews and PostgreSQL 18 / NestJS 12 operational mechanics.|Two-stage migration separation (Stage A security bootstrap vs. Stage B app migration); NestJS Guard-before-Interceptor `UnitOfWorkInterceptor` lifecycle; `app_controlled_writer` + `app_writes.*` RLS boundary; Ed25519 external KMS/Vault trust anchor; RFC 8785 JCS idempotency fingerprinting; trigger-inclusive acyclic lock ordering; CI OpenAPI 3.1 drift gates.|

## 2. Locked Technical Baseline (Read-Only Reference)

Implementation adheres strictly to the frozen Phase 3 stack and contracts:

- **Database:** PostgreSQL 18 (`pgsodium`, native `uuidv7()`, strict tenant RLS, Activity 3.2 v1.4 + DB-CHG-002 through DB-CHG-007 v1.4.8).

- **Backend:** NestJS 12 modular monolith (`svc_api_login`), dedicated background workers (`svc_worker_login`, `svc_outbox_relay_login`, `svc_maintenance_login`, `svc_kms_worker`), Redis/BullMQ (reference-only payloads), Socket.IO real-time gateway.

- **Storage & Trust:** S3-compatible object storage with staging/verified lifecycle and Object Lock (`private-audit-archive`); external KMS/Vault trust anchor accessed via a provider-independent KMS adapter.

    - **KMS Contract Preservation (4.1-02):** The staging KMS provider must implement the frozen Phase 3 KMS integration contract. Provider-specific implementation details must not introduce changes to the approved trust-anchor, signing, key-disposition, or tenant-key lifecycle requirements. `svc_kms_worker` must be explicitly verified against the approved service-identity and privilege model; no unapproved service privileges may be introduced.

- **Clients:** Next.js web application (admin/staff/guardian portals) and Flutter mobile application (offline-resilient sync, committed-sequence catch-up, recovery-token mutation queue).

## 3. Phased Delivery Strategy (Vertical Waves)

Implementation is structured into five sequential waves, delivering runnable, tested vertical slices in strict dependency order so foundational security and database invariants are proven before domain features are layered on top.

|**Wave**|**Scope & Frozen Baselines Covered**|**Core Deliverables**|**Exit Verification Criteria**|
|---|---|---|---|
|**Wave 0**<br><br>  <br><br>_Foundation & Database Verification_|3.2 v1.4, DB-CHG-002–007 v1.4.8, 3.3.1–3.3.2 v1.1.2, 3.5 v1.6 (CI/DB bootstrap)|• Provision PG 18 role hierarchy (`sec_trust_anchor_owner`, `svc_sec_anchor_login`, `svc_migrator_login`, runtime/worker roles, `app_controlled_writer`).<br><br>  <br><br>• Run full migration chain (Stage A → Stage B) from clean and upgrade snapshots.<br><br>  <br><br>• Implement NestJS core kernel: `JwtAuthGuard`, `TenantResolutionGuard`, `PreTransactionPermissionGuard`, `UnitOfWorkInterceptor`, RFC 9457 `errors[]`, JCS recovery-token & idempotency middleware.|• DB-CHG-007 v1.4.8 runtime suite (`R1-A`–`R1-H` including inherited `MAINTAIN`, `R2`, `R3`, 6 starting fingerprints).<br><br>  <br><br>• `DB-CR22`–`DB-CR30`, `audit_sync_sequence_unique_indexes()`, `INT-ST47`–`INT-ST49`.<br><br>  <br><br>• Zero `psql` syntax/cast errors on raw `.sql` files.|
|**Wave 1**<br><br>  <br><br>_IAM, Admissions & ETB Finance_|3.3.3 Part 1 v1.4.7, 3.3.3 Part 2 v1.4.1, DB-CHG-003, DB-CHG-007|• Ed25519 JWT auth, refresh-token families, tenant membership resolution.<br><br>  <br><br>• Admissions lifecycle, enrollment, Fayda FAN encryption/unmasking.<br><br>  <br><br>• ETB ledger, invoices, payment submissions, allocation batches (`GET /finance/allocation-batches/{id}`), full reversals, permanent financial tombstones & `TOMBSTONE_ONLY` recovery.|• `ST-1`–`ST-7` (+ 15 finance gates).<br><br>  <br><br>• `P2-ALIGN-ST1` (NestJS lifecycle log proof, 90d pruning/tombstone `409` vs. `200`, multi-scenario lock concurrency).|
|**Wave 2**<br><br>  <br><br>_Academics, Assessment & Attendance_|3.3.3 Part 3 v1.4.2, DB-CHG-004|• Weighted `NUMERIC`/`DESCRIPTIVE` assessment plans, draft/submitted/published rosters, post-publication amendments.<br><br>  <br><br>• All 5 `app_writes.*` controlled-write functions (`+1` version invariant, Levels 1–9 lock order).<br><br>  <br><br>• Attendance sessions (`If-None-Match: *` vs. `If-Match`, explicit `UNMARKED` rejection), overrides, repeated-absence alerts (`change_sequence` catch-up).|• `P3-ST1`–`P3-ST10`, `V-N1`–`V-N4`.<br><br>  <br><br>• `P3-ALIGN-ST1` (historical-gap alert recovery, `428`/`412`/`400`/`422`, concurrent teacher-assignment revocation).|
|**Wave 3**<br><br>  <br><br>_Comms, Real-Time, AI/OCR, Exports & Clients_|3.3.3 Part 4 v1.1.2, 3.3.4 / DB-CHG-006 v1.5.1, 3.4 v1.10|• Announcements (`status = 'PUBLISHED'` rule), 1-to-1 direct messages (`thread_sequence`), transactional outbox relay, Socket.IO room reauthorization, Telegram link-token redemption.<br><br>  <br><br>• AI document ingestion/RAG with PII scrubbing, MoE NSID/EMIS exports with `storage_object_versions` lifecycle guards.<br><br>  <br><br>• Next.js web app & Flutter mobile app (offline queue, `X-Recovery-Token`, committed-sequence catch-up).|• `P4-ST1`–`P4-ST8`, `P4-ALIGN-ST1`.<br><br>  <br><br>• `INT-ST1`–`INT-ST46`.<br><br>  <br><br>• `UI-ST1`–`UI-ST14` + CI OpenAPI 3.1 contract-drift gate.|
|**Wave 4**<br><br>  <br><br>_SecOps, DR & Final Gate 2 Closure_|3.5 v1.6, DB-CHG-007 KMS disposition|• `svc_kms_worker` isolated Ed25519 signing + 5-step KMS disposition workflow + legal-hold registration/release (verified against the approved service-identity and privilege model).<br><br>  <br><br>• Trigger-inclusive lock-order inventory & multi-scenario load/concurrency verification.<br><br>  <br><br>• PITR `IDENTIFY_SYSTEM` drills, privileged-role audits, S3 Object Lock archival.<br><br>  <br><br>• Seal `release-baseline-manifest.json` with archived CI digests.|• `OPS-ST1`–`OPS-ST13` (including `OPS-ST5` PITR drills & `OPS-ST6` role audit).<br><br>  <br><br>• Ethiopian legal-counsel sign-off (`CR-76` & `G2-03`).<br><br>  <br><br>• Final Gate 2 Closure signed off with all archived runtime evidence.|

## 4. Verification Milestones & Gate Separation Rules (4.1-01)

|**Milestone**|**Scope & Meaning**|
|---|---|
|**Phase 4 Preparation Gate (Current)**|Completes and reviews Documents 4.1–4.6 before repository coding begins. **Does not close Gate 2.**|
|**Wave 0 — Database Foundation Verification**|PostgreSQL 18 provisioning, Stage A / Stage B migration execution, database security audits (`DB-CR22`–`DB-CR30`, `R1-A`–`R1-H`), and database-level integration tests (`INT-ST47`–`INT-ST49`). **Does not close Gate 2.**|
|**Final Gate 2 Closure (Wave 4)**|Completion and archival of all required database, application, client, integration, security, and operational verification evidence (`ST-1`–`ST-7`, `P2`/`P3`/`P4-ALIGN-ST1`, `P3-ST1`–`P3-ST10`, `P4-ST1`–`P4-ST8`, `INT-ST1`–`INT-ST49`, `UI-ST1`–`UI-ST14`, `OPS-ST1`–`OPS-ST13`) in `release-baseline-manifest.json`.|

### Non-Negotiable CI Guardrails

- Every migration runs exclusively as `svc_sec_anchor_login` (Stage A) and `svc_migrator_login` (Stage B)—never as superuser.

- OpenAPI 3.1 specs are generated and validated in CI; any client-server schema drift fails the build.

- Negative security tests (role privilege escalation, inherited `MAINTAIN`, unsigned/forged KMS envelopes, cross-tenant RLS probes, `UNMARKED` attendance, stale `If-Match`) must fail closed on every PR.

## 5. Implementation-Stage Risks & Mitigations

|**Risk**|**Likelihood**|**Impact**|**Practical Mitigation**|
|---|---|---|---|
|**PG 18 /** `pgsodium` **Extension & Role Bootstrap Drift**|Medium|High|Automate cluster bootstrap and role/extension preflight in Wave 0 IaC/Docker images; run `OPS-ST6` privileged-role audit in CI.|
|**Implicit FK / Trigger Lock-Order Regressions (G2-04)**|Medium|High|Maintain a single checked-in lock-order inventory covering explicit locks, triggers, and FKs; run multi-scenario concurrency tests in Wave 1–2 CI.|
|**Offline Sync & Recovery-Token Edge Cases (Flutter)**|Medium|Medium|Implement deterministic JCS canonicalization test vectors shared between NestJS and Flutter in Wave 0/3; verify `TOMBSTONE_ONLY` and `409` handling in `UI-ST1`–`UI-ST14`.|
|**KMS Adapter & Staging Provider Parity (4.1-02)**|Low|High|Test `svc_kms_worker` against a real staging KMS provider (e.g., AWS KMS implementing the frozen Phase 3 KMS integration contract, not only mocks) for `ScheduleKeyDeletion`, `CancelKeyDeletion`, and `DescribeKey`, and verify `svc_kms_worker` service-identity privileges before Wave 4 sign-off.|
|**Legal-Counsel Sign-Off Delay (CR-76 / G2-03)**|Medium|Medium|Initiate Ethiopian legal-counsel review during Wave 1 in parallel with engineering so retention/offboarding sign-off does not block Wave 4 production onboarding.|
---

## Related Documents

- [repository-and-service-architecture.md](repository-and-service-architecture.md) (Doc 4.2 v1.1)
- [local-and-ci-environment-blueprint.md](local-and-ci-environment-blueprint.md) (Doc 4.3 v1.6)
- [database-bootstrap-and-migration-runbook.md](database-bootstrap-and-migration-runbook.md) (Doc 4.4 v1.8)
- [verification-and-test-harness-plan.md](../06-testing/verification-and-test-harness-plan.md) (Doc 4.5 v1.1)
- [coding-standards-and-contract-generation.md](coding-standards-and-contract-generation.md) (Doc 4.6 v1.2)
- [evidence-archival-and-gate-2-closure.md](../06-testing/evidence-archival-and-gate-2-closure.md)
- [open-questions.md](../09-project-management/open-questions.md) (`P4-C01`–`P4-C06`)
