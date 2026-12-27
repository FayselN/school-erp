// kid-indexed memory cache for maintenance request-verification public keys.
// Fetched only via authenticated local GetPublicKey (CR-KMS-004 Option F1),
// never via any shared cache bus. Fails closed on unknown/disallowed/destroyed/
// invalid keys. Only configured allowlisted kids may trigger an outbound fetch;
// entries expire after a bounded TTL so rotation/revocation is honored and the
// cache size is bounded with oldest-entry eviction.
import type { LocalKmsDevAdapter } from "@platform/kms-adapter";
import { KID_PATTERN } from "@platform/jcs-vectors/envelope";

export const PUBLIC_KEY_CACHE_DEFAULT_TTL_SECONDS = 300;
export const PUBLIC_KEY_CACHE_DEFAULT_MAX_ENTRIES = 16;

export interface CachedPublicKey {
  readonly kid: string;
  readonly algorithm: "Ed25519";
  readonly publicKeyRaw: Buffer;
  readonly publicKeyBase64: string;
  readonly state: "ENABLED";
}

export interface PublicKeyCacheOptions {
  readonly allowedKids: readonly string[];
  readonly ttlSeconds?: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
}

export class PublicKeyCacheError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PublicKeyCacheError";
  }
}

interface CacheEntry {
  readonly record: CachedPublicKey;
  readonly expiresAt: number;
}

export class PublicKeyCache {
  readonly #adapter: LocalKmsDevAdapter;
  readonly #allowedKids: ReadonlySet<string>;
  readonly #ttlMs: number;
  readonly #maxEntries: number;
  readonly #now: () => number;
  readonly #keys = new Map<string, CacheEntry>();

  constructor(adapter: LocalKmsDevAdapter, options: PublicKeyCacheOptions) {
    if (!options || !Array.isArray(options.allowedKids) || options.allowedKids.length === 0) {
      throw new PublicKeyCacheError("At least one allowlisted verification kid is required");
    }
    if (!options.allowedKids.every((kid) => typeof kid === "string" && KID_PATTERN.test(kid))) {
      throw new PublicKeyCacheError("Allowlisted verification kids must match the kid pattern");
    }
    const allowedKids = new Set(options.allowedKids);
    if (allowedKids.size !== options.allowedKids.length) {
      throw new PublicKeyCacheError("Allowlisted verification kids must be unique");
    }
    const ttlSeconds = options.ttlSeconds ?? PUBLIC_KEY_CACHE_DEFAULT_TTL_SECONDS;
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < 5 || ttlSeconds > 3600) {
      throw new PublicKeyCacheError("Public key cache TTL must be an integer between 5 and 3600 seconds");
    }
    const maxEntries = options.maxEntries ?? PUBLIC_KEY_CACHE_DEFAULT_MAX_ENTRIES;
    if (
      !Number.isInteger(maxEntries) ||
      maxEntries < 1 ||
      maxEntries > 64 ||
      maxEntries < allowedKids.size
    ) {
      throw new PublicKeyCacheError(
        "Public key cache max entries must be an integer between the allowlist size and 64"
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
      throw new PublicKeyCacheError("Verification kid is not in the configured allowlist");
    }
  }

  get size(): number {
    this.#pruneExpired(this.#now());
    return this.#keys.size;
  }

  has(kid: string): boolean {
    this.#pruneExpired(this.#now());
    return this.#keys.has(kid);
  }

  async refresh(kid: string): Promise<CachedPublicKey> {
    this.#assertAllowed(kid);
    let result;
    try {
      result = await this.#adapter.getPublicKey({ keyId: kid });
    } catch {
      this.#keys.delete(kid);
      throw new PublicKeyCacheError("Unable to fetch verification public key");
    }
    if (result.algorithm !== "Ed25519" || result.kid !== kid || result.keyId !== kid) {
      this.#keys.delete(kid);
      throw new PublicKeyCacheError("Verification public key response does not match requested kid");
    }
    if (result.state !== "ENABLED") {
      this.#keys.delete(kid);
      throw new PublicKeyCacheError("Verification public key is not in ENABLED state");
    }
    if (
      typeof result.publicKeyBase64 !== "string" ||
      result.publicKeyBase64.length !== 44 ||
      !/^[A-Za-z0-9+/]{43}=$/.test(result.publicKeyBase64)
    ) {
      this.#keys.delete(kid);
      throw new PublicKeyCacheError("Invalid 32-byte Ed25519 public key encoding");
    }
    const raw = Buffer.from(result.publicKeyBase64, "base64");
    if (raw.length !== 32) {
      this.#keys.delete(kid);
      throw new PublicKeyCacheError("Invalid Ed25519 public key length");
    }
    if (typeof result.publicKeyPem !== "string" || !result.publicKeyPem.includes("BEGIN PUBLIC KEY")) {
      this.#keys.delete(kid);
      throw new PublicKeyCacheError("Invalid Ed25519 SPKI PEM");
    }
    const record: CachedPublicKey = Object.freeze({
      kid,
      algorithm: "Ed25519",
      publicKeyRaw: Buffer.from(raw),
      publicKeyBase64: result.publicKeyBase64,
      state: "ENABLED"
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

  async get(kid: string): Promise<CachedPublicKey> {
    this.#assertAllowed(kid);
    const now = this.#now();
    const cached = this.#keys.get(kid);
    if (cached && cached.expiresAt > now) return cached.record;
    // Expired entries are dropped and refreshed; refresh failures fail closed
    // and never serve stale key material.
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
    if (kids.length === 0) throw new PublicKeyCacheError("At least one verification kid is required");
    for (const kid of kids) {
      this.#assertAllowed(kid);
    }
    for (const kid of kids) await this.refresh(kid);
  }
}
