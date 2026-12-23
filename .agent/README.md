# `.agent/` — Coding-Agent Governance & Execution Workspace

**Project:** AI-Powered Multi-Tenant School Management, Collaboration, Knowledge Management & Intelligent Workflow Automation Platform  
**Status:** Active (Derived from Approved Phases 1–4 & Wave 0 Deliverable 1 Baselines)  
**Last Updated:** 2026-12-23

> **Authority Rule:** Approved project documents under [`docs/`](../docs/10-documentation-management/documentation-index.md) are the Single Source of Truth. `.agent/` contains derived summaries, operational rules, prompts, and templates — it **cannot silently override** an approved baseline. See [`AGENTS.md`](../AGENTS.md).

## Reading Order (Before Any Task)

1. [`AGENTS.md`](../AGENTS.md) — Repository authority order and ask-before-change protocol.
2. This file (`.agent/README.md`).
3. Relevant rules under `instructions/` (always read `security-rules.md` and `implementation-rules.md`).
4. Relevant system summaries under `context/`, `modules/`, and `decisions/`.
5. References under `references/` for links back to authoritative `docs/` SSOTs.
6. Active state in `tasks/` (`current-wave.md`, `current-deliverable.md`, `task-registry.yaml`).
7. The active prompt under `prompts/wave-0/`.

## Directory Layout

| Directory | Purpose |
| --- | --- |
| `instructions/` | Binding execution, architecture, security, DB, coding, testing, and change-control rules. |
| `context/` | Concise derived summaries of vision, scope, stack, architecture, modules, DB, API, security, and infra. |
| `tasks/` | Current wave/deliverable state, implementation status, YAML registry, and completed task log. |
| `prompts/` | Sequential, gate-checked coding-agent prompts starting with Wave 0. |
| `modules/` | Focused per-module notes for Wave 0–3 core domains. |
| `decisions/` | Approved decisions, active constraints, deferred items, and proposed change queue. |
| `references/` | Quick jump-tables linking `.agent/` back to authoritative `docs/` files + skill governance. |
| `templates/` | Standard Markdown templates for tasks, verification reports, technical issues, and change requests. |

## Current Project Gate State

- **Phases 1–3 & Phase 4 (Docs 4.1–4.6):** APPROVED — FROZEN
- **Wave 0 Deliverable 1 (Infra Scaffold v1.1):** APPROVED — FINAL (scaffold materialized; static checks passed; Docker runtime verification `BLOCKED`)
- **Wave 0 — Foundation & Database Verification:** AUTHORIZED (W0-D1 Docker runtime **`BLOCKED`**; migrations **`NOT RUN`**)
- **Final Gate 2 — Runtime Verification:** **PENDING** (closes at Wave 4 only)
