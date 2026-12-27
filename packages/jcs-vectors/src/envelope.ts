// Deterministic request/evidence/failure envelope helpers (CR-KMS-001/005).
// Request:  kmsreq.v1.<kid>.<payload_b64>.<sig_hex>
// Evidence: v2.<kid>.<payload_b64>.<sig_hex>
// Verifiers always verify the exact transmitted base64 payload string.
import crypto from "node:crypto";
import { canonicalizeJcs } from "./jcs.ts";

export const REQUEST_PREFIX = "kmsreq.v1.";
export const EVIDENCE_PREFIX = "v2.";
export const MAX_ENVELOPE_LENGTH = 70_000;
export const MAX_PAYLOAD_BYTES = 65_536;

export const OPERATION_TYPES = Object.freeze([
  "SCHEDULE_KEY_DELETION",
  "CANCEL_KEY_DELETION",
  "CONFIRM_KEY_DESTROYED",
  "CANCEL_FAILED_KEY_DESTROYED"
] as const);
export type KmsOperationType = (typeof OPERATION_TYPES)[number];

export const FAILURE_ERROR_CODES = Object.freeze([
  "KMS_THROTTLED",
  "KMS_KEY_ALREADY_DELETED",
  "KMS_ACCESS_DENIED",
  "KMS_INVALID_REQUEST",
  "KMS_INVALID_KEY_STATE",
  "KMS_KEY_NOT_FOUND",
  "KMS_UNAVAILABLE",
  "KMS_INTERNAL_ERROR"
] as const);
export type KmsFailureErrorCode = (typeof FAILURE_ERROR_CODES)[number];

export const RETRYABLE_ERROR_CODES = Object.freeze([
  "KMS_THROTTLED",
  "KMS_UNAVAILABLE"
] as const);

export const OBSERVED_KEY_STATES = Object.freeze([
  "Deleted",
  "NotFoundAfterScheduledEffectiveDate"
] as const);
export type ObservedKeyState = (typeof OBSERVED_KEY_STATES)[number];

export const KID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const LOCAL_ARN_PATTERN = /^arn:local-kms:local-dev-only:key\/[A-Za-z0-9._:-]{1,128}$/;
export const UTC_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export const STRICT_BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
export const LOWERCASE_HEX_128_PATTERN = /^[0-9a-f]{128}$/;

export class EnvelopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvelopeError";
  }
}

export interface ParsedEnvelope<TPayload> {
  readonly envelope: string;
  readonly prefix: string;
  readonly kid: string;
  readonly payloadB64: string;
  readonly signatureHex: string;
  readonly signatureBytes: Buffer;
  readonly signingInput: string;
  readonly signingInputBytes: Buffer;
  readonly payload: TPayload;
}

export function isValidTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !UTC_TIMESTAMP_PATTERN.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value;
}

export function encodePayloadB64(payload: unknown): { canonicalJson: string; payloadB64: string } {
  const canonicalJson = canonicalizeJcs(payload);
  const bytes = Buffer.from(canonicalJson, "utf8");
  if (bytes.length === 0 || bytes.length > MAX_PAYLOAD_BYTES) {
    throw new EnvelopeError("Payload exceeds approved envelope size bounds");
  }
  return { canonicalJson, payloadB64: bytes.toString("base64") };
}

export function signingInputFor(prefix: "request" | "evidence", kid: string, payloadB64: string): string {
  assertKid(kid);
  assertStrictBase64(payloadB64);
  return `${prefix === "request" ? REQUEST_PREFIX : EVIDENCE_PREFIX}${kid}.${payloadB64}`;
}

export function assertKid(kid: string): void {
  if (typeof kid !== "string" || !KID_PATTERN.test(kid)) {
    throw new EnvelopeError("Invalid envelope kid");
  }
}

export function assertStrictBase64(value: string): void {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length % 4 !== 0 ||
    !STRICT_BASE64_PATTERN.test(value) ||
    Buffer.from(value, "base64").toString("base64") !== value
  ) {
    throw new EnvelopeError("Payload must be canonical RFC 4648 base64 without whitespace");
  }
}

export function assertSignatureHex(value: string): Buffer {
  if (typeof value !== "string" || !LOWERCASE_HEX_128_PATTERN.test(value)) {
    throw new EnvelopeError("Signature must be 128 lowercase hexadecimal characters");
  }
  const bytes = Buffer.from(value, "hex");
  if (bytes.length !== 64) throw new EnvelopeError("Ed25519 signature must be 64 bytes");
  return bytes;
}

