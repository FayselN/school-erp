# Prompt `W0-D4`: NestJS Core Kernel & Wave 0 Final Verification

**Prerequisites:** `W0-D3` accepted (`PASSED`).  
**Required Reading:** [`docs/04-system-design/backend/api-and-integration-specifications.md`](../../../docs/04-system-design/backend/api-and-integration-specifications.md), [`docs/05-implementation/coding-standards-and-contract-generation.md`](../../../docs/05-implementation/coding-standards-and-contract-generation.md), [`docs/06-testing/evidence-archival-and-gate-2-closure.md`](../../../docs/06-testing/evidence-archival-and-gate-2-closure.md)  
**Last Updated:** 2026-12-23

## Task

1. Implement NestJS 12 core kernel (`apps/api/src/kernel/` & `shared/`):
   - `JwtAuthGuard` (Ed25519 + PostgreSQL-primary validation)
   - `TenantResolutionGuard` (`X-School-Id` + `auth.resolve_tenant_membership`)
   - `PreTransactionPermissionGuard` (versioned cache key)
   - `UnitOfWorkInterceptor` (`SET LOCAL` RLS + `context_proof` + W3C `traceparent` propagation)
   - Global RFC 9457 exception filter (`messageKey`, `traceId`, `errors[]`)
   - RFC 8785 JCS canonicalization, recovery-token & idempotency middleware (verified against `packages/jcs-vectors/`)
2. Execute `INT-ST47`–`INT-ST49` and Stage 1 unit/static suites (TypeScript strict, `eslint-plugin-boundaries`).
3. Confirm Wave 0 exit criteria and produce the **Wave 0 Summary Report**.
4. **Stop before Wave 1.** Explicitly note that **Final Gate 2 remains `PENDING`** until Wave 4 closure (`4.1-01`). Request explicit user authorization before updating `current-wave.md` to Wave 1.

## Required Output

Report using [`../../templates/verification-report-template.md`](../../templates/verification-report-template.md).
