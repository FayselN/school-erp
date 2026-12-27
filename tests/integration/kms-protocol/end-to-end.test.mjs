import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startKmsTestServer, cleanupDir, writeTokenFile } from "../kms-local/test-helpers.mjs";
import { createLocalHttpKmsAdapter } from "../../../packages/kms-adapter/src/index.ts";
import { KmsAdapterError } from "../../../packages/kms-adapter/src/errors.ts";
import { PublicKeyCache } from "../../../apps/kms-worker/src/public-key-cache.ts";
import { processKmsJob } from "../../../apps/kms-worker/src/processor.ts";
import { createKmsWorkerRedis, waitForRedisReady } from "../../../apps/kms-worker/src/redis.ts";
import { EvidencePublicKeyCache } from "../../../apps/maintenance-worker/src/response-verifier.ts";
import { handleKmsResultJob, createMaintenanceRedis } from "../../../apps/maintenance-worker/src/main.ts";
import { produceSignedKmsRequest } from "../../../apps/maintenance-worker/src/request-producer.ts";
import {
  createReconciliationState,
  produceAndClaimRetry,
  reconcileCandidate,
  reconcileDurablePendingOperation,
  runReconciliationSweep
} from "../../../apps/maintenance-worker/src/reconciliation.ts";
import { loadKmsWorkerConfig, KmsWorkerConfigError } from "../../../apps/kms-worker/src/config.ts";
import { parseEvidenceEnvelope } from "../../../packages/jcs-vectors/src/envelope.ts";

const UUID_SCHOOL = "11111111-1111-4111-8111-111111111111";
const UUID_OPERATION = "22222222-2222-4222-8222-222222222222";
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function createFakeRedis() {
  const store = new Map();
  return {
    async set(key, value, _expiryMode, seconds, condition) {
      const existing = store.get(key);
      if (condition === "NX" && existing && existing.expiresAt > Date.now()) return null;
      store.set(key, { value, expiresAt: Date.now() + seconds * 1000 });
      return "OK";
    }
  };
}

async function createReplayClients() {
  const kmsUrl = process.env.KMS_TEST_REDIS_KMS_URL;
  const maintUrl = process.env.KMS_TEST_REDIS_MAINTENANCE_URL;
  if (kmsUrl && maintUrl) {
    const kmsClient = createKmsWorkerRedis(kmsUrl);
    const maintClient = createMaintenanceRedis(maintUrl);
    await waitForRedisReady(kmsClient);
    await waitForRedisReady(maintClient);
    return {
      kind: "redis",
      kmsClient,
      maintClient,
      async close() {
        await kmsClient.quit().catch(() => kmsClient.disconnect());
        await maintClient.quit().catch(() => maintClient.disconnect());
      }
    };
  }
  const shared = createFakeRedis();
  return {
    kind: "memory",
    kmsClient: shared,
    maintClient: shared,
    async close() {}
  };
}

function createRecordingPool({ cancelOutcome = "CANCELLED" } = {}) {
  const queries = [];
  const connections = [];
  return {
    queries,
    connections,
    async connect() {
      connections.push(1);
      let released = false;
      return {
        async query(text, params) {
          queries.push({ text, params });
          if (text.includes("session_user::text AS session_user")) {
            return {
              rows: [{ session_user: "svc_maintenance_login", current_user: "app_maintenance" }]
            };
          }
          if (text.includes("cancel_kms_deletion_for_legal_hold")) {
            return { rows: [{ result: cancelOutcome }] };
          }
          return { rows: [] };
        },
        release() {
          assert.equal(released, false);
          released = true;
        }
      };
    }
  };
}

function makePendingRecord(overrides = {}) {
  return {
    requestId: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b",
    schoolId: UUID_SCHOOL,
    pepperVersion: 1,
    dispositionOperationId: UUID_OPERATION,
    operationType: "SCHEDULE_KEY_DELETION",
    kmsKeyArn: "arn:local-kms:local-dev-only:key/synthetic",
    status: "PENDING",
    attemptCount: 1,
    maxAttempts: 5,
    reconciliationAttemptCount: 0,
    maxReconciliationAttempts: 5,
    nextAttemptAt: null,
    lastErrorCode: null,
    requestedAt: "2026-12-26T12:00:00.000Z",
    ...overrides
  };
}

