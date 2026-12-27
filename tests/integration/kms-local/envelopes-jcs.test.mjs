import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import {
  buildEvidenceEnvelope,
  buildRequestEnvelope,
  encodePayloadB64,
  parseEvidenceEnvelope,
  parseRequestEnvelope,
  signEd25519Bytes,
  validateEvidencePayload,
  validateFailurePayload,
  validateRequestPayload,
  verifyEd25519Signature,
  EnvelopeError
} from "../../../packages/jcs-vectors/src/envelope.ts";
import { canonicalizeJcs } from "../../../packages/jcs-vectors/src/jcs.ts";

const vectors = JSON.parse(
  fs.readFileSync(new URL("../../../packages/jcs-vectors/vectors/kms-envelopes.json", import.meta.url), "utf8")
);
const fixturePublicKeyRaw = Buffer.from(vectors.test_key.public_key_base64, "base64");

function makeKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const der = publicKey.export({ type: "spki", format: "der" });
  return { privateKey, publicKeyRaw: Buffer.from(der.subarray(der.length - 32)) };
}

test("deterministic kmsreq.v1 bytes match JCS request vector", () => {
  const payload = structuredClone(vectors.envelopes.request.payload);
  const reordered = {
    schoolId: payload.schoolId,
    requestId: payload.requestId,
    pepperVersion: payload.pepperVersion,
    operationType: payload.operationType,
    kmsKeyArn: payload.kmsKeyArn,
    issuedAt: payload.issuedAt,
    expiresAt: payload.expiresAt,
    dispositionOperationId: payload.dispositionOperationId
  };
  const expected = vectors.envelopes.request.canonical;
  assert.equal(canonicalizeJcs(payload), expected);
  assert.equal(canonicalizeJcs(reordered), expected);
  const encoded = encodePayloadB64(reordered);
  assert.equal(encoded.canonicalJson, expected);
  assert.equal(encoded.payloadB64, vectors.envelopes.request.payload_b64);
  assert.doesNotThrow(() => validateRequestPayload(payload));

  const parsed = parseRequestEnvelope(vectors.envelopes.request.envelope);
  assert.equal(parsed.signingInput, `kmsreq.v1.${vectors.test_key.kid}.${vectors.envelopes.request.payload_b64}`);
  assert.equal(
    verifyEd25519Signature({
      signingInput: parsed.signingInputBytes,
      signatureBytes: parsed.signatureBytes,
      publicKeyRaw: fixturePublicKeyRaw
    }),
    true
  );
});

test("deterministic v2 evidence bytes match JCS evidence vector", () => {
  const payload = structuredClone(vectors.envelopes.evidence.payload);
  const reordered = Object.fromEntries(Object.entries(payload).reverse());
  assert.equal(canonicalizeJcs(payload), vectors.envelopes.evidence.canonical);
  assert.equal(canonicalizeJcs(reordered), vectors.envelopes.evidence.canonical);
  assert.equal(encodePayloadB64(reordered).payloadB64, vectors.envelopes.evidence.payload_b64);
  assert.doesNotThrow(() => validateEvidencePayload(payload));
  const parsed = parseEvidenceEnvelope(vectors.envelopes.evidence.envelope);
  assert.equal(
    verifyEd25519Signature({
      signingInput: parsed.signingInputBytes,
      signatureBytes: parsed.signatureBytes,
      publicKeyRaw: fixturePublicKeyRaw
    }),
    true
  );
});

test("payload re-encoding invalidates the exact transmitted base64 signature", () => {
  const parsed = parseRequestEnvelope(vectors.envelopes.request.envelope);
  const pretty = Buffer.from(JSON.stringify(parsed.payload, null, 2), "utf8").toString("base64");
  const reordered = Buffer.from(
    JSON.stringify(Object.fromEntries(Object.entries(parsed.payload).reverse())),
    "utf8"
  ).toString("base64");
  assert.notEqual(pretty, parsed.payloadB64);
  assert.notEqual(reordered, parsed.payloadB64);
  for (const payloadB64 of [pretty, reordered]) {
    assert.equal(
      verifyEd25519Signature({
        signingInput: `kmsreq.v1.${parsed.kid}.${payloadB64}`,
        signatureBytes: parsed.signatureBytes,
        publicKeyRaw: fixturePublicKeyRaw
      }),
      false
    );
  }
  // Non-canonical base64 with whitespace is rejected before verification.
  const spaced = `${parsed.payloadB64.slice(0, 8)} ${parsed.payloadB64.slice(8)}`;
  assert.throws(() => parseRequestEnvelope(`kmsreq.v1.${parsed.kid}.${spaced}.${parsed.signatureHex}`), EnvelopeError);
});

