# Context: Security Overview

**SSOT:** [`../instructions/security-rules.md`](../instructions/security-rules.md), [`docs/04-system-design/backend/api-and-integration-specifications.md`](../../docs/04-system-design/backend/api-and-integration-specifications.md), [`docs/05-implementation/local-and-ci-environment-blueprint.md`](../../docs/05-implementation/local-and-ci-environment-blueprint.md)  
**Last Updated:** 2026-12-23

- **Authn:** EdDSA (Ed25519) JWTs (15m access, `sid` claim = `refresh_token_families.id`) + PostgreSQL-primary authoritative validation (Redis retired from revocation path).
- **Authz:** `JwtAuthGuard` → `TenantResolutionGuard` (`X-School-Id`, `auth.resolve_tenant_membership`) → `PreTransactionPermissionGuard` (versioned cache `effective-perms:v{g}:m{m}:{user}:{school}`) → `UnitOfWorkInterceptor` (`SET LOCAL` RLS + `context_proof`) → resource-level checks (`AcademicAssignment`, `StudentGuardianLink`).
- **High-Risk (`R10`):** Re-lock `FOR SHARE OF u, f` inside final write tx for finance, approvals, roles, settings, and unmasked FAN.
- **Data Protection:** Field-level AES-256-GCM + HMAC blind index for `student_external_ids` (`ADR-005`); 4-tier AI privacy (`FR-AI-009`); `pgaudit.log_parameter = off`; Pino redaction.
- **Trust Anchor:** Isolated `apps/kms-worker` (Ed25519 disposition signing, no DB login, authenticated request/result/failure envelopes, replay protection).
- **Redis Trust Boundary (`P4-C05`):** Namespace ACLs in `infra/redis/users.acl` + cryptographic verification + PG state machine (do not rely on Redis ACLs alone for shared KMS/maintenance queues).
