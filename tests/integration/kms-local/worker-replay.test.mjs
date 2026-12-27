import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  loadKmsWorkerConfig,
  KmsWorkerConfigError,
  REQUEST_TTL_FLOOR_SECONDS,
  REQUEST_TTL_DEFAULT_SECONDS,
  FAILURE_TTL_FLOOR_SECONDS,
  FAILURE_TTL_DEFAULT_SECONDS
} from "../../../apps/kms-worker/src/config.ts";
import {
  loadMaintenanceWorkerConfig,
  MaintenanceWorkerConfigError
} from "../../../apps/maintenance-worker/src/config.ts";
import {
  claimRequestReplay,
  ReplayClaimFailure,
  KMS_WORKER_SEEN_PREFIX
} from "../../../apps/kms-worker/src/redis.ts";
import {
  claimFailureReplay,
  FailureClaimError,
  MAINTENANCE_FAILURE_SEEN_PREFIX
} from "../../../apps/maintenance-worker/src/failure-cache.ts";
import { processKmsJob } from "../../../apps/kms-worker/src/processor.ts";
import {
  assertMaintenanceStartupChecks,
  handleKmsResultJob
} from "../../../apps/maintenance-worker/src/main.ts";
import {
  assertDbVerifiableEvidence,
  executeKmsTransitionWithClient,
  KmsEvidenceRejectionError
} from "../../../apps/maintenance-worker/src/db-transitions.ts";
import {
  chooseReconciliationOperation,
  computeRetryDelayMs
} from "../../../apps/maintenance-worker/src/reconciliation.ts";
import { buildRequestEnvelope, buildEvidenceEnvelope, encodePayloadB64, signEd25519Bytes } from "../../../packages/jcs-vectors/src/envelope.ts";
import { KmsAdapterError } from "../../../packages/kms-adapter/src/errors.ts";

const UUID_SCHOOL = "11111111-1111-4111-8111-111111111111";
const UUID_OPERATION = "22222222-2222-4222-8222-222222222222";
const UUID_REQUEST = "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const KMS_KEY_ARN = "arn:local-kms:local-dev-only:key/local-test-target";
const REQUEST_KID = "local-maintenance-request-key";
const EVIDENCE_KID = "local-evidence-signing-key";

function kmsWorkerEnv(overrides = {}) {
  return {
    KMS_ENV: "local-dev-only",
    KMS_LOCAL_ENDPOINT: "http://127.0.0.1:8088",
    KMS_LOCAL_TOKEN_FILE: "/tmp/synthetic-kms-worker.token",
    KMS_EVIDENCE_SIGNING_KEY_ID: EVIDENCE_KID,
    KMS_MAINTENANCE_REQUEST_KEY_IDS: REQUEST_KID,
    KMS_WORKER_REDIS_URL: "redis://redis_kms:syntheticpass@127.0.0.1:6379",
    ...overrides
  };
}

function maintenanceWorkerEnv(overrides = {}) {
  return {
    KMS_ENV: "local-dev-only",
    MAINTENANCE_DB_URL: "postgresql://svc_maintenance_login:synthetic@127.0.0.1:5432/school_platform",
    MAINTENANCE_REDIS_URL: "redis://redis_maintenance:synthetic@127.0.0.1:6379",
    KMS_LOCAL_ENDPOINT: "http://127.0.0.1:8088",
    KMS_LOCAL_TOKEN_FILE: "/tmp/synthetic-maintenance.token",
    KMS_MAINTENANCE_REQUEST_SIGNING_KEY_ID: REQUEST_KID,
    KMS_EVIDENCE_VERIFICATION_KEY_ID: EVIDENCE_KID,
    ...overrides
  };
}

function createFakeReplayRedis({ now = () => Date.now() } = {}) {
  const store = new Map();
  const calls = [];
  return {
    store,
    calls,
    client: {
      async set(key, value, expiryMode, seconds, condition) {
        calls.push([key, value, expiryMode, seconds, condition]);
        const existing = store.get(key);
        if (existing && existing.expiresAt > now()) return null;
        store.set(key, { value, expiresAt: now() + seconds * 1000 });
        return "OK";
      }
    }
  };
}

function makePendingRecord(overrides = {}) {
  return {
    requestId: UUID_REQUEST,
    schoolId: UUID_SCHOOL,
    pepperVersion: 1,
    dispositionOperationId: UUID_OPERATION,
    operationType: "CANCEL_KEY_DELETION",
    kmsKeyArn: KMS_KEY_ARN,
    status: "PENDING",
    attemptCount: 1,
    maxAttempts: 3,
    reconciliationAttemptCount: 0,
    maxReconciliationAttempts: 3,
    nextAttemptAt: null,
    lastErrorCode: null,
    requestedAt: "2026-12-26T10:00:00.000Z",
    ...overrides
  };
}

