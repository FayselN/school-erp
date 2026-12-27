// maintenance-worker entrypoint: config -> startup checks (DB role,
// pgaudit.log_parameter=off, Redis, KMS evidence public key) -> BullMQ
// producer/consumer wiring. Success evidence is applied through
// internal_maintenance transition functions; failure envelopes are
// verified/claimed and never passed to PostgreSQL as evidence. Pending/retry
// state is durable in PostgreSQL via the Stage B 009 execute-only functions.
import { pathToFileURL } from "node:url";
import { Redis } from "ioredis";
import { Queue, Worker, type Job } from "bullmq";
import {
  createLocalHttpKmsAdapter,
  type LocalKmsDevAdapter
} from "@platform/kms-adapter";
import { OPERATION_TYPES, type KmsOperationType } from "@platform/jcs-vectors/envelope";
import {
  loadMaintenanceWorkerConfig,
  safeMaintenanceWorkerConfigSummary,
  type MaintenanceWorkerConfig
} from "./config.ts";
import { createMaintenanceWorkerLogger } from "./logger.ts";
import {
  EvidencePublicKeyCache,
  verifyFailureResponse,
  verifySignedResponseEnvelope,
  verifySuccessEvidence,
  type ExpectedResponseBinding,
  type VerifiedFailureResponse,
  type VerifiedDbEvidence
} from "./response-verifier.ts";
import {
  applyKmsTransitionAndCompletePending,
  createMaintenanceDbPool,
  assertMaintenanceDbRole,
  PostgresMaintenanceState,
  type MaintenanceStatePort,
  type PendingOperationRecord,
  type PoolLike,
  type TransitionResult
} from "./db-transitions.ts";
import {
  claimFailureReplay,
  type FailureReplayRedisClient
} from "./failure-cache.ts";
import {
  enqueueKmsRequest,
  produceSignedKmsRequest,
  type KmsRequestQueue,
  type ProducedKmsRequest
} from "./request-producer.ts";
import {
  computeRetryDelayMs,
  produceAndClaimRetry,
  reconcileDurablePendingOperation
} from "./reconciliation.ts";

export const MAINTENANCE_KMS_REQUESTS_QUEUE = "kms-requests";
export const MAINTENANCE_KMS_RESULTS_QUEUE = "kms-results";
export const RETRY_BASE_DELAY_MS = 1_000;
export const RETRY_MAX_DELAY_MS = 300_000;

export interface PendingOperationBinding extends ExpectedResponseBinding {
  readonly schoolId: string;
  readonly pepperVersion: number;
  readonly kmsKeyArn: string;
  readonly enqueuedAtMs?: number;
}

export interface MaintenanceResultDeps {
  readonly keys: EvidencePublicKeyCache;
  readonly failureRedis: FailureReplayRedisClient;
  readonly pool: PoolLike;
  readonly state: MaintenanceStatePort;
  readonly failureTtlSeconds: number;
  readonly now?: () => number;
  readonly retryBaseDelayMs?: number;
  readonly retryMaxDelayMs?: number;
  readonly logger?: {
    info(event: string, fields?: Record<string, unknown>): void;
    warn(event: string, fields?: Record<string, unknown>): void;
  };
}

export type MaintenanceResultOutcome =
  | { readonly outcome: "DEAD_LETTERED"; readonly reason: string }
  | { readonly outcome: "FAIL_CLOSED_UNBOUND_RESPONSE"; readonly reason: string }
  | { readonly outcome: "FAIL_CLOSED_REPLAY"; readonly reason: string }
  | { readonly outcome: "FAIL_CLOSED_STATE"; readonly reason: string }
  | { readonly outcome: "DUPLICATE_REJECTED"; readonly requestId: string }
  | {
      readonly outcome: "FAILURE_RECORDED";
      readonly requestId: string;
      readonly errorCode: VerifiedFailureResponse["errorCode"];
      readonly retryable: boolean;
      readonly reconciliationRequested: boolean;
    }
  | {
      readonly outcome: "DB_TRANSITION_APPLIED";
      readonly requestId: string;
      readonly operationType: KmsOperationType;
      readonly dbOutcome: TransitionResult["outcome"];
    }
  | {
      readonly outcome: "DB_TRANSITION_FAILED";
      readonly requestId: string;
      readonly reason: string;
    };

