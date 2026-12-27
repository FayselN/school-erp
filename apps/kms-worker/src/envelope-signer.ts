// Build JCS payloads and sign via provider-neutral adapter. Emits separate
// PostgreSQL-verifiable v2 SUCCEEDED evidence and worker-facing FAILED
// failure envelopes; failure envelopes never include DB evidence fields.
import type { KmsProviderAdapter } from "@platform/kms-adapter";
import {
  encodePayloadB64,
  buildEvidenceEnvelope,
  validateEvidencePayload,
  validateFailurePayload,
  type DbEvidencePayload,
  type FailureEnvelopePayload,
  type KmsFailureErrorCode,
  type ObservedKeyState
} from "@platform/jcs-vectors/envelope";

export const EVIDENCE_SIGNING_PURPOSE = "kms-evidence-signing";

export interface SignedEnvelope {
  readonly envelope: string;
  readonly kid: string;
  readonly payloadB64: string;
  readonly signatureBase64: string;
}

async function signCanonicalPayload(args: {
  adapter: KmsProviderAdapter;
  keyId: string;
  payload: unknown;
}): Promise<SignedEnvelope> {
  const { payloadB64 } = encodePayloadB64(args.payload);
  const signingInput = Buffer.from(`v2.${args.keyId}.${payloadB64}`, "utf8");
  const signed = await args.adapter.sign({
    keyId: args.keyId,
    messageBase64: signingInput.toString("base64"),
    messageType: "RAW"
  });
  if (signed.kid !== args.keyId) {
    throw new Error("Sign response kid does not match configured evidence signing key ID");
  }
  if (signed.algorithm !== "Ed25519") throw new Error("Unexpected signing algorithm");
  const sigBytes = Buffer.from(signed.signatureBase64, "base64");
  if (sigBytes.length !== 64 || sigBytes.toString("base64") !== signed.signatureBase64) {
    throw new Error("Invalid Ed25519 signature returned by KMS");
  }
  const built = buildEvidenceEnvelope({
    kid: args.keyId,
    payload: args.payload,
    signatureHex: sigBytes.toString("hex")
  });
  return {
    envelope: built.envelope,
    kid: args.keyId,
    payloadB64: built.payloadB64,
    signatureBase64: signed.signatureBase64
  };
}

export interface SuccessEvidenceInput {
  readonly requestId: string;
  readonly dispositionOperationId: string;
  readonly operationType: DbEvidencePayload["operationType"];
  readonly schoolId: string;
  readonly pepperVersion: number;
  readonly kmsKeyArn: string;
  readonly awsRequestId: string;
  readonly issuedAt: string;
  readonly effectiveAt?: string;
  readonly observedKeyState?: ObservedKeyState;
}

export async function signSuccessEvidence(args: {
  adapter: KmsProviderAdapter;
  evidenceSigningKeyId: string;
  input: SuccessEvidenceInput;
}): Promise<{ envelope: string; payload: DbEvidencePayload }> {
  const payloadObject: Record<string, unknown> = {
    requestId: args.input.requestId,
    dispositionOperationId: args.input.dispositionOperationId,
    operationType: args.input.operationType,
    responseStatus: "SUCCEEDED",
    schoolId: args.input.schoolId,
    pepperVersion: args.input.pepperVersion,
    kmsKeyArn: args.input.kmsKeyArn,
    awsRequestId: args.input.awsRequestId,
    issuedAt: args.input.issuedAt
  };
  if (args.input.effectiveAt !== undefined) payloadObject.effectiveAt = args.input.effectiveAt;
  if (args.input.observedKeyState !== undefined) {
    payloadObject.observedKeyState = args.input.observedKeyState;
  }
  const payload = validateEvidencePayload(payloadObject);
  const signed = await signCanonicalPayload({
    adapter: args.adapter,
    keyId: args.evidenceSigningKeyId,
    payload
  });
  return { envelope: signed.envelope, payload };
}

export interface FailureInput {
  readonly requestId: string;
  readonly dispositionOperationId: string;
  readonly operationType: FailureEnvelopePayload["operationType"];
  readonly errorCode: KmsFailureErrorCode;
  readonly retryable: boolean;
  readonly issuedAt: string;
}

export async function signFailureResponse(args: {
  adapter: KmsProviderAdapter;
  evidenceSigningKeyId: string;
  input: FailureInput;
}): Promise<{ envelope: string; payload: FailureEnvelopePayload }> {
  const payload = validateFailurePayload({
    requestId: args.input.requestId,
    dispositionOperationId: args.input.dispositionOperationId,
    operationType: args.input.operationType,
    responseStatus: "FAILED",
    errorCode: args.input.errorCode,
    retryable: args.input.retryable,
    issuedAt: args.input.issuedAt
  });
  const signed = await signCanonicalPayload({
    adapter: args.adapter,
    keyId: args.evidenceSigningKeyId,
    payload
  });
  return { envelope: signed.envelope, payload };
}
