// Atomic failure replay claim: SET maint-worker:seen-failures:<requestId> 1 NX EX <ttl>
// Only invoked after failure signature/schema/freshness/binding verification.
// Redis errors/timeouts/ACL denial fail closed with zero DB mutation/retry.
import { UUID_V7_PATTERN } from "@platform/jcs-vectors/envelope";

export const MAINTENANCE_FAILURE_SEEN_PREFIX = "maint-worker:seen-failures:";
export const FAILURE_TTL_FLOOR_SECONDS = 905;

export class FailureClaimError extends Error {
  readonly failClosed = true;
  constructor(message: string) {
    super(message);
    this.name = "FailureClaimError";
  }
}

export interface FailureReplayRedisClient {
  set(
    key: string,
    value: string,
    expiryMode: "EX",
    seconds: number,
    condition: "NX"
  ): Promise<unknown>;
}

export interface FailureClaimResult {
  readonly claimed: boolean;
  readonly key: string;
  readonly requestId: string;
  readonly ttlSeconds: number;
}

export async function claimFailureReplay(
  redis: FailureReplayRedisClient,
  requestId: string,
  ttlSeconds: number
): Promise<FailureClaimResult> {
  if (!UUID_V7_PATTERN.test(requestId)) {
    throw new FailureClaimError("Failure replay claim requires canonical UUIDv7 requestId");
  }
  if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < FAILURE_TTL_FLOOR_SECONDS) {
    throw new FailureClaimError(
      `Failure replay TTL is below the ${FAILURE_TTL_FLOOR_SECONDS} second safety floor`
    );
  }
  const key = `${MAINTENANCE_FAILURE_SEEN_PREFIX}${requestId}`;
  let result: unknown;
  try {
    result = await redis.set(key, "1", "EX", ttlSeconds, "NX");
  } catch {
    throw new FailureClaimError("Redis failure replay claim failed; failing closed with zero DB mutation");
  }
  if (result === "OK") return { claimed: true, key, requestId, ttlSeconds };
  if (result === null) return { claimed: false, key, requestId, ttlSeconds };
  throw new FailureClaimError("Unexpected Redis failure replay claim response; failing closed");
}