function createMemoryMaintenanceState(initialRecords = []) {
  const records = new Map(initialRecords.map((record) => [record.requestId, { ...record }]));
  const dispositions = new Map();
  const calls = [];
  const findActive = (requestId) =>
    records.get(requestId)?.status === "PENDING" ? { ...records.get(requestId) } : null;
  const replaceRecord = (oldRequestId, next) => {
    records.delete(oldRequestId);
    records.set(next.requestId, next);
  };
  const state = {
    records,
    dispositions,
    calls,
    async recordPendingOperation(args) {
      calls.push(["recordPendingOperation", args]);
      records.set(args.requestId, makePendingRecord(args));
    },
    async getPendingOperation(requestId) {
      calls.push(["getPendingOperation", requestId]);
      return findActive(requestId);
    },
    async recordRetryableFailure(requestId, errorCode, nextAttemptAt) {
      calls.push(["recordRetryableFailure", requestId, errorCode, nextAttemptAt]);
      const current = findActive(requestId);
      if (!current) throw new Error("No active pending operation for retryable failure");
      if (current.attemptCount >= current.maxAttempts) {
        records.set(requestId, {
          ...current,
          status: "DEAD_LETTERED",
          nextAttemptAt: null,
          lastErrorCode: errorCode
        });
        return {
          status: "DEAD_LETTERED",
          attemptCount: current.attemptCount,
          maxAttempts: current.maxAttempts,
          nextAttemptAt: null
        };
      }
      records.set(requestId, {
        ...current,
        status: "RETRY_SCHEDULED",
        nextAttemptAt,
        lastErrorCode: errorCode
      });
      return {
        status: "RETRY_SCHEDULED",
        attemptCount: current.attemptCount,
        maxAttempts: current.maxAttempts,
        nextAttemptAt
      };
    },
    async markReconciliationPending(requestId, errorCode) {
      calls.push(["markReconciliationPending", requestId, errorCode]);
      const current = findActive(requestId);
      if (!current) throw new Error("No active pending operation for reconciliation");
      records.set(requestId, {
        ...current,
        status: "RECONCILIATION_PENDING",
        nextAttemptAt: null,
        lastErrorCode: errorCode
      });
    },
    async completePendingOperation(requestId, finalStatus, errorCode) {
      calls.push(["completePendingOperation", requestId, finalStatus, errorCode]);
      const current = records.get(requestId);
      if (!current) throw new Error("No pending operation to complete");
      records.set(requestId, {
        ...current,
        status: finalStatus,
        nextAttemptAt: null,
        lastErrorCode: errorCode ?? current.lastErrorCode
      });
    },
    async listDuePendingOperations() {
      return [];
    },
    async claimPendingRetry(requestId, newRequestId) {
      calls.push(["claimPendingRetry", requestId, newRequestId]);
      const current = records.get(requestId);
      if (
        !current ||
        current.status !== "RETRY_SCHEDULED" ||
        !current.nextAttemptAt ||
        current.attemptCount >= current.maxAttempts
      ) {
        return null;
      }
      const next = {
        ...current,
        requestId: newRequestId,
        status: "PENDING",
        attemptCount: current.attemptCount + 1,
        nextAttemptAt: null
      };
      replaceRecord(requestId, next);
      return { ...next };
    },
    async claimPendingReconciliation(args) {
      calls.push(["claimPendingReconciliation", args]);
      const current = records.get(args.requestId);
      if (
        !current ||
        (current.status !== "RECONCILIATION_PENDING" &&
          !(current.status === "PENDING" && Date.parse(current.requestedAt) <= Date.parse(args.staleBefore))) ||
        current.reconciliationAttemptCount >= current.maxReconciliationAttempts
      ) {
        return null;
      }
      const next = {
        ...current,
        requestId: args.newRequestId,
        operationType: args.operationType,
        status: "PENDING",
        reconciliationAttemptCount: current.reconciliationAttemptCount + 1,
        nextAttemptAt: null,
        requestedAt: args.now
      };
      replaceRecord(args.requestId, next);
      return { ...next };
    },
    async getDispositionState(schoolId, pepperVersion) {
      calls.push(["getDispositionState", schoolId, pepperVersion]);
      return dispositions.get(`${schoolId}:${pepperVersion}`) ?? null;
    }
  };
  return state;
}

