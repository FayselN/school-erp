# Testing and Verification Rules

**Derived From:** [`docs/06-testing/verification-and-test-harness-plan.md`](../../docs/06-testing/verification-and-test-harness-plan.md) (Doc 4.5 v1.1), [`docs/06-testing/evidence-archival-and-gate-2-closure.md`](../../docs/06-testing/evidence-archival-and-gate-2-closure.md)  
**Last Updated:** 2026-12-23

---

## Non-Negotiable Rules

1. **Real Containers for Security/DB Tests:** Never substitute SQLite or in-memory mocks for PostgreSQL 18 RLS, privilege, migration, lock-order, Redis 7 ACL, or KMS envelope tests.
2. **Mandatory Post-Failure State Assertions:** Every negative security, privilege, migration, Redis ACL, and KMS test must assert **both**:
   - The expected rejection signal (HTTP status, RFC 9457 `ProblemDetails`, SQLSTATE, or Redis `NOPERM`), **and**
   - Post-failure system state (zero unauthorized DB mutations, zero forged `migration_audit_logs`, unchanged balances/tombstones, zero external KMS calls, expected security log emitted).
3. **Bidirectional Traceability:** Tag every test case with its exact frozen requirement/suite ID (e.g., `@tag('R1-H')`, `@tag('DB-CR22')`, `@tag('INT-ST47')`) — zero missing frozen IDs and zero orphaned tags.
4. **Local Stubs ≠ Production Proof (`P4-C06`):** Local MinIO Object Lock and `kms-local` do not establish production assurance. Stage 4 staging tests must verify real external KMS and Object Lock behavior.
5. **CI Stage Separation (`P4-C03`):**
   - Stage 1: Co-located unit tests (Node/TS & `flutter test`).
   - Stage 2: OpenAPI 3.1 + TS/Dart client drift & `packages/jcs-vectors/` parity.
   - Stage 3: Disposable PG 18 + Redis 7 + PgBouncer + MinIO + `kms-local` integration & PR E2E subsets.
   - Stage 4: Main/release/staging sweeps (real KMS, Object Lock, `OPS-ST5` PITR drills, `OPS-ST6` role audit, full UI sweep).
6. **Honest Reporting:** Always distinguish `NOT RUN`, `BLOCKED`, `FAILED`, and `PASSED`. Never claim an unexecuted test passed.