function createFakeMaintenanceState(initialRecords = [], dispositions = new Map()) {
  const records = new Map(initialRecords.map((record) => [record.requestId, { ...record }]));
  const calls = [];
  const findActive = (requestId) =>
    records.get(requestId)?.status === "PENDING" ? { ...records.get(requestId) } : null;
  const replaceRecord = (oldRequestId, next) => {
    records.delete(oldRequestId);
    records.set(next.requestId, next);
  };
  return {
    records,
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
        Date.parse(current.nextAttemptAt) > Date.now() ||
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
}

function makeKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const der = publicKey.export({ type: "spki", format: "der" });
  return { privateKey, publicKeyRaw: Buffer.from(der.subarray(der.length - 32)) };
}

function signedRequestEnvelope({ privateKey, kid = REQUEST_KID, nowMs = Date.parse("2026-12-26T10:00:00.000Z"), requestId = UUID_REQUEST, operationType = "SCHEDULE_KEY_DELETION", kmsKeyArn = KMS_KEY_ARN } = {}) {
  const payload = {
    operationType,
    schoolId: UUID_SCHOOL,
    pepperVersion: 1,
    kmsKeyArn,
    dispositionOperationId: UUID_OPERATION,
    requestId,
    issuedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + 240_000).toISOString()
  };
  const { payloadB64 } = encodePayloadB64(payload);
  const signingInput = `kmsreq.v1.${kid}.${payloadB64}`;
  const envelope = buildRequestEnvelope({
    kid,
    payload,
    signatureHex: signEd25519Bytes(privateKey, signingInput)
  }).envelope;
  return { payload, envelope };
}

function signedFailureEnvelope({ privateKey, kid = EVIDENCE_KID, nowMs = Date.parse("2026-12-26T10:00:05.000Z"), errorCode = "KMS_KEY_ALREADY_DELETED", retryable = false, requestId = UUID_REQUEST, operationType = "CANCEL_KEY_DELETION" } = {}) {
  const payload = {
    requestId,
    dispositionOperationId: UUID_OPERATION,
    operationType,
    responseStatus: "FAILED",
    errorCode,
    retryable,
    issuedAt: new Date(nowMs).toISOString()
  };
  const { payloadB64 } = encodePayloadB64(payload);
  const signingInput = `v2.${kid}.${payloadB64}`;
  return {
    payload,
    envelope: buildEvidenceEnvelope({
      kid,
      payload,
      signatureHex: signEd25519Bytes(privateKey, signingInput)
    }).envelope
  };
}

test("worker TTL floors, defaults and strict env validation", () => {
  assert.equal(REQUEST_TTL_FLOOR_SECONDS, 305);
  assert.equal(FAILURE_TTL_FLOOR_SECONDS, 905);
  assert.equal(REQUEST_TTL_DEFAULT_SECONDS, 600);
  assert.equal(FAILURE_TTL_DEFAULT_SECONDS, 1200);

  const kmsDefaults = loadKmsWorkerConfig(kmsWorkerEnv());
  assert.equal(kmsDefaults.requestTtlSeconds, 600);
  assert.equal(kmsDefaults.failureTtlSeconds, 1200);
  assert.equal(loadKmsWorkerConfig(kmsWorkerEnv({ KMS_REQUEST_TTL_SECONDS: "305", KMS_FAILURE_TTL_SECONDS: "905" })).requestTtlSeconds, 305);
  const maintDefaults = loadMaintenanceWorkerConfig(maintenanceWorkerEnv());
  assert.equal(maintDefaults.requestTtlSeconds, 600);
  assert.equal(maintDefaults.failureTtlSeconds, 1200);

  for (const bad of ["304", "0", "-1", "1.5", "600s", "abc", " 600"]) {
    assert.throws(
      () => loadKmsWorkerConfig(kmsWorkerEnv({ KMS_REQUEST_TTL_SECONDS: bad })),
      KmsWorkerConfigError,
      `kms-worker request TTL ${bad}`
    );
    assert.throws(
      () => loadMaintenanceWorkerConfig(maintenanceWorkerEnv({ MAINTENANCE_REQUEST_TTL_SECONDS: bad })),
      MaintenanceWorkerConfigError,
      `maintenance request TTL ${bad}`
    );
  }
  for (const bad of ["904", "0", "-5", "1.5", "1200.0", "abc"]) {
    assert.throws(
      () => loadKmsWorkerConfig(kmsWorkerEnv({ KMS_FAILURE_TTL_SECONDS: bad })),
      KmsWorkerConfigError,
      `kms-worker failure TTL ${bad}`
    );
    assert.throws(
      () => loadMaintenanceWorkerConfig(maintenanceWorkerEnv({ MAINTENANCE_FAILURE_TTL_SECONDS: bad })),
      MaintenanceWorkerConfigError,
      `maintenance failure TTL ${bad}`
    );
  }

  // Forbidden DB/Redis/private-key cross-service env must fail closed.
  for (const [key, value] of Object.entries({
    DATABASE_URL: "postgres://synthetic",
    PGHOST: "127.0.0.1",
    REDIS_URL: "redis://synthetic",
    KMS_WORKER_REDIS_URL: "redis://synthetic",
    KMS_REGISTRY_DB_PASSWORD: "synthetic",
    KMS_EVIDENCE_SIGNING_PRIVATE_KEY: "synthetic",
    MAINTENANCE_REQUEST_SIGNING_PRIVATE_KEY: "synthetic",
    svc_api_login: "synthetic"
  })) {
    assert.throws(() => loadKmsWorkerConfig(kmsWorkerEnv({ [key]: value })), KmsWorkerConfigError, key);
  }
  for (const [key, value] of Object.entries({
    SEC_ANCHOR_DB_URL: "postgres://synthetic",
    PGHOST: "127.0.0.1",
    KMS_WORKER_REDIS_URL: "redis://synthetic",
    REDIS_KMS_PASS: "synthetic",
    KMS_REGISTRY_DB_PASSWORD: "synthetic",
    KMS_MAINTENANCE_REQUEST_SIGNING_PRIVATE_KEY: "synthetic",
    KMS_EVIDENCE_SIGNING_PRIVATE_KEY: "synthetic",
    svc_sec_anchor_login: "synthetic"
  })) {
    assert.throws(
      () => loadMaintenanceWorkerConfig(maintenanceWorkerEnv({ [key]: value })),
      MaintenanceWorkerConfigError,
      key
    );
  }
  // Wrong login/ACL identities or non-local endpoints fail closed.
  assert.throws(
    () =>
      loadMaintenanceWorkerConfig(
        maintenanceWorkerEnv({ MAINTENANCE_DB_URL: "postgresql://postgres:x@127.0.0.1:5432/db" })
      ),
    MaintenanceWorkerConfigError
  );
  assert.throws(
    () =>
      loadMaintenanceWorkerConfig(
        maintenanceWorkerEnv({ MAINTENANCE_REDIS_URL: "redis://redis_kms:x@127.0.0.1:6379" })
      ),
    MaintenanceWorkerConfigError
  );
  assert.throws(
    () => loadKmsWorkerConfig(kmsWorkerEnv({ KMS_LOCAL_ENDPOINT: "https://kms.example.com" })),
    KmsWorkerConfigError
  );
  assert.throws(
    () => loadKmsWorkerConfig(kmsWorkerEnv({ KMS_ENV: "production" })),
    KmsWorkerConfigError
  );
  assert.throws(
    () =>
      loadKmsWorkerConfig(
        kmsWorkerEnv({ KMS_WORKER_REDIS_URL: "redis://someoneelse:pass@127.0.0.1:6379" })
      ),
    KmsWorkerConfigError
  );
});

