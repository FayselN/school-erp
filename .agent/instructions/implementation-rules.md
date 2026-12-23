# Implementation Rules

**Derived From:** [`docs/05-implementation/phase-4-implementation-strategy.md`](../../docs/05-implementation/phase-4-implementation-strategy.md), [`AGENTS.md`](../../AGENTS.md)  
**Last Updated:** 2026-12-23

---

## Sequential Delivery Rules

1. **Active Wave Only:** Work only on the active wave/deliverable tracked in `../tasks/current-wave.md` and `../tasks/current-deliverable.md`. Do not start Wave N+1 until Wave N exit criteria pass and explicit user approval is obtained.
2. **Specification Before Code (`TC-006`):** Do not implement a feature, endpoint, migration, or worker without an approved specification in `docs/`.
3. **No Silent Drift:** Do not alter requirements, tech versions, module/data ownership, API shapes, lock hierarchies, or gate criteria while coding.
4. **Minimal, Focused Diffs:** Keep edits scoped to the active task; avoid unrelated refactors.
5. **External I/O Outside DB Transactions:** Never hold a PostgreSQL transaction open while calling external AI, OCR, Telegram, KMS, or transaction-verification providers.
6. **Generated Clients Only:** Never hand-write DTOs in `apps/web` or `apps/mobile` that duplicate `packages/contracts/openapi.json`.
7. **Evidence-Backed Reporting:** Every task report must include task ID/scope, baselines consulted, files changed, exact commands/tests run and outputs, unresolved risks, approval requests, and acceptance status (`NOT RUN` / `BLOCKED` / `FAILED` / `PASSED`).

## Wave Gate Separation (`4.1-01`)

- **Wave 0** verifies database foundation, migrations, security audits, and kernel infra. It **does not close Gate 2**.
- **Final Gate 2** closes only at **Wave 4** after signed evidence is sealed in `release-baseline-manifest.json`.
