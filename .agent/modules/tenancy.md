# Module Note: Multi-Tenant Platform Administration (`tenancy/`, Module 17)

**Domain:** 6 — Platform Administration & Governance  
**Wave:** Wave 1 (TenantResolutionGuard in Wave 0)  
**SSOTs:** [`api-and-integration-specifications.md`](../../docs/04-system-design/backend/api-and-integration-specifications.md) (Activity 3.3.3 Pt 1 v1.4.7), [`conceptual-domain-model-and-business-rules.md`](../../docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md)  
**Last Updated:** 2026-12-23

## Owned Entities

`SchoolTenant`, `SchoolSettings`, `TenantSubscription`, `BackupVerificationLog`.

## Key Endpoints

`POST /platform/tenants` (`202`, `Idempotency-Key`, Option A owner activation), `POST /platform/tenants/:tenantId/retry-provisioning`, `PATCH /platform/tenants/:tenantId/status`, `GET /school/settings`, `PATCH /school/settings` (`If-Match`, recursive merge, rejects unknown fields & explicit `null`).

## Non-Negotiable Invariants

- Platform Operator roles are strictly separate from school-level roles (`STK-DEC-004`, `BR-004`); operator access to tenant data requires a time-bound audited `SupportAccessGrant`.
- `PROVISIONING* → ACTIVE` direct transition is disallowed (`422`); allowed `ACTIVE ↔ SUSPENDED`.
- Tenant-originated background jobs run the **Worker Pre-Commit Gate** (`status = 'ACTIVE'` check + `FOR SHARE` before final commit); security/compliance/platform jobs continue.
