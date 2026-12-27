// kms-worker entrypoint: config -> public key cache -> Redis/BullMQ -> Worker.
// No PostgreSQL drivers/credentials/imports. Fail closed on missing config,
// invalid TTLs, or startup verification public-key load failure.
import { pathToFileURL } from "node:url";
import { Redis } from "ioredis";
import { Queue, Worker } from "bullmq";
import { createLocalHttpKmsAdapter, type LocalKmsDevAdapter } from "@platform/kms-adapter";
import { loadKmsWorkerConfig, safeKmsWorkerConfigSummary } from "./config.ts";
import { createKmsWorkerLogger } from "./logger.ts";
import { createKmsWorkerRedis, waitForRedisReady } from "./redis.ts";
import { PublicKeyCache } from "./public-key-cache.ts";
import { processKmsJob, type KmsResultProducer } from "./processor.ts";

export const KMS_REQUESTS_QUEUE = "kms-requests";
export const KMS_RESULTS_QUEUE = "kms-results";

export function createBullConnection(url: string): Redis {
  const redis = createKmsWorkerRedis(url, { forBullmq: true });
  if (redis.options.username !== "redis_kms") {
    throw new Error("Cannot create BullMQ connection without redis_kms ACL identity");
  }
  return redis;
}

export async function startKmsWorker(env: Record<string, string | undefined> = process.env) {
  const config = loadKmsWorkerConfig(env);
  const logger = createKmsWorkerLogger();
  const adapter: LocalKmsDevAdapter = createLocalHttpKmsAdapter({
    baseUrl: config.localEndpoint,
    bearerTokenFile: config.localTokenFile,
    timeoutMs: config.httpTimeoutMs
  });
  const publicKeys = new PublicKeyCache(adapter, {
    allowedKids: config.maintenanceRequestKeyIds,
    ttlSeconds: config.publicKeyCacheTtlSeconds,
    maxEntries: config.publicKeyCacheMaxEntries
  });
  await publicKeys.loadInitial(config.maintenanceRequestKeyIds);

  const replayRedis = createKmsWorkerRedis(config.redisUrl);
  await waitForRedisReady(replayRedis);
  if ((await replayRedis.ping()) !== "PONG") {
    throw new Error("kms-worker Redis ping failed");
  }
  const bullConnection = createBullConnection(config.redisUrl);
  await waitForRedisReady(bullConnection);
  const resultsQueue = new Queue(KMS_RESULTS_QUEUE, { connection: bullConnection });
  const results: KmsResultProducer = {
    async addResult(result) {
      await resultsQueue.add(
        "kms-result",
        { envelope: result.envelope, outcome: result.outcome, requestId: result.requestId },
        { removeOnComplete: 1000, removeOnFail: 1000, attempts: 1 }
      );
    }
  };

  const worker = new Worker(
    KMS_REQUESTS_QUEUE,
    async (job) =>
      processKmsJob(job, {
        adapter,
        evidenceSigningKeyId: config.evidenceSigningKeyId,
        requestTtlSeconds: config.requestTtlSeconds,
        publicKeys,
        replayRedis,
        results,
        logger
      }),
    { connection: bullConnection, concurrency: config.concurrency }
  );

  logger.info("kms_worker_started", safeKmsWorkerConfigSummary(config));

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    logger.info("kms_worker_shutdown", { signal });
    await worker.close();
    await resultsQueue.close();
    await bullConnection.quit().catch(() => bullConnection.disconnect());
    await replayRedis.quit().catch(() => replayRedis.disconnect());
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
  return { worker, resultsQueue, publicKeys, config };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startKmsWorker().catch((error) => {
    console.error(
      JSON.stringify({
        level: "error",
        service: "kms-worker",
        event: "startup_failed",
        message: error instanceof Error ? error.message : "startup failed"
      })
    );
    process.exit(1);
  });
}
