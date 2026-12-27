// In-memory lifecycle: ENABLED -> PENDING_DELETION -> ENABLED | DESTROYED.
// Effective-time destruction is lazy and irreversible; no persistence.
import {
  keyAlreadyDeleted,
  invalidKeyState,
  invalidRequest,
  keyNotFound
} from "./errors.mjs";
import { newLocalAwsRequestId } from "./keys.mjs";

export const DEFAULT_DELETION_DELAY_SECONDS = 604800;
export const MIN_DELETION_DELAY_SECONDS = 1;
export const MAX_DELETION_DELAY_SECONDS = 2592000;
export const MAX_SIGN_MESSAGE_BYTES = 65536;

const UTC_ISO_MS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function parseTimestamp(value, fieldName) {
  if (typeof value !== "string" || !UTC_ISO_MS.test(value)) {
    throw invalidRequest(`${fieldName} must be an RFC 3339 UTC timestamp with millisecond precision`);
  }
  const millis = Date.parse(value);
  if (!Number.isFinite(millis) || new Date(millis).toISOString() !== value) {
    throw invalidRequest(`${fieldName} is not a valid UTC timestamp`);
  }
  return millis;
}

export function isoTimestamp(millis) {
  return new Date(millis).toISOString();
}

export class LifecycleManager {
  constructor({
    keyManager,
    now = () => Date.now(),
    requestIdFactory = () => newLocalAwsRequestId(this._now),
    defaultDeletionDelaySeconds = DEFAULT_DELETION_DELAY_SECONDS
  }) {
    if (
      !Number.isInteger(defaultDeletionDelaySeconds) ||
      defaultDeletionDelaySeconds < MIN_DELETION_DELAY_SECONDS ||
      defaultDeletionDelaySeconds > MAX_DELETION_DELAY_SECONDS
    ) {
      throw invalidRequest(
        `defaultDeletionDelaySeconds must be an integer between ${MIN_DELETION_DELAY_SECONDS} and ${MAX_DELETION_DELAY_SECONDS}`
      );
    }
    this.keyManager = keyManager;
    this._now = now;
    this._requestIdFactory = requestIdFactory;
    this._defaultDeletionDelaySeconds = defaultDeletionDelaySeconds;
  }

  refresh(key) {
    if (key.state === "PENDING_DELETION" && key.deletionEffectiveAt) {
      const effectiveMs = Date.parse(key.deletionEffectiveAt);
      if (Number.isFinite(effectiveMs) && this._now() >= effectiveMs) {
        key.state = "DESTROYED";
        key.destroyPrivateMaterial();
      }
    }
    return key;
  }

  peek(keyId) {
    return this.keyManager.getKey(keyId);
  }

  getExisting(keyId) {
    const key = this.keyManager.getKey(keyId);
    return this.refresh(key);
  }

  describe(keyId) {
    const key = this.getExisting(keyId);
    return { ...key.metadata(), awsRequestId: this._requestIdFactory() };
  }

  publicKey(keyId) {
    const key = this.getExisting(keyId);
    if (key.state === "DESTROYED") throw keyAlreadyDeleted();
    return {
      keyId: key.keyId,
      kid: key.kid,
      algorithm: key.algorithm,
      publicKeyBase64: key.publicKeyBase64,
      publicKeyPem: key.publicKeyPem,
      state: key.state
    };
  }

  sign(keyId, messageBytes) {
    const key = this.getExisting(keyId);
    if (key.state === "DESTROYED") throw keyAlreadyDeleted();
    if (key.state === "PENDING_DELETION") {
      throw invalidKeyState("KMS key is pending deletion and cannot sign");
    }
    if (key.state !== "ENABLED") throw invalidKeyState();
    if (messageBytes.length === 0 || messageBytes.length > MAX_SIGN_MESSAGE_BYTES) {
      throw invalidRequest(`Sign message must be between 1 and ${MAX_SIGN_MESSAGE_BYTES} bytes`);
    }
    const signature = key.sign(messageBytes);
    return {
      keyId: key.keyId,
      keyArn: key.keyArn,
      kid: key.kid,
      algorithm: key.algorithm,
      signatureBase64: signature.toString("base64"),
      signedAt: isoTimestamp(this._now()),
      awsRequestId: this._requestIdFactory()
    };
  }

  scheduleDeletion(keyId, body) {
    const key = this.getExisting(keyId);
    if (key.state === "DESTROYED") throw keyAlreadyDeleted();
    if (key.state !== "ENABLED") {
      throw invalidKeyState("Key deletion can only be scheduled for an ENABLED key");
    }

    // Deletion timing is server-authoritative: client-supplied scheduledAt is
    // rejected (never backdated), and the anchor is the server UTC clock.
    if (body.scheduledAt !== undefined) {
      throw invalidRequest("scheduledAt is not accepted; deletion scheduling is server-authoritative");
    }
    const scheduledMs = this._now();
    let delaySeconds = this._defaultDeletionDelaySeconds;
    if (body.deletionDelaySeconds !== undefined) {
      if (
        !Number.isInteger(body.deletionDelaySeconds) ||
        body.deletionDelaySeconds < MIN_DELETION_DELAY_SECONDS ||
        body.deletionDelaySeconds > MAX_DELETION_DELAY_SECONDS
      ) {
        throw invalidRequest(
          `deletionDelaySeconds must be an integer between ${MIN_DELETION_DELAY_SECONDS} and ${MAX_DELETION_DELAY_SECONDS}`
        );
      }
      delaySeconds = body.deletionDelaySeconds;
    }

    const effectiveMs = scheduledMs + delaySeconds * 1000;
    if (!(effectiveMs > scheduledMs)) throw invalidRequest("deletionEffectiveAt must be after deletionScheduledAt");

    key.state = "PENDING_DELETION";
    key.deletionScheduledAt = isoTimestamp(scheduledMs);
    key.deletionEffectiveAt = isoTimestamp(effectiveMs);
    return {
      keyId: key.keyId,
      keyArn: key.keyArn,
      state: key.state,
      deletionScheduledAt: key.deletionScheduledAt,
      deletionEffectiveAt: key.deletionEffectiveAt,
      awsRequestId: this._requestIdFactory()
    };
  }

  cancelDeletion(keyId, body) {
    const key = this.getExisting(keyId);
    if (key.state === "DESTROYED") throw keyAlreadyDeleted();
    if (key.state !== "PENDING_DELETION") {
      throw invalidKeyState("Key deletion can only be cancelled from PENDING_DELETION");
    }
    if (body.cancelledAt !== undefined) {
      parseTimestamp(body.cancelledAt, "cancelledAt");
    }
    const effectiveMs = Date.parse(key.deletionEffectiveAt);
    if (!Number.isFinite(effectiveMs) || this._now() >= effectiveMs) {
      this.refresh(key);
      if (key.state === "DESTROYED") throw keyAlreadyDeleted();
      throw invalidKeyState("Key deletion can no longer be cancelled");
    }
    key.state = "ENABLED";
    key.deletionScheduledAt = null;
    key.deletionEffectiveAt = null;
    return {
      keyId: key.keyId,
      keyArn: key.keyArn,
      state: key.state,
      deletionScheduledAt: null,
      deletionEffectiveAt: null,
      awsRequestId: this._requestIdFactory()
    };
  }
}

export { keyNotFound };
