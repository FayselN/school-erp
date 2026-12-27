// Verifies signed KMS v2 success/failure envelopes via authenticated local
// GetPublicKey only. Strictly separates PostgreSQL-verifiable success
// evidence from worker-facing failure responses.
import type { LocalKmsDevAdapter } from "@platform/kms-adapter";
import {
  parseEvidenceEnvelope,
  validateEvidencePayload,
  validateFailurePayload,
  verifyEd25519Signature,
  KID_PATTERN,
  type ParsedEnvelope,
  type DbEvidencePayload,
  type FailureEnvelopePayload,
  type KmsFailureErrorCode,
  type KmsOperationType
} from "@platform/jcs-vectors/envelope";

export const EVIDENCE_MAX_AGE_MS = 15 * 60 * 1000;
export const EVIDENCE_CLOCK_SKEW_MS = 5_000;
export const EVIDENCE_PUBLIC_KEY_CACHE_DEFAULT_TTL_SECONDS = 300;
export const EVIDENCE_PUBLIC_KEY_CACHE_DEFAULT_MAX_ENTRIES = 16;

export class ResponseVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResponseVerificationError";
  }
}

export interface VerificationPublicKey {
  readonly kid: string;
  readonly publicKeyRaw: Buffer;
}

export interface VerificationPublicKeySource {
  get(kid: string): Promise<VerificationPublicKey>;
}

export interface EvidencePublicKeyCacheOptions {
  readonly allowedKids: readonly string[];
  readonly ttlSeconds?: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
}

interface EvidenceCacheEntry {
  readonly record: VerificationPublicKey;
  readonly expiresAt: number;
}

export class EvidencePublicKeyCache implements VerificationPublicKeySource {
  readonly #adapter: LocalKmsDevAdapter;
  readonly #allowedKids: ReadonlySet<string>;
  readonly #ttlMs: number;
  readonly #maxEntries: number;
  readonly #now: () => number;
  readonly #keys = new Map<string, EvidenceCacheEntry>();

