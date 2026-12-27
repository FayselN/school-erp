# Phase 1 Deliverable 4 — Requirements-to-Database Traceability Matrix

- **Date:** 2026-12-26
- **Status:** **PHASE 1 READ-ONLY DISCOVERY — TRACEABILITY WHERE APPROVED SOURCES EXIST; GAPS EXPLICIT**
- **Sources:** `functional-requirements.md` v1.1, `non-functional-requirements.md` v1.1, `requirements-traceability-matrix.md`, `physical-database-design-and-migration.md` v1.4.1, `DB-CHG-003` v1.3.2, `DB-CHG-007 v1.4.8`, addendum v1.4.10, runbook v1.10, `phase-4-implementation-strategy.md` v1.1, `conceptual-domain-model-and-business-rules.md` v1.3.

> **Status codes:** `TRACEABLE` = approved design/schema evidence located and consistent; `PARTIAL` = some approved evidence located but the implementing baseline SQL/spec is missing; `GAP` = no approved database specification/SQL located for the mapped baseline entry. Nothing is inferred from entity names alone.

---

## 1. Functional Requirements (`FR-*`) → Database Baselines

| Requirement | Fundamental data/isolation need | Mapped baseline(s) per docs/manifest | Approved database evidence located | Status |
|---|---|---|---|---|
| `FR-ERP-001` Tenant Provisioning & Isolation | `school_tenants`, tenant-scoped tables, RLS/composite FK | `ACT-3.2`, `DB-CHG-002`, `DB-CHG-003`, `007` | B1 §3.4/§5/§6 conventions; `public.school_tenants` referenced by `007`; RLS assertions in `007`; `auth.resolve_tenant_membership` B1 §12.3/§13.1 | **PARTIAL** — base DDL absent (`001`–`003`), owner conflict C2 |
| `FR-ERP-002` Multi-role identity/delegation | users, memberships, roles, session families | `ACT-3.2`, `DB-CHG-002`, Activity 3.3.1 | B1 §12–13; `public.refresh_token_families` canonical DDL; baseline `public.users`/`tenant_memberships` referenced but creator unknown | **PARTIAL** — `001`/`002` SQL absent |
| `FR-ERP-003` Configurable academic hierarchy | academic years, semesters, divisions, grade levels, sections | Wave 2 `3.3.3` Part 3 v1.4.2 / `DB-CHG-004` (phase-4 strategy; `.agent/modules/academics.md`) | B2 mentions `academic_years`, `grade_levels`, `sections` as pre-existing Activity 3.2 tables altered by `DB-CHG-003`; complete `DB-CHG-004` spec absent | **GAP** for `004` spec; `003` partial |
| `FR-ERP-004` Dual calendar (EC/GC) | date storage/conventions, calendar settings | B1 §3.2 timestamps; `DB-CHG-004`? | B1 conventions only; no located spec for dual-calendar storage/table | **GAP** |
| `FR-ERP-005` Teacher assignments | staff/teacher assignments, sections/subjects | Wave 2 `DB-CHG-004`; Activity 3.2 baseline tables | Only module note; no located SQL/spec | **GAP** |
| `FR-ERP-006` Admissions, guardians, Fayda FAN | `admission_applications`, `guardian_profiles`, `student_guardian_links`, `student_external_ids`, `admission_operation_idempotency` | `ACT-3.2` + `DB-CHG-003` | B2 §3.1 register + §3.2 alterations/indexes/RLS for these tables; `007` depends on baseline | **PARTIAL** — `003` spec partial; `001`/`003` executable SQL absent |
| `FR-ERP-007` Attendance & grading | attendance sessions, assessment plans, grades, rosters | Wave 2 `3.3.3` Part 3 v1.4.2 / `DB-CHG-004` | B1 §7 attendance integrity principles; no `004` spec/SQL located | **GAP** |
| `FR-ERP-008` Finance & payment verification | fee structures, invoices, submissions, verified payments, allocations, ledger, reversals, idempotency | `ACT-3.2` + `DB-CHG-003` + `DB-CHG-007 v1.4.8` | B1 §8 financial integrity; B2 tables/constraints; B3 `007` `payment_allocation_batches` + batch allocation; addendum Stage B `008`/`009` KMS contract | **PARTIAL** — `001`/`003` SQL absent; `007`/`008`/`009` SQL present |
| `FR-ERP-009` HR, transport, facilities | staff profiles, vehicles/routes/stops, transport assignments, facilities, equipment | Not located in `DB-CHG-002`/`003`/`007` docs (`phase-4` says MVP includes HR/Transport/Facilities; no dedicated DB change located) | No approved schema spec located | **GAP** |
| `FR-ERP-010` Government exports | export jobs/artifacts; `storage_object_versions` (Wave 3 mention) | Wave 3 `DB-CHG-006 v1.5.1` per phase-4 strategy | No `006` spec/SQL located; Wave 3 strategy text mentions `storage_object_versions` lifecycle guards | **GAP** |
| `FR-COL-001`–`005` Communication/collaboration | remarks, messaging, announcements, staff spaces, resource sharing | Wave 3 `DB-CHG-006` | No `006` spec/SQL located | **GAP** |
| `FR-COL-006`–`009` Dept spaces, docs, tasks, student collab | collaboration tables | Wave 3 `DB-CHG-006` (v1.1+/v2.0 per MoSCoW) | No spec located | **GAP / later release** |
| `FR-WF-001`–`006` Workflow automation | outbox/event processing, idempotency, schedules, approvals, locks | `DB-CHG-003` (`admission_operation_idempotency`), `007` (`public.outbox_events`, `financial_operation_idempotency`), `DB-CHG-004`, `DB-CHG-006` | B1 §9 transactional outbox; `007` references `outbox_events`; `003` idempotency table; `004`/`006` specs absent | **PARTIAL/GAP** |
| `FR-AI-001`–`009` AI privacy/knowledge | document/knowledge storage, AI usage tracking, permission-aware retrieval | No dedicated approved DB change located; Wave 3/4 references in strategy | Not located | **GAP** |

