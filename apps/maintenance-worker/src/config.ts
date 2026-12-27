// Strict startup configuration for apps/maintenance-worker.
// Fail closed on cross-service DB/Redis credentials, KMS private keys, invalid
// TTLs, or unapproved local endpoints.
import { z } from "zod";

export const REQUEST_TTL_FLOOR_SECONDS = 305;
export const REQUEST_TTL_DEFAULT_SECONDS = 600;
export const FAILURE_TTL_FLOOR_SECONDS = 905;
export const FAILURE_TTL_DEFAULT_SECONDS = 1200;
export const RETRY_MAX_ATTEMPTS_DEFAULT = 5;
export const RETRY_BASE_DELAY_MS_DEFAULT = 1000;
export const RETRY_MAX_DELAY_MS_DEFAULT = 300000;
export const RECONCILIATION_MAX_ATTEMPTS_DEFAULT = 5;
export const RECONCILIATION_BATCH_LIMIT_DEFAULT = 50;

const FORBIDDEN_ENV_PATTERNS: readonly RegExp[] = Object.freeze([
  /^DATABASE_URL$/,
  /^PG[A-Z0-9_]*$/,
  /^POSTGRES_[A-Z0-9_]*$/,
  /^MIGRATOR_DB_URL$/,
  /^SEC_ANCHOR_DB_URL$/,
  /^AUDIT_DB_URL$/,
  /^SVC_[A-Z0-9_]*$/,
  /^KMS_REGISTRY_DB_PASSWORD$/,
  /^KMS_REGISTRY_DB_URL$/,
  /^svc_[a-z0-9_]*$/,
  /^REDIS_KMS_PASS$/,
  /^KMS_WORKER_REDIS_URL$/,
  /^REDIS_API_PASS$/,
  /^REDIS_WORKER_PASS$/,
  /^REDIS_OUTBOX_PASS$/,
  /^REDIS_[A-Z0-9_]*$/,
  /^KMS_MAINTENANCE_REQUEST_SIGNING_PRIVATE_KEY$/,
  /^MAINTENANCE_REQUEST_SIGNING_PRIVATE_KEY$/,
  /^KMS_EVIDENCE_SIGNING_PRIVATE_KEY$/,
  /^KMS_PRIVATE_KEY$/
]);

const KID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export class MaintenanceWorkerConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MaintenanceWorkerConfigError";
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
    MAINTENANCE_DB_URL: z.string().min(1),
    MAINTENANCE_REDIS_URL: z.string().min(1),
    KMS_LOCAL_ENDPOINT: z.string().url(),
    KMS_LOCAL_TOKEN_FILE: z.string().min(1),
    KMS_MAINTENANCE_REQUEST_SIGNING_KEY_ID: z
      .string()
      .regex(KID_PATTERN, "KMS_MAINTENANCE_REQUEST_SIGNING_KEY_ID is invalid"),
    KMS_EVIDENCE_VERIFICATION_KEY_ID: z
      .string()
      .regex(KID_PATTERN, "KMS_EVIDENCE_VERIFICATION_KEY_ID is invalid"),
    KMS_EVIDENCE_VERIFICATION_KEY_IDS: z
      .string()
      .min(1)
      .refine(
        (value) =>
          value
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean)
            .every((part) => KID_PATTERN.test(part)),
        "KMS_EVIDENCE_VERIFICATION_KEY_IDS must be comma-separated kid values"
      )
      .optional(),
    MAINTENANCE_REQUEST_TTL_SECONDS: ttlField(
      "MAINTENANCE_REQUEST_TTL_SECONDS",
      REQUEST_TTL_DEFAULT_SECONDS,
      REQUEST_TTL_FLOOR_SECONDS
    ),
    MAINTENANCE_FAILURE_TTL_SECONDS: ttlField(
      "MAINTENANCE_FAILURE_TTL_SECONDS",
      FAILURE_TTL_DEFAULT_SECONDS,
      FAILURE_TTL_FLOOR_SECONDS
    ),
    MAINTENANCE_CONCURRENCY: z
      .string()
      .optional()
      .default("1")
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= 16),
    MAINTENANCE_HTTP_TIMEOUT_MS: z
      .string()
      .optional()
      .default("5000")
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 100 && value <= 30000),
    MAINTENANCE_RECONCILIATION_INTERVAL_MS: z
      .string()
      .optional()
      .default("60000")
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 1000 && value <= 3600000),
    MAINTENANCE_RECONCILIATION_MAX_ATTEMPTS: z
      .string()
      .optional()
      .default(String(RECONCILIATION_MAX_ATTEMPTS_DEFAULT))
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= 20),
    MAINTENANCE_RETRY_MAX_ATTEMPTS: z
      .string()
      .optional()
      .default(String(RETRY_MAX_ATTEMPTS_DEFAULT))
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= 20),
    MAINTENANCE_RETRY_BASE_DELAY_MS: z
      .string()
      .optional()
      .default(String(RETRY_BASE_DELAY_MS_DEFAULT))
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 100 && value <= 3600000),
    MAINTENANCE_RETRY_MAX_DELAY_MS: z
      .string()
      .optional()
      .default(String(RETRY_MAX_DELAY_MS_DEFAULT))
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 100 && value <= 86400000),
    MAINTENANCE_RECONCILIATION_BATCH_LIMIT: z
      .string()
      .optional()
      .default(String(RECONCILIATION_BATCH_LIMIT_DEFAULT))
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= 100),
    MAINTENANCE_PUBLIC_KEY_CACHE_TTL_SECONDS: z
      .string()
      .optional()
      .default("300")
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 5 && value <= 3600),
    MAINTENANCE_PUBLIC_KEY_CACHE_MAX_ENTRIES: z
      .string()
      .optional()
      .default("16")
      .refine((value) => /^[0-9]+$/.test(value))
      .transform((value) => Number(value))
      .refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= 64)
  })
  .strict();

