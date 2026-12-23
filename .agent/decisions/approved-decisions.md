# Approved Decisions

**SSOT:** [`docs/09-project-management/decision-log.md`](../../docs/09-project-management/decision-log.md), [`docs/03-system-architecture/phase-3-architecture-baseline.md`](../../docs/03-system-architecture/phase-3-architecture-baseline.md#8-architecture-decision-record-adr-register-docsadr-tc-009)  
**Last Updated:** 2026-12-23

## Stakeholder Decisions (`STK-DEC`)

- `STK-DEC-001`–`003`: Unified teacher identity; multi-duty single account; dynamic optional roles (Academic Coordinator, IT Support).
- `STK-DEC-004`: Platform Operator strictly separate from School Admin.
- `STK-DEC-006`–`007`: In-App + Telegram Bot API as v1 notification channels.
- `STK-DEC-008`: Interchangeable transaction verification adapter + manual fallback.
- `STK-DEC-009`: Internal Student ID separate from optional 16-digit Fayda FAN.
- `STK-DEC-010`: Data-driven Ethiopian 6-2-4 curriculum & grade-access templates.
- `STK-DEC-013`: Human-in-the-loop AI; zero profiling of minors under 16.
- `STK-DEC-014`: Separate deterministic workflow automation from generative AI.
- `STK-DEC-015`: Provider-agnostic AI/OCR adapter + mandatory PII protection.
- `STK-DEC-016`: Library Management deferred to v2.

## Reconciled Runtime & Governance Decisions (2026-12-23)

- **Node.js:** `22.12+ LTS` locked (reconciling stray `Node.js 26` text in raw `revision-3.3-part2`).
- **Flutter / Dart (`P4-C01`):** `Flutter 3.27+` minimum; `Flutter 3.50 / Dart 3.14` pinned target pending `.fvmrc`.
- **PostgreSQL Login Roles:** **9 `LOGIN NOINHERIT` roles** per Doc 4.4 v1.8 (incl. `svc_compliance_auditor_login`).
- **Migration Lineage:** `DB-CHG-003` kept separate as base DDL; `DB-CHG-007 v1.4.8` builds on and modifies it.

For `ADR-001`–`ADR-014` conditions, see the SSOT linked above.
