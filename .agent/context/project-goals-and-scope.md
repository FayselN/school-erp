# Context: Project Goals and Scope

**SSOT:** [`docs/01-requirements/functional-requirements.md`](../../docs/01-requirements/functional-requirements.md), [`docs/01-requirements/non-functional-requirements.md`](../../docs/01-requirements/non-functional-requirements.md)  
**Last Updated:** 2026-12-23

## Release Scope (MoSCoW)

- **Must Have — v1.0 MVP:** `FR-ERP-001`–`010` (incl. lightweight HR, transport, facilities for EMIS), `FR-COL-001`–`005`, `FR-WF-001`–`006`, `FR-AI-001`–`004`, `FR-AI-008`, `FR-AI-009`, all `NFR-001`–`010`, Next.js Web + Flutter Mobile.
- **Should Have — v1.1:** `FR-COL-008` (Staff Tasks), `FR-AI-005` (Controlled Read Agents), `FR-AI-007` (AI Reporting), equipment/maintenance assets, Modules 8 & 11.
- **Could Have — v2.0:** `FR-COL-006`, `FR-COL-007`, `FR-COL-009`, `FR-AI-006`.
- **Deferred / Excluded:** Full Super Admin Web Console, Library Management (`STK-DEC-016`), full payment gateways, paid SMS gateways, biometric devices.
- **Permanently Prohibited:** Automated behavioral/academic profiling of minors under 16 (`STK-DEC-013`, Proclamation No. 1321/2024).

## Key Measurable Targets

- **Scale/Latency (`NFR-003`, `NFR-006`):** 50 schools, 50,000 students, 500 concurrent users, 50 req/s; CRUD p95 <= 500 ms; async trigger p95 <= 300 ms; bulk exports <= 60 s (1,000-student school).
- **Availability (`NFR-004`):** 99.5% monthly (excluding Sunday 00:00–04:00 EAT maintenance).
- **Recovery (`NFR-010`):** Daily encrypted backups, 30-day retention, RPO <= 24h, RTO <= 4h, monthly staging restore tests.
