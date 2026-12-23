# Module Note: Attendance Management (`attendance/`, Module 4)

**Domain:** 1 — Core School Management  
**Wave:** Wave 2 (`3.3.3` Part 3 v1.4.2, `DB-CHG-004`)  
**SSOTs:** [`physical-database-design-and-migration.md`](../../docs/04-system-design/database/physical-database-design-and-migration.md) (§7), [`business-process-flows.md`](../../docs/02-domain-analysis/business-process-flows.md) (`BP-002`)  
**Last Updated:** 2026-12-23

## Owned Entities

`AttendanceSession`, `AttendanceRecord`, `AttendanceAuditLog`.

## Non-Negotiable Invariants (`BR-011`)

- `DAILY` uniqueness: `(school_id, academic_year_id, section_id, date)` where `session_type = 'DAILY'` (`subject_id IS NULL AND period_id IS NULL AND session_sequence = 1`).
- `SUBJECT` uniqueness: `(school_id, academic_year_id, section_id, date, subject_id, period_id, session_sequence)` using **`NULLS NOT DISTINCT`**.
- Keep `MATCH SIMPLE` on `fk_attendance_section_subject`.
- One record per `(student_enrollment_id, attendance_session_id)`.
- Explicit `UNMARKED` rejection; use `If-None-Match: *` vs. `If-Match` optimistic locking.
- Mutations run through `app_writes.*` controlled-write functions; post-window edits require Director/Admin + immutable `AttendanceAuditLog`.
- Notification delivery idempotency per `(notification_id, recipient_id, channel)`.
