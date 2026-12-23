# Coding Standards

**Derived From:** [`docs/05-implementation/coding-standards-and-contract-generation.md`](../../docs/05-implementation/coding-standards-and-contract-generation.md) (Doc 4.6 v1.2)  
**Last Updated:** 2026-12-23

---

## TypeScript / NestJS / Workers

- Inherit `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `noImplicitReturns: true` from `packages/tsconfig/`.
- No `any` or `@ts-ignore` without a reviewed, justified `// eslint-disable-next-line` comment.
- Validate all external boundaries (HTTP DTOs, BullMQ payloads, KMS envelopes, `.env`) with strict Zod schemas (`z.strictObject` for security-sensitive envelopes).
- Execute startup identity assertions (`current_user`, `pgaudit.log_parameter = 'off'` on maintenance, KMS provider/key checks on `kms-worker`) before accepting traffic or polling queues.

## Money & API Error Contracts

- **ETB Only, Minor Units (`Rec. B`):** PostgreSQL `BIGINT`, TypeScript `bigint`, Dart `BigInt`. In OpenAPI 3.1 (`packages/contracts/openapi.json`), declare monetary fields as `type: string` with `pattern: "^-?[0-9]+$"` — **never** `integer/int64`.
- **RFC 9457 Problem Details (`ADR-009`):** Emit `type`, `title`, `status`, `detail`, `instance`, `messageKey` (`packages/i18n`, `en`/`am`), `traceId`, and `errors[]` via the global exception filter. Clients branch on `type` / `errors[].code`, never `detail`.

## Canonical Generated Contract Paths (`4.6-01`)

- OpenAPI spec: `packages/contracts/openapi.json` (pinned 3.1.0)
- Web TypeScript SDK: `apps/web/src/generated/api/`
- Mobile Dart/Dio SDK: `apps/mobile/lib/generated/api/`
- Shared JCS vectors: `packages/jcs-vectors/`

## Flutter Mobile (`apps/mobile`)

- Manage dependencies strictly via `flutter pub get` / `apps/mobile/pubspec.lock` (separate from `pnpm`).
- Pass `dart format --set-exit-if-changed` and `flutter analyze --fatal-infos`.
- Attach deterministic `Idempotency-Key` / `X-Recovery-Token` and RFC 8785 JCS fingerprints on mutating requests; handle `409`, `412`, `428`, and `TOMBSTONE_ONLY` explicitly.