test("prefix and purpose confusion is rejected by parsing, verification and schema", () => {
  const request = vectors.envelopes.request;
  const evidence = vectors.envelopes.evidence;

  // Request envelope cannot parse as v2 evidence envelope.
  assert.throws(() => parseEvidenceEnvelope(request.envelope), EnvelopeError);
  // Evidence envelope cannot parse as kmsreq.v1 request envelope.
  assert.throws(() => parseRequestEnvelope(evidence.envelope), EnvelopeError);
  // Changing prefix changes signed bytes so signature fails.
  const swapped = evidence.envelope.replace(/^v2\./, "kmsreq.v1.");
  const parsedSwapped = parseRequestEnvelope(swapped);
  assert.equal(
    verifyEd25519Signature({
      signingInput: parsedSwapped.signingInputBytes,
      signatureBytes: parsedSwapped.signatureBytes,
      publicKeyRaw: fixturePublicKeyRaw
    }),
    false
  );
  // Evidence payload cannot satisfy request schema and vice versa.
  assert.throws(() => validateRequestPayload(evidence.payload));
  assert.throws(() => validateEvidencePayload(request.payload));
});

test("failure and evidence schemas are strictly separated", () => {
  const evidence = structuredClone(vectors.envelopes.evidence.payload);
  const failure = structuredClone(vectors.envelopes.failure.payload);
  assert.doesNotThrow(() => validateFailurePayload(failure));
  assert.doesNotThrow(() => validateEvidencePayload(evidence));

  // Failure envelopes can never pass as DB evidence.
  assert.throws(() => validateEvidencePayload(failure), EnvelopeError);
  assert.throws(() => validateEvidencePayload({ ...evidence, responseStatus: "FAILED" }));
  assert.throws(() => validateEvidencePayload({ ...evidence, errorCode: "KMS_THROTTLED" }));
  assert.throws(() => validateEvidencePayload({ ...evidence, retryable: false }));
  // Evidence envelopes can never pass as worker failure responses.
  assert.throws(() => validateFailurePayload(evidence), EnvelopeError);
  assert.throws(() => validateFailurePayload({ ...failure, responseStatus: "SUCCEEDED" }));
  assert.throws(() => validateFailurePayload({ ...failure, schoolId: evidence.schoolId }));
  assert.throws(() => validateFailurePayload({ ...failure, awsRequestId: evidence.awsRequestId }));
  // Retryable must agree with errorCode classification.
  assert.throws(() =>
    validateFailurePayload({ ...failure, errorCode: "KMS_THROTTLED", retryable: false })
  );
  assert.throws(() =>
    validateFailurePayload({ ...failure, errorCode: "KMS_INVALID_REQUEST", retryable: true })
  );
  assert.doesNotThrow(() =>
    validateFailurePayload({ ...failure, errorCode: "KMS_THROTTLED", retryable: true })
  );
});

test("operation-specific evidence fields are exactly enforced", () => {
  const base = structuredClone(vectors.envelopes.evidence.payload);
  // SCHEDULE requires effectiveAt only.
  assert.doesNotThrow(() => validateEvidencePayload(base));
  assert.throws(() => validateEvidencePayload({ ...base, observedKeyState: "Deleted" }));
  const noEffective = { ...base };
  delete noEffective.effectiveAt;
  assert.throws(() => validateEvidencePayload(noEffective));

  // CANCEL requires neither effectiveAt nor observedKeyState.
  const cancel = { ...base, operationType: "CANCEL_KEY_DELETION" };
  delete cancel.effectiveAt;
  assert.doesNotThrow(() => validateEvidencePayload(cancel));
  assert.throws(() => validateEvidencePayload({ ...cancel, effectiveAt: base.effectiveAt }));
  assert.throws(() => validateEvidencePayload({ ...cancel, observedKeyState: "Deleted" }));

  // Destruction confirmations require observedKeyState only.
  for (const operationType of ["CONFIRM_KEY_DESTROYED", "CANCEL_FAILED_KEY_DESTROYED"]) {
    const destruction = { ...base, operationType, observedKeyState: "Deleted" };
    delete destruction.effectiveAt;
    assert.doesNotThrow(() => validateEvidencePayload(destruction));
    assert.doesNotThrow(() =>
      validateEvidencePayload({ ...destruction, observedKeyState: "NotFoundAfterScheduledEffectiveDate" })
    );
    assert.throws(() => validateEvidencePayload({ ...destruction, observedKeyState: "Pending" }));
    assert.throws(() => validateEvidencePayload({ ...destruction, effectiveAt: base.effectiveAt }));
    assert.throws(() => validateEvidencePayload({ ...destruction, observedKeyState: undefined }));
  }
});