test("request replay claim uses exact atomic SET NX EX and rejects below-floor/duplicates", async () => {
  let nowMs = 1_000_000;
  const { client, calls } = createFakeReplayRedis({ now: () => nowMs });
  assert.equal(KMS_WORKER_SEEN_PREFIX, "kms-worker:seen-requests:");

  await assert.rejects(() => claimRequestReplay(client, UUID_REQUEST, 304), ReplayClaimFailure);
  await assert.rejects(() => claimRequestReplay(client, "not-uuid", 600), ReplayClaimFailure);
  assert.equal(calls.length, 0);

  const first = await claimRequestReplay(client, UUID_REQUEST, 600);
  assert.deepEqual(first, {
    claimed: true,
    key: `kms-worker:seen-requests:${UUID_REQUEST}`,
    requestId: UUID_REQUEST,
    ttlSeconds: 600
  });
  assert.deepEqual(calls[0], [`kms-worker:seen-requests:${UUID_REQUEST}`, "1", "EX", 600, "NX"]);

  const duplicate = await claimRequestReplay(client, UUID_REQUEST, 600);
  assert.equal(duplicate.claimed, false);

  // At/after TTL expiry a new claim is permitted by Redis EX semantics.
  nowMs += 600_000;
  const afterExpiry = await claimRequestReplay(client, UUID_REQUEST, 600);
  assert.equal(afterExpiry.claimed, true);
  assert.equal(calls.length, 3);
});

test("concurrent duplicate request claims yield one owner and one rejection", async () => {
  const { client, calls } = createFakeReplayRedis();
  const results = await Promise.all([
    claimRequestReplay(client, UUID_REQUEST, 600),
    claimRequestReplay(client, UUID_REQUEST, 600),
    claimRequestReplay(client, UUID_REQUEST, 600)
  ]);
  assert.equal(results.filter((r) => r.claimed).length, 1);
  assert.equal(results.filter((r) => !r.claimed).length, 2);
  assert.equal(calls.length, 3);
  assert.equal(calls.every((c) => c[3] === 600 && c[4] === "NX" && c[2] === "EX"), true);
});

test("replay Redis errors, timeouts and unexpected responses fail closed", async () => {
  const requestId = UUID_REQUEST;
  for (const setImpl of [
    async () => {
      throw new Error("ECONNREFUSED");
    },
    async () => {
      const error = new Error("command timeout");
      error.name = "TimeoutError";
      throw error;
    },
    async () => "UNEXPECTED",
    async () => 1
  ]) {
    const client = { set: setImpl };
    await assert.rejects(() => claimRequestReplay(client, requestId, 600), ReplayClaimFailure);
    await assert.rejects(() => claimFailureReplay(client, requestId, 1200), FailureClaimError);
  }
});