export interface MaintenanceWorkerConfig {
  readonly kmsEnv: "local-dev-only";
  readonly dbUrl: string;
  readonly redisUrl: string;
  readonly localEndpoint: string;
  readonly localTokenFile: string;
  readonly requestSigningKeyId: string;
  readonly evidenceVerificationKeyId: string;
  readonly evidenceVerificationKeyIds: readonly string[];
  readonly requestTtlSeconds: number;
  readonly failureTtlSeconds: number;
  readonly concurrency: number;
  readonly httpTimeoutMs: number;
  readonly reconciliationIntervalMs: number;
  readonly reconciliationMaxAttempts: number;
  readonly retryMaxAttempts: number;
  readonly retryBaseDelayMs: number;
  readonly retryMaxDelayMs: number;
  readonly reconciliationBatchLimit: number;
  readonly publicKeyCacheTtlSeconds: number;
  readonly publicKeyCacheMaxEntries: number;
}

export function assertNoForbiddenEnv(env: Record<string, string | undefined>): void {
  for (const key of Object.keys(env)) {
    if (!env[key]) continue;
    if (FORBIDDEN_ENV_PATTERNS.some((pattern) => pattern.test(key))) {
      throw new MaintenanceWorkerConfigError(
        `Forbidden cross-service credential/private-key environment variable present for maintenance-worker: ${key}`
      );
    }
  }
}