export function buildRequestEnvelope(args: {
  kid: string;
  payload: unknown;
  signatureHex: string;
}): { envelope: string; signingInput: string; payloadB64: string; payloadBytes: Buffer } {
  assertKid(args.kid);
  const sig = assertSignatureHex(args.signatureHex);
  const { payloadB64 } = encodePayloadB64(args.payload);
  const signingInput = `${REQUEST_PREFIX}${args.kid}.${payloadB64}`;
  return {
    envelope: `${signingInput}.${sig.toString("hex")}`,
    signingInput,
    payloadB64,
    payloadBytes: Buffer.from(signingInput, "utf8")
  };
}

export function buildEvidenceEnvelope(args: {
  kid: string;
  payload: unknown;
  signatureHex: string;
}): { envelope: string; signingInput: string; payloadB64: string; payloadBytes: Buffer } {
  assertKid(args.kid);
  const sig = assertSignatureHex(args.signatureHex);
  const { payloadB64 } = encodePayloadB64(args.payload);
  const signingInput = `${EVIDENCE_PREFIX}${args.kid}.${payloadB64}`;
  return {
    envelope: `${signingInput}.${sig.toString("hex")}`,
    signingInput,
    payloadB64,
    payloadBytes: Buffer.from(signingInput, "utf8")
  };
}

function parseEnvelope<TPayload>(
  envelope: string,
  expectedPrefix: string
): ParsedEnvelope<TPayload> {
  if (typeof envelope !== "string" || envelope.length === 0 || envelope.length > MAX_ENVELOPE_LENGTH) {
    throw new EnvelopeError("Missing or oversized envelope");
  }
  const parts = envelope.split(".");
  if (expectedPrefix === EVIDENCE_PREFIX) {
    if (parts.length !== 4 || parts[0] !== "v2") throw new EnvelopeError("Malformed v2 evidence envelope");
  } else {
    if (parts.length !== 5 || parts[0] !== "kmsreq" || parts[1] !== "v1") {
      throw new EnvelopeError("Malformed kmsreq.v1 request envelope");
    }
  }
  const offset = expectedPrefix === EVIDENCE_PREFIX ? 1 : 2;
  const kid = parts[offset] ?? "";
  const payloadB64 = parts[offset + 1] ?? "";
  const signatureHex = parts[offset + 2] ?? "";
  assertKid(kid);
  assertStrictBase64(payloadB64);
  const signatureBytes = assertSignatureHex(signatureHex);
  const rawPayload = Buffer.from(payloadB64, "base64");
  if (rawPayload.length === 0 || rawPayload.length > MAX_PAYLOAD_BYTES) {
    throw new EnvelopeError("Envelope payload exceeds approved size bounds");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawPayload.toString("utf8"));
  } catch {
    throw new EnvelopeError("Envelope payload is not valid UTF-8 JSON");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new EnvelopeError("Envelope payload must be a JSON object");
  }
  const signingInput = `${expectedPrefix}${kid}.${payloadB64}`;
  return {
    envelope,
    prefix: expectedPrefix,
    kid,
    payloadB64,
    signatureHex,
    signatureBytes,
    signingInput,
    signingInputBytes: Buffer.from(signingInput, "utf8"),
    payload: parsed as TPayload
  };
}

export function parseRequestEnvelope<TPayload = Record<string, unknown>>(
  envelope: string
): ParsedEnvelope<TPayload> {
  return parseEnvelope<TPayload>(envelope, REQUEST_PREFIX);
}

export function parseEvidenceEnvelope<TPayload = Record<string, unknown>>(
  envelope: string
): ParsedEnvelope<TPayload> {
  return parseEnvelope<TPayload>(envelope, EVIDENCE_PREFIX);
}

export function rawEd25519PublicKeyToKeyObject(publicKeyRaw: Buffer): crypto.KeyObject {
  if (!Buffer.isBuffer(publicKeyRaw) || publicKeyRaw.length !== 32) {
    throw new EnvelopeError("Ed25519 public key must be exactly 32 raw bytes");
  }
  const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
  return crypto.createPublicKey({
    key: Buffer.concat([spkiPrefix, publicKeyRaw]),
    format: "der",
    type: "spki"
  });
}

export function verifyEd25519Signature(args: {
  signingInput: string | Buffer;
  signatureBytes: Buffer;
  publicKeyRaw: Buffer;
}): boolean {
  if (!Buffer.isBuffer(args.signatureBytes) || args.signatureBytes.length !== 64) return false;
  try {
    const keyObject = rawEd25519PublicKeyToKeyObject(args.publicKeyRaw);
    const data = Buffer.isBuffer(args.signingInput)
      ? args.signingInput
      : Buffer.from(args.signingInput, "utf8");
    return crypto.verify(null, data, keyObject, args.signatureBytes);
  } catch {
    return false;
  }
}

export function signEd25519Bytes(privateKey: crypto.KeyObject, signingInput: string): string {
  return crypto.sign(null, Buffer.from(signingInput, "utf8"), privateKey).toString("hex");
}

