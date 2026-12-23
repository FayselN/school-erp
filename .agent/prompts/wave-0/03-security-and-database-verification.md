# Prompt `W0-D3`: Security, Privilege, Runner Concurrency & Redis/KMS Verification

**Prerequisites:** `W0-D2` accepted (`PASSED`).  
**Required Reading:** [`docs/06-testing/verification-and-test-harness-plan.md`](../../../docs/06-testing/verification-and-test-harness-plan.md), [`../../instructions/security-rules.md`](../../instructions/security-rules.md), [`../../instructions/testing-and-verification.md`](../../instructions/testing-and-verification.md)  
**Last Updated:** 2026-12-23

## Task

Execute fail-closed positive **and** negative verification against real containerized PG 18 + Redis 7 + PgBouncer + `kms-local` (**assert both rejection signal AND post-failure DB/queue/audit state**):

1. `DB-CHG-007 v1.4.8` runtime suites: `R1-A`–`R1-H` (incl. inherited PG 18 `MAINTAIN` via `test_maint_parent`), `R2`, `R3`, `R4`, `R5`, `R6`.
2. Catalog & audit checks: `DB-CR22`–`DB-CR30`, `audit_sync_sequence_unique_indexes()`, `SHOW pgaudit.log_parameter = 'off'`, effective/inherited role assertions (all 9 login roles).
3. Cross-tenant RLS probe, direct write bypass on `app_writes.*` (`42501`), read-only enforcement on `svc_compliance_auditor_login` (`42501`).
4. Migration runner & Legacy Baseline Adoption tests (`4.4-04`–`4.4-10`): manifest digest tamper, unadopted `V1_3`, `FRESH_DB_CHG_003` exclusion, TOCTOU / 7 post-lock checks, competing-runner serialization, crash resumption.
5. Redis 7 ACL & KMS envelope tests (`4.3-06`–`4.3-08`): `NOPERM` isolation across `redis_worker`/`redis_api`/`redis_outbox`, publish-only outbox, reject unsigned/forged/altered/expired/replayed KMS envelopes (`SET NX EX`) with zero external KMS calls.

## Required Output

Report using [`../../templates/verification-report-template.md`](../../templates/verification-report-template.md), with bidirectional test tags and post-failure state evidence.
