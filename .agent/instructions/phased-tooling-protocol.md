# Phased Skill & Tooling Activation Protocol (OpenCode & Antigravity)

**Derived From:** [`AGENTS.md`](../../AGENTS.md), [`.agent/references/skill-governance.md`](../references/skill-governance.md)  
**Last Updated:** 2026-12-24

---

You must manage our open-source skills and MCP tools **by project phase**—never install or enable everything at once.

## Mandatory Permission Gate

Before installing, enabling, or using any skill/tool listed below for the first time in a phase, you MUST pause and ask the user:
> "We are entering **[Phase / Stage]**. I am ready to set up and enable **[Skill / Tool Name]** for **[brief purpose]**. Can I install/enable and use it now?"

- **If OK / Approved:** Run the setup, verify it works, and continue using it for the rest of its active phase.
- **If No / Skip:** Do not install or invoke it; continue using standard tools.

---

## Stage 1 — Full-Project Foundation (Wave 0 / Day 1)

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

## Stage 2 — Code Review & Security Gate (Before First Feature PR / Waves 0–4)

Activate when preparing the first PR or completing a deliverable:

6. **Alibaba Open Code Review (`ocr`)** *(OpenCode / CLI)* — Structured Git-diff reviews against custom Phase 4 rules (`/.opencodereview/rule.json`: no cross-module DB imports, `BIGINT` minor-unit money, RFC 9457 errors, RLS `UnitOfWorkInterceptor`, no `TRUNCATE` grants).
   - Setup: `npm i -g @alibaba-group/open-code-review`, create `/.opencodereview/rule.json`, and run `ocr review --background-file docs/04-system-design/system-architecture-baseline.md`.
7. **Semgrep MCP (`semgrep/mcp`)** *(OpenCode & Antigravity)* — Deterministic security scanning (SQL injection, broken auth/tenant checks, hardcoded secrets, unsafe NestJS/TypeScript patterns) alongside `ocr` before every PR merge.

## Stage 3 — UI/UX & Web Frontend (Next.js UI Stage Only)

Keep **disabled** during backend-only waves; activate only when starting Next.js UI work:

8. **Google Stitch MCP** *(Antigravity)* — Fetch Stitch screens, extract palette/typography, and generate root `DESIGN.md`.
   - Setup: Install **Stitch** from the Antigravity MCP store and prompt the user for their Stitch API key.
9. **Modern Web Guidance (`GoogleChrome/modern-web-guidance`)** *(Antigravity & OpenCode)* — Modern HTML/CSS, Baseline compatibility, CSP headers, and Core Web Vitals.
   - Setup: `agy plugin install https://github.com/GoogleChrome/modern-web-guidance` (Antigravity) or `npx modern-web-guidance@latest install` (OpenCode). Keep `"effect": "deny"` in `opencode.jsonc` until UI work begins, then flip to `"allow"`.
10. **Chrome DevTools MCP / `agent-browser`** *(Antigravity & OpenCode)* — Open the running Next.js app in Chrome to verify focus traps, accessibility, Core Web Vitals, and console errors.

---

## Execution Behavior

- At the start of each new Wave or major task, check which Stage applies.
- Remind the user of any not-yet-installed skills for that Stage, ask for approval using the **Mandatory Permission Gate**, and wait for `"ok"` before running setup commands.

---

## Repository Alignment Notes

- **Skill Governance:** All tools and skills remain subject to [`.agent/references/skill-governance.md`](../references/skill-governance.md) (no authority override, least privilege, no secret/PII leakage, no fake verification, reproducible outputs, review before persistent rules).
- **Read-Only DB Role (Item 4):** Per [`.agent/instructions/database-rules.md`](database-rules.md) and [`.agent/instructions/security-rules.md`](security-rules.md), `svc_compliance_auditor_login` is strictly read-only on direct PostgreSQL 18 port `5432` (never PgBouncer).
- **Background File Path (Item 6):** As of `2026-12-24`, `docs/04-system-design/system-architecture-baseline.md` does not exist in the repository. The approved architecture baseline on disk is [`docs/03-system-architecture/phase-3-architecture-baseline.md`](../../docs/03-system-architecture/phase-3-architecture-baseline.md) (and the `DB-CHG-007` spec is [`docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md`](../../docs/04-system-design/database/DB-CHG-007-v1.4.8-migration-specification.md)). Confirm the target path before executing `ocr review`.
- **No Config Files Yet:** `.opencode/`, `.opencodereview/`, `opencode.json`, and `opencode.jsonc` do not currently exist in the repo root; they should be created only after user approval through the Mandatory Permission Gate for the applicable stage.