test("failure replay claim uses exact maint-worker namespace and 905s floor", async () => {
  const { client, calls } = createFakeReplayRedis();
  assert.equal(MAINTENANCE_FAILURE_SEEN_PREFIX, "maint-worker:seen-failures:");
  await assert.rejects(() => claimFailureReplay(client, UUID_REQUEST, 904), FailureClaimError);
  await assert.rejects(() => claimFailureReplay(client, "bad", 1200), FailureClaimError);
  assert.equal(calls.length, 0);

  const first = await claimFailureReplay(client, UUID_REQUEST, 1200);
  assert.deepEqual(first, {
    claimed: true,
    key: `maint-worker:seen-failures:${UUID_REQUEST}`,
    requestId: UUID_REQUEST,
    ttlSeconds: 1200
  });
  assert.deepEqual(calls[0], [`maint-worker:seen-failures:${UUID_REQUEST}`, "1", "EX", 1200, "NX"]);
  assert.equal((await claimFailureReplay(client, UUID_REQUEST, 1200)).claimed, false);
});

test("kms-worker replay outage/dead letter/duplicate paths never call KMS or enqueue results", async () => {
  const requestKeys = makeKeyPair();
  const evidenceKeys = makeKeyPair();
  const nowMs = Date.parse("2026-12-26T10:00:00.000Z");
  const { envelope } = signedRequestEnvelope({ privateKey: requestKeys.privateKey, nowMs });
  const publicKeys = {
    async get(kid) {
      if (kid !== REQUEST_KID) throw new Error("missing key");
      return {
        kid: REQUEST_KID,
        algorithm: "Ed25519",
        publicKeyRaw: requestKeys.publicKeyRaw,
        publicKeyBase64: requestKeys.publicKeyRaw.toString("base64"),
        state: "ENABLED"
      };
    }
  };
  let adapterCalls = 0;
  const results = [];
  const deps = {
    adapter: {
      async scheduleKeyDeletion() {
        adapterCalls++;
        throw new Error("should not be called");
      },
      async describeKey() {
        adapterCalls++;
        throw new Error("should not be called");
      },
      async cancelKeyDeletion() {
        adapterCalls++;
        throw new Error("should not be called");
      },
      async sign() {
        adapterCalls++;
        throw new Error("should not be called");
      }
    },
    evidenceSigningKeyId: EVIDENCE_KID,
    requestTtlSeconds: 600,
    publicKeys,
    replayRedis: {
      async set() {
        throw new Error("Redis unavailable");
      }
    },
    results: {
      async addResult(result) {
        results.push(result);
      }
    },
    now: () => nowMs,
    logger: { info() {}, warn() {} }
  };

  const failedClosed = await processKmsJob({ data: { envelope } }, deps);
  assert.deepEqual(failedClosed, {
    outcome: "FAIL_CLOSED_REPLAY",
    reason: "REDIS_REPLAY_CLAIM_UNAVAILABLE"
  });
  assert.equal(adapterCalls, 0);
  assert.equal(results.length, 0);

  // Duplicate rejected without KMS call or result.
  const duplicate = await processKmsJob(
    { data: { envelope } },
    { ...deps, replayRedis: { async set() { return null; } } }
  );
  assert.deepEqual(duplicate, { outcome: "DUPLICATE_REJECTED", requestId: UUID_REQUEST });
  assert.equal(adapterCalls, 0);
  assert.equal(results.length, 0);

  // Malformed, altered, expired requests are dead-lettered before replay/KMS.
  for (const badEnvelope of [
    "not-an-envelope",
    envelope.replace(/.$/, envelope.endsWith("0") ? "1" : "0"),
    envelope.replace(/\.[^.]+$/, `.${"0".repeat(128)}`),
    signedRequestEnvelope({
      privateKey: requestKeys.privateKey,
      nowMs: nowMs - 10 * 60 * 1000
    }).envelope
  ]) {
    let replayCalls = 0;
    const outcome = await processKmsJob(
      { data: { envelope: badEnvelope } },
      {
        ...deps,
        replayRedis: {
          async set() {
            replayCalls++;
            return "OK";
          }
        }
      }
    );
    assert.equal(outcome.outcome, "DEAD_LETTERED");
    assert.equal(replayCalls, 0);
  }
  assert.equal(adapterCalls, 0);
  assert.equal(results.length, 0);
  void evidenceKeys;
});