  constructor(adapter: LocalKmsDevAdapter, options: EvidencePublicKeyCacheOptions) {
    if (!options || !Array.isArray(options.allowedKids) || options.allowedKids.length === 0) {
      throw new ResponseVerificationError("At least one allowlisted evidence verification kid is required");
    }
    if (!options.allowedKids.every((kid) => typeof kid === "string" && KID_PATTERN.test(kid))) {
      throw new ResponseVerificationError("Allowlisted evidence verification kids must match the kid pattern");
    }
    const allowedKids = new Set(options.allowedKids);
    if (allowedKids.size !== options.allowedKids.length) {
      throw new ResponseVerificationError("Allowlisted evidence verification kids must be unique");
    }
    const ttlSeconds = options.ttlSeconds ?? EVIDENCE_PUBLIC_KEY_CACHE_DEFAULT_TTL_SECONDS;
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < 5 || ttlSeconds > 3600) {
      throw new ResponseVerificationError(
        "Evidence public key cache TTL must be an integer between 5 and 3600 seconds"
      );
    }
    const maxEntries = options.maxEntries ?? EVIDENCE_PUBLIC_KEY_CACHE_DEFAULT_MAX_ENTRIES;
    if (
      !Number.isInteger(maxEntries) ||
      maxEntries < 1 ||
      maxEntries > 64 ||
      maxEntries < allowedKids.size
    ) {
      throw new ResponseVerificationError(
        "Evidence public key cache max entries must be an integer between the allowlist size and 64"
      );
    }
    this.#adapter = adapter;
    this.#allowedKids = allowedKids;
    this.#ttlMs = ttlSeconds * 1000;
    this.#maxEntries = maxEntries;
    this.#now = options.now ?? (() => Date.now());
  }

  #pruneExpired(now: number): void {
    for (const [kid, entry] of this.#keys) {
      if (entry.expiresAt <= now) this.#keys.delete(kid);
    }
  }

  #assertAllowed(kid: string): void {
    if (!KID_PATTERN.test(kid) || !this.#allowedKids.has(kid)) {
      throw new ResponseVerificationError("Verification kid is not in the configured allowlist");
    }
  }

  get size(): number {
    this.#pruneExpired(this.#now());
    return this.#keys.size;
  }

  async refresh(kid: string): Promise<VerificationPublicKey> {
    this.#assertAllowed(kid);
    let result;
    try {
      result = await this.#adapter.getPublicKey({ keyId: kid });
    } catch {
      this.#keys.delete(kid);
      throw new ResponseVerificationError("Unable to fetch KMS response verification public key");
    }
    if (result.algorithm !== "Ed25519" || result.kid !== kid || result.keyId !== kid) {
      this.#keys.delete(kid);
      throw new ResponseVerificationError("Verification public key response does not match kid");
    }
    if (result.state !== "ENABLED") {
      this.#keys.delete(kid);
      throw new ResponseVerificationError("Verification public key is not ENABLED");
    }
    if (
      typeof result.publicKeyBase64 !== "string" ||
      result.publicKeyBase64.length !== 44 ||
      !/^[A-Za-z0-9+/]{43}=$/.test(result.publicKeyBase64)
    ) {
      this.#keys.delete(kid);
      throw new ResponseVerificationError("Invalid Ed25519 public key base64");
    }
    const raw = Buffer.from(result.publicKeyBase64, "base64");
    if (raw.length !== 32) {
      this.#keys.delete(kid);
      throw new ResponseVerificationError("Invalid Ed25519 public key length");
    }
    if (
      typeof result.publicKeyPem !== "string" ||
      !result.publicKeyPem.includes("BEGIN PUBLIC KEY")
    ) {
      this.#keys.delete(kid);
      throw new ResponseVerificationError("Invalid Ed25519 SPKI PEM");
    }
    const record: VerificationPublicKey = Object.freeze({
      kid,
      publicKeyRaw: Buffer.from(raw)
    });
    const now = this.#now();
    this.#keys.delete(kid);
    this.#pruneExpired(now);
    if (this.#keys.size >= this.#maxEntries) {
      const oldest = this.#keys.keys().next().value;
      if (oldest !== undefined) this.#keys.delete(oldest);
    }
    this.#keys.set(kid, { record, expiresAt: now + this.#ttlMs });
    return record;
  }

  async get(kid: string): Promise<VerificationPublicKey> {
    this.#assertAllowed(kid);
    const now = this.#now();
    const cached = this.#keys.get(kid);
    if (cached && cached.expiresAt > now) return cached.record;
    if (cached) this.#keys.delete(kid);
    return this.refresh(kid);
  }

  invalidate(kid?: string): void {
    if (kid === undefined) {
      this.#keys.clear();
      return;
    }
    this.#keys.delete(kid);
  }

  async loadInitial(kids: readonly string[]): Promise<void> {
    if (kids.length === 0) {
      throw new ResponseVerificationError("At least one evidence verification kid is required");
    }
    for (const kid of kids) this.#assertAllowed(kid);
    for (const kid of kids) await this.refresh(kid);
  }
}

export interface ExpectedResponseBinding {
  readonly requestId: string;
  readonly dispositionOperationId: string;
  readonly operationType: KmsOperationType;
  readonly schoolId?: string;
  readonly pepperVersion?: number;
  readonly kmsKeyArn?: string;
}

export interface VerifiedDbEvidence {
  readonly kind: "POSTGRESQL_SUCCESS_EVIDENCE";
  readonly envelope: string;
  readonly requestId: string;
  readonly responseStatus: "SUCCEEDED";
  readonly payload: DbEvidencePayload;
}

export interface VerifiedFailureResponse {
  readonly kind: "WORKER_FAILURE_RESPONSE";
  readonly envelope: string;
  readonly requestId: string;
  readonly responseStatus: "FAILED";
  readonly errorCode: KmsFailureErrorCode;
  readonly retryable: boolean;
  readonly payload: FailureEnvelopePayload;
}

