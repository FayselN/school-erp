import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { parseFaultMode } from "../../../infra/kms-local/faults.mjs";
import { requestJson, signViaKms, startKmsTestServer } from "./test-helpers.mjs";

test("Sign produces real Ed25519 signatures that reject altered message/key/signature", async () => {
  const kms = await startKmsTestServer();
  try {
    const evidenceKeyId = kms.keyIdFor("kms-evidence-signing");
    const maintenanceKeyId = kms.keyIdFor("maintenance-request-signing");
    const message = Buffer.from("synthetic-signing-message-0123456789");
    const res = await signViaKms({
      baseUrl: kms.baseUrl,
      token: kms.tokens.kmsWorker,
      keyId: evidenceKeyId,
      messageBytes: message
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.algorithm, "Ed25519");
    assert.equal(res.json.keyId, evidenceKeyId);
    assert.equal(res.json.kid, evidenceKeyId);
    assert.match(res.json.keyArn, /^arn:local-kms:local-dev-only:key\/local-/);
    assert.match(res.json.awsRequestId, /^local-aws-/);
    const sig = Buffer.from(res.json.signatureBase64, "base64");
    assert.equal(sig.length, 64);
    assert.equal(sig.toString("base64"), res.json.signatureBase64);

    const evidenceKey = kms.keyManager.getKey(evidenceKeyId);
    const maintenanceKey = kms.keyManager.getKey(maintenanceKeyId);
    const evidencePublic = crypto.createPublicKey(evidenceKey.publicKeyPem);
    const maintenancePublic = crypto.createPublicKey(maintenanceKey.publicKeyPem);
    assert.equal(crypto.verify(null, message, evidencePublic, sig), true);
    assert.equal(crypto.verify(null, Buffer.from("altered-message"), evidencePublic, sig), false);
    assert.equal(crypto.verify(null, message, maintenancePublic, sig), false);
    const badSig = Buffer.from(sig);
    badSig[0] ^= 0xff;
    assert.equal(crypto.verify(null, message, evidencePublic, badSig), false);
    assert.equal(JSON.stringify(res.json).includes("private"), false);
  } finally {
    await kms.close();
  }
});

test("strict JSON, base64, size and messageType validation", async () => {
  const kms = await startKmsTestServer();
  try {
    const keyId = kms.keyIdFor("kms-evidence-signing");
    const token = kms.tokens.kmsWorker;
    const route = `/v1/keys/${keyId}/sign`;

    const missingContentType = await fetch(`${kms.baseUrl}${route}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ messageBase64: "QQ==", messageType: "RAW" })
    });
    assert.equal(missingContentType.status, 400);

    const malformed = await requestJson(kms.baseUrl, "POST", route, {
      token,
      body: "{not-json"
    });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.json.errorCode, "KMS_INVALID_REQUEST");

    const arrayBody = await requestJson(kms.baseUrl, "POST", route, {
      token,
      body: "[]"
    });
    assert.equal(arrayBody.status, 400);

    const unknownField = await requestJson(kms.baseUrl, "POST", route, {
      token,
      body: { messageBase64: "QQ==", messageType: "RAW", extra: true }
    });
    assert.equal(unknownField.status, 400);

    const missingField = await requestJson(kms.baseUrl, "POST", route, {
      token,
      body: { messageBase64: "QQ==" }
    });
    assert.equal(missingField.status, 400);

    const wrongType = await requestJson(kms.baseUrl, "POST", route, {
      token,
      body: { messageBase64: "QQ==", messageType: "DIGEST" }
    });
    assert.equal(wrongType.status, 400);

    for (const badBase64 of ["", "QQ", "QQ===", "Q Q==", "!!!!", "AB=="]) {
      const res = await requestJson(kms.baseUrl, "POST", route, {
        token,
        body: { messageBase64: badBase64, messageType: "RAW" }
      });
      assert.equal(res.status, 400, badBase64);
    }

    const oversizedMessage = Buffer.alloc(65537, 0x41).toString("base64");
    const tooBig = await requestJson(kms.baseUrl, "POST", route, {
      token,
      body: { messageBase64: oversizedMessage, messageType: "RAW" }
    });
    assert.equal(tooBig.status, 400);

    const maxMessage = Buffer.alloc(65536, 0x41).toString("base64");
    const atLimit = await requestJson(kms.baseUrl, "POST", route, {
      token,
      body: { messageBase64: maxMessage, messageType: "RAW" }
    });
    assert.equal(atLimit.status, 200);

    const unknownRoute = await requestJson(kms.baseUrl, "POST", "/v1/unknown", {
      token,
      body: {}
    });
    assert.equal(unknownRoute.status, 400);
    const wrongMethod = await requestJson(kms.baseUrl, "GET", route, { token });
    assert.equal(wrongMethod.status, 405);
  } finally {
    await kms.close();
  }
});

test("DescribeKey returns metadata only and lifecycle transitions are enforced", async () => {
  let nowMs = Date.parse("2026-12-26T12:00:00.000Z");
  const now = () => nowMs;
  const kms = await startKmsTestServer({ now });
  try {
    const targetKey = kms.keyIdFor("tenant-closure-target");
    const token = kms.tokens.kmsWorker;

    const described = await requestJson(kms.baseUrl, "POST", `/v1/keys/${targetKey}/describe`, {
      token,
      body: {}
    });
    assert.equal(described.status, 200);
    assert.equal(described.json.state, "ENABLED");
    assert.equal(described.json.keyPurpose, "tenant-closure-target");
    assert.equal(described.json.keyUsage, "SIMULATED_LIFECYCLE_ONLY");
    assert.equal(described.json.deletionScheduledAt, null);
    assert.equal(described.json.deletionEffectiveAt, null);
    assert.equal(JSON.stringify(described.json).includes("private"), false);

    for (const badDelay of [0, -1, 1.5, "60", 2592001]) {
      const res = await requestJson(
        kms.baseUrl,
        "POST",
        `/v1/keys/${targetKey}/schedule-deletion`,
        { token, body: { deletionDelaySeconds: badDelay } }
      );
      assert.equal(res.status, 400, String(badDelay));
    }
    const badTimestamp = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/schedule-deletion`,
      { token, body: { scheduledAt: "2026-12-26T12:00:00Z" } }
    );
    assert.equal(badTimestamp.status, 400);
    assert.equal(badTimestamp.json.errorCode, "KMS_INVALID_REQUEST");
    // Any client-supplied scheduledAt (past, present, future, or well-formed)
    // is rejected: deletion timing is server-authoritative.
    for (const scheduledAt of [
      "2020-01-01T00:00:00.000Z",
      "2026-12-26T12:00:00.000Z",
      "2030-01-01T00:00:00.000Z"
    ]) {
      const rejected = await requestJson(
        kms.baseUrl,
        "POST",
        `/v1/keys/${targetKey}/schedule-deletion`,
        { token, body: { scheduledAt } }
      );
      assert.equal(rejected.status, 400, scheduledAt);
      assert.equal(rejected.json.errorCode, "KMS_INVALID_REQUEST");
    }

    const cancelWhileEnabled = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/cancel-deletion`,
      { token, body: {} }
    );
    assert.equal(cancelWhileEnabled.status, 409);
    assert.equal(cancelWhileEnabled.json.errorCode, "KMS_INVALID_KEY_STATE");

    const schedule = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/schedule-deletion`,
      { token, body: { deletionDelaySeconds: 60 } }
    );
    assert.equal(schedule.status, 200);
    assert.equal(schedule.json.state, "PENDING_DELETION");
    assert.equal(schedule.json.deletionScheduledAt, "2026-12-26T12:00:00.000Z");
    assert.equal(schedule.json.deletionEffectiveAt, "2026-12-26T12:01:00.000Z");

    const duplicateSchedule = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/schedule-deletion`,
      { token, body: { deletionDelaySeconds: 60 } }
    );
    assert.equal(duplicateSchedule.status, 409);

    const signWhilePending = await signViaKms({
      baseUrl: kms.baseUrl,
      token: kms.tokens.kmsWorker,
      keyId: kms.keyIdFor("kms-evidence-signing"),
      messageBytes: Buffer.from("ok")
    });
    assert.equal(signWhilePending.status, 200);
    const targetSign = await signViaKms({
      baseUrl: kms.baseUrl,
      token,
      keyId: targetKey,
      messageBytes: Buffer.from("denied-purpose")
    });
    assert.equal(targetSign.status, 403);

    const cancel = await requestJson(kms.baseUrl, "POST", `/v1/keys/${targetKey}/cancel-deletion`, {
      token,
      body: {}
    });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.json.state, "ENABLED");
    assert.equal(cancel.json.deletionEffectiveAt, null);

    const scheduleAgain = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/schedule-deletion`,
      { token, body: { deletionDelaySeconds: 30 } }
    );
    assert.equal(scheduleAgain.status, 200);
    assert.equal(scheduleAgain.json.deletionScheduledAt, "2026-12-26T12:00:00.000Z");
    assert.equal(scheduleAgain.json.deletionEffectiveAt, "2026-12-26T12:00:30.000Z");

    // Before effective time the key is still pending.
    nowMs = Date.parse("2026-12-26T12:00:29.999Z");
    const beforeEffective = await requestJson(kms.baseUrl, "POST", `/v1/keys/${targetKey}/describe`, {
      token,
      body: {}
    });
    assert.equal(beforeEffective.json.state, "PENDING_DELETION");

    // At/after effective time lazy refresh transitions to DESTROYED.
    nowMs = Date.parse("2026-12-26T12:00:30.000Z");
    const destroyed = await requestJson(kms.baseUrl, "POST", `/v1/keys/${targetKey}/describe`, {
      token,
      body: {}
    });
    assert.equal(destroyed.status, 200);
    assert.equal(destroyed.json.state, "DESTROYED");

    for (const [method, route, body] of [
      ["POST", "describe", {}],
      ["POST", "schedule-deletion", { deletionDelaySeconds: 30 }],
      ["POST", "cancel-deletion", {}]
    ]) {
      if (route === "describe") continue;
      const res = await requestJson(kms.baseUrl, method, `/v1/keys/${targetKey}/${route}`, {
        token,
        body
      });
      assert.equal(res.status, 410, route);
      assert.equal(res.json.errorCode, "KMS_KEY_ALREADY_DELETED");
    }
    // kms-worker is never authorized GetPublicKey on tenant-closure-target;
    // deny wrong-purpose access before any destroyed-state disclosure.
    const publicAfterDestroy = await requestJson(
      kms.baseUrl,
      "GET",
      `/v1/keys/${targetKey}/public-key`,
      { token }
    );
    assert.equal(publicAfterDestroy.status, 403);
    assert.equal(publicAfterDestroy.json.errorCode, "KMS_ACCESS_DENIED");

    const pendingKey = kms.keyIdFor("tenant-closure-target", 1);
    const schedulePending = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${pendingKey}/schedule-deletion`,
      { token, body: { deletionDelaySeconds: 10 } }
    );
    assert.equal(schedulePending.status, 200);
    assert.equal(schedulePending.json.deletionEffectiveAt, "2026-12-26T12:00:40.000Z");
    nowMs = Date.parse("2026-12-26T12:00:40.000Z");
    const cancelAfterEffective = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${pendingKey}/cancel-deletion`,
      { token, body: {} }
    );
    assert.equal(cancelAfterEffective.status, 410);
  } finally {
    await kms.close();
  }
});

