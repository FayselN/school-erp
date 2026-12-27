// Strict startup configuration for apps/kms-worker.
// Fail closed on DB/worker credentials, maintenance private keys, invalid TTLs.
import { z } from "zod";

export const REQUEST_TTL_FLOOR_SECONDS = 305;
export const REQUEST_TTL_DEFAULT_SECONDS = 600;
export const FAILURE_TTL_FLOOR_SECONDS = 905;
export const FAILURE_TTL_DEFAULT_SECONDS = 1200;
export const PUBLIC_KEY_CACHE_TTL_DEFAULT_SECONDS = 300;
export const PUBLIC_KEY_CACHE_MAX_ENTRIES_DEFAULT = 16;

const FORBIDDEN_ENV_PATTERNS: readonly RegExp[] = Object.freeze([
  /^DATABASE_URL$/,
  /^PG[A-Z0-9_]*$/,
  /^POSTGRES_[A-Z0-9_]*$/,
  /^MAINTENANCE_DB_URL$/,
  /^MIGRATOR_DB_URL$/,
  /^SEC_ANCHOR_DB_URL$/,
  /^MAINTENANCE_REDIS_URL$/,
  /^REDIS_URL$/,
  /^REDIS_[A-Z0-9_]*$/,
  /^REDIS_MAINTENANCE_PASS$/,
  /^KMS_MAINTENANCE_REQUEST_SIGNING_PRIVATE_KEY$/,
  /^MAINTENANCE_REQUEST_SIGNING_PRIVATE_KEY$/,
  /^MAINTENANCE_SIGNING_PRIVATE_KEY$/,
  /^KMS_EVIDENCE_SIGNING_PRIVATE_KEY$/,
  /^KMS_PRIVATE_KEY$/,
  /^SVC_[A-Z0-9_]*$/,
  /^KMS_REGISTRY_DB_PASSWORD$/,
  /^KMS_REGISTRY_DB_URL$/,
  /^svc_[a-z0-9_]*$/
]);

export class KmsWorkerConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KmsWorkerConfigError";
  }
}

const ttlField = (name: string, defaultValue: number, floor: number) =>
  z
    .string()
    .optional()
    .default(String(defaultValue))
    .refine((value) => /^[0-9]+$/.test(value), `${name} must be an integer number of seconds`)
    .transform((value) => Number(value))
    .refine((value) => Number.isSafeInteger(value), `${name} must be an integer`)
    .refine((value) => value >= floor, `${name} must be >= ${floor} seconds`);

const schema = z
  .object({
    KMS_ENV: z.literal("local-dev-only"),
    KMS_LOCAL_ENDPOINT: z.string().url(),
    KMS_LOCAL_TOKEN_FILE: z.string().min(1),
    KMS_EVIDENCE_SIGNING_KEY_ID: z
      .string()
      .regex(/^[A-Za-z0-9._:-]{1,128}$/, "KMS_EVIDENCE_SIGNING_KEY_ID is invalid"),
    KMS_MAINTENANCE_REQUEST_KEY_IDS: z
      .string()
      .min(1)
      .refine(
        (value) =>
          value
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean)
            .every((part) => /^[A-Za-z0-9._:-]{1,128}$/.test(part)),
        "KMS_MAINTENANCE_REQUEST_KEY_IDS must be comma-separated kid values"
      ),
    KMS_WORKER_REDIS_URL: z
      .string()
      .min(1)
      .refine((value) => {
        try {
          const url = new URL(value);
          return (url.protocol === "redis:" || url.protocol === "rediss:") && url.username === "redis_kms";
        } catch {
          return false;
        }
      }, "KMS_WORKER_REDIS_URL must be redis://redis_kms:<password>@<host>:<port>"),
    KMS_REQUEST_TTL_SECONDS: ttlField(
      "KMS_REQUEST_TTL_SECONDS",
      REQUEST_TTL_DEFAULT_SECONDS,
      REQUEST_TTL_FLOOR_SECONDS
    ),
    KMS_FAILURE_TTL_SECONDS: ttlField(
      "KMS_FAILURE_TTL_SECONDS",
      FAILURE_TTL_DEFAULT_SECONDS,
      FAILURE_TTL_FLOOR_SECONDS
    ),
    KMS_WORKER_CONCURRENCY: z
      .string()
      .optional()
      .default("1")
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= 16),
    KMS_HTTP_TIMEOUT_MS: z
      .string()
      .optional()
      .default("5000")
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 100 && value <= 30000),
    KMS_PUBLIC_KEY_CACHE_TTL_SECONDS: z
      .string()
      .optional()
      .default(String(PUBLIC_KEY_CACHE_TTL_DEFAULT_SECONDS))
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 5 && value <= 3600),
    KMS_PUBLIC_KEY_CACHE_MAX_ENTRIES: z
      .string()
      .optional()
      .default(String(PUBLIC_KEY_CACHE_MAX_ENTRIES_DEFAULT))
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= 64)
  })
  .strict();