const REQUEST_FIELDS = Object.freeze([
  "operationType",
  "schoolId",
  "pepperVersion",
  "kmsKeyArn",
  "dispositionOperationId",
  "requestId",
  "issuedAt",
  "expiresAt"
] as const);

function assertExactKeys(obj: Record<string, unknown>, allowed: readonly string[], label: string): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) throw new EnvelopeError(`Unknown ${label} field: ${key}`);
  }
  for (const key of allowed) {
    if (!(key in obj)) throw new EnvelopeError(`Missing ${label} field: ${key}`);
  }
}

export interface KmsRequestPayload {
  readonly operationType: KmsOperationType;
  readonly schoolId: string;
  readonly pepperVersion: number;
  readonly kmsKeyArn: string;
  readonly dispositionOperationId: string;
  readonly requestId: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
}

export function validateRequestPayload(value: Record<string, unknown>): KmsRequestPayload {
  assertExactKeys(value, REQUEST_FIELDS, "request");
  if (typeof value.operationType !== "string" || !OPERATION_TYPES.includes(value.operationType as KmsOperationType)) {
    throw new EnvelopeError("Invalid operationType");
  }
  if (typeof value.schoolId !== "string" || !UUID_PATTERN.test(value.schoolId)) {
    throw new EnvelopeError("Invalid schoolId UUID");
  }
  if (
    typeof value.pepperVersion !== "number" ||
    !Number.isInteger(value.pepperVersion) ||
    value.pepperVersion < 1 ||
    value.pepperVersion > 32767
  ) {
    throw new EnvelopeError("Invalid pepperVersion");
  }
  if (typeof value.kmsKeyArn !== "string" || !LOCAL_ARN_PATTERN.test(value.kmsKeyArn)) {
    throw new EnvelopeError("Invalid local kmsKeyArn");
  }
  if (
    typeof value.dispositionOperationId !== "string" ||
    !UUID_PATTERN.test(value.dispositionOperationId)
  ) {
    throw new EnvelopeError("Invalid dispositionOperationId UUID");
  }
  if (typeof value.requestId !== "string" || !UUID_V7_PATTERN.test(value.requestId)) {
    throw new EnvelopeError("requestId must be canonical lowercase UUIDv7");
  }
  if (!isValidTimestamp(value.issuedAt) || !isValidTimestamp(value.expiresAt)) {
    throw new EnvelopeError("issuedAt/expiresAt must be RFC 3339 UTC millisecond timestamps");
  }
  if (Date.parse(value.expiresAt) <= Date.parse(value.issuedAt)) {
    throw new EnvelopeError("expiresAt must be after issuedAt");
  }
  if (Date.parse(value.expiresAt) - Date.parse(value.issuedAt) > 300_000) {
    throw new EnvelopeError("Request lifetime exceeds 300 seconds");
  }
  return value as unknown as KmsRequestPayload;
}

export interface DbEvidencePayload {
  readonly requestId: string;
  readonly dispositionOperationId: string;
  readonly operationType: KmsOperationType;
  readonly responseStatus: "SUCCEEDED";
  readonly schoolId: string;
  readonly pepperVersion: number;
  readonly kmsKeyArn: string;
  readonly awsRequestId: string;
  readonly issuedAt: string;
  readonly effectiveAt?: string;
  readonly observedKeyState?: ObservedKeyState;
}

const EVIDENCE_BASE_FIELDS = Object.freeze([
  "requestId",
  "dispositionOperationId",
  "operationType",
  "responseStatus",
  "schoolId",
  "pepperVersion",
  "kmsKeyArn",
  "awsRequestId",
  "issuedAt"
] as const);
const EVIDENCE_ALLOWED_FIELDS = Object.freeze([...EVIDENCE_BASE_FIELDS, "effectiveAt", "observedKeyState"]);

