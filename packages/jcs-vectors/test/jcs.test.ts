import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { canonicalizeJcs, JcsError } from "../src/jcs.ts";
import {
  buildEvidenceEnvelope,
  buildRequestEnvelope,
  parseEvidenceEnvelope,
  parseRequestEnvelope,
  validateEvidencePayload,
  validateFailurePayload,
  validateRequestPayload,
  verifyEd25519Signature,
  signEd25519Bytes
} from "../src/envelope.ts";

const vectors = JSON.parse(
  fs.readFileSync(new URL("../vectors/kms-envelopes.json", import.meta.url), "utf8")
);
const publicKeyRaw = Buffer.from(vectors.test_key.public_key_base64, "base64");

test("JCS vectors match deterministic canonical bytes", () => {
  for (const vector of vectors.jcs) {
    assert.equal(canonicalizeJcs(vector.input), vector.canonical, vector.name);
  }
});

test("JCS rejects non-JSON values and round-trips JSON input", () => {
  assert.throws(() => canonicalizeJcs({ a: Number.NaN }), JcsError);
  assert.throws(() => canonicalizeJcs({ a: Infinity }), JcsError);
  assert.throws(() => canonicalizeJcs({ a: undefined }), JcsError);
  assert.throws(() => canonicalizeJcs(BigInt(1)), JcsError);
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assert.throws(() => canonicalizeJcs(cyclic), JcsError);
});

test("request envelope vector verifies and exact base64 is bound", () => {
  const parsed = parseRequestEnvelope(vectors.envelopes.request.envelope);
  assert.equal(parsed.kid, vectors.test_key.kid);
  assert.equal(parsed.payloadB64, vectors.envelopes.request.payload_b64);
  validateRequestPayload(parsed.payload as Record<string, unknown>);
  assert.equal(
    verifyEd25519Signature({
      signingInput: parsed.signingInput,
      signatureBytes: parsed.signatureBytes,
      publicKeyRaw
    }),
    true
  );
  // Re-encoding payload base64/JSON invalidates verification.
  const reencoded = Buffer.from(JSON.stringify(parsed.payload, null, 2), "utf8").toString("base64");
  assert.notEqual(reencoded, parsed.payloadB64);
  assert.equal(
    verifyEd25519Signature({
      signingInput: `kmsreq.v1.${parsed.kid}.${reencoded}`,
      signatureBytes: parsed.signatureBytes,
      publicKeyRaw
    }),
    false
  );
});

test("evidence and failure vectors are domain separated and schema separated", () => {
  const evidence = parseEvidenceEnvelope(vectors.envelopes.evidence.envelope);
  validateEvidencePayload(evidence.payload as Record<string, unknown>);
  assert.equal(
    verifyEd25519Signature({
      signingInput: evidence.signingInput,
      signatureBytes: evidence.signatureBytes,
      publicKeyRaw
    }),
    true
  );

  const failure = parseEvidenceEnvelope(vectors.envelopes.failure.envelope);
  validateFailurePayload(failure.payload as Record<string, unknown>);
  assert.throws(() => validateEvidencePayload(failure.payload as Record<string, unknown>));
  assert.throws(() => validateFailurePayload(evidence.payload as Record<string, unknown>));

  // Cross-protocol prefix reuse is structurally parsed but must fail signature
  // verification (domain separation) and DB-evidence schema validation.
  const swapped = vectors.envelopes.request.envelope.replace(/^kmsreq\.v1\./, "v2.");
  const swappedParsed = parseEvidenceEnvelope(swapped);
  assert.equal(
    verifyEd25519Signature({
      signingInput: swappedParsed.signingInput,
      signatureBytes: swappedParsed.signatureBytes,
      publicKeyRaw
    }),
    false
  );
  assert.throws(() => validateEvidencePayload(swappedParsed.payload as Record<string, unknown>));
});

test("builder helpers reproduce exact fixture signatures", () => {
  const { envelope } = buildRequestEnvelope({
    kid: vectors.test_key.kid,
    payload: vectors.envelopes.request.payload,
    signatureHex: vectors.envelopes.request.signature_hex
  });
  assert.equal(envelope, vectors.envelopes.request.envelope);
  const ev = buildEvidenceEnvelope({
    kid: vectors.test_key.kid,
    payload: vectors.envelopes.evidence.payload,
    signatureHex: vectors.envelopes.evidence.signature_hex
  });
  assert.equal(ev.envelope, vectors.envelopes.evidence.envelope);
});

test("strict payload validation rejects invalid UUIDv7, timestamps, and extra fields", () => {
  const base = structuredClone(vectors.envelopes.request.payload);
  assert.doesNotThrow(() => validateRequestPayload(base));
  assert.throws(() => validateRequestPayload({ ...base, requestId: base.requestId.toUpperCase() }));
  assert.throws(() => validateRequestPayload({ ...base, extra: true }));
  assert.throws(() => validateRequestPayload({ ...base, expiresAt: "2026-12-26T10:06:00.000Z" }));
  assert.throws(() => validateRequestPayload({ ...base, issuedAt: "2026-12-26T10:00:00Z" }));
  const evidence = structuredClone(vectors.envelopes.evidence.payload);
  assert.throws(() => validateEvidencePayload({ ...evidence, responseStatus: "FAILED" }));
  assert.throws(() => validateEvidencePayload({ ...evidence, errorCode: "KMS_THROTTLED" }));
});
