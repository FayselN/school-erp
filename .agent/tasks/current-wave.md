# Current Wave

**Active Wave:** **Wave 0 — Foundation & Database Verification**  
**Status:** **AUTHORIZED** *(Deliverable 1 scaffold v1.1 APPROVED — FINAL; static scaffold verified, W0-D1 Docker runtime `BLOCKED`, migrations `NOT RUN`)*  
**Gate Boundary:** Wave 0 verifies database foundation, migrations, security audits, and kernel infra. **It does NOT close Final Gate 2** (which closes at Wave 4 only — `4.1-01`).  
**Last Updated:** 2026-12-23

## Exit Criteria (Wave 0)

- Monorepo, Docker/Compose, PG 18 (`pgsodium` + `pgaudit`), PgBouncer, and Redis 7 ACL scaffold verified.
- PG 18 9-login-role hierarchy bootstrapped; Stage A → Stage B migration chain executed cleanly with zero `psql` syntax/cast errors.
- `DB-CHG-007 v1.4.8` runtime suites (`R1-A`–`R1-H` incl. inherited `MAINTAIN`, `R2`–`R6`, all 6 starting fingerprints).
- `DB-CR22`–`DB-CR30`, `audit_sync_sequence_unique_indexes()`, `SHOW pgaudit.log_parameter = 'off'`, effective/inherited role assertions.
- Runner & adoption integrity (`4.4-04`–`4.4-10`) + all 7 post-lock checks inside locked Stage B tx (`P4-C02`).
- BullMQ lifecycle & Redis ACL denials (`4.3-06`–`4.3-08`), NestJS core kernel, RFC 9457, JCS parity, `INT-ST47`–`INT-ST49`.

**Reference:** [`../references/wave-0-reference.md`](../references/wave-0-reference.md)