---

## 2. Non-Functional Requirements → Database Design Constraints

| NFR | Database/implementing constraint | Approved evidence located | Status |
|---|---|---|---|
| `NFR-001` Maintainability (no cross-module DB joins/direct repo imports) | Module-owned schemas/APIs; boundary lint | `docs/05-implementation/repository-and-service-architecture.md`; `tests/lint-boundaries/kms-isolation.test.mjs`; DB ownership conventions | **TRACEABLE (design-level)**; baseline DDL absent |
| `NFR-002` Reliability (0% external dependency for core writes; failed async jobs retry 3x + DLQ) | Outbox, idempotency, durable pending/retry state, dead-letter | B1 §9; B2 idempotency; B3 `007` outbox; Stage B `009` `kms_pending_operations` durable retry/reconcile/dead-letter; `008`/`009` SQL + maintenance-worker | **TRACEABLE for KMS maintenance path**; general outbox worker not runtime-verified |
| `NFR-003` Scalability (500 concurrent, 50 req/s, 50k students) | Indexes (`school_id` leading), lock order, pooler | B1 §3.4/§8; B2 indexes; B1 lock-order inventory referenced in plan | **PARTIAL** — no load test; `001`–`006` indexes unknown |
| `NFR-004` Availability 99.5% | DB HA/backup/restore runbook | Runbook backup/restore sections | **TRACEABLE design-level**; runtime NOT RUN |
| `NFR-005`–`010` (security, audit, privacy, observability, compliance, operability per NFR doc) | RLS, least privilege, audit log, `pgaudit.log_parameter=off`, encryption/FAN protection | B1 §4/§5/§10; bootstrap roles; `migration_audit_logs`; Stage B `008`/`009` ACL assertions; maintenance-worker pgaudit startup check | **PARTIAL** (baseline SQL absent; runtime blocked) |

> **Note:** Where the exact wording of `NFR-005`–`010` is not reproduced here, see `docs/01-requirements/non-functional-requirements.md`; this matrix intentionally maps only the database-relevant constraints and does not invent criteria.

---

## 3. Migration-Manifest Entries → Requirement Coverage

