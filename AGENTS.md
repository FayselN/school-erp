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

---

## Phased Skill & Tooling Activation Protocol (OpenCode & Antigravity)

You must manage our open-source skills and MCP tools **by project phase**—never install or enable everything at once. See also [`.agent/instructions/phased-tooling-protocol.md`](.agent/instructions/phased-tooling-protocol.md) and [`.agent/references/skill-governance.md`](.agent/references/skill-governance.md).

### Mandatory Permission Gate
Before installing, enabling, or using any skill/tool listed below for the first time in a phase, you MUST pause and ask the user:
> "We are entering **[Phase / Stage]**. I am ready to set up and enable **[Skill / Tool Name]** for **[brief purpose]**. Can I install/enable and use it now?"

- **If OK / Approved:** Run the setup, verify it works, and continue using it for the rest of its active phase.
- **If No / Skip:** Do not install or invoke it; continue using standard tools.

### Stage 1 — Full-Project Foundation (Wave 0 / Day 1)
Activate at project start:
1. **Context Mode (`mksglu/context-mode`)** *(OpenCode)* — Sandbox heavy CLI, test, and PostgreSQL migration logs into SQLite FTS5.
   - Setup: `opencode plugin add context-mode` → verify with `opencode mcp list --standalone`.
2. **Plannotator (`@plannotator/opencode`)** *(OpenCode)* — Browser UI plan review before writing code (`plan-agent` mode).
   - Setup: Add `["@plannotator/opencode@latest", { "workflow": "plan-agent" }]` to `opencode.json` `plugin` array; optionally run `curl -fsSL https://plannotator.ai/install.sh | bash`.
3. **Anti-Deception (`anti-deception`)** *(OpenCode & Antigravity)* — Enforce verification honesty; never mark Gate 2 or runtime suites passed without actual execution logs.
   - Setup: Place `SKILL.md` in `.opencode/skills/anti-deception/SKILL.md`.
4. **PostgreSQL MCP (Read-Only)** *(OpenCode — Waves 0–2)* — Inspect live local Docker PostgreSQL 18 catalogs, `pg_policies`, and `EXPLAIN ANALYZE` plans during `DB-CHG-007` and Gate 2 verification. Must use a read-only role on local Docker only.
5. **Hindsight Context (`hindsight-context`)** *(OpenCode & Antigravity)* — Distill hard-won fixes into minimal `AGENTS.md` updates **only at the end of a completed Wave or feature** (never auto-edit per turn).
   - Setup: `npx skillfish add jfrery/skills hindsight-context`.

### Stage 2 — Code Review & Security Gate (Before First Feature PR / Waves 0–4)
Activate when preparing the first PR or completing a deliverable:
6. **Alibaba Open Code Review (`ocr`)** *(OpenCode / CLI)* — Structured Git-diff reviews against custom Phase 4 rules (`/.opencodereview/rule.json`: no cross-module DB imports, `BIGINT` minor-unit money, RFC 9457 errors, RLS `UnitOfWorkInterceptor`, no `TRUNCATE` grants).
   - Setup: `npm i -g @alibaba-group/open-code-review`, create `/.opencodereview/rule.json`, and run `ocr review --background-file docs/04-system-design/system-architecture-baseline.md`. *(Path note: `docs/04-system-design/system-architecture-baseline.md` does not currently exist in this repo; verify whether to use `docs/03-system-architecture/phase-3-architecture-baseline.md` before running.)*
7. **Semgrep MCP (`semgrep/mcp`)** *(OpenCode & Antigravity)* — Deterministic security scanning (SQL injection, broken auth/tenant checks, hardcoded secrets, unsafe NestJS/TypeScript patterns) alongside `ocr` before every PR merge.

### Stage 3 — UI/UX & Web Frontend (Next.js UI Stage Only)
Keep **disabled** during backend-only waves; activate only when starting Next.js UI work:
8. **Google Stitch MCP** *(Antigravity)* — Fetch Stitch screens, extract palette/typography, and generate root `DESIGN.md`.
   - Setup: Install **Stitch** from the Antigravity MCP store and prompt the user for their Stitch API key.
9. **Modern Web Guidance (`GoogleChrome/modern-web-guidance`)** *(Antigravity & OpenCode)* — Modern HTML/CSS, Baseline compatibility, CSP headers, and Core Web Vitals.
   - Setup: `agy plugin install https://github.com/GoogleChrome/modern-web-guidance` (Antigravity) or `npx modern-web-guidance@latest install` (OpenCode). Keep `"effect": "deny"` in `opencode.jsonc` until UI work begins, then flip to `"allow"`.
10. **Chrome DevTools MCP / `agent-browser`** *(Antigravity & OpenCode)* — Open the running Next.js app in Chrome to verify focus traps, accessibility, Core Web Vitals, and console errors.

### Execution Behavior
- At the start of each new Wave or major task, check which Stage applies.
- Remind the user of any not-yet-installed skills for that Stage, ask for approval using the **Mandatory Permission Gate**, and wait for `"ok"` before running setup commands.
