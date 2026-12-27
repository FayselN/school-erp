// Verify kmsreq.v1 request signature, strict schema and freshness before any
// Replay claim or KMS operation. Unknown/altered/expired requests fail closed.
import {
  parseRequestEnvelope,
  validateRequestPayload,
  verifyEd25519Signature,
  type KmsRequestPayload
} from "@platform/jcs-vectors/envelope";
import type { CachedPublicKey } from "./public-key-cache.ts";

export const REQUEST_MAX_LIFETIME_MS = 300_000;
export const CLOCK_SKEW_MS = 5_000;

export class RequestVerificationError extends Error {
  readonly deadLetter = true;
  constructor(message: string) {
    super(message);
    this.name = "RequestVerificationError";
  }
}

export interface PublicKeySource {
  get(kid: string): Promise<CachedPublicKey>;
}

export interface VerifiedRequest {
  readonly kid: string;
  readonly payload: KmsRequestPayload;
  readonly envelope: string;
}

export async function verifyKmsRequest(args: {
  envelope: string;
  publicKeys: PublicKeySource;
  nowMs?: number;
}): Promise<VerifiedRequest> {
  let parsed;
  try {
    parsed = parseRequestEnvelope<Record<string, unknown>>(args.envelope);
  } catch {
    throw new RequestVerificationError("Malformed request envelope");
  }
  let payload: KmsRequestPayload;
  try {
    payload = validateRequestPayload(parsed.payload);
  } catch {
    throw new RequestVerificationError("Request payload failed strict schema validation");
  }
  let key: CachedPublicKey;
  try {
    key = await args.publicKeys.get(parsed.kid);
  } catch {
    throw new RequestVerificationError("Unknown or unavailable maintenance verification key");
  }
  const valid = verifyEd25519Signature({
    signingInput: parsed.signingInputBytes,
    signatureBytes: parsed.signatureBytes,
    publicKeyRaw: key.publicKeyRaw
  });
  if (!valid) throw new RequestVerificationError("Invalid request envelope signature");

  const now = args.nowMs ?? Date.now();
  const issued = Date.parse(payload.issuedAt);
  const expires = Date.parse(payload.expiresAt);
  if (issued > now + CLOCK_SKEW_MS) {
    throw new RequestVerificationError("Request issuedAt is more than 5 seconds in the future");
  }
  if (expires <= now) {
    throw new RequestVerificationError("Request has expired");
  }
  if (expires - issued > REQUEST_MAX_LIFETIME_MS) {
    throw new RequestVerificationError("Request lifetime exceeds 5 minutes");
  }
  return { kid: parsed.kid, payload, envelope: parsed.envelope };
}
