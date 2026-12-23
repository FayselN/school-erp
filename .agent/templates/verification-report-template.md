# Verification Report Template

- **Task ID / Scope:** `<id — title>`
- **Date:** `<YYYY-MM-DD>`
- **Environment:** `<PG 18 version, Node 22.12+, Redis 7, extensions>`
- **Acceptance Status:** **`NOT RUN | BLOCKED | FAILED | PASSED`**

## 1. Baselines Consulted

- `docs/...`

## 2. Files Created / Modified

- `<path>`

## 3. Commands & Tests Actually Executed

| Suite / Tag | Command | Result (`NOT RUN / BLOCKED / FAILED / PASSED`) | Notes / Raw Output Summary |
| --- | --- | --- | --- |
| `<e.g. R1-H>` | `<exact cmd>` | `<status>` | `<key output>` |

## 4. Post-Failure State Assertions (Negative Tests)

- Rejection signal asserted:
- DB / queue / audit state unchanged asserted:

## 5. Unresolved Risks & Blockers

- `<item or None>`

## 6. Approval Requests / Gate Boundary Note

- Explicit approval needed: `<Yes/No — exact scope>`
- Final Gate 2 remains **`PENDING`** until Wave 4 signed archival (`4.1-01`).