export function loadMaintenanceWorkerConfig(
  env: Record<string, string | undefined>
): MaintenanceWorkerConfig {
  assertNoForbiddenEnv(env);
  const input: Record<string, string | undefined> = {
    KMS_ENV: env.KMS_ENV,
    MAINTENANCE_DB_URL: env.MAINTENANCE_DB_URL,
    MAINTENANCE_REDIS_URL: env.MAINTENANCE_REDIS_URL,
    KMS_LOCAL_ENDPOINT: env.KMS_LOCAL_ENDPOINT,
    KMS_LOCAL_TOKEN_FILE: env.KMS_LOCAL_TOKEN_FILE,
    KMS_MAINTENANCE_REQUEST_SIGNING_KEY_ID: env.KMS_MAINTENANCE_REQUEST_SIGNING_KEY_ID,
    KMS_EVIDENCE_VERIFICATION_KEY_ID: env.KMS_EVIDENCE_VERIFICATION_KEY_ID,
    KMS_EVIDENCE_VERIFICATION_KEY_IDS: env.KMS_EVIDENCE_VERIFICATION_KEY_IDS,
    MAINTENANCE_REQUEST_TTL_SECONDS: env.MAINTENANCE_REQUEST_TTL_SECONDS,
    MAINTENANCE_FAILURE_TTL_SECONDS: env.MAINTENANCE_FAILURE_TTL_SECONDS,
    MAINTENANCE_CONCURRENCY: env.MAINTENANCE_CONCURRENCY,
    MAINTENANCE_HTTP_TIMEOUT_MS: env.MAINTENANCE_HTTP_TIMEOUT_MS,
    MAINTENANCE_RECONCILIATION_INTERVAL_MS: env.MAINTENANCE_RECONCILIATION_INTERVAL_MS,
    MAINTENANCE_RECONCILIATION_MAX_ATTEMPTS: env.MAINTENANCE_RECONCILIATION_MAX_ATTEMPTS,
    MAINTENANCE_RETRY_MAX_ATTEMPTS: env.MAINTENANCE_RETRY_MAX_ATTEMPTS,
    MAINTENANCE_RETRY_BASE_DELAY_MS: env.MAINTENANCE_RETRY_BASE_DELAY_MS,
    MAINTENANCE_RETRY_MAX_DELAY_MS: env.MAINTENANCE_RETRY_MAX_DELAY_MS,
    MAINTENANCE_RECONCILIATION_BATCH_LIMIT: env.MAINTENANCE_RECONCILIATION_BATCH_LIMIT,
    MAINTENANCE_PUBLIC_KEY_CACHE_TTL_SECONDS: env.MAINTENANCE_PUBLIC_KEY_CACHE_TTL_SECONDS,
    MAINTENANCE_PUBLIC_KEY_CACHE_MAX_ENTRIES: env.MAINTENANCE_PUBLIC_KEY_CACHE_MAX_ENTRIES
  };
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new MaintenanceWorkerConfigError(`Invalid maintenance-worker startup configuration: ${details}`);
  }
  const data = parsed.data;

  let db: URL;
  try {
    db = new URL(data.MAINTENANCE_DB_URL);
  } catch {
    throw new MaintenanceWorkerConfigError("MAINTENANCE_DB_URL is not a valid URL");
  }
  if (db.protocol !== "postgresql:" && db.protocol !== "postgres:") {
    throw new MaintenanceWorkerConfigError("MAINTENANCE_DB_URL must use postgresql://");
  }
  if (db.username !== "svc_maintenance_login") {
    throw new MaintenanceWorkerConfigError("MAINTENANCE_DB_URL must use svc_maintenance_login");
  }
  if (!db.password) {
    throw new MaintenanceWorkerConfigError("MAINTENANCE_DB_URL must include a password");
  }

  let redis: URL;
  try {
    redis = new URL(data.MAINTENANCE_REDIS_URL);
  } catch {
    throw new MaintenanceWorkerConfigError("MAINTENANCE_REDIS_URL is not a valid URL");
  }
  if (redis.protocol !== "redis:" && redis.protocol !== "rediss:") {
    throw new MaintenanceWorkerConfigError("MAINTENANCE_REDIS_URL must use redis://");
  }
  if (redis.username !== "redis_maintenance" || !redis.password) {
    throw new MaintenanceWorkerConfigError(
      "MAINTENANCE_REDIS_URL must use redis_maintenance ACL credentials"
    );
  }

  let endpoint: URL;
  try {
    endpoint = new URL(data.KMS_LOCAL_ENDPOINT);
  } catch {
    throw new MaintenanceWorkerConfigError("KMS_LOCAL_ENDPOINT is not a valid URL");
  }
  if (endpoint.protocol !== "http:" || !["127.0.0.1", "localhost", "kms-local"].includes(endpoint.hostname)) {
    throw new MaintenanceWorkerConfigError("KMS_LOCAL_ENDPOINT must point to an approved local kms-local host");
  }
  if (data.MAINTENANCE_RETRY_MAX_DELAY_MS < data.MAINTENANCE_RETRY_BASE_DELAY_MS) {
    throw new MaintenanceWorkerConfigError(
      "MAINTENANCE_RETRY_MAX_DELAY_MS must be >= MAINTENANCE_RETRY_BASE_DELAY_MS"
    );
  }
  const verificationKeyIds = data.KMS_EVIDENCE_VERIFICATION_KEY_IDS
    ? data.KMS_EVIDENCE_VERIFICATION_KEY_IDS.split(",").map((part) => part.trim()).filter(Boolean)
    : [data.KMS_EVIDENCE_VERIFICATION_KEY_ID];
  if (!verificationKeyIds.includes(data.KMS_EVIDENCE_VERIFICATION_KEY_ID)) {
    throw new MaintenanceWorkerConfigError(
      "KMS_EVIDENCE_VERIFICATION_KEY_IDS must include KMS_EVIDENCE_VERIFICATION_KEY_ID"
    );
  }
  if (new Set(verificationKeyIds).size !== verificationKeyIds.length) {
    throw new MaintenanceWorkerConfigError("KMS_EVIDENCE_VERIFICATION_KEY_IDS contains duplicates");
  }

  return Object.freeze({
    kmsEnv: data.KMS_ENV,
    dbUrl: data.MAINTENANCE_DB_URL,
    redisUrl: data.MAINTENANCE_REDIS_URL,
    localEndpoint: endpoint.origin + endpoint.pathname.replace(/\/+$/, ""),
    localTokenFile: data.KMS_LOCAL_TOKEN_FILE,
    requestSigningKeyId: data.KMS_MAINTENANCE_REQUEST_SIGNING_KEY_ID,
    evidenceVerificationKeyId: data.KMS_EVIDENCE_VERIFICATION_KEY_ID,
    evidenceVerificationKeyIds: Object.freeze(verificationKeyIds),
    requestTtlSeconds: data.MAINTENANCE_REQUEST_TTL_SECONDS,
    failureTtlSeconds: data.MAINTENANCE_FAILURE_TTL_SECONDS,
    concurrency: data.MAINTENANCE_CONCURRENCY,
    httpTimeoutMs: data.MAINTENANCE_HTTP_TIMEOUT_MS,
    reconciliationIntervalMs: data.MAINTENANCE_RECONCILIATION_INTERVAL_MS,
    reconciliationMaxAttempts: data.MAINTENANCE_RECONCILIATION_MAX_ATTEMPTS,
    retryMaxAttempts: data.MAINTENANCE_RETRY_MAX_ATTEMPTS,
    retryBaseDelayMs: data.MAINTENANCE_RETRY_BASE_DELAY_MS,
    retryMaxDelayMs: data.MAINTENANCE_RETRY_MAX_DELAY_MS,
    reconciliationBatchLimit: data.MAINTENANCE_RECONCILIATION_BATCH_LIMIT,
    publicKeyCacheTtlSeconds: data.MAINTENANCE_PUBLIC_KEY_CACHE_TTL_SECONDS,
    publicKeyCacheMaxEntries: data.MAINTENANCE_PUBLIC_KEY_CACHE_MAX_ENTRIES
  });
}

export function safeMaintenanceWorkerConfigSummary(
  config: MaintenanceWorkerConfig
): Record<string, unknown> {
  return {
    kmsEnv: config.kmsEnv,
    localEndpoint: config.localEndpoint,
    requestSigningKeyId: config.requestSigningKeyId,
    evidenceVerificationKeyId: config.evidenceVerificationKeyId,
    evidenceVerificationKeyIds: config.evidenceVerificationKeyIds,
    requestTtlSeconds: config.requestTtlSeconds,
    failureTtlSeconds: config.failureTtlSeconds,
    concurrency: config.concurrency,
    reconciliationIntervalMs: config.reconciliationIntervalMs,
    reconciliationMaxAttempts: config.reconciliationMaxAttempts,
    retryMaxAttempts: config.retryMaxAttempts,
    retryBaseDelayMs: config.retryBaseDelayMs,
    retryMaxDelayMs: config.retryMaxDelayMs,
    reconciliationBatchLimit: config.reconciliationBatchLimit,
    publicKeyCacheTtlSeconds: config.publicKeyCacheTtlSeconds,
    publicKeyCacheMaxEntries: config.publicKeyCacheMaxEntries
  };
}