function extractEnvelope(job: Job): string | null {
  const data = job.data as unknown;
  if (typeof data === "string") return data;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const record = data as Record<string, unknown>;
    if (typeof record.envelope === "string") return record.envelope;
  }
  return null;
}

function deriveCommonBinding(payload: Record<string, unknown>): ExpectedResponseBinding | null {
  const requestId = payload.requestId;
  const dispositionOperationId = payload.dispositionOperationId;
  const operationType = payload.operationType;
  if (
    typeof requestId !== "string" ||
    typeof dispositionOperationId !== "string" ||
    typeof operationType !== "string" ||
    !OPERATION_TYPES.includes(operationType as KmsOperationType)
  ) {
    return null;
  }
  return { requestId, dispositionOperationId, operationType: operationType as KmsOperationType };
}

function bindingFromPending(record: PendingOperationRecord): PendingOperationBinding {
  return {
    requestId: record.requestId,
    dispositionOperationId: record.dispositionOperationId,
    operationType: record.operationType,
    schoolId: record.schoolId,
    pepperVersion: record.pepperVersion,
    kmsKeyArn: record.kmsKeyArn
  };
}

export async function handleKmsResultJob(
  job: Job,
  deps: MaintenanceResultDeps
): Promise<MaintenanceResultOutcome> {
  const envelope = extractEnvelope(job);
  if (!envelope) {
    return { outcome: "DEAD_LETTERED", reason: "INVALID_JOB_PAYLOAD" };
  }
  const nowMs = deps.now?.() ?? Date.now();
  let parsed;
  try {
    parsed = await verifySignedResponseEnvelope({
      envelope,
      keys: deps.keys,
      nowMs
    });
  } catch {
    return { outcome: "DEAD_LETTERED", reason: "RESPONSE_VERIFICATION_FAILED" };
  }
  const rawPayload = parsed.payload as Record<string, unknown>;
  const status = rawPayload.responseStatus;
  const common = deriveCommonBinding(rawPayload);
  if (!common) {
    return { outcome: "DEAD_LETTERED", reason: "RESPONSE_BINDING_INVALID" };
  }

  let pendingRecord: PendingOperationRecord | null;
  try {
    pendingRecord = await deps.state.getPendingOperation(common.requestId);
  } catch (error) {
    deps.logger?.warn("pending_state_lookup_failed_closed", {
      requestId: common.requestId,
      reason: error instanceof Error ? error.name : "unknown"
    });
    return { outcome: "FAIL_CLOSED_STATE", reason: "PENDING_STATE_LOOKUP_UNAVAILABLE" };
  }
  if (!pendingRecord) {
    return { outcome: "FAIL_CLOSED_UNBOUND_RESPONSE", reason: "NO_ACTIVE_PENDING_OPERATION" };
  }
  const expected = bindingFromPending(pendingRecord);

  if (status === "SUCCEEDED") {
    let evidence: VerifiedDbEvidence;
    try {
      evidence = await verifySuccessEvidence({
        envelope,
        expected,
        keys: deps.keys,
        nowMs
      });
    } catch {
      return { outcome: "DEAD_LETTERED", reason: "SUCCESS_EVIDENCE_INVALID" };
    }
    try {
      const dbResult = await applyKmsTransitionAndCompletePending(
        deps.pool,
        evidence.payload.operationType,
        evidence
      );
      deps.logger?.info("kms_evidence_applied", {
        requestId: evidence.requestId,
        operationType: evidence.payload.operationType,
        dbOutcome: dbResult.outcome
      });
      return {
        outcome: "DB_TRANSITION_APPLIED",
        requestId: evidence.requestId,
        operationType: evidence.payload.operationType,
        dbOutcome: dbResult.outcome
      };
    } catch (error) {
      const reason = error instanceof Error ? error.name : "unknown";
      deps.logger?.warn("kms_evidence_transition_failed", {
        requestId: evidence.requestId,
        operationType: evidence.payload.operationType,
        reason
      });
      return {
        outcome: "DB_TRANSITION_FAILED",
        requestId: evidence.requestId,
        reason
      };
    }
  }

  if (status === "FAILED") {
    let failure: VerifiedFailureResponse;
    try {
      failure = await verifyFailureResponse({
        envelope,
        expected,
        keys: deps.keys,
        nowMs
      });
    } catch {
      return { outcome: "DEAD_LETTERED", reason: "FAILURE_ENVELOPE_INVALID" };
    }
    let claim;
    try {
      claim = await claimFailureReplay(
        deps.failureRedis,
        failure.requestId,
        deps.failureTtlSeconds
      );
    } catch {
      deps.logger?.warn("failure_replay_claim_failed_closed", {
        requestId: failure.requestId,
        errorCode: failure.errorCode
      });
      return { outcome: "FAIL_CLOSED_REPLAY", reason: "REDIS_FAILURE_CLAIM_UNAVAILABLE" };
    }
    if (!claim.claimed) {
      return { outcome: "DUPLICATE_REJECTED", requestId: failure.requestId };
    }
    let reconciliationRequested = false;
    if (failure.errorCode === "KMS_KEY_ALREADY_DELETED") {
      try {
        await deps.state.markReconciliationPending(pendingRecord.requestId, failure.errorCode);
        reconciliationRequested = true;
      } catch (error) {
        deps.logger?.warn("reconciliation_pending_mark_failed", {
          requestId: failure.requestId,
          reason: error instanceof Error ? error.name : "unknown"
        });
      }
    } else if (failure.retryable) {
      const baseDelayMs = deps.retryBaseDelayMs ?? RETRY_BASE_DELAY_MS;
      const maxDelayMs = deps.retryMaxDelayMs ?? RETRY_MAX_DELAY_MS;
      const delayMs = computeRetryDelayMs(pendingRecord.attemptCount, baseDelayMs, maxDelayMs);
      const nextAttemptAt = new Date(nowMs + delayMs).toISOString();
      try {
        const retryState = await deps.state.recordRetryableFailure(
          pendingRecord.requestId,
          failure.errorCode,
          nextAttemptAt
        );
        if (retryState.status === "DEAD_LETTERED") {
          deps.logger?.warn("kms_retry_dead_lettered", {
            requestId: failure.requestId,
            errorCode: failure.errorCode,
            attemptCount: retryState.attemptCount,
            maxAttempts: retryState.maxAttempts
          });
        } else {
          deps.logger?.warn("kms_retry_scheduled", {
            requestId: failure.requestId,
            errorCode: failure.errorCode,
            attemptCount: retryState.attemptCount,
            maxAttempts: retryState.maxAttempts,
            nextAttemptAt: retryState.nextAttemptAt
          });
        }
      } catch (error) {
        deps.logger?.warn("kms_retry_state_update_failed", {
          requestId: failure.requestId,
          reason: error instanceof Error ? error.name : "unknown"
        });
      }
    } else {
      try {
        await deps.state.completePendingOperation(
          pendingRecord.requestId,
          "DEAD_LETTERED",
          failure.errorCode
        );
      } catch (error) {
        deps.logger?.warn("kms_pending_dead_letter_failed", {
          requestId: failure.requestId,
          reason: error instanceof Error ? error.name : "unknown"
        });
      }
    }
    deps.logger?.warn("kms_failure_recorded", {
      requestId: failure.requestId,
      errorCode: failure.errorCode,
      retryable: failure.retryable,
      reconciliationRequested
    });
    return {
      outcome: "FAILURE_RECORDED",
      requestId: failure.requestId,
      errorCode: failure.errorCode,
      retryable: failure.retryable,
      reconciliationRequested
    };
  }

  return { outcome: "DEAD_LETTERED", reason: "UNKNOWN_RESPONSE_STATUS" };
}