test("kms-worker success/failure result delivery is separated from KMS operation errors", async () => {
  const requestKeys = makeKeyPair();
  const evidenceKeys = makeKeyPair();
  const nowMs = Date.parse("2026-12-26T10:00:00.000Z");
  const { envelope } = signedRequestEnvelope({ privateKey: requestKeys.privateKey, nowMs });
  const publicKeys = {
    async get() {
      return {
        kid: REQUEST_KID,
        algorithm: "Ed25519",
        publicKeyRaw: requestKeys.publicKeyRaw,
        publicKeyBase64: requestKeys.publicKeyRaw.toString("base64"),
        state: "ENABLED"
      };
    }
  };

  function evidenceAdapter({ failSchedule = null } = {}) {
    let signCalls = 0;
    let opCalls = 0;
    return {
      get signCalls() {
        return signCalls;
      },
      get opCalls() {
        return opCalls;
      },
      async scheduleKeyDeletion() {
        opCalls++;
        if (failSchedule) throw failSchedule;
        return {
          keyId: "local-test-target",
          keyArn: KMS_KEY_ARN,
          state: "PENDING_DELETION",
          deletionScheduledAt: new Date(nowMs).toISOString(),
          deletionEffectiveAt: new Date(nowMs + 1000).toISOString(),
          awsRequestId: "local-aws-test"
        };
      },
      async describeKey() {
        opCalls++;
        throw new Error("not used");
      },
      async cancelKeyDeletion() {
        opCalls++;
        throw new Error("not used");
      },
      async sign(req) {
        signCalls++;
        const message = Buffer.from(req.messageBase64, "base64");
        return {
          keyId: req.keyId,
          keyArn: `arn:local-kms:local-dev-only:key/${req.keyId}`,
          kid: req.keyId,
          algorithm: "Ed25519",
          signatureBase64: crypto.sign(null, message, evidenceKeys.privateKey).toString("base64"),
          signedAt: new Date(nowMs).toISOString(),
          awsRequestId: "local-aws-sign"
        };
      }
    };
  }

  const successResults = [];
  const okAdapter = evidenceAdapter();
  const success = await processKmsJob(
    { data: { envelope } },
    {
      adapter: okAdapter,
      evidenceSigningKeyId: EVIDENCE_KID,
      requestTtlSeconds: 600,
      publicKeys,
      replayRedis: { async set() { return "OK"; } },
      results: { async addResult(r) { successResults.push(r); } },
      now: () => nowMs,
      logger: { info() {}, warn() {} }
    }
  );
  assert.deepEqual(success, { outcome: "SUCCESS", requestId: UUID_REQUEST });
  assert.equal(okAdapter.opCalls, 1);
  assert.equal(okAdapter.signCalls, 1);
  assert.equal(successResults.length, 1);
  assert.equal(successResults[0].outcome, "SUCCESS");
  assert.equal(successResults[0].requestId, UUID_REQUEST);
  assert.match(successResults[0].envelope, /^v2\./);
  const successPayload = JSON.parse(
    Buffer.from(successResults[0].envelope.split(".")[2], "base64").toString("utf8")
  );
  assert.equal(successPayload.responseStatus, "SUCCEEDED");
  assert.equal(successPayload.requestId, UUID_REQUEST);
  assert.equal("errorCode" in successPayload, false);
  assert.equal("retryable" in successPayload, false);
  const successSig = Buffer.from(successResults[0].envelope.split(".")[3], "hex");
  assert.equal(
    crypto.verify(
      null,
      Buffer.from(successResults[0].envelope.split(".").slice(0, 3).join("."), "utf8"),
      crypto.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), evidenceKeys.publicKeyRaw]), format: "der", type: "spki" }),
      successSig
    ),
    true
  );

  // Result enqueue failure must throw job failure, not be misclassified as a KMS failure.
  const enqueueFailureAdapter = evidenceAdapter();
  await assert.rejects(
    () =>
      processKmsJob(
        { data: { envelope } },
        {
          adapter: enqueueFailureAdapter,
          evidenceSigningKeyId: EVIDENCE_KID,
          requestTtlSeconds: 600,
          publicKeys,
          replayRedis: { async set() { return "OK"; } },
          results: {
            async addResult() {
              throw new Error("queue unavailable");
            }
          },
          now: () => nowMs,
          logger: { info() {}, warn() {} }
        }
      ),
    /queue unavailable/
  );
  assert.equal(enqueueFailureAdapter.opCalls, 1);
  // Only the success evidence envelope was signed; no signed failure envelope was generated.
  assert.equal(enqueueFailureAdapter.signCalls, 1);

  const failureResults = [];
  const failAdapter = evidenceAdapter({
    failSchedule: new KmsAdapterError("KMS_THROTTLED", "synthetic throttling")
  });
  const failed = await processKmsJob(
    { data: { envelope } },
    {
      adapter: failAdapter,
      evidenceSigningKeyId: EVIDENCE_KID,
      requestTtlSeconds: 600,
      publicKeys,
      replayRedis: { async set() { return "OK"; } },
      results: { async addResult(r) { failureResults.push(r); } },
      now: () => nowMs,
      logger: { info() {}, warn() {} }
    }
  );
  assert.deepEqual(failed, {
    outcome: "FAILURE",
    requestId: UUID_REQUEST,
    errorCode: "KMS_THROTTLED"
  });
  assert.equal(failureResults.length, 1);
  assert.equal(failureResults[0].outcome, "FAILURE");
  const failurePayload = JSON.parse(
    Buffer.from(failureResults[0].envelope.split(".")[2], "base64").toString("utf8")
  );
  assert.equal(failurePayload.responseStatus, "FAILED");
  assert.equal(failurePayload.errorCode, "KMS_THROTTLED");
  assert.equal(failurePayload.retryable, true);
  assert.equal("schoolId" in failurePayload, false);
  assert.equal("awsRequestId" in failurePayload, false);
});

