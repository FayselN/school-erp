// Ephemeral in-memory Ed25519 key management for kms-local (CR-KMS-004/006).
// Private KeyObjects are never serialized, logged, returned, or persisted.
import crypto from "node:crypto";
import { keyNotFound, KmsError } from "./errors.mjs";

export function uuidv7(nowMillis = Date.now()) {
  const bytes = crypto.randomBytes(16);
  const ts = BigInt(nowMillis);
  bytes[0] = Number((ts >> 40n) & 0xffn);
  bytes[1] = Number((ts >> 32n) & 0xffn);
  bytes[2] = Number((ts >> 24n) & 0xffn);
  bytes[3] = Number((ts >> 16n) & 0xffn);
  bytes[4] = Number((ts >> 8n) & 0xffn);
  bytes[5] = Number(ts & 0xffn);
  // version 7 and RFC 9562 variant 10xx
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const KEY_PURPOSES = Object.freeze([
  "maintenance-request-signing",
  "kms-evidence-signing",
  "tenant-closure-target"
]);

export const KEY_STATES = Object.freeze(["ENABLED", "PENDING_DELETION", "DESTROYED"]);

export const LOCAL_KEY_ARN_PREFIX = "arn:local-kms:local-dev-only:key/";

export class KeyRecord {
  #privateKey;
  #publicKeyObject;
  #publicKeyBytes;

  constructor({ keyId, keyPurpose, createdAt, generateKeyPair = (type) => crypto.generateKeyPairSync(type) }) {
    const { publicKey, privateKey } = generateKeyPair("ed25519");
    this.keyId = keyId;
    this.kid = keyId;
    this.keyArn = `${LOCAL_KEY_ARN_PREFIX}${keyId}`;
    this.keyPurpose = keyPurpose;
    this.algorithm = "Ed25519";
    this.state = "ENABLED";
    this.keyUsage = keyPurpose === "tenant-closure-target" ? "SIMULATED_LIFECYCLE_ONLY" : "SIGN_VERIFY";
    this.createdAt = createdAt;
    this.deletionScheduledAt = null;
    this.deletionEffectiveAt = null;
    this.#publicKeyObject = publicKey;
    this.#privateKey = privateKey;
    const der = publicKey.export({ type: "spki", format: "der" });
    const raw = der.subarray(der.length - 32);
    if (raw.length !== 32) throw new Error("Unexpected Ed25519 public key encoding length");
    this.#publicKeyBytes = Buffer.from(raw);
  }

  get publicKeyBase64() {
    return this.#publicKeyBytes.toString("base64");
  }

  get publicKeyPem() {
    return this.#publicKeyObject.export({ type: "spki", format: "pem" }).toString();
  }

  publicKeyBytes() {
    return Buffer.from(this.#publicKeyBytes);
  }

  sign(messageBytes) {
    if (!this.#privateKey) {
      throw new KmsError("KMS_KEY_ALREADY_DELETED", "KMS key private material is destroyed");
    }
    return crypto.sign(null, messageBytes, this.#privateKey);
  }

  destroyPrivateMaterial() {
    this.#privateKey = null;
  }

  metadata() {
    return {
      keyId: this.keyId,
      keyArn: this.keyArn,
      kid: this.kid,
      keyPurpose: this.keyPurpose,
      algorithm: this.algorithm,
      state: this.state,
      keyUsage: this.keyUsage,
      createdAt: this.createdAt,
      deletionScheduledAt: this.deletionScheduledAt,
      deletionEffectiveAt: this.deletionEffectiveAt
    };
  }
}

export class KeyManager {
  constructor({ now = () => Date.now(), generateId = uuidv7, generateKeyPair } = {}) {
    this._now = now;
    this._generateId = generateId;
    this._generateKeyPair = generateKeyPair;
    this._keys = new Map();
    const createdAt = new Date(this._now()).toISOString();
    this._createKey("maintenance-request-signing", createdAt);
    this._createKey("kms-evidence-signing", createdAt);
    this._createKey("tenant-closure-target", createdAt);
    this._createKey("tenant-closure-target", createdAt);
  }

  _createKey(keyPurpose, createdAt) {
    let keyId;
    let record;
    try {
      keyId = `local-${this._generateId()}`;
      record = new KeyRecord({
        keyId,
        keyPurpose,
        createdAt,
        ...(this._generateKeyPair ? { generateKeyPair: this._generateKeyPair } : {})
      });
    } catch (error) {
      throw new Error(`CSPRNG/key generation failure: ${error instanceof Error ? error.message : "unknown"}`);
    }
    this._keys.set(keyId, record);
    return record;
  }

  listKeys() {
    return [...this._keys.values()];
  }

  getKey(keyId) {
    if (typeof keyId !== "string" || keyId.length === 0 || keyId.length > 128) {
      throw keyNotFound();
    }
    const key = this._keys.get(keyId);
    if (!key) throw keyNotFound();
    return key;
  }

  findFirstByPurpose(purpose) {
    return this.listKeys().find((key) => key.keyPurpose === purpose) ?? null;
  }

  shutdown() {
    for (const key of this._keys.values()) key.destroyPrivateMaterial();
    this._keys.clear();
  }
}

export function newLocalAwsRequestId(now = () => Date.now()) {
  return `local-aws-${uuidv7(now())}`;
}