function waitForRedisReady(redis: Redis, timeoutMs = 2_000): Promise<void> {
  if (redis.status === "ready") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("maintenance-worker Redis connection was not ready before startup timeout"));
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
      reject(new Error(`maintenance-worker Redis connection failed at startup: ${error.message}`));
    };
    const onEnd = () => {
      cleanup();
      reject(new Error("maintenance-worker Redis connection closed before ready"));
    };
    redis.once("ready", onReady);
    redis.once("error", onError);
    redis.once("end", onEnd);
  });
}

export function createMaintenanceRedis(url: string, options: { forBullmq?: boolean } = {}): Redis {
  const parsed = new URL(url);
  if (parsed.username !== "redis_maintenance") {
    throw new Error("maintenance-worker Redis connection must use redis_maintenance ACL identity");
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

function readPgauditLogParameter(rows: unknown[]): string | null {
  const row = rows[0];
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const record = row as Record<string, unknown>;
  if ("pgaudit.log_parameter" in record) {
    const value = record["pgaudit.log_parameter"];
    return typeof value === "string" ? value : null;
  }
  const values = Object.values(record);
  if (values.length !== 1 || typeof values[0] !== "string") return null;
  return values[0];
}

export async function assertMaintenanceStartupChecks(args: {
  pool: PoolLike;
  keys: EvidencePublicKeyCache;
  evidenceVerificationKeyId: string;
  evidenceVerificationKeyIds?: readonly string[];
  redis: { ping(): Promise<unknown> };
}): Promise<void> {
  const verificationKids = args.evidenceVerificationKeyIds ?? [args.evidenceVerificationKeyId];
  for (const kid of verificationKids) {
    await args.keys.refresh(kid);
  }
  const ping = await args.redis.ping();
  if (ping !== "PONG") throw new Error("maintenance-worker Redis ping failed");
  const client = await args.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE app_maintenance");
    await assertMaintenanceDbRole(client);
    const pgauditResult = await client.query("SHOW pgaudit.log_parameter");
    const pgauditValue = readPgauditLogParameter(pgauditResult.rows);
    if (pgauditValue !== "off") {
      throw new Error(
        `maintenance-worker startup requires pgaudit.log_parameter=off (found ${pgauditValue === null ? "unavailable" : pgauditValue})`
      );
    }
    await client.query("ROLLBACK");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve original startup error.
    }
    throw error;
  } finally {
    client.release();
  }
}

