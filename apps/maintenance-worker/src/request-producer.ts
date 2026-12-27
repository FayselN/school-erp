// Builds canonical kmsreq.v1 requests with a unique UUIDv7 requestId and signs
// them via the local KMS adapter. Retries/reconciliation must always create a
// fresh requestId (never reuse an existing envelope/requestId).
import crypto from "node:crypto";
import type { KmsProviderAdapter } from "@platform/kms-adapter";
import {
  buildRequestEnvelope,
  encodePayloadB64,
  validateRequestPayload,
  UUID_V7_PATTERN,
  type KmsOperationType,
  type KmsRequestPayload
} from "@platform/jcs-vectors/envelope";

export const REQUEST_MAX_LIFETIME_SECONDS = 300;
export const DEFAULT_REQUEST_LIFETIME_SECONDS = 240;

export class RequestProducerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RequestProducerError";
  }
}

export function generateUuidV7(nowMs = Date.now()): string {
  const bytes = crypto.randomBytes(16);
  const ts = BigInt(nowMs);
  bytes[0] = Number((ts >> 40n) & 0xffn);
  bytes[1] = Number((ts >> 32n) & 0xffn);
  bytes[2] = Number((ts >> 24n) & 0xffn);
  bytes[3] = Number((ts >> 16n) & 0xffn);
  bytes[4] = Number((ts >> 8n) & 0xffn);
  bytes[5] = Number(ts & 0xffn);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface RequestOperationFields {
  readonly operationType: KmsOperationType;
  readonly schoolId: string;
  readonly pepperVersion: number;
  readonly kmsKeyArn: string;
  readonly dispositionOperationId: string;
}

export interface ProduceRequestArgs extends RequestOperationFields {
  readonly adapter: KmsProviderAdapter;
  readonly signingKeyId: string;
  readonly nowMs?: number;
  readonly lifetimeSeconds?: number;
  readonly requestId?: string;
}

export interface ProducedKmsRequest {
  readonly envelope: string;
  readonly payload: KmsRequestPayload;
  readonly payloadB64: string;
}

export async function produceSignedKmsRequest(
  args: ProduceRequestArgs
): Promise<ProducedKmsRequest> {
  const now = args.nowMs ?? Date.now();
  const lifetimeSeconds = args.lifetimeSeconds ?? DEFAULT_REQUEST_LIFETIME_SECONDS;
  if (
    !Number.isInteger(lifetimeSeconds) ||
    lifetimeSeconds < 1 ||
    lifetimeSeconds > REQUEST_MAX_LIFETIME_SECONDS
  ) {
    throw new RequestProducerError(
      `Request lifetime must be an integer between 1 and ${REQUEST_MAX_LIFETIME_SECONDS} seconds`
    );
  }
  const requestId = args.requestId ?? generateUuidV7(now);
  if (!UUID_V7_PATTERN.test(requestId)) {
    throw new RequestProducerError("requestId must be a canonical lowercase UUIDv7");
  }
  if (!Number.isFinite(now)) {
    throw new RequestProducerError("nowMs must be finite");
  }
  const issuedAt = new Date(now).toISOString();
  const expiresAt = new Date(now + lifetimeSeconds * 1000).toISOString();
  const payload = validateRequestPayload({
    operationType: args.operationType,
    schoolId: args.schoolId,
    pepperVersion: args.pepperVersion,
    kmsKeyArn: args.kmsKeyArn,
    dispositionOperationId: args.dispositionOperationId,
    requestId,
    issuedAt,
    expiresAt
  });
  const { payloadB64 } = encodePayloadB64(payload);
  const signingInput = `kmsreq.v1.${args.signingKeyId}.${payloadB64}`;
  const signed = await args.adapter.sign({
    keyId: args.signingKeyId,
    messageBase64: Buffer.from(signingInput, "utf8").toString("base64"),
    messageType: "RAW"
  });
  if (signed.kid !== args.signingKeyId) {
    throw new RequestProducerError("Sign response kid does not match maintenance signing key ID");
  }
  if (signed.algorithm !== "Ed25519") {
    throw new RequestProducerError("Unexpected request signing algorithm");
  }
  const signatureBytes = Buffer.from(signed.signatureBase64, "base64");
  if (
    signatureBytes.length !== 64 ||
    signatureBytes.toString("base64") !== signed.signatureBase64
  ) {
    throw new RequestProducerError("Invalid Ed25519 signature returned by KMS");
  }
  const built = buildRequestEnvelope({
    kid: args.signingKeyId,
    payload,
    signatureHex: signatureBytes.toString("hex")
  });
  return { envelope: built.envelope, payload, payloadB64: built.payloadB64 };
}

export interface KmsRequestQueue {
  add(
    name: string,
    data: { envelope: string },
    options: { attempts: number; removeOnComplete: number; removeOnFail: number }
  ): Promise<unknown>;
}

export async function enqueueKmsRequest(
  queue: KmsRequestQueue,
  request: ProducedKmsRequest
): Promise<void> {
  await queue.add(
    "kms-request",
    { envelope: request.envelope },
    { attempts: 1, removeOnComplete: 1000, removeOnFail: 1000 }
  );
}