function createPendingStateFor(request, overrides = {}) {
  return createMemoryMaintenanceState([
    makePendingRecord({
      requestId: request.payload.requestId,
      schoolId: request.payload.schoolId,
      pepperVersion: request.payload.pepperVersion,
      dispositionOperationId: request.payload.dispositionOperationId,
      operationType: request.payload.operationType,
      kmsKeyArn: request.payload.kmsKeyArn,
      ...overrides
    })
  ]);
}

async function prepareWorkflow({ now, fault, adapterWrapper } = {}) {
  let nowMs = now ?? Date.parse("2026-12-26T12:00:00.000Z");
  const kms = await startKmsTestServer({ now: () => nowMs, ...(fault ? { faultMode: fault } : {}) });
  const maintenanceKeyId = kms.keyIdFor("maintenance-request-signing");
  const evidenceKeyId = kms.keyIdFor("kms-evidence-signing");
  const targetKeyId = kms.keyIdFor("tenant-closure-target");
  const maintenanceAdapter = createLocalHttpKmsAdapter({
    baseUrl: kms.baseUrl,
    bearerToken: kms.tokens.maintenance
  });
  const kmsAdapterRaw = createLocalHttpKmsAdapter({
    baseUrl: kms.baseUrl,
    bearerToken: kms.tokens.kmsWorker
  });
  const kmsAdapter = adapterWrapper ? adapterWrapper(kmsAdapterRaw) : kmsAdapterRaw;
  const publicKeys = new PublicKeyCache(kmsAdapter, { allowedKids: [maintenanceKeyId] });
  await publicKeys.loadInitial([maintenanceKeyId]);
  const evidenceKeys = new EvidencePublicKeyCache(maintenanceAdapter, {
    allowedKids: [evidenceKeyId]
  });
  const replay = await createReplayClients();
  const results = [];
  const resultSink = {
    async addResult(result) {
      results.push(result);
    }
  };
  const targetArn = `arn:local-kms:local-dev-only:key/${targetKeyId}`;
  return {
    kms,
    maintenanceKeyId,
    evidenceKeyId,
    targetKeyId,
    targetArn,
    maintenanceAdapter,
    kmsAdapter,
    publicKeys,
    evidenceKeys,
    replay,
    results,
    resultSink,
    async produce(operationType, { requestId, now: at = nowMs } = {}) {
      return produceSignedKmsRequest({
        adapter: maintenanceAdapter,
        signingKeyId: maintenanceKeyId,
        operationType,
        schoolId: UUID_SCHOOL,
        pepperVersion: 1,
        kmsKeyArn: targetArn,
        dispositionOperationId: UUID_OPERATION,
        nowMs: at,
        ...(requestId ? { requestId } : {})
      });
    },
    async runKms(request, at = nowMs) {
      return processKmsJob(
        { data: { envelope: request.envelope } },
        {
          adapter: kmsAdapter,
          evidenceSigningKeyId: evidenceKeyId,
          requestTtlSeconds: 600,
          publicKeys,
          replayRedis: replay.kmsClient,
          results: resultSink,
          now: () => at,
          logger: { info() {}, warn() {} }
        }
      );
    },
    async runMaintenance(envelope, { pool, state, at = nowMs, extra = {} }) {
      return handleKmsResultJob(
        { data: { envelope } },
        {
          keys: evidenceKeys,
          failureRedis: replay.maintClient,
          pool,
          state,
          failureTtlSeconds: 1200,
          now: () => at,
          logger: { info() {}, warn() {} },
          ...extra
        }
      );
    },
    advance(ms) {
      nowMs += ms;
      return nowMs;
    },
    currentNow() {
      return nowMs;
    },
    async close() {
      await replay.close();
      await kms.close();
    }
  };
}

