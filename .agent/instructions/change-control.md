# Change Control

**Derived From:** [`AGENTS.md`](../../AGENTS.md), [`docs/09-project-management/open-questions.md`](../../docs/09-project-management/open-questions.md)  
**Last Updated:** 2026-12-23

---

## Ask-Before-Change Protocol

Stop the affected work and ask the user for **explicit approval** whenever:

- An approved/frozen baseline (`docs/`) needs to change.
- Two authoritative documents appear to contradict each other.
- Requirements, architecture, tech versions, module/data ownership, tenant isolation, security boundaries, financial invariants, API contracts, migration governance, wave order, or gate criteria would change.

## Required Escalation Payload

1. Exact statements and source file locations.
2. Problem / evidence discovered.
3. Alternatives with trade-offs.
4. Impacts and risks (affected docs, migrations, code, tests).
5. Specific proposed resolution.
6. Explicit question waiting for user decision (**do not infer approval from silence**).

## After Approval

1. Log the proposal and resolution in `.agent/decisions/proposed-changes.md`.
2. Update authoritative `docs/` records (`change-log.md`, `decision-log.md`, `open-questions.md`, affected specs).
3. Preserve history (never silently rewrite or delete baseline lineage).
4. Implement the approved scope only, verify, and report evidence.

Use `../templates/change-request-template.md` for formal proposals.