test("UUIDv7 and timestamp validation reject alternate, uppercase and out-of-range forms", () => {
  const base = structuredClone(vectors.envelopes.request.payload);
  const invalidRequestIds = [
    base.requestId.toUpperCase(),
    `{${base.requestId}}`,
    `urn:uuid:${base.requestId}`,
    base.requestId.replace(/-/g, ""),
    // UUIDv4 shape is not allowed as requestId.
    "11111111-1111-4111-8111-111111111111"
  ];
  for (const requestId of invalidRequestIds) {
    assert.throws(() => validateRequestPayload({ ...base, requestId }), EnvelopeError, requestId);
  }
  const invalidTimestamps = [
    "2026-12-26T10:00:00Z",
    "2026-12-26T10:00:00.000+00:00",
    "2026-12-32T10:00:00.000Z",
    "not-a-timestamp"
  ];
  for (const issuedAt of invalidTimestamps) {
    assert.throws(() => validateRequestPayload({ ...base, issuedAt }), EnvelopeError, issuedAt);
  }
  assert.throws(() => validateRequestPayload({ ...base, expiresAt: base.issuedAt }));
  assert.throws(() =>
    validateRequestPayload({ ...base, expiresAt: "2026-12-26T10:05:00.001Z" })
  );
  assert.throws(() => validateRequestPayload({ ...base, pepperVersion: 0 }));
  assert.throws(() => validateRequestPayload({ ...base, pepperVersion: 32768 }));
  assert.throws(() => validateRequestPayload({ ...base, pepperVersion: 1.5 }));
  assert.throws(() =>
    validateRequestPayload({ ...base, kmsKeyArn: "arn:aws:kms:us-east-1:111122223333:key/abc" })
  );
});

test("signed request/evidence builders verify with real Ed25519 keys", () => {
  const { privateKey, publicKeyRaw } = makeKeyPair();
  const kid = "local-test-builder-kid";
  const payload = structuredClone(vectors.envelopes.request.payload);
  const { payloadB64 } = encodePayloadB64(payload);
  const signingInput = `kmsreq.v1.${kid}.${payloadB64}`;
  const sigHex = signEd25519Bytes(privateKey, signingInput);
  const built = buildRequestEnvelope({ kid, payload, signatureHex: sigHex });
  const parsed = parseRequestEnvelope(built.envelope);
  assert.equal(
    verifyEd25519Signature({
      signingInput: parsed.signingInputBytes,
      signatureBytes: parsed.signatureBytes,
      publicKeyRaw
    }),
    true
  );
  // Altered signature bytes fail.
  const badSig = Buffer.from(parsed.signatureBytes);
  badSig[0] ^= 0x01;
  assert.equal(
    verifyEd25519Signature({
      signingInput: parsed.signingInputBytes,
      signatureBytes: badSig,
      publicKeyRaw
    }),
    false
  );

  const evidencePayload = structuredClone(vectors.envelopes.evidence.payload);
  const evidenceB64 = encodePayloadB64(evidencePayload).payloadB64;
  const evidenceInput = `v2.${kid}.${evidenceB64}`;
  const evidenceBuilt = buildEvidenceEnvelope({
    kid,
    payload: evidencePayload,
    signatureHex: signEd25519Bytes(privateKey, evidenceInput)
  });
  const evidenceParsed = parseEvidenceEnvelope(evidenceBuilt.envelope);
  assert.equal(
    verifyEd25519Signature({
      signingInput: evidenceParsed.signingInputBytes,
      signatureBytes: evidenceParsed.signatureBytes,
      publicKeyRaw
    }),
    true
  );
});