test("failure envelopes never reach PostgreSQL transition functions", async () => {
  const evidenceKeys = makeKeyPair();
  const nowMs = Date.parse("2026-12-26T10:00:05.000Z");
  const failure = signedFailureEnvelope({ privateKey: evidenceKeys.privateKey, nowMs });
  const failureShaped = {
    kind: "WORKER_FAILURE_RESPONSE",
    envelope: failure.envelope,
    requestId: UUID_REQUEST,
    responseStatus: "FAILED",
    errorCode: "KMS_KEY_ALREADY_DELETED",
    retryable: false,
    payload: failure.payload
  };
  assert.throws(() => assertDbVerifiableEvidence(failureShaped), KmsEvidenceRejectionError);
  assert.throws(
    () =>
      assertDbVerifiableEvidence({
        kind: "POSTGRESQL_SUCCESS_EVIDENCE",
        envelope: failure.envelope,
        requestId: UUID_REQUEST,
        responseStatus: "SUCCEEDED",
        payload: failure.payload
      }),
    KmsEvidenceRejectionError
  );

  let queryCalls = 0;
  const fakeClient = {
    async query() {
      queryCalls++;
      return { rows: [] };
    }
  };
  await assert.rejects(
    () => executeKmsTransitionWithClient(fakeClient, "CANCEL_KEY_DELETION", failureShaped),
    KmsEvidenceRejectionError
  );
  assert.equal(queryCalls, 0);
});

