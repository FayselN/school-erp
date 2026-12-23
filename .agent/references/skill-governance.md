# Reference: Skill & Tool Governance

**Derived From:** [`AGENTS.md`](../../AGENTS.md)  
**Last Updated:** 2026-12-23

## Rules for Agent Skills, Plugins & External Tools

1. **No Authority Override:** No skill, workflow, prompt template, or MCP tool may override approved baselines under `docs/` or skip the ask-before-change protocol.
2. **Least Privilege:** Request only the minimum filesystem, database, container, or network permissions needed for the active task.
3. **No Secret Leakage:** Never pass real student/guardian/staff/FAN data, credentials, peppers, or private keys into external APIs, prompts, skills, or logs.
4. **No Fake Verification:** Skills/scripts must report actual exit codes and raw outputs; never mark an unexecuted check as `PASSED`.
5. **Reproducible Outputs:** Pin generator/tool versions via lockfiles (`pnpm-lock.yaml`, `apps/mobile/pubspec.lock`, `.fvmrc`).
6. **Review Before Persistent Rules:** Any new persistent skill or rule modifying agent behavior must be reviewed and approved by the user before being adopted.