export interface MaintenanceWorkerRuntime {
  readonly config: MaintenanceWorkerConfig;
  readonly worker: Worker;
  readonly requestQueue: Queue;
  readonly keys: EvidencePublicKeyCache;
  readonly state: MaintenanceStatePort;
  publish(operation: Omit<PendingOperationBinding, "requestId"> & {
    readonly operationType: KmsOperationType;
  }): Promise<ProducedKmsRequest>;
}

export async function startMaintenanceWorker(
  env: Record<string, string | undefined> = process.env
): Promise<MaintenanceWorkerRuntime> {
  const config = loadMaintenanceWorkerConfig(env);
  const logger = createMaintenanceWorkerLogger();
  const adapter: LocalKmsDevAdapter = createLocalHttpKmsAdapter({
    baseUrl: config.localEndpoint,
    bearerTokenFile: config.localTokenFile,
    timeoutMs: config.httpTimeoutMs
  });
  const keys = new EvidencePublicKeyCache(adapter, {
    allowedKids: config.evidenceVerificationKeyIds,
    ttlSeconds: config.publicKeyCacheTtlSeconds,
    maxEntries: config.publicKeyCacheMaxEntries
  });
  const failureRedis = createMaintenanceRedis(config.redisUrl);
  await waitForRedisReady(failureRedis);
  const bullConnection = createMaintenanceRedis(config.redisUrl, { forBullmq: true });
  await waitForRedisReady(bullConnection);
  const pool = createMaintenanceDbPool(config.dbUrl);
  const state: MaintenanceStatePort = new PostgresMaintenanceState(pool);

  await assertMaintenanceStartupChecks({
    pool,
    keys,
    evidenceVerificationKeyId: config.evidenceVerificationKeyId,
    evidenceVerificationKeyIds: config.evidenceVerificationKeyIds,
    redis: failureRedis
  });

  const requestQueue = new Queue(MAINTENANCE_KMS_REQUESTS_QUEUE, {
    connection: bullConnection
  });

  const publish = async (
    operation: Omit<PendingOperationBinding, "requestId"> & {
      readonly operationType: KmsOperationType;
    }
  ): Promise<ProducedKmsRequest> => {
    const request = await produceSignedKmsRequest({
      adapter,
      signingKeyId: config.requestSigningKeyId,
      operationType: operation.operationType,
      schoolId: operation.schoolId,
      pepperVersion: operation.pepperVersion,
      kmsKeyArn: operation.kmsKeyArn,
      dispositionOperationId: operation.dispositionOperationId
    });
    await state.recordPendingOperation({
      schoolId: request.payload.schoolId,
      pepperVersion: request.payload.pepperVersion,
      dispositionOperationId: request.payload.dispositionOperationId,
      requestId: request.payload.requestId,
      operationType: request.payload.operationType,
      kmsKeyArn: request.payload.kmsKeyArn,
      maxAttempts: config.retryMaxAttempts,
      maxReconciliationAttempts: config.reconciliationMaxAttempts
    });
    await enqueueKmsRequest(requestQueue as unknown as KmsRequestQueue, request);
    return request;
  };

  let closing = false;
  let reconciliationSweepInProgress = false;
  const sweepReconciliation = async (): Promise<void> => {
    if (reconciliationSweepInProgress || closing) return;
    reconciliationSweepInProgress = true;
    try {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const staleBeforeMs = nowMs - config.requestTtlSeconds * 1000;
      const staleBeforeIso = new Date(staleBeforeMs).toISOString();
      const due = await state.listDuePendingOperations(
        nowIso,
        staleBeforeIso,
        config.reconciliationBatchLimit
      );
      for (const record of due) {
        try {
          const outcome =
            record.dueReason === "RETRY_DUE"
              ? await produceAndClaimRetry(record, {
                  adapter,
                  signingKeyId: config.requestSigningKeyId,
                  state,
                  enqueue: async (request) => {
                    await enqueueKmsRequest(requestQueue as unknown as KmsRequestQueue, request);
                  },
                  nowMs
                })
              : await reconcileDurablePendingOperation(record, {
                  adapter,
                  signingKeyId: config.requestSigningKeyId,
                  state,
                  enqueue: async (request) => {
                    await enqueueKmsRequest(requestQueue as unknown as KmsRequestQueue, request);
                  },
                  nowMs,
                  staleBeforeMs
                });
          if (outcome.outcome === "ENQUEUED") {
            logger.warn(
              record.dueReason === "RETRY_DUE" ? "kms_retry_enqueued" : "kms_reconciliation_enqueued",
              {
                originalRequestId: record.requestId,
                requestId: outcome.request.payload.requestId,
                operationType: outcome.operationType,
                attempt: outcome.attempt
              }
            );
          } else if (outcome.outcome === "DEAD_LETTERED") {
            logger.warn("kms_reconciliation_dead_lettered", {
              originalRequestId: record.requestId,
              reason: outcome.reason
            });
          }
        } catch (error) {
          logger.warn("kms_pending_reconciliation_item_failed", {
            originalRequestId: record.requestId,
            errorType: error instanceof Error ? error.name : "unknown"
          });
        }
      }
    } catch (error) {
      logger.warn("kms_reconciliation_sweep_failed", {
        errorType: error instanceof Error ? error.name : "unknown"
      });
    } finally {
      reconciliationSweepInProgress = false;
    }
  };

  const worker = new Worker(
    MAINTENANCE_KMS_RESULTS_QUEUE,
    async (job) => {
      const outcome = await handleKmsResultJob(job, {
        keys,
        failureRedis,
        pool,
        state,
        failureTtlSeconds: config.failureTtlSeconds,
        retryBaseDelayMs: config.retryBaseDelayMs,
        retryMaxDelayMs: config.retryMaxDelayMs,
        logger
      });
      if (
        outcome.outcome === "FAILURE_RECORDED" &&
        outcome.reconciliationRequested
      ) {
        void sweepReconciliation();
      }
      return outcome;
    },
    { connection: bullConnection, concurrency: config.concurrency }
  );
  worker.on("failed", (job, error) => {
    logger.warn("maintenance_result_job_failed", {
      jobId: job?.id,
      errorType: error.name
    });
  });

  const reconciliationTimer = setInterval(() => {
    void sweepReconciliation();
  }, config.reconciliationIntervalMs);
  reconciliationTimer.unref?.();
  // Startup recovery sweep queries durable pending rows; it never drops them.
  void sweepReconciliation();

  logger.info("maintenance_worker_started", safeMaintenanceWorkerConfigSummary(config));

  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    clearInterval(reconciliationTimer);
    logger.info("maintenance_worker_shutdown", { signal });
    await worker.close();
    await requestQueue.close();
    await bullConnection.quit().catch(() => bullConnection.disconnect());
    await failureRedis.quit().catch(() => failureRedis.disconnect());
    await pool.end().catch(() => undefined);
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));

  return { config, worker, requestQueue, keys, state, publish };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startMaintenanceWorker().catch((error) => {
    console.error(
      JSON.stringify({
        level: "error",
        service: "maintenance-worker",
        event: "startup_failed",
        message: error instanceof Error ? error.message : "startup failed"
      })
    );
    process.exit(1);
  });
}