test("maintenance failure path claims replay and uses durable state without evidence transition calls", async () => {
  const evidenceKeys = makeKeyPair();
  const nowMs = Date.parse("2026-12-26T10:00:05.000Z");
  const keys = {
    async get(kid) {
      assert.equal(kid, EVIDENCE_KID);
      return { kid, publicKeyRaw: evidenceKeys.publicKeyRaw };
    }
  };
  const failure = signedFailureEnvelope({ privateKey: evidenceKeys.privateKey, nowMs });
  let poolConnectCalls = 0;
  const pool = {
    async connect() {
      poolConnectCalls++;
      throw new Error("DB pool must not be touched for failure envelopes");
    }
  };

  const reconcileState = createFakeMaintenanceState([makePendingRecord()]);
  const outcome = await handleKmsResultJob(
    { data: { envelope: failure.envelope } },
    {
      keys,
      failureRedis: createFakeReplayRedis({ now: () => nowMs }).client,
      pool,
      state: reconcileState,
      failureTtlSeconds: 1200,
      now: () => nowMs,
      logger: { info() {}, warn() {} }
    }
  );
  assert.equal(outcome.outcome, "FAILURE_RECORDED");
  assert.equal(outcome.errorCode, "KMS_KEY_ALREADY_DELETED");
  assert.equal(outcome.reconciliationRequested, true);
  assert.equal(poolConnectCalls, 0);
  assert.equal(reconcileState.records.get(UUID_REQUEST).status, "RECONCILIATION_PENDING");
  assert.deepEqual(reconcileState.calls[1], [
    "markReconciliationPending",
    UUID_REQUEST,
    "KMS_KEY_ALREADY_DELETED"
  ]);

  // Duplicate failure replay must be rejected before any state mutation.
  const duplicateState = createFakeMaintenanceState([makePendingRecord()]);
  const duplicate = await handleKmsResultJob(
    { data: { envelope: failure.envelope } },
    {
      keys,
      failureRedis: { async set() { return null; } },
      pool,
      state: duplicateState,
      failureTtlSeconds: 1200,
      now: () => nowMs,
      logger: { info() {}, warn() {} }
    }
  );
  assert.deepEqual(duplicate, { outcome: "DUPLICATE_REJECTED", requestId: UUID_REQUEST });
  assert.equal(duplicateState.records.get(UUID_REQUEST).status, "PENDING");
  assert.equal(
    duplicateState.calls.some((call) => call[0] !== "getPendingOperation"),
    false
  );

  // Redis failure claim outage fails closed with zero state mutation/DB.
  const outageState = createFakeMaintenanceState([makePendingRecord()]);
  const outage = await handleKmsResultJob(
    { data: { envelope: failure.envelope } },
    {
      keys,
      failureRedis: {
        async set() {
          throw new Error("Redis ACL denied");
        }
      },
      pool,
      state: outageState,
      failureTtlSeconds: 1200,
      now: () => nowMs,
      logger: { info() {}, warn() {} }
    }
  );
  assert.deepEqual(outage, {
    outcome: "FAIL_CLOSED_REPLAY",
    reason: "REDIS_FAILURE_CLAIM_UNAVAILABLE"
  });
  assert.equal(outageState.records.get(UUID_REQUEST).status, "PENDING");
  assert.equal(outageState.calls.some((call) => call[0] !== "getPendingOperation"), false);
  assert.equal(poolConnectCalls, 0);

  // Retryable failure persists bounded retry state with exponential backoff.
  const retryFailure = signedFailureEnvelope({
    privateKey: evidenceKeys.privateKey,
    nowMs,
    errorCode: "KMS_THROTTLED",
    retryable: true
  });
  const retryState = createFakeMaintenanceState([
    makePendingRecord({ attemptCount: 1, maxAttempts: 2 })
  ]);
  const retryOutcome = await handleKmsResultJob(
    { data: { envelope: retryFailure.envelope } },
    {
      keys,
      failureRedis: createFakeReplayRedis({ now: () => nowMs }).client,
      pool,
      state: retryState,
      failureTtlSeconds: 1200,
      now: () => nowMs,
      retryBaseDelayMs: 1000,
      retryMaxDelayMs: 5000,
      logger: { info() {}, warn() {} }
    }
  );
  assert.equal(retryOutcome.outcome, "FAILURE_RECORDED");
  assert.equal(retryOutcome.retryable, true);
  assert.equal(retryOutcome.reconciliationRequested, false);
  const scheduled = retryState.records.get(UUID_REQUEST);
  assert.equal(scheduled.status, "RETRY_SCHEDULED");
  assert.equal(scheduled.nextAttemptAt, "2026-12-26T10:00:06.005Z");
  assert.equal(poolConnectCalls, 0);

  // Attempt bound dead-letters rather than creating an unbounded retry chain.
  const exhaustedState = createFakeMaintenanceState([
    makePendingRecord({ attemptCount: 2, maxAttempts: 2 })
  ]);
  const exhaustedOutcome = await handleKmsResultJob(
    { data: { envelope: retryFailure.envelope } },
    {
      keys,
      failureRedis: createFakeReplayRedis({ now: () => nowMs }).client,
      pool,
      state: exhaustedState,
      failureTtlSeconds: 1200,
      now: () => nowMs,
      logger: { info() {}, warn() {} }
    }
  );
  assert.equal(exhaustedOutcome.outcome, "FAILURE_RECORDED");
  assert.equal(exhaustedState.records.get(UUID_REQUEST).status, "DEAD_LETTERED");
  assert.equal(exhaustedState.records.get(UUID_REQUEST).nextAttemptAt, null);

  // Non-retryable failures terminate the durable pending row.
  const accessDenied = signedFailureEnvelope({
    privateKey: evidenceKeys.privateKey,
    nowMs,
    errorCode: "KMS_ACCESS_DENIED",
    retryable: false
  });
  const deniedState = createFakeMaintenanceState([makePendingRecord()]);
  const deniedOutcome = await handleKmsResultJob(
    { data: { envelope: accessDenied.envelope } },
    {
      keys,
      failureRedis: createFakeReplayRedis({ now: () => nowMs }).client,
      pool,
      state: deniedState,
      failureTtlSeconds: 1200,
      now: () => nowMs,
      logger: { info() {}, warn() {} }
    }
  );
  assert.equal(deniedOutcome.outcome, "FAILURE_RECORDED");
  assert.equal(deniedOutcome.reconciliationRequested, false);
  assert.equal(deniedState.records.get(UUID_REQUEST).status, "DEAD_LETTERED");

  // Unbound response/state lookup failures fail closed without DB pool access.
  const unbound = await handleKmsResultJob(
    { data: { envelope: failure.envelope } },
    {
      keys,
      failureRedis: createFakeReplayRedis({ now: () => nowMs }).client,
      pool,
      state: createFakeMaintenanceState(),
      failureTtlSeconds: 1200,
      now: () => nowMs,
      logger: { info() {}, warn() {} }
    }
  );
  assert.equal(unbound.outcome, "FAIL_CLOSED_UNBOUND_RESPONSE");
  const brokenState = createFakeMaintenanceState();
  brokenState.getPendingOperation = async () => {
    throw new Error("DB unavailable");
  };
  const lookupFailure = await handleKmsResultJob(
    { data: { envelope: failure.envelope } },
    {
      keys,
      failureRedis: createFakeReplayRedis({ now: () => nowMs }).client,
      pool,
      state: brokenState,
      failureTtlSeconds: 1200,
      now: () => nowMs,
      logger: { info() {}, warn() {} }
    }
  );
  assert.deepEqual(lookupFailure, {
    outcome: "FAIL_CLOSED_STATE",
    reason: "PENDING_STATE_LOOKUP_UNAVAILABLE"
  });
  assert.equal(poolConnectCalls, 0);
});

