// Authenticated local kms-local HTTP client with bounded timeout, response
// size and strict schema validation. Never logs tokens or request payloads.
// No database, Redis, or cloud SDK imports.
import fs from "node:fs";
import {
  KmsAdapterError,
  type KmsErrorCode
} from "./errors.ts";
import type {
  CancelKeyDeletionRequest,
  CancelKeyDeletionResult,
  DescribeKeyRequest,
  DescribeKeyResult,
  GetPublicKeyRequest,
  GetPublicKeyResult,
  KmsKeyState,
  LocalHttpAdapterOptions,
  LocalKmsDevAdapter,
  ScheduleKeyDeletionRequest,
  ScheduleKeyDeletionResult,
  SignRequest,
  SignResult
} from "./types.ts";

const KID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
const LOCAL_ARN_PATTERN = /^arn:local-kms:local-dev-only:key\/[A-Za-z0-9._:-]{1,128}$/;
const ERROR_CODES: readonly KmsErrorCode[] = Object.freeze([
  "KMS_ACCESS_DENIED",
  "KMS_INVALID_REQUEST",
  "KMS_KEY_NOT_FOUND",
  "KMS_INVALID_KEY_STATE",
  "KMS_KEY_ALREADY_DELETED",
  "KMS_THROTTLED",
  "KMS_UNAVAILABLE",
  "KMS_INTERNAL_ERROR"
]);
const KEY_STATES: readonly KmsKeyState[] = Object.freeze(["ENABLED", "PENDING_DELETION", "DESTROYED"]);
const KEY_USAGES: readonly DescribeKeyResult["keyUsage"][] = Object.freeze([
  "SIGN_VERIFY",
  "SIMULATED_LIFECYCLE_ONLY"
]);
const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_MAX_RESPONSE_BYTES = 64 * 1024;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function assertString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 4096) {
    throw new KmsAdapterError("KMS_RESPONSE_INVALID", `Invalid ${label} in KMS response`);
  }
  return value;
}
function assertOptionalString(value: unknown, label: string): string | null {
  if (value === null) return null;
  return assertString(value, label);
}
function assertKeyId(value: unknown, label = "keyId"): string {
  const s = assertString(value, label);
  if (!KID_PATTERN.test(s)) throw new KmsAdapterError("KMS_RESPONSE_INVALID", `Invalid ${label} format`);
  return s;
}
function assertLocalUrl(baseUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new KmsAdapterError("KMS_INVALID_REQUEST", "Invalid local KMS endpoint URL");
  }
  if (parsed.protocol !== "http:") {
    throw new KmsAdapterError("KMS_INVALID_REQUEST", "Local KMS endpoint must use http");
  }
  const allowedHosts = new Set(["127.0.0.1", "localhost", "kms-local"]);
  if (!allowedHosts.has(parsed.hostname)) {
    throw new KmsAdapterError("KMS_INVALID_REQUEST", "Local KMS endpoint host is not allowed");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new KmsAdapterError("KMS_INVALID_REQUEST", "Local KMS endpoint URL must not carry credentials or query");
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

function readToken(options: LocalHttpAdapterOptions): string {
  let token = options.bearerToken;
  if (!token && options.bearerTokenFile) {
    try {
      const stat = fs.statSync(options.bearerTokenFile);
      if (!stat.isFile() || (stat.mode & 0o077) !== 0) {
        throw new Error("token file permissions must be 0400/0600");
      }
      token = fs.readFileSync(options.bearerTokenFile, "utf8").trim();
    } catch {
      throw new KmsAdapterError("KMS_ACCESS_DENIED", "Unable to load local KMS bearer token");
    }
  }
  if (typeof token !== "string" || token.length < 32 || /\s/.test(token)) {
    throw new KmsAdapterError("KMS_ACCESS_DENIED", "Local KMS bearer token is missing or malformed");
  }
  return token;
}

export class LocalHttpKmsAdapter implements LocalKmsDevAdapter {
  readonly #baseUrl: string;
  readonly #token: string;
  readonly #timeoutMs: number;
  readonly #maxResponseBytes: number;

  constructor(options: LocalHttpAdapterOptions) {
    this.#baseUrl = assertLocalUrl(options.baseUrl);
    this.#token = readToken(options);
    this.#timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.#maxResponseBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
    if (!Number.isInteger(this.#timeoutMs) || this.#timeoutMs < 100 || this.#timeoutMs > 30_000) {
      throw new KmsAdapterError("KMS_INVALID_REQUEST", "Invalid local KMS timeout");
    }
  }

  async #request(
    method: "GET" | "POST",
    path: string,
    body?: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.#timeoutMs);
    let response: Response;
    let text = "";
    try {
      try {
        response = await fetch(`${this.#baseUrl}${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${this.#token}`,
            Accept: "application/json",
            ...(body ? { "Content-Type": "application/json" } : {})
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
          signal: controller.signal,
          redirect: "error"
        });
      } catch (error) {
        const timedOut = error instanceof Error && error.name === "AbortError";
        throw new KmsAdapterError(
          timedOut ? "KMS_UNAVAILABLE" : "KMS_TRANSPORT_ERROR",
          timedOut ? "Local KMS request timed out" : "Local KMS transport error",
          { retryable: true }
        );
      }

      // Enforce the byte cap while streaming the body; cancel the reader as
      // soon as the limit is crossed so oversized responses are never buffered.
      const reader = response.body?.getReader();
      if (!reader) {
        throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Local KMS response body is missing");
      }
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          totalBytes += value.byteLength;
          if (totalBytes > this.#maxResponseBytes) {
            await reader.cancel().catch(() => {});
            throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Local KMS response exceeds size limit");
          }
          chunks.push(value);
        }
      } catch (error) {
        if (error instanceof KmsAdapterError) throw error;
        throw new KmsAdapterError("KMS_TRANSPORT_ERROR", "Failed reading local KMS response", {
          retryable: true
        });
      }
      text = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8");
    } finally {
      clearTimeout(timer);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Local KMS response is not valid JSON");
    }
    if (!isPlainObject(parsed)) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Local KMS response must be a JSON object");
    }
    if (!response.ok) {
      const errorCode = typeof parsed.errorCode === "string" && ERROR_CODES.includes(parsed.errorCode as KmsErrorCode)
        ? (parsed.errorCode as KmsErrorCode)
        : "KMS_INTERNAL_ERROR";
      const retryable = typeof parsed.retryable === "boolean" ? parsed.retryable : undefined;
      throw new KmsAdapterError(errorCode, "Local KMS operation rejected", {
        httpStatus: response.status,
        ...(retryable === undefined ? {} : { retryable })
      });
    }
    return parsed;
  }

  async sign(request: SignRequest): Promise<SignResult> {
    const keyId = assertKeyId(request.keyId);
    if (request.messageType !== "RAW") {
      throw new KmsAdapterError("KMS_INVALID_REQUEST", "Only RAW Sign messageType is supported");
    }
    const response = await this.#request("POST", `/v1/keys/${encodeURIComponent(keyId)}/sign`, {
      messageBase64: request.messageBase64,
      messageType: request.messageType
    });
    const algorithm = response.algorithm;
    if (algorithm !== "Ed25519") {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected Sign algorithm");
    }
    const keyArn = assertString(response.keyArn, "keyArn");
    if (!LOCAL_ARN_PATTERN.test(keyArn)) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected local keyArn");
    }
    return {
      keyId: assertKeyId(response.keyId),
      keyArn,
      kid: assertKeyId(response.kid, "kid"),
      algorithm,
      signatureBase64: assertString(response.signatureBase64, "signatureBase64"),
      signedAt: assertString(response.signedAt, "signedAt"),
      ...(typeof response.awsRequestId === "string"
        ? { awsRequestId: assertString(response.awsRequestId, "awsRequestId") }
        : {})
    };
  }

  async describeKey(request: DescribeKeyRequest): Promise<DescribeKeyResult> {
    const keyId = assertKeyId(request.keyId);
    const response = await this.#request("POST", `/v1/keys/${encodeURIComponent(keyId)}/describe`, {});
    if (response.algorithm !== "Ed25519") {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected DescribeKey algorithm");
    }
    if (typeof response.state !== "string" || !KEY_STATES.includes(response.state as KmsKeyState)) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected DescribeKey state");
    }
    const keyArn = assertString(response.keyArn, "keyArn");
    if (!LOCAL_ARN_PATTERN.test(keyArn)) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected local keyArn");
    }
    const keyPurpose = assertString(response.keyPurpose, "keyPurpose");
    if (!["maintenance-request-signing", "kms-evidence-signing", "tenant-closure-target"].includes(keyPurpose)) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected keyPurpose");
    }
    if (typeof response.keyUsage !== "string" || !KEY_USAGES.includes(response.keyUsage as DescribeKeyResult["keyUsage"])) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected keyUsage");
    }
    return {
      keyId: assertKeyId(response.keyId),
      keyArn,
      kid: assertKeyId(response.kid, "kid"),
      keyPurpose: keyPurpose as DescribeKeyResult["keyPurpose"],
      algorithm: "Ed25519",
      state: response.state as KmsKeyState,
      keyUsage: response.keyUsage as DescribeKeyResult["keyUsage"],
      createdAt: assertString(response.createdAt, "createdAt"),
      deletionScheduledAt: assertOptionalString(response.deletionScheduledAt, "deletionScheduledAt"),
      deletionEffectiveAt: assertOptionalString(response.deletionEffectiveAt, "deletionEffectiveAt"),
      ...(typeof response.awsRequestId === "string"
        ? { awsRequestId: assertString(response.awsRequestId, "awsRequestId") }
        : {})
    };
  }

  async scheduleKeyDeletion(request: ScheduleKeyDeletionRequest): Promise<ScheduleKeyDeletionResult> {
    const keyId = assertKeyId(request.keyId);
    if ("scheduledAt" in (request as Record<string, unknown>)) {
      throw new KmsAdapterError("KMS_INVALID_REQUEST", "Client-supplied scheduledAt is not allowed");
    }
    const body: Record<string, unknown> = {};
    if (request.deletionDelaySeconds !== undefined) {
      body.deletionDelaySeconds = request.deletionDelaySeconds;
    }
    const response = await this.#request(
      "POST",
      `/v1/keys/${encodeURIComponent(keyId)}/schedule-deletion`,
      body
    );
    if (response.state !== "PENDING_DELETION") {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected ScheduleKeyDeletion state");
    }
    const keyArn = assertString(response.keyArn, "keyArn");
    if (!LOCAL_ARN_PATTERN.test(keyArn)) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected local keyArn");
    }
    return {
      keyId: assertKeyId(response.keyId),
      keyArn,
      state: "PENDING_DELETION",
      deletionScheduledAt: assertString(response.deletionScheduledAt, "deletionScheduledAt"),
      deletionEffectiveAt: assertString(response.deletionEffectiveAt, "deletionEffectiveAt"),
      awsRequestId: assertString(response.awsRequestId, "awsRequestId")
    };
  }

  async cancelKeyDeletion(request: CancelKeyDeletionRequest): Promise<CancelKeyDeletionResult> {
    const keyId = assertKeyId(request.keyId);
    const body: Record<string, unknown> = {};
    if (request.cancelledAt !== undefined) body.cancelledAt = request.cancelledAt;
    const response = await this.#request(
      "POST",
      `/v1/keys/${encodeURIComponent(keyId)}/cancel-deletion`,
      body
    );
    if (response.state !== "ENABLED") {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected CancelKeyDeletion state");
    }
    const keyArn = assertString(response.keyArn, "keyArn");
    if (!LOCAL_ARN_PATTERN.test(keyArn)) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected local keyArn");
    }
    return {
      keyId: assertKeyId(response.keyId),
      keyArn,
      state: "ENABLED",
      deletionScheduledAt: null,
      deletionEffectiveAt: null,
      awsRequestId: assertString(response.awsRequestId, "awsRequestId")
    };
  }

  async getPublicKey(request: GetPublicKeyRequest): Promise<GetPublicKeyResult> {
    const keyId = assertKeyId(request.keyId);
    const response = await this.#request(
      "GET",
      `/v1/keys/${encodeURIComponent(keyId)}/public-key`
    );
    if (response.algorithm !== "Ed25519") {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected GetPublicKey algorithm");
    }
    if (typeof response.state !== "string" || !KEY_STATES.includes(response.state as KmsKeyState)) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Unexpected GetPublicKey state");
    }
    if (
      "privateKey" in response ||
      "privateKeyPem" in response ||
      "privateKeyBase64" in response ||
      "seed" in response
    ) {
      throw new KmsAdapterError("KMS_RESPONSE_INVALID", "Private key material returned by KMS endpoint");
    }
    return {
      keyId: assertKeyId(response.keyId),
      kid: assertKeyId(response.kid, "kid"),
      algorithm: "Ed25519",
      publicKeyBase64: assertString(response.publicKeyBase64, "publicKeyBase64"),
      publicKeyPem: assertString(response.publicKeyPem, "publicKeyPem"),
      state: response.state as KmsKeyState
    };
  }
}

export function createLocalHttpKmsAdapter(options: LocalHttpAdapterOptions): LocalKmsDevAdapter {
  return new LocalHttpKmsAdapter(options);
}