export interface KmsWorkerConfig {
  readonly kmsEnv: "local-dev-only";
  readonly localEndpoint: string;
  readonly localTokenFile: string;
  readonly evidenceSigningKeyId: string;
  readonly maintenanceRequestKeyIds: readonly string[];
  readonly redisUrl: string;
  readonly requestTtlSeconds: number;
  readonly failureTtlSeconds: number;
  readonly concurrency: number;
  readonly httpTimeoutMs: number;
  readonly publicKeyCacheTtlSeconds: number;
  readonly publicKeyCacheMaxEntries: number;
}

export function assertNoForbiddenEnv(env: Record<string, string | undefined>): void {
  for (const key of Object.keys(env)) {
    if (!env[key]) continue;
    if (FORBIDDEN_ENV_PATTERNS.some((pattern) => pattern.test(key))) {
      throw new KmsWorkerConfigError(
        `Forbidden DB credential/private-key environment variable present for kms-worker: ${key}`
      );
    }
  }
}

export function loadKmsWorkerConfig(env: Record<string, string | undefined>): KmsWorkerConfig {
  assertNoForbiddenEnv(env);
  const input: Record<string, string | undefined> = {
    KMS_ENV: env.KMS_ENV,
    KMS_LOCAL_ENDPOINT: env.KMS_LOCAL_ENDPOINT,
    KMS_LOCAL_TOKEN_FILE: env.KMS_LOCAL_TOKEN_FILE,
    KMS_EVIDENCE_SIGNING_KEY_ID: env.KMS_EVIDENCE_SIGNING_KEY_ID,
    KMS_MAINTENANCE_REQUEST_KEY_IDS: env.KMS_MAINTENANCE_REQUEST_KEY_IDS,
    KMS_WORKER_REDIS_URL: env.KMS_WORKER_REDIS_URL,
    KMS_REQUEST_TTL_SECONDS: env.KMS_REQUEST_TTL_SECONDS,
    KMS_FAILURE_TTL_SECONDS: env.KMS_FAILURE_TTL_SECONDS,
    KMS_WORKER_CONCURRENCY: env.KMS_WORKER_CONCURRENCY,
    KMS_HTTP_TIMEOUT_MS: env.KMS_HTTP_TIMEOUT_MS,
    KMS_PUBLIC_KEY_CACHE_TTL_SECONDS: env.KMS_PUBLIC_KEY_CACHE_TTL_SECONDS,
    KMS_PUBLIC_KEY_CACHE_MAX_ENTRIES: env.KMS_PUBLIC_KEY_CACHE_MAX_ENTRIES
  };
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new KmsWorkerConfigError(`Invalid kms-worker startup configuration: ${details}`);
  }
  const data = parsed.data;
  let endpoint: URL;
  try {
    endpoint = new URL(data.KMS_LOCAL_ENDPOINT);
  } catch {
    throw new KmsWorkerConfigError("KMS_LOCAL_ENDPOINT is not a valid URL");
  }
  if (endpoint.protocol !== "http:" || !["127.0.0.1", "localhost", "kms-local"].includes(endpoint.hostname)) {
    throw new KmsWorkerConfigError("KMS_LOCAL_ENDPOINT must point to an approved local kms-local host");
  }
  return Object.freeze({
    kmsEnv: data.KMS_ENV,
    localEndpoint: endpoint.origin + endpoint.pathname.replace(/\/+$/, ""),
    localTokenFile: data.KMS_LOCAL_TOKEN_FILE,
    evidenceSigningKeyId: data.KMS_EVIDENCE_SIGNING_KEY_ID,
    maintenanceRequestKeyIds: Object.freeze(
      data.KMS_MAINTENANCE_REQUEST_KEY_IDS.split(",").map((part) => part.trim()).filter(Boolean)
    ),
    redisUrl: data.KMS_WORKER_REDIS_URL,
    requestTtlSeconds: data.KMS_REQUEST_TTL_SECONDS,
    failureTtlSeconds: data.KMS_FAILURE_TTL_SECONDS,
    concurrency: data.KMS_WORKER_CONCURRENCY,
    httpTimeoutMs: data.KMS_HTTP_TIMEOUT_MS,
    publicKeyCacheTtlSeconds: data.KMS_PUBLIC_KEY_CACHE_TTL_SECONDS,
    publicKeyCacheMaxEntries: data.KMS_PUBLIC_KEY_CACHE_MAX_ENTRIES
  });
}

export function safeKmsWorkerConfigSummary(config: KmsWorkerConfig): Record<string, unknown> {
  return {
    kmsEnv: config.kmsEnv,
    localEndpoint: config.localEndpoint,
    evidenceSigningKeyId: config.evidenceSigningKeyId,
    maintenanceRequestKeyIds: config.maintenanceRequestKeyIds,
    requestTtlSeconds: config.requestTtlSeconds,
    failureTtlSeconds: config.failureTtlSeconds,
    concurrency: config.concurrency,
    publicKeyCacheTtlSeconds: config.publicKeyCacheTtlSeconds,
    publicKeyCacheMaxEntries: config.publicKeyCacheMaxEntries
  };
}
