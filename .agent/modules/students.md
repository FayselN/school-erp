# Module Note: Student Management (`students/`, Module 1)

**Domain:** 1 — Core School Management  
**Wave:** Wave 1  
**SSOTs:** [`conceptual-domain-model-and-business-rules.md`](../../docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md), [`admissions-and-finance-api-spec.md`](../../docs/04-system-design/backend/admissions-and-finance-api-spec.md), [`DB-CHG-003-admissions-finance-schema.md`](../../docs/04-system-design/database/DB-CHG-003-admissions-finance-schema.md)  
**Last Updated:** 2026-12-23

## Owned Entities

`Student`, `AdmissionApplication`, `StudentEnrollment`, `StudentExternalId`, `StudentDisciplinaryRecord`, `StudentDocument`.

## Non-Negotiable Invariants

- `Student` is the persistent school-scoped identity across years; `StudentEnrollment` anchors `(academic_year_id, grade_level_id, section_id)` (`BR-005`).
- Internal `student_code` is authoritative; government IDs (`FAYDA_FAN`, `MOE_NSID`) are never PKs (`BR-006`).
- All student-owned records enforce composite `(school_id, id)` FKs and forced RLS (`BR-001`).
- Disciplinary and health notes and raw FANs are **Tier 3 AI data** — never sent to external third-party LLMs (`FR-AI-009`).
