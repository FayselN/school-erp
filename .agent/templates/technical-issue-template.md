# Technical Issue Template

- **Issue ID:** `ISSUE-<nnn>`
- **Severity:** `CRITICAL | HIGH | MEDIUM | LOW`
- **Status:** `OPEN | INVESTIGATING | BLOCKED | RESOLVED`
- **Affected Wave / Module / File:** `<path or module>`

## 1. Summary

- Concise description of the observed defect or blocker.

## 2. Reproduction & Evidence

- Exact command / test tag / SQL / request:
- Expected vs. actual result (incl. DB/queue/audit state):

## 3. Baseline Reference

- Violated requirement, invariant, ADR, or spec (`docs/...`):

## 4. Impact & Security/Tenant Risk

- Could this violate tenant isolation, RLS, KMS, financial integrity, or migration lineage? `<Yes/No — details>`

## 5. Proposed Fix & Verification

- Proposed resolution:
- Regression test(s) required (incl. post-failure state assertions):
