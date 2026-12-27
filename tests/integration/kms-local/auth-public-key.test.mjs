import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { requestJson, signViaKms, startKmsTestServer } from "./test-helpers.mjs";

test("missing, malformed and unknown bearer tokens fail 401 with generic error", async () => {
  const kms = await startKmsTestServer();
  try {
    const keyId = kms.keyIdFor("kms-evidence-signing");
    for (const token of [undefined, "", "short", "unknown-token-value", `${kms.tokens.maintenance} extra`]) {
      const res = await requestJson(kms.baseUrl, "POST", `/v1/keys/${keyId}/describe`, {
        token,
        body: {}
      });
      assert.equal(res.status, 401, String(token));
      assert.equal(res.json.errorCode, "KMS_ACCESS_DENIED");
      assert.equal(res.json.message.includes("token"), true);
    }
    const malformedHeader = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${keyId}/describe`,
      { body: {}, headers: { Authorization: "Basic abc" } }
    );
    assert.equal(malformedHeader.status, 401);
  } finally {
    await kms.close();
  }
});

test("maintenance-worker allowlist is limited to request Sign and evidence GetPublicKey", async () => {
  const kms = await startKmsTestServer();
  try {
    const maintenanceKey = kms.keyIdFor("maintenance-request-signing");
    const evidenceKey = kms.keyIdFor("kms-evidence-signing");
    const targetKey = kms.keyIdFor("tenant-closure-target");
    const token = kms.tokens.maintenance;

    const signOk = await signViaKms({
      baseUrl: kms.baseUrl,
      token,
      keyId: maintenanceKey,
      messageBytes: Buffer.from("synthetic-request")
    });
    assert.equal(signOk.status, 200);

    const evidenceSign = await signViaKms({
      baseUrl: kms.baseUrl,
      token,
      keyId: evidenceKey,
      messageBytes: Buffer.from("synthetic-evidence")
    });
    assert.equal(evidenceSign.status, 403);
    assert.equal(evidenceSign.json.errorCode, "KMS_ACCESS_DENIED");
    assert.equal(evidenceSign.json.message, "KMS access denied");

    const targetSign = await signViaKms({
      baseUrl: kms.baseUrl,
      token,
      keyId: targetKey,
      messageBytes: Buffer.from("synthetic-target")
    });
    assert.equal(targetSign.status, 403);
    assert.equal(targetSign.json.message, "KMS access denied");

    const ownPublicKey = await requestJson(
      kms.baseUrl,
      "GET",
      `/v1/keys/${maintenanceKey}/public-key`,
      { token }
    );
    assert.equal(ownPublicKey.status, 403);

    const evidencePublicKey = await requestJson(
      kms.baseUrl,
      "GET",
      `/v1/keys/${evidenceKey}/public-key`,
      { token }
    );
    assert.equal(evidencePublicKey.status, 200);

    const targetPublicKey = await requestJson(
      kms.baseUrl,
      "GET",
      `/v1/keys/${targetKey}/public-key`,
      { token }
    );
    assert.equal(targetPublicKey.status, 403);

    for (const route of [
      "describe",
      "schedule-deletion",
      "cancel-deletion"
    ]) {
      const res = await requestJson(kms.baseUrl, "POST", `/v1/keys/${targetKey}/${route}`, {
        token,
        body: route === "schedule-deletion" ? { deletionDelaySeconds: 60 } : {}
      });
      assert.equal(res.status, 403, route);
      assert.equal(res.json.errorCode, "KMS_ACCESS_DENIED");
    }
    // Denied lifecycle access caused no state change.
    const describeAfter = await requestJson(kms.baseUrl, "POST", `/v1/keys/${targetKey}/describe`, {
      token: kms.tokens.kmsWorker,
      body: {}
    });
    assert.equal(describeAfter.status, 200);
    assert.equal(describeAfter.json.state, "ENABLED");
  } finally {
    await kms.close();
  }
});

test("kms-worker allowlist permits evidence Sign and target lifecycle only", async () => {
  const kms = await startKmsTestServer();
  try {
    const maintenanceKey = kms.keyIdFor("maintenance-request-signing");
    const evidenceKey = kms.keyIdFor("kms-evidence-signing");
    const targetKey = kms.keyIdFor("tenant-closure-target");
    const token = kms.tokens.kmsWorker;

    const evidenceSign = await signViaKms({
      baseUrl: kms.baseUrl,
      token,
      keyId: evidenceKey,
      messageBytes: Buffer.from("synthetic-evidence")
    });
    assert.equal(evidenceSign.status, 200);

    for (const forbiddenKey of [maintenanceKey, targetKey]) {
      const res = await signViaKms({
        baseUrl: kms.baseUrl,
        token,
        keyId: forbiddenKey,
        messageBytes: Buffer.from("synthetic-message")
      });
      assert.equal(res.status, 403, forbiddenKey);
    }

    for (const allowedPublic of [maintenanceKey, evidenceKey]) {
      const res = await requestJson(kms.baseUrl, "GET", `/v1/keys/${allowedPublic}/public-key`, {
        token
      });
      assert.equal(res.status, 200, allowedPublic);
    }
    const targetPublic = await requestJson(kms.baseUrl, "GET", `/v1/keys/${targetKey}/public-key`, {
      token
    });
    assert.equal(targetPublic.status, 403);

    const describeTarget = await requestJson(kms.baseUrl, "POST", `/v1/keys/${targetKey}/describe`, {
      token,
      body: {}
    });
    assert.equal(describeTarget.status, 200);
    assert.equal(describeTarget.json.state, "ENABLED");

    const describeEvidence = await requestJson(kms.baseUrl, "POST", `/v1/keys/${evidenceKey}/describe`, {
      token,
      body: {}
    });
    assert.equal(describeEvidence.status, 200);

    const describeMaintenance = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${maintenanceKey}/describe`,
      { token, body: {} }
    );
    assert.equal(describeMaintenance.status, 403);

    const scheduleEvidence = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${evidenceKey}/schedule-deletion`,
      { token, body: { deletionDelaySeconds: 60 } }
    );
    assert.equal(scheduleEvidence.status, 403);

    const scheduleTarget = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/schedule-deletion`,
      { token, body: { deletionDelaySeconds: 60 } }
    );
    assert.equal(scheduleTarget.status, 200);
    assert.equal(scheduleTarget.json.state, "PENDING_DELETION");

    const cancelTarget = await requestJson(
      kms.baseUrl,
      "POST",
      `/v1/keys/${targetKey}/cancel-deletion`,
      { token, body: {} }
    );
    assert.equal(cancelTarget.status, 200);
    assert.equal(cancelTarget.json.state, "ENABLED");
  } finally {
    await kms.close();
  }
});