test("full SCHEDULE workflow: request sign -> kms verify/claim -> local op/sign -> evidence verify/claim -> DB transition", async () => {
  const wf = await prepareWorkflow();
  try {
    const request = await wf.produce("SCHEDULE_KEY_DELETION");
    const requestId = request.payload.requestId;
    const outcome = await wf.runKms(request);
    assert.deepEqual(outcome, { outcome: "SUCCESS", requestId });
    assert.equal(wf.results.length, 1);
    assert.equal(wf.results[0].outcome, "SUCCESS");
    assert.equal(wf.results[0].requestId, requestId);
    const parsed = parseEvidenceEnvelope(wf.results[0].envelope);
    assert.equal(parsed.payload.responseStatus, "SUCCEEDED");
    assert.equal(parsed.payload.operationType, "SCHEDULE_KEY_DELETION");
    assert.equal(parsed.payload.requestId, requestId);
    assert.match(parsed.payload.effectiveAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal("errorCode" in parsed.payload, false);

    const pool = createRecordingPool();
    const state = createPendingStateFor(request);
    const dbOutcome = await wf.runMaintenance(wf.results[0].envelope, { pool, state });
    assert.deepEqual(dbOutcome, {
      outcome: "DB_TRANSITION_APPLIED",
      requestId,
      operationType: "SCHEDULE_KEY_DELETION",
      dbOutcome: "APPLIED"
    });
    assert.equal(state.records.get(requestId).status, "COMPLETED");
    assert.ok(pool.queries.some((q) => q.text.includes("complete_kms_pending_operation")));
    assert.equal(pool.connections.length, 1);
    assert.equal(pool.queries.some((q) => q.text === "SET LOCAL ROLE app_maintenance"), true);
    const transition = pool.queries.find((q) => q.text.includes("record_kms_deletion_scheduled"));
    assert.ok(transition);
    assert.equal(transition.params.length, 6);
    assert.deepEqual(transition.params.slice(0, 5), [
      UUID_SCHOOL,
      1,
      UUID_OPERATION,
      requestId,
      wf.targetArn
    ]);
    assert.equal(transition.params[5], wf.results[0].envelope);

    // Duplicate request is rejected by the atomic replay claim and causes no
    // additional KMS operation or result envelope.
    const duplicate = await wf.runKms(request);
    assert.deepEqual(duplicate, { outcome: "DUPLICATE_REJECTED", requestId });
    assert.equal(wf.results.length, 1);

    // Target key is now PENDING_DELETION in the real local server.
    const described = await wf.kmsAdapter.describeKey({ keyId: wf.targetKeyId });
    assert.equal(described.state, "PENDING_DELETION");
  } finally {
    await wf.close();
  }
});

test("CANCEL workflow succeeds before effective time and preserves DB ALREADY_CANCELLED mapping", async () => {
  const wf = await prepareWorkflow();
  try {
    const scheduleReq = await wf.produce("SCHEDULE_KEY_DELETION");
    assert.equal((await wf.runKms(scheduleReq)).outcome, "SUCCESS");
    const cancelReq = await wf.produce("CANCEL_KEY_DELETION");
    assert.notEqual(cancelReq.payload.requestId, scheduleReq.payload.requestId);
    const outcome = await wf.runKms(cancelReq);
    assert.deepEqual(outcome, { outcome: "SUCCESS", requestId: cancelReq.payload.requestId });
    assert.equal(wf.results.length, 2);
    const parsed = parseEvidenceEnvelope(wf.results[1].envelope);
    assert.equal(parsed.payload.operationType, "CANCEL_KEY_DELETION");
    assert.equal("effectiveAt" in parsed.payload, false);
    assert.equal("observedKeyState" in parsed.payload, false);

    const pool = createRecordingPool({ cancelOutcome: "CANCELLED" });
    const state = createPendingStateFor(cancelReq, { operationType: "CANCEL_KEY_DELETION" });
    const applied = await wf.runMaintenance(wf.results[1].envelope, { pool, state });
    assert.deepEqual(applied, {
      outcome: "DB_TRANSITION_APPLIED",
      requestId: cancelReq.payload.requestId,
      operationType: "CANCEL_KEY_DELETION",
      dbOutcome: "CANCELLED"
    });
    assert.ok(pool.queries.some((q) => q.text.includes("cancel_kms_deletion_for_legal_hold")));

    // ALREADY_CANCELLED returned by DB is surfaced without turning it into success mutation.
    const poolAlready = createRecordingPool({ cancelOutcome: "ALREADY_CANCELLED" });
    const stateAlready = createPendingStateFor(cancelReq, { operationType: "CANCEL_KEY_DELETION" });
    const already = await wf.runMaintenance(wf.results[1].envelope, {
      pool: poolAlready,
      state: stateAlready
    });
    assert.equal(already.outcome, "DB_TRANSITION_APPLIED");
    assert.equal(already.dbOutcome, "ALREADY_CANCELLED");

    const described = await wf.kmsAdapter.describeKey({ keyId: wf.targetKeyId });
    assert.equal(described.state, "ENABLED");
  } finally {
    await wf.close();
  }
});

test("retryable failure emits FAILED envelope, claims failure replay, retries with fresh requestId and never touches DB", async () => {
  let failScheduleOnce = true;
  const wf = await prepareWorkflow({
    adapterWrapper(base) {
      return {
        sign: (req) => base.sign(req),
        describeKey: (req) => base.describeKey(req),
        cancelKeyDeletion: (req) => base.cancelKeyDeletion(req),
        getPublicKey: (req) => base.getPublicKey(req),
        async scheduleKeyDeletion(req) {
          if (failScheduleOnce) {
            failScheduleOnce = false;
            throw new KmsAdapterError("KMS_THROTTLED", "synthetic local throttling", {
              retryable: true,
              httpStatus: 429
            });
          }
          return base.scheduleKeyDeletion(req);
        }
      };
    }
  });
  try {
    const request = await wf.produce("SCHEDULE_KEY_DELETION");
    const failed = await wf.runKms(request);
    assert.deepEqual(failed, {
      outcome: "FAILURE",
      requestId: request.payload.requestId,
      errorCode: "KMS_THROTTLED"
    });
    assert.equal(wf.results.length, 1);
    assert.equal(wf.results[0].outcome, "FAILURE");
    const failurePayload = parseEvidenceEnvelope(wf.results[0].envelope).payload;
    assert.equal(failurePayload.responseStatus, "FAILED");
    assert.equal(failurePayload.errorCode, "KMS_THROTTLED");
    assert.equal(failurePayload.retryable, true);
    assert.equal("schoolId" in failurePayload, false);
    assert.equal("awsRequestId" in failurePayload, false);

    const pool = createRecordingPool();
    const state = createPendingStateFor(request, { maxAttempts: 3 });
    const result = await wf.runMaintenance(wf.results[0].envelope, {
      pool,
      state,
      extra: { retryBaseDelayMs: 1000, retryMaxDelayMs: 300000 }
    });
    assert.equal(result.outcome, "FAILURE_RECORDED");
    assert.equal(result.retryable, true);
    assert.equal(result.reconciliationRequested, false);
    assert.equal(pool.connections.length, 0);
    assert.equal(pool.queries.length, 0);
    const scheduled = state.records.get(request.payload.requestId);
    assert.equal(scheduled.status, "RETRY_SCHEDULED");
    assert.equal(scheduled.nextAttemptAt, new Date(wf.currentNow() + 1000).toISOString());

    // Durable retry claim creates a fresh signed requestId and increments attempt count.
    wf.advance(1000);
    const retried = [];
    const retryClaim = await produceAndClaimRetry(scheduled, {
      adapter: wf.maintenanceAdapter,
      signingKeyId: wf.maintenanceKeyId,
      state,
      enqueue: async (req) => retried.push(req),
      nowMs: wf.currentNow()
    });
    assert.equal(retryClaim.outcome, "ENQUEUED");
    assert.equal(retryClaim.attempt, 2);
    assert.equal(state.records.has(request.payload.requestId), false);
    assert.notEqual(retryClaim.request.payload.requestId, request.payload.requestId);
    assert.equal(retried.length, 1);

    // Fresh retry succeeds through the same real local KMS and applies DB transition.
    const retryResult = await wf.runKms(retried[0], wf.currentNow());
    assert.equal(retryResult.outcome, "SUCCESS");
    const retryEvidence = wf.results[1].envelope;
    const retryPool = createRecordingPool();
    const retryApplied = await wf.runMaintenance(retryEvidence, {
      pool: retryPool,
      state,
      at: wf.currentNow()
    });
    assert.equal(retryApplied.outcome, "DB_TRANSITION_APPLIED");
    assert.equal(retryPool.connections.length, 1);
    assert.equal(state.records.get(retryClaim.request.payload.requestId).status, "COMPLETED");
  } finally {
    await wf.close();
  }
});

test("KMS_KEY_ALREADY_DELETED triggers fresh reconciliation request, then describe/destroy evidence applies", async () => {
  const wf = await prepareWorkflow();
  try {
    const scheduleReq = await wf.produce("SCHEDULE_KEY_DELETION");
    const scheduled = await wf.runKms(scheduleReq);
    assert.equal(scheduled.outcome, "SUCCESS");
    const scheduleEvidence = parseEvidenceEnvelope(wf.results[0].envelope).payload;
    assert.ok(scheduleEvidence.effectiveAt);

    // Advance local clock past deletion effective time so the target is lazily DESTROYED.
    const pastEffective = Date.parse(scheduleEvidence.effectiveAt) + 1000;
    wf.advance(pastEffective - wf.currentNow());
    const cancelReq = await wf.produce("CANCEL_KEY_DELETION", { now: wf.currentNow() });
    const failedCancel = await wf.runKms(cancelReq);
    assert.deepEqual(failedCancel, {
      outcome: "FAILURE",
      requestId: cancelReq.payload.requestId,
      errorCode: "KMS_KEY_ALREADY_DELETED"
    });
    const failureEnvelope = wf.results[1].envelope;
    assert.equal(wf.results[1].outcome, "FAILURE");

    const pool = createRecordingPool();
    const state = createPendingStateFor(cancelReq, { operationType: "CANCEL_KEY_DELETION" });
    state.dispositions.set(`${UUID_SCHOOL}:1`, {
      dispositionState: "KMS_DELETION_SCHEDULED",
      legalHoldCancellationRequired: true,
      kmsDeletionEffectiveAt: scheduleEvidence.effectiveAt,
      dispositionOperationId: UUID_OPERATION,
      kmsKeyArn: wf.targetArn
    });
    const failureOutcome = await wf.runMaintenance(failureEnvelope, { pool, state });
    assert.equal(failureOutcome.outcome, "FAILURE_RECORDED");
    assert.equal(failureOutcome.errorCode, "KMS_KEY_ALREADY_DELETED");
    assert.equal(failureOutcome.retryable, false);
    assert.equal(failureOutcome.reconciliationRequested, true);
    assert.equal(pool.connections.length, 0, "failure envelope must never touch DB");
    const pendingAfterFailure = state.records.get(cancelReq.payload.requestId);
    assert.equal(pendingAfterFailure.status, "RECONCILIATION_PENDING");

    // Reconciliation reads authoritative DB disposition/effective time and
    // files a fresh signed request with a new UUIDv7 requestId.
    const reconciled = [];
    const reconcileOutcome = await reconcileDurablePendingOperation(pendingAfterFailure, {
      adapter: wf.maintenanceAdapter,
      signingKeyId: wf.maintenanceKeyId,
      state,
      enqueue: async (req) => reconciled.push(req),
      nowMs: wf.currentNow(),
      staleBeforeMs: wf.currentNow() - 600_000
    });
    assert.equal(reconcileOutcome.outcome, "ENQUEUED");
    assert.equal(reconcileOutcome.operationType, "CANCEL_FAILED_KEY_DESTROYED");
    assert.equal(reconciled.length, 1);
    assert.notEqual(reconciled[0].payload.requestId, cancelReq.payload.requestId);
    assert.equal(reconciled[0].payload.operationType, "CANCEL_FAILED_KEY_DESTROYED");
    assert.equal(state.records.has(cancelReq.payload.requestId), false);
    assert.equal(
      state.records.get(reconciled[0].payload.requestId).status,
      "PENDING"
    );

    const freshOutcome = await wf.runKms(reconciled[0], wf.currentNow());
    assert.equal(freshOutcome.outcome, "SUCCESS");
    const freshEvidenceEnvelope = wf.results[2].envelope;
    const freshPayload = parseEvidenceEnvelope(freshEvidenceEnvelope).payload;
    assert.equal(freshPayload.operationType, "CANCEL_FAILED_KEY_DESTROYED");
    assert.equal(freshPayload.observedKeyState, "Deleted");
    assert.equal("effectiveAt" in freshPayload, false);

    const freshPool = createRecordingPool();
    const applied = await wf.runMaintenance(freshEvidenceEnvelope, {
      pool: freshPool,
      state,
      at: wf.currentNow()
    });
    assert.equal(applied.outcome, "DB_TRANSITION_APPLIED");
    assert.equal(applied.operationType, "CANCEL_FAILED_KEY_DESTROYED");
    assert.ok(
      freshPool.queries.some((q) => q.text.includes("record_kms_cancellation_failed_key_destroyed"))
    );
  } finally {
    await wf.close();
  }
});

test("queue tamper/deletion: tampered envelope dead-letters and unbound/timed-out pending reconciles with fresh requests", async () => {
  const wf = await prepareWorkflow();
  try {
    // Tampered request never reaches replay claim or KMS operation.
    const request = await wf.produce("SCHEDULE_KEY_DELETION");
    const tampered = request.envelope.replace(/\.([0-9a-f]{6})[0-9a-f]+$/, ".$1" + "0".repeat(128));
    const tamperedOutcome = await wf.runKms({ envelope: tampered });
    assert.equal(tamperedOutcome.outcome, "DEAD_LETTERED");
    assert.equal(wf.results.length, 0);

    // Deleted queue item: fresh result response with no active pending binding fails closed.
    const scheduleReq = await wf.produce("SCHEDULE_KEY_DELETION");
    assert.equal((await wf.runKms(scheduleReq)).outcome, "SUCCESS");
    const pool = createRecordingPool();
    const deletedQueueOutcome = await wf.runMaintenance(wf.results[0].envelope, {
      pool,
      state: createMemoryMaintenanceState()
    });
    assert.equal(deletedQueueOutcome.outcome, "FAIL_CLOSED_UNBOUND_RESPONSE");
    assert.equal(pool.connections.length, 0);

    // Timed-out pending operation reconciliation creates fresh signed requestId(s)
    // and bounded retries dead-letter deterministically.
    const state = createReconciliationState();
    const nowMs = wf.currentNow();
    const enqueued = [];
    const candidate = {
      schoolId: UUID_SCHOOL,
      pepperVersion: 1,
      dispositionOperationId: UUID_OPERATION,
      kmsKeyArn: wf.targetArn,
      dispositionState: "KMS_DELETION_SCHEDULED",
      legalHoldCancellationRequired: false,
      kmsDeletionEffectiveAt: new Date(nowMs - 1000).toISOString()
    };
    const first = await reconcileCandidate(candidate, {
      adapter: wf.maintenanceAdapter,
      signingKeyId: wf.maintenanceKeyId,
      enqueue: async (req) => enqueued.push(req),
      nowMs,
      maxAttempts: 2,
      state
    });
    assert.equal(first.outcome, "ENQUEUED");
    assert.equal(first.operationType, "CONFIRM_KEY_DESTROYED");
    assert.equal(first.attempt, 1);
    assert.notEqual(first.request.payload.requestId, scheduleReq.payload.requestId);
    assert.equal(first.request.payload.operationType, "CONFIRM_KEY_DESTROYED");

    const second = await reconcileCandidate(candidate, {
      adapter: wf.maintenanceAdapter,
      signingKeyId: wf.maintenanceKeyId,
      enqueue: async (req) => enqueued.push(req),
      nowMs,
      maxAttempts: 2,
      state
    });
    assert.equal(second.outcome, "ENQUEUED");
    assert.equal(second.attempt, 2);
    assert.notEqual(second.request.payload.requestId, first.request.payload.requestId);

    const dead = await reconcileCandidate(candidate, {
      adapter: wf.maintenanceAdapter,
      signingKeyId: wf.maintenanceKeyId,
      enqueue: async (req) => enqueued.push(req),
      nowMs,
      maxAttempts: 2,
      state
    });
    assert.deepEqual(dead, { outcome: "DEAD_LETTERED", reason: "MAX_RECONCILIATION_ATTEMPTS_EXCEEDED" });
    assert.equal(enqueued.length, 2);
    assert.equal(state.deadLetter.length, 1);

    const legalHoldCandidate = { ...candidate, legalHoldCancellationRequired: true };
    const holdOutcome = await runReconciliationSweep({
      adapter: wf.maintenanceAdapter,
      signingKeyId: wf.maintenanceKeyId,
      enqueue: async () => {},
      nowMs,
      maxAttempts: 1,
      state: createReconciliationState(),
      findCandidates: async () => [legalHoldCandidate]
    });
    assert.equal(holdOutcome[0].outcome, "ENQUEUED");
    assert.equal(holdOutcome[0].operationType, "CANCEL_FAILED_KEY_DESTROYED");
  } finally {
    await wf.close();
  }
});

test("kms-worker has no DB/Redis cross-service credentials and rejects forbidden env", () => {
  const base = {
    KMS_ENV: "local-dev-only",
    KMS_LOCAL_ENDPOINT: "http://127.0.0.1:8088",
    KMS_LOCAL_TOKEN_FILE: "/tmp/synthetic-token",
    KMS_EVIDENCE_SIGNING_KEY_ID: "local-evidence",
    KMS_MAINTENANCE_REQUEST_KEY_IDS: "local-maintenance",
    KMS_WORKER_REDIS_URL: "redis://redis_kms:synthetic@127.0.0.1:6379"
  };
  assert.equal(loadKmsWorkerConfig(base).evidenceSigningKeyId, "local-evidence");
  for (const [key, value] of Object.entries({
    DATABASE_URL: "postgresql://synthetic",
    MAINTENANCE_DB_URL: "postgresql://synthetic",
    PGHOST: "127.0.0.1",
    KMS_REGISTRY_DB_PASSWORD: "0123456789abcdef0123456789abcdef",
    svc_maintenance_login: "synthetic",
    KMS_EVIDENCE_SIGNING_PRIVATE_KEY: "synthetic",
    REDIS_MAINTENANCE_PASS: "synthetic"
  })) {
    assert.throws(() => loadKmsWorkerConfig({ ...base, [key]: value }), KmsWorkerConfigError, key);
  }
  // kms-worker is forbidden from using maintenance Redis ACL identity.
  assert.throws(
    () =>
      loadKmsWorkerConfig({
        ...base,
        KMS_WORKER_REDIS_URL: "redis://redis_maintenance:synthetic@127.0.0.1:6379"
      }),
    KmsWorkerConfigError
  );
});

test("E1b provisioning script fetches only public material and validates dry-run without DB or secret output", async () => {
  const kms = await startKmsTestServer();
  const tokenDir = fs.mkdtempSync(path.join(os.tmpdir(), "kms-provision-test-"));
  try {
    const evidenceKeyId = kms.keyIdFor("kms-evidence-signing");
    const token = writeTokenFile(tokenDir, "kms-worker.token", kms.tokens.kmsWorker);
    const registryPassword = crypto.randomBytes(32).toString("hex");
    const res = await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          path.join(REPO_ROOT, "scripts/provision-local-kms-verification-keys.mjs"),
          "--register",
          "--key-id",
          evidenceKeyId,
          "--endpoint",
          kms.baseUrl,
          "--token-file",
          token.filePath,
          "--dry-run"
        ],
        {
          cwd: REPO_ROOT,
          env: {
            ...process.env,
            KMS_REGISTRY_DB_PASSWORD: registryPassword,
            KMS_REGISTRY_DB_HOST: "127.0.0.1",
            KMS_REGISTRY_DB_PORT: "1",
            KMS_REGISTRY_DB_NAME: "synthetic"
          }
        }
      );
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        stdout += chunk;
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
      child.on("error", reject);
      child.on("close", (status) => resolve({ status, stdout, stderr }));
    });
    assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
    assert.match(res.stdout, /DRY RUN: provisioning SQL validated/);
    assert.equal(res.stdout.includes(kms.tokens.kmsWorker), false);
    assert.equal(res.stderr.includes(kms.tokens.kmsWorker), false);
    assert.equal(res.stdout.includes(registryPassword), false);
    assert.equal(res.stderr.includes(registryPassword), false);
    assert.equal(res.stdout.includes("privateKey"), false);
  } finally {
    cleanupDir(tokenDir);
    await kms.close();
  }
});
