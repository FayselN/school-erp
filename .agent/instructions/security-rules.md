# Security Rules

**Derived From:** [`docs/01-requirements/functional-requirements.md`](../../docs/01-requirements/functional-requirements.md#5-four-tier-ai-privacy-model), [`docs/04-system-design/backend/api-and-integration-specifications.md`](../../docs/04-system-design/backend/api-and-integration-specifications.md), [`docs/05-implementation/local-and-ci-environment-blueprint.md`](../../docs/05-implementation/local-and-ci-environment-blueprint.md)  
**Last Updated:** 2026-12-23

---

## Mandatory Security & Privacy Controls

1. **Synthetic Data Only:** Never place real student, guardian, staff, Fayda FAN, credentials, peppers, or private keys in code, tests, fixtures, logs, prompts, or commits.
2. **Multi-Tenant Isolation (`BR-001`, `ADR-007`):** Enforce `FORCE ROW LEVEL SECURITY`, `NOBYPASSRLS` runtime roles, `SET LOCAL app.current_tenant_id` / `app.context_proof` inside `UnitOfWorkInterceptor`, and composite `(school_id, id)` foreign keys.
3. **PostgreSQL-Authoritative Sessions (`ADR-008`):** Redis is retired from session-revocation and `token_version` checks. Every authenticated request validates `(users, refresh_token_families)` on the PostgreSQL **primary**. High-risk operations (`R10`) lock `FOR SHARE OF u, f` inside their final write transaction.
4. **Web & Mobile Auth Transport:**
   - Web: `__Host-rt` (`HttpOnly; Secure; SameSite=Lax; Path=/`, no `Domain`) + `__Host-csrf` echoed in `X-CSRF-Token` + `Origin`/`Referer` validation.
   - Mobile: secure device storage + JSON body refresh tokens (no CSRF header).
5. **Sensitive Student External IDs (`ADR-005`, `BR-006`):** Encrypt at rest (AES-256-GCM, unique `(key_id, encryption_iv)`, AAD `school_id:student_id:identifier_type`, HMAC-SHA256 blind index), mask in non-admin views, and write an atomic audit log on every unmasked read/export.
6. **4-Tier AI Privacy & Two-Stage Retrieval (`BR-015`, `FR-AI-009`):**
   - **Tier 1** (Institutional/Non-PII): external/local LLM allowed with ACLs.
   - **Tier 2** (Student data): pseudonymize direct identifiers before external LLM calls.
   - **Tier 3** (Raw FAN, consent, disciplinary/health): **never** send to external LLMs.
   - **Tier 4** (Minor profiling < 16): **permanently prohibited** across all models (`STK-DEC-013`).
   - Revalidate live `DocumentACL` + `status = 'PUBLISHED'` before LLM invocation; treat OCR chunks as untrusted data.
7. **Secret & Log Hygiene:** `pgaudit.log_parameter = off`; `log_statement = 'none'`; Pino redacts `authorization`, `cookie`, `faydaFan`, `closurePepper`, `password`, and `privateKey`. BullMQ payloads carry **reference IDs only** (zero PII).
8. **KMS & Worker Isolation (`4.1-02`, `4.3-08`, `Rec. A`):** `apps/kms-worker` has **zero DB drivers/credentials**, rejects unsigned/forged/altered/expired/replayed envelopes (`SET NX EX`), and never exports private key material.
9. **Redis 7 ACLs (`4.3-06`, `P4-C05`):** Ordinary workers/API/outbox have zero access to `bull:kms-*` or `bull:maintenance:*`; `redis_outbox` has publish-only on `socketio:*`. Because Redis ACLs cannot enforce directional auth on shared KMS/maintenance queues, always enforce cryptographic envelope verification and PostgreSQL state-machine authorization.
10. **Role & Privilege Separation:** Never bypass `app_writes.*` functions from `svc_api_login`; never grant `TRUNCATE` to `app_runtime`; `svc_compliance_auditor_login` is strictly read-only.