test("maintenance startup requires pgaudit.log_parameter=off and refreshes all allowlisted evidence kids", async () => {
  function createStartupHarness({ pgaudit = "off", pgauditRows = null, roleRow = null } = {}) {
    const refreshed = [];
    let released = 0;
    const queries = [];
    const keys = {
      async refresh(kid) {
        refreshed.push(kid);
      }
    };
    const pool = {
      async connect() {
        return {
          async query(text) {
            queries.push(text);
            if (text.includes("session_user::text AS session_user")) {
              return {
                rows: [
                  roleRow ?? {
                    session_user: "svc_maintenance_login",
                    current_user: "app_maintenance"
                  }
                ]
              };
            }
            if (text === "SHOW pgaudit.log_parameter") {
              return {
                rows: pgauditRows ?? [{ "pgaudit.log_parameter": pgaudit }]
              };
            }
            return { rows: [] };
          },
          release() {
            released++;
          }
        };
      }
    };
    return { refreshed, queries, keys, pool, redis: { async ping() { return "PONG"; } }, released: () => released };
  }

  const ok = createStartupHarness();
  await assertMaintenanceStartupChecks({
    pool: ok.pool,
    keys: ok.keys,
    evidenceVerificationKeyId: EVIDENCE_KID,
    evidenceVerificationKeyIds: [EVIDENCE_KID, "local-evidence-signing-key-2"],
    redis: ok.redis
  });
  assert.deepEqual(ok.refreshed, [EVIDENCE_KID, "local-evidence-signing-key-2"]);
  assert.equal(ok.queries.includes("SHOW pgaudit.log_parameter"), true);
  assert.equal(ok.released(), 1);

  for (const harness of [
    createStartupHarness({ pgaudit: "on" }),
    createStartupHarness({ pgaudit: "" }),
    createStartupHarness({ pgauditRows: [] }),
    createStartupHarness({ pgauditRows: [{ "pgaudit.log_parameter": "off", extra: true }] })
  ]) {
    await assert.rejects(
      () =>
        assertMaintenanceStartupChecks({
          pool: harness.pool,
          keys: harness.keys,
          evidenceVerificationKeyId: EVIDENCE_KID,
          redis: harness.redis
        }),
      /pgaudit\.log_parameter=off/
    );
    assert.equal(harness.released(), 1);
  }

  const badPing = createStartupHarness();
  await assert.rejects(
    () =>
      assertMaintenanceStartupChecks({
        pool: badPing.pool,
        keys: badPing.keys,
        evidenceVerificationKeyId: EVIDENCE_KID,
        redis: { async ping() { return "NOPE"; } }
      }),
    /Redis ping failed/
  );
});

test("reconciliation decisions derive only from authoritative disposition state with bounded backoff", () => {
  assert.equal(computeRetryDelayMs(1, 1000, 5000), 1000);
  assert.equal(computeRetryDelayMs(2, 1000, 5000), 2000);
  assert.equal(computeRetryDelayMs(3, 1000, 5000), 4000);
  assert.equal(computeRetryDelayMs(4, 1000, 5000), 5000);
  assert.equal(computeRetryDelayMs(10, 1000, 5000), 5000);
  assert.equal(computeRetryDelayMs(0, 1000, 5000), 1000);

  const nowMs = Date.parse("2026-12-26T10:00:00.000Z");
  const base = {
    schoolId: UUID_SCHOOL,
    pepperVersion: 1,
    dispositionOperationId: UUID_OPERATION,
    kmsKeyArn: KMS_KEY_ARN,
    dispositionState: "DISPOSITION_ELIGIBLE",
    legalHoldCancellationRequired: false,
    kmsDeletionEffectiveAt: null
  };
  assert.equal(
    chooseReconciliationOperation({ ...base, originalOperationType: "SCHEDULE_KEY_DELETION" }, nowMs),
    "SCHEDULE_KEY_DELETION"
  );
  assert.equal(
    chooseReconciliationOperation({ ...base, originalOperationType: "CANCEL_KEY_DELETION" }, nowMs),
    null
  );

  const scheduled = {
    ...base,
    dispositionState: "KMS_DELETION_SCHEDULED",
    kmsDeletionEffectiveAt: new Date(nowMs + 60_000).toISOString()
  };
  assert.equal(chooseReconciliationOperation(scheduled, nowMs), null);
  assert.equal(
    chooseReconciliationOperation({ ...scheduled, legalHoldCancellationRequired: true }, nowMs),
    "CANCEL_KEY_DELETION"
  );
  const pastEffective = {
    ...scheduled,
    kmsDeletionEffectiveAt: new Date(nowMs - 1000).toISOString()
  };
  assert.equal(chooseReconciliationOperation(pastEffective, nowMs), "CONFIRM_KEY_DESTROYED");
  assert.equal(
    chooseReconciliationOperation({ ...pastEffective, legalHoldCancellationRequired: true }, nowMs),
    "CANCEL_FAILED_KEY_DESTROYED"
  );
  assert.equal(
    chooseReconciliationOperation({ ...scheduled, kmsDeletionEffectiveAt: null }, nowMs),
    null
  );
  assert.equal(
    chooseReconciliationOperation({ ...base, dispositionState: "ACTIVE" }, nowMs),
    null
  );
  assert.equal(
    chooseReconciliationOperation(
      { ...base, dispositionState: "KMS_DELETION_SCHEDULED", kmsDeletionEffectiveAt: "invalid" },
      nowMs
    ),
    null
  );
});