export async function verifySignedResponseEnvelope(args: {
  envelope: string;
  keys: VerificationPublicKeySource;
  nowMs: number;
}): Promise<ParsedEnvelope<Record<string, unknown>>> {
  let parsed;
  try {
    parsed = parseEvidenceEnvelope<Record<string, unknown>>(args.envelope);
  } catch {
    throw new ResponseVerificationError("Malformed KMS v2 envelope");
  }
  let key: VerificationPublicKey;
  try {
    key = await args.keys.get(parsed.kid);
  } catch {
    throw new ResponseVerificationError("Unknown or unavailable KMS response verification key");
  }
  if (
    !verifyEd25519Signature({
      signingInput: parsed.signingInputBytes,
      signatureBytes: parsed.signatureBytes,
      publicKeyRaw: key.publicKeyRaw
    })
  ) {
    throw new ResponseVerificationError("Invalid KMS response envelope signature");
  }
  const issuedAt = parsed.payload.issuedAt;
  if (typeof issuedAt !== "string") {
    throw new ResponseVerificationError("KMS response missing issuedAt");
  }
  const issuedMs = Date.parse(issuedAt);
  if (!Number.isFinite(issuedMs)) {
    throw new ResponseVerificationError("KMS response issuedAt is invalid");
  }
  if (issuedMs > args.nowMs + EVIDENCE_CLOCK_SKEW_MS) {
    throw new ResponseVerificationError("KMS response issuedAt is future-dated");
  }
  if (args.nowMs - issuedMs > EVIDENCE_MAX_AGE_MS) {
    throw new ResponseVerificationError("KMS response is stale (>15 minutes)");
  }
  return parsed;
}

function assertCommonBindings(
  payload: { requestId: string; dispositionOperationId: string; operationType: KmsOperationType },
  expected: ExpectedResponseBinding
): void {
  if (payload.requestId !== expected.requestId) {
    throw new ResponseVerificationError("KMS response requestId binding mismatch");
  }
  if (payload.dispositionOperationId !== expected.dispositionOperationId) {
    throw new ResponseVerificationError("KMS response dispositionOperationId binding mismatch");
  }
  if (payload.operationType !== expected.operationType) {
    throw new ResponseVerificationError("KMS response operationType binding mismatch");
  }
}

export async function verifySuccessEvidence(args: {
  envelope: string;
  expected: ExpectedResponseBinding;
  keys: VerificationPublicKeySource;
  nowMs?: number;
}): Promise<VerifiedDbEvidence> {
  const parsed = await verifySignedResponseEnvelope({
    envelope: args.envelope,
    keys: args.keys,
    nowMs: args.nowMs ?? Date.now()
  });
  let payload: DbEvidencePayload;
  try {
    payload = validateEvidencePayload(parsed.payload);
  } catch {
    throw new ResponseVerificationError(
      "KMS response is not valid PostgreSQL success evidence"
    );
  }
  assertCommonBindings(payload, args.expected);
  if (args.expected.schoolId !== undefined && payload.schoolId !== args.expected.schoolId) {
    throw new ResponseVerificationError("KMS evidence schoolId binding mismatch");
  }
  if (
    args.expected.pepperVersion !== undefined &&
    payload.pepperVersion !== args.expected.pepperVersion
  ) {
    throw new ResponseVerificationError("KMS evidence pepperVersion binding mismatch");
  }
  if (args.expected.kmsKeyArn !== undefined && payload.kmsKeyArn !== args.expected.kmsKeyArn) {
    throw new ResponseVerificationError("KMS evidence kmsKeyArn binding mismatch");
  }
  return {
    kind: "POSTGRESQL_SUCCESS_EVIDENCE",
    envelope: args.envelope,
    requestId: payload.requestId,
    responseStatus: "SUCCEEDED",
    payload
  };
}

export async function verifyFailureResponse(args: {
  envelope: string;
  expected: ExpectedResponseBinding;
  keys: VerificationPublicKeySource;
  nowMs?: number;
}): Promise<VerifiedFailureResponse> {
  const parsed = await verifySignedResponseEnvelope({
    envelope: args.envelope,
    keys: args.keys,
    nowMs: args.nowMs ?? Date.now()
  });
  let payload: FailureEnvelopePayload;
  try {
    payload = validateFailurePayload(parsed.payload);
  } catch {
    throw new ResponseVerificationError("KMS response is not a valid failure envelope");
  }
  assertCommonBindings(payload, args.expected);
  return {
    kind: "WORKER_FAILURE_RESPONSE",
    envelope: args.envelope,
    requestId: payload.requestId,
    responseStatus: "FAILED",
    errorCode: payload.errorCode,
    retryable: payload.retryable,
    payload
  };
}