test("deletion delay defaults to 604800s server-side and is configurable within bounds", async () => {
  const fixedNow = Date.parse("2026-12-26T12:00:00.000Z");
  const defaultServer = await startKmsTestServer({ now: () => fixedNow });
  try {
    const targetKey = defaultServer.keyIdFor("tenant-closure-target");
    const res = await requestJson(
      defaultServer.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/schedule-deletion`,
      { token: defaultServer.tokens.kmsWorker, body: {} }
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.deletionScheduledAt, "2026-12-26T12:00:00.000Z");
    assert.equal(res.json.deletionEffectiveAt, "2027-01-02T12:00:00.000Z");
  } finally {
    await defaultServer.close();
  }

  const configuredServer = await startKmsTestServer({
    now: () => fixedNow,
    extra: { KMS_LOCAL_DELETION_DELAY_SECONDS: "120" }
  });
  try {
    const targetKey = configuredServer.keyIdFor("tenant-closure-target");
    const res = await requestJson(
      configuredServer.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/schedule-deletion`,
      { token: configuredServer.tokens.kmsWorker, body: {} }
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.deletionEffectiveAt, "2026-12-26T12:02:00.000Z");
  } finally {
    await configuredServer.close();
  }
});

test("fault injection is disabled by default and maps documented modes only in local env", async () => {
  assert.equal(parseFaultMode({ KMS_ENV: "local-dev-only" }), "none");
  assert.throws(() => parseFaultMode({ KMS_ENV: "production" }));
  assert.throws(() => parseFaultMode({ KMS_ENV: "local-dev-only", KMS_LOCAL_FAULT_MODE: "boom" }));

  const kms = await startKmsTestServer();
  try {
    const res = await signViaKms({
      baseUrl: kms.baseUrl,
      token: kms.tokens.kmsWorker,
      keyId: kms.keyIdFor("kms-evidence-signing"),
      messageBytes: Buffer.from("no-fault")
    });
    assert.equal(res.status, 200);
  } finally {
    await kms.close();
  }

  const throttled = await startKmsTestServer({ faultMode: "throttled" });
  try {
    const res = await signViaKms({
      baseUrl: throttled.baseUrl,
      token: throttled.tokens.kmsWorker,
      keyId: throttled.keyIdFor("kms-evidence-signing"),
      messageBytes: Buffer.from("fault")
    });
    assert.equal(res.status, 429);
    assert.equal(res.json.errorCode, "KMS_THROTTLED");
    assert.equal(res.json.retryable, true);
  } finally {
    await throttled.close();
  }

  const unavailable = await startKmsTestServer({ faultMode: "unavailable" });
  try {
    const res = await signViaKms({
      baseUrl: unavailable.baseUrl,
      token: unavailable.tokens.kmsWorker,
      keyId: unavailable.keyIdFor("kms-evidence-signing"),
      messageBytes: Buffer.from("fault")
    });
    assert.equal(res.status, 503);
    assert.equal(res.json.errorCode, "KMS_UNAVAILABLE");
    assert.equal(res.json.retryable, true);
  } finally {
    await unavailable.close();
  }

  const alreadyDeleted = await startKmsTestServer({ faultMode: "key_already_deleted" });
  try {
    const targetKey = alreadyDeleted.keyIdFor("tenant-closure-target");
    const token = alreadyDeleted.tokens.kmsWorker;
    const schedule = await requestJson(
      alreadyDeleted.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/schedule-deletion`,
      { token, body: { deletionDelaySeconds: 30 } }
    );
    assert.equal(schedule.status, 410);
    assert.equal(schedule.json.errorCode, "KMS_KEY_ALREADY_DELETED");
    const describe = await requestJson(
      alreadyDeleted.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/describe`,
      { token, body: {} }
    );
    assert.equal(describe.status, 200);
  } finally {
    await alreadyDeleted.close();
  }
});
