# Module Note: IAM & Security Management (`iam/`, Module 16)

**Domain:** 6 — Platform Administration & Governance  
**Wave:** Wave 1 (Core Kernel auth guards in Wave 0)  
**SSOTs:** [`api-and-integration-specifications.md`](../../docs/04-system-design/backend/api-and-integration-specifications.md) (Activity 3.3.3 Pt 1 v1.4.7), [`physical-database-design-and-migration.md`](../../docs/04-system-design/database/physical-database-design-and-migration.md) (`DB-CHG-002`)  
**Last Updated:** 2026-12-23

## Owned Entities

- Global: `User`, `Permission`, `PlatformRole`, `PlatformRoleAssignment`, `refresh_token_families`, `refresh_tokens`, `refresh_operations`.
- Tenant: `TenantMembership`, `TenantRole`, `UserRoleAssignment`, `tenant_role_permissions`, `SecurityAuditLog`, `SupportAccessGrant`.

## Key Endpoints

`POST /auth/login`, `POST /auth/refresh` (`R7` 60s duplicate recovery), `POST /auth/logout`, `GET /auth/me/memberships`, `PUT /iam/memberships/:membershipId/roles`, `PATCH /iam/memberships/:membershipId/status`.

## Non-Negotiable Invariants

- Redis is **retired** from revocation & `token_version` checks; `JwtAuthGuard` queries PostgreSQL primary.
- High-risk writes (`R10`) lock `FOR SHARE OF u, f` inside the final write transaction.
- Versioned permission cache key: `effective-perms:v{globalPolicyVersion}:m{membershipPermissionVersion}:{userId}:{schoolId}` (no wildcard deletes).
- Web uses `__Host-rt` + `__Host-csrf` + `Origin`/`Referer`; mobile uses JSON body refresh tokens.
- Block self-modification, non-grantable roles, and removing/suspending the last active `SCHOOL_OWNER`.
- `auth.resolve_tenant_membership` is `SECURITY DEFINER` owned by non-superuser `auth_lookup_owner`.
