// Redis/BullMQ connections restricted to redis_kms namespaces only
// (bull:kms-requests:*, bull:kms-results:*, kms-worker:seen-requests:*).
// No Pub/Sub; fail-closed replay claim with no memory fallback.
import { Redis } from "ioredis";
import { UUID_V7_PATTERN } from "@platform/jcs-vectors/envelope";

export const KMS_WORKER_SEEN_PREFIX = "kms-worker:seen-requests:";

export class ReplayClaimFailure extends Error {
  readonly failClosed = true;
  constructor(message: string) {
    super(message);
    this.name = "ReplayClaimFailure";
  }
}

export interface ReplayRedisClient {
  set(key: string, value: string, expiryMode: "EX", seconds: number, condition: "NX"): Promise<unknown>;
}

export function waitForRedisReady(redis: Redis, timeoutMs = 2_000): Promise<void> {
  if (redis.status === "ready") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new ReplayClaimFailure("Redis connection was not ready before startup timeout"));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      redis.off("ready", onReady);
      redis.off("error", onError);
      redis.off("end", onEnd);
    };
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = (error: Error) => {
      cleanup();
      reject(new ReplayClaimFailure(`Redis connection failed at startup: ${error.message}`));
    };
    const onEnd = () => {
      cleanup();
      reject(new ReplayClaimFailure("Redis connection closed before ready"));
    };
    redis.once("ready", onReady);
    redis.once("error", onError);
    redis.once("end", onEnd);
  });
}

export function createKmsWorkerRedis(url: string, options: { forBullmq?: boolean } = {}): Redis {
  const parsed = new URL(url);
  if (parsed.username !== "redis_kms") {
    throw new Error("kms-worker Redis connection must use redis_kms ACL identity");
  }
  if (options.forBullmq) {
    return new Redis(url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      connectTimeout: 5_000,
      lazyConnect: false
    });
  }
  return new Redis(url, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 2_000,
    commandTimeout: 2_000,
    lazyConnect: false
  });
}

export interface ReplayClaimResult {
  readonly claimed: boolean;
  readonly key: string;
  readonly requestId: string;
  readonly ttlSeconds: number;
}

export async function claimRequestReplay(
  redis: ReplayRedisClient,
  requestId: string,
  ttlSeconds: number
): Promise<ReplayClaimResult> {
  if (!UUID_V7_PATTERN.test(requestId)) {
    throw new ReplayClaimFailure("Replay claim requires a canonical UUIDv7 requestId");
  }
  if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < 305) {
    throw new ReplayClaimFailure("Request replay TTL is below the 305 second safety floor");
  }
  const key = `${KMS_WORKER_SEEN_PREFIX}${requestId}`;
  let result: unknown;
  try {
    result = await redis.set(key, "1", "EX", ttlSeconds, "NX");
  } catch {
    throw new ReplayClaimFailure("Redis replay claim failed; failing closed without KMS call");
  }
  if (result === "OK") return { claimed: true, key, requestId, ttlSeconds };
  if (result === null) return { claimed: false, key, requestId, ttlSeconds };
  throw new ReplayClaimFailure("Unexpected Redis replay claim response; failing closed");
}