| Manifest entry / baseline | Requirements it is expected to serve (per approved docs) | Evidence status |
|---|---|---|
| `001` `ACT-3.2 / 1.4.0` | Core school/tenant/identity/academic/finance base schema (per B2/B3 references) | **MISSING SPEC/SQL** — no approved artifact in `docs/`; cannot map exact coverage |
| `002` `DB-CHG-002 / 1.0.0` | `FR-ERP-002` session families + hardened tenant membership resolution | **PARTIAL** — B1 §13.1 canonical DDL; executable file absent |
| `003` `DB-CHG-003 / 1.0.0` | `FR-ERP-001`, `FR-ERP-006`, `FR-ERP-008`, `FR-WF-001` admissions/finance/atomic operations | **PARTIAL** — B2 spec exists with placeholders; executable file absent |
| `004` `DB-CHG-004 / 1.0.0` | `FR-ERP-003`, `FR-ERP-004`, `FR-ERP-005`, `FR-ERP-007`, related workflow | **MISSING** — no spec/SQL; Wave 2 mapping only |
| `005` `DB-CHG-005 / 1.0.0` | **UNKNOWN** — no spec/owner/wave mapping located | **MISSING** |
| `006` `DB-CHG-006 / 1.5.1` | `FR-COL-*`, `FR-ERP-010`, `FR-WF-006`, parts of `FR-AI-*` (per Wave 3 strategy) | **MISSING** — no spec/SQL |
| `007` `DB-CHG-007 / 1.4.8` | `FR-ERP-008` allocation batches/audit/security hardening; `FR-ERP-001` tenant closure seeds | **TRACEABLE** — frozen spec + SQL present |
| `008` `DB-CHG-007-KMS / 1.0.0` | `NFR-002`/`NFR-005` KMS transition evidence contract with requestId/responseStatus binding | **TRACEABLE** — addendum + SQL present (runtime NOT RUN) |
| `009` `DB-CHG-007-KMS / 1.1.0` | `NFR-002` durable pending/retry/reconciliation/dead-letter state | **TRACEABLE** — addendum + SQL present (runtime NOT RUN) |

---

## 4. Business Rules / Domain Entities → Physical Schema (available evidence)

| Domain/module (conceptual model) | Logical entities referenced | Located physical schema evidence | Status |
|---|---|---|---|
| Core — Student Management (Module 1) | students, enrollments, external IDs | B2 alters `students`, `student_enrollments`, `student_external_ids`; baseline DDL in `001` absent | **PARTIAL** |
| Core — Academic Management (Module 3) | academic years, semesters, divisions, grade levels, sections, subjects, assignments, grading, assessments, marks, rosters, timetable | B2 references `academic_years`, `grade_levels`, `sections`; `scope` notes `DB-CHG-004` Wave 2 | **GAP** (`004` missing) |
| Core — Attendance Management (Module 4) | attendance sessions, records | B1 §7 principles; no DDL located | **GAP** |
| Core — Finance Management (Module 6) | fee structures, invoices, submissions, verified payments, allocations, ledger, reversals, idempotency | B1 §8, B2, B3 `007`, Stage B `008`/`009` | **PARTIAL/TRACEABLE for 007+** |
| Core — Admissions/Guardians (Module 5) | applications, guardians, links, external IDs | B1 §10; B2 | **PARTIAL** |
| Operations — Communication/Collaboration (Module 7) | remarks, messages, announcements, threads, spaces | `DB-CHG-006` named; no spec | **GAP** |
| Operations — Events/Transport/Facilities (Modules 8–10) | vehicles, routes, stops, assignments, facilities, maintenance requests | No approved schema spec located | **GAP** |
| Knowledge & AI | knowledge docs, AI usage, document versions | No dedicated schema spec located | **GAP** |
| Platform/Workflow | outbox events, idempotency, audit logs, session families | B1 §9, B2 idempotency, B3 `007`, Stage A/B KMS tables, `migration_audit_logs` | **PARTIAL/TRACEABLE** |

---

## 5. Traceability Gaps Caused by Missing Approved Sources (Explicit)

1. `DB-CHG-004` (Wave 2) — no approved specification or SQL located. Requirements `FR-ERP-003`, `FR-ERP-004`, `FR-ERP-005`, `FR-ERP-007` cannot be traced to physical schema in Phase 1.
2. `DB-CHG-005` — not located anywhere in `docs/`; no owner, requirement mapping, or content known.
3. `DB-CHG-006` (Wave 3, `v1.5.1`) — no approved specification or SQL located; `FR-COL-*`, export/AI-adjacent requirements cannot be traced to physical schema.
4. `ACT-3.2` baseline — `physical-database-design-and-migration.md` v1.4.1 is a design/conventions baseline and does not contain complete executable `CREATE TABLE` DDL; the v1.4.0 migration file is absent.
5. `DB-CHG-003` — approved spec exists but §3.2 is non-executable in part; executable baseline file absent.

**Conclusion:** full requirements-to-database traceability cannot be completed until approved sources for entries 1–6 are supplied under an authorized W0-D2 process. This is a factual Phase 1 finding, not a proposal to author replacement SQL.
