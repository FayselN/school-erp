# Module Note: Academic Management (`academics/`, Module 3)

**Domain:** 1 — Core School Management  
**Wave:** Wave 2 (`3.3.3` Part 3 v1.4.2, `DB-CHG-004`)  
**SSOTs:** [`conceptual-domain-model-and-business-rules.md`](../../docs/02-domain-analysis/conceptual-domain-model-and-business-rules.md), [`business-process-flows.md`](../../docs/02-domain-analysis/business-process-flows.md) (`BP-004`, `BP-005`), [`project-overview.md`](../../docs/00-project-overview/project-overview.md#4-academic-context-addis-ababa-6-2-4-assessment-template)  
**Last Updated:** 2026-12-23

## Owned Entities

`AcademicYear`, `Semester`, `Division`, `GradeLevel`, `Section`, `section_subjects` (`DOM-CHG-001`), `Subject`, `AcademicAssignment`, `GradingScale`, `AssessmentComponent`, `Assessment`, `StudentMark`, `SemesterRoster`, `SupplementaryExam`, `ExternalExamRecord`, `TimetableSlot`.

## Non-Negotiable Invariants

- 3-level grading chain: `AssessmentComponent` → `Assessment` → `StudentMark`.
- Data-driven Ethiopian **6-2-4** curriculum templates; 100% weight-sum invariant applies **only** to weighted numeric Grades 1–12 templates, not KG descriptive rubrics (`BR-009`).
- **Ownership Split (`BR-010`, `BP-005`):** Module 3 is the **only** module allowed to mutate `SemesterRoster.status` (`OPEN → PENDING_APPROVAL → APPROVED → PUBLISHED`, audited `REOPENED`). Module 14 owns the approval workflow and emits events only.
- Controlled writes: academic mutations use frozen `app_writes.*` `SECURITY DEFINER` functions (`+1` version invariant, Levels 1–9 lock order).
- Supplementary/national exams (`Grade 6/8/12`) never overwrite internal semester marks.
- `fk_assignment_section_subject` relies on `MATCH SIMPLE` for nullable `subject_id` on `HOMEROOM` assignments.
