// Atomic requestId replay claim (`SET NX EX`) with fail-closed Redis errors.
// No in-memory or disk fallback is permitted.
export {
  KMS_WORKER_SEEN_PREFIX,
  ReplayClaimFailure,
  claimRequestReplay,
  type ReplayClaimResult,
  type ReplayRedisClient
} from "./redis.ts";