export function validateEvidencePayload(value: Record<string, unknown>): DbEvidencePayload {
  for (const key of Object.keys(value)) {
    if (!EVIDENCE_ALLOWED_FIELDS.includes(key as (typeof EVIDENCE_ALLOWED_FIELDS)[number])) {
      throw new EnvelopeError(`Unknown DB evidence field: ${key}`);
    }
  }
  for (const key of EVIDENCE_BASE_FIELDS) {
    if (!(key in value)) throw new EnvelopeError(`Missing DB evidence field: ${key}`);
  }
  if (value.responseStatus !== "SUCCEEDED") {
    throw new EnvelopeError("PostgreSQL evidence must have responseStatus SUCCEEDED");
  }
  if ("errorCode" in value || "retryable" in value) {
    throw new EnvelopeError("Failure metadata is forbidden in PostgreSQL evidence");
  }
  if (typeof value.requestId !== "string" || !UUID_V7_PATTERN.test(value.requestId)) {
    throw new EnvelopeError("Invalid evidence requestId");
  }
  if (
    typeof value.dispositionOperationId !== "string" ||
    !UUID_PATTERN.test(value.dispositionOperationId)
  ) {
    throw new EnvelopeError("Invalid evidence dispositionOperationId");
  }
  if (typeof value.operationType !== "string" || !OPERATION_TYPES.includes(value.operationType as KmsOperationType)) {
    throw new EnvelopeError("Invalid evidence operationType");
  }
  if (typeof value.schoolId !== "string" || !UUID_PATTERN.test(value.schoolId)) {
    throw new EnvelopeError("Invalid evidence schoolId");
  }
  if (
    typeof value.pepperVersion !== "number" ||
    !Number.isInteger(value.pepperVersion) ||
    value.pepperVersion < 1 ||
    value.pepperVersion > 32767
  ) {
    throw new EnvelopeError("Invalid evidence pepperVersion");
  }
  if (typeof value.kmsKeyArn !== "string" || !LOCAL_ARN_PATTERN.test(value.kmsKeyArn)) {
    throw new EnvelopeError("Invalid evidence kmsKeyArn");
  }
  if (typeof value.awsRequestId !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(value.awsRequestId)) {
    throw new EnvelopeError("Invalid or missing awsRequestId");
  }
  if (!isValidTimestamp(value.issuedAt)) throw new EnvelopeError("Invalid evidence issuedAt");
  if ("effectiveAt" in value && !isValidTimestamp(value.effectiveAt)) {
    throw new EnvelopeError("Invalid evidence effectiveAt");
  }
  if ("observedKeyState" in value) {
    if (
      typeof value.observedKeyState !== "string" ||
      !OBSERVED_KEY_STATES.includes(value.observedKeyState as ObservedKeyState)
    ) {
      throw new EnvelopeError("Invalid evidence observedKeyState");
    }
  }
  if (value.operationType === "SCHEDULE_KEY_DELETION") {
    if (!("effectiveAt" in value) || "observedKeyState" in value) {
      throw new EnvelopeError("SCHEDULE_KEY_DELETION evidence requires effectiveAt only");
    }
  } else if (value.operationType === "CANCEL_KEY_DELETION") {
    if ("effectiveAt" in value || "observedKeyState" in value) {
      throw new EnvelopeError("CANCEL_KEY_DELETION evidence must not include destruction fields");
    }
  } else if (
    value.operationType === "CONFIRM_KEY_DESTROYED" ||
    value.operationType === "CANCEL_FAILED_KEY_DESTROYED"
  ) {
    if (!("observedKeyState" in value) || "effectiveAt" in value) {
      throw new EnvelopeError("Destruction evidence requires observedKeyState only");
    }
  }
  return value as unknown as DbEvidencePayload;
}

const FAILURE_FIELDS = Object.freeze([
  "requestId",
  "dispositionOperationId",
  "operationType",
  "responseStatus",
  "errorCode",
  "retryable",
  "issuedAt"
] as const);

export interface FailureEnvelopePayload {
  readonly requestId: string;
  readonly dispositionOperationId: string;
  readonly operationType: KmsOperationType;
  readonly responseStatus: "FAILED";
  readonly errorCode: KmsFailureErrorCode;
  readonly retryable: boolean;
  readonly issuedAt: string;
}

export function validateFailurePayload(value: Record<string, unknown>): FailureEnvelopePayload {
  assertExactKeys(value, FAILURE_FIELDS, "failure");
  if (value.responseStatus !== "FAILED") {
    throw new EnvelopeError("Failure envelope must have responseStatus FAILED");
  }
  if (typeof value.requestId !== "string" || !UUID_V7_PATTERN.test(value.requestId)) {
    throw new EnvelopeError("Invalid failure requestId");
  }
  if (
    typeof value.dispositionOperationId !== "string" ||
    !UUID_PATTERN.test(value.dispositionOperationId)
  ) {
    throw new EnvelopeError("Invalid failure dispositionOperationId");
  }
  if (typeof value.operationType !== "string" || !OPERATION_TYPES.includes(value.operationType as KmsOperationType)) {
    throw new EnvelopeError("Invalid failure operationType");
  }
  if (typeof value.errorCode !== "string" || !FAILURE_ERROR_CODES.includes(value.errorCode as KmsFailureErrorCode)) {
    throw new EnvelopeError("Invalid failure errorCode");
  }
  if (typeof value.retryable !== "boolean") throw new EnvelopeError("Invalid failure retryable flag");
  const expectedRetryable = RETRYABLE_ERROR_CODES.includes(value.errorCode as (typeof RETRYABLE_ERROR_CODES)[number]);
  if (value.retryable !== expectedRetryable) {
    throw new EnvelopeError("Failure retryable flag contradicts errorCode classification");
  }
  if (!isValidTimestamp(value.issuedAt)) throw new EnvelopeError("Invalid failure issuedAt");
  return value as unknown as FailureEnvelopePayload;
}
