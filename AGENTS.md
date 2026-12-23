# Repository Coding-Agent Governance

Read this file before inspecting or changing the repository.

## Authority
The approved project documents under `docs/` are authoritative. `.agent/` contains derived summaries and workflows; it cannot silently override an approved baseline. Read `.agent/README.md`, relevant instructions/context/module notes/references, then the active task and prompt.

Authority order:
1. Explicit current user approval for the exact scope.
2. Approved/frozen baselines and approved change records.
3. `.agent/` summaries and task prompts.
4. Agent inference or general engineering practice.

## Delegated permissions
You may inspect, plan, implement approved tasks, make ordinary implementation choices within approved constraints, run tests, and report evidence.

You may not independently change approved requirements, architecture, technology decisions, module/data ownership, tenant isolation, security boundaries, financial invariants, API contracts, migration governance, acceptance criteria, wave order, or gate criteria.

## Ask-before-change protocol
If a baseline change is needed OR authoritative documents appear to contradict:
1. Stop the affected work.
2. Identify the exact statements and source locations.
3. Explain the problem/evidence, alternatives, impacts, and risks.
4. Propose a specific resolution and list affected documents/code/tests.
5. Ask the user for explicit approval and WAIT.
6. Do not infer approval from silence or a general request to continue.
7. If approved, update decision/change records and affected artifacts, preserve history, implement, and verify.
8. Approval applies only to the scope explicitly granted.

If the user rejects the proposal or does not approve it, preserve the current baseline and do not implement the proposed change.

## Implementation discipline
Work only on the active wave/deliverable. Follow prompts sequentially; do not skip prerequisites or failed gates. Inspect the actual repository before editing. Do not overwrite existing work, invent requirements, or claim completion without evidence. Do not start a later wave until exit criteria pass and required user authorization is obtained.

## Security and reporting
Follow `.agent/instructions/security-rules.md` and approved security/database sources. Use synthetic data only; never expose real student/guardian/staff/FAN data, credentials, or secrets in tests, logs, prompts, or commits.

For each task report: task ID/scope, baselines consulted, files changed, commands/tests actually run and results, unresolved risks, approval requests, and acceptance status. Distinguish NOT RUN, BLOCKED, FAILED, and PASSED. Never claim an unexecuted test passed.

Stop if approval is missing, a conflict affects correctness, a security/tenant invariant may be violated, migration lineage is uncertain, a gate fails, or the task exceeds delegated scope.