test("GetPublicKey returns only 32-byte public material and verifies real signatures", async () => {
  const kms = await startKmsTestServer();
  try {
    const evidenceKeyId = kms.keyIdFor("kms-evidence-signing");
    const pubRes = await requestJson(kms.baseUrl, "GET", `/v1/keys/${evidenceKeyId}/public-key`, {
      token: kms.tokens.maintenance
    });
    assert.equal(pubRes.status, 200);
    assert.deepEqual(
      Object.keys(pubRes.json).sort(),
      ["algorithm", "keyId", "kid", "publicKeyBase64", "publicKeyPem", "state"]
    );
    assert.equal(pubRes.json.algorithm, "Ed25519");
    assert.equal(pubRes.json.keyId, evidenceKeyId);
    assert.equal(pubRes.json.kid, evidenceKeyId);
    assert.equal(pubRes.json.state, "ENABLED");
    assert.equal(pubRes.json.publicKeyBase64.length, 44);
    const raw = Buffer.from(pubRes.json.publicKeyBase64, "base64");
    assert.equal(raw.length, 32);
    assert.match(pubRes.json.publicKeyPem, /-----BEGIN PUBLIC KEY-----/);
    const serialized = JSON.stringify(pubRes.json);
    assert.equal(/private|seed/i.test(serialized), false);

    const message = Buffer.from("synthetic-message-for-public-key-verification");
    const signRes = await signViaKms({
      baseUrl: kms.baseUrl,
      token: kms.tokens.kmsWorker,
      keyId: evidenceKeyId,
      messageBytes: message
    });
    assert.equal(signRes.status, 200);
    const sig = Buffer.from(signRes.json.signatureBase64, "base64");
    assert.equal(sig.length, 64);
    const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), raw]);
    const keyObject = crypto.createPublicKey({ key: spki, format: "der", type: "spki" });
    assert.equal(crypto.verify(null, message, keyObject, sig), true);
    assert.equal(crypto.verify(null, Buffer.from("altered"), keyObject, sig), false);
  } finally {
    await kms.close();
  }
});

test("wrong-purpose and unknown key errors are uniform generic 403 without state side effects", async () => {
  const kms = await startKmsTestServer();
  try {
    const targetKey = kms.keyIdFor("tenant-closure-target");
    const unknownKey = "local-00000000-0000-7000-8000-000000000000";

    const wrongPurpose = await signViaKms({
      baseUrl: kms.baseUrl,
      token: kms.tokens.maintenance,
      keyId: targetKey,
      messageBytes: Buffer.from("denied")
    });
    assert.equal(wrongPurpose.status, 403);
    assert.equal(wrongPurpose.json.errorCode, "KMS_ACCESS_DENIED");
    assert.equal(wrongPurpose.json.message, "KMS access denied");

    // DEC-03: unknown key and wrong-purpose key return the same 403 envelope
    // so key existence is not disclosed through a 404/403 status oracle.
    const unknown = await requestJson(kms.baseUrl, "POST", `/v1/keys/${unknownKey}/describe`, {
      token: kms.tokens.kmsWorker,
      body: {}
    });
    assert.equal(unknown.status, 403);
    assert.deepEqual(unknown.json, wrongPurpose.json);

    // Invalid key IDs fail validation before lookup.
    const invalid = await requestJson(kms.baseUrl, "POST", "/v1/keys/bad%20id/describe", {
      token: kms.tokens.kmsWorker,
      body: {}
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.errorCode, "KMS_INVALID_REQUEST");

    // Malformed percent-encoding is a 400, never an unhandled URIError/500.
    const malformedUri = await requestJson(
      kms.baseUrl,
      "POST",
      "/v1/keys/%E0%A4%A/describe",
      { token: kms.tokens.kmsWorker, body: {} }
    );
    assert.equal(malformedUri.status, 400);
    assert.equal(malformedUri.json.errorCode, "KMS_INVALID_REQUEST");

    const targetState = await requestJson(kms.baseUrl, "POST", `/v1/keys/${targetKey}/describe`, {
      token: kms.tokens.kmsWorker,
      body: {}
    });
    assert.equal(targetState.json.state, "ENABLED");
  } finally {
    await kms.close();
  }
});
