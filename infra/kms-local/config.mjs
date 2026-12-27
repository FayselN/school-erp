// Fail-closed local-only configuration for kms-local (CR-KMS-006 D1).
import fs from "node:fs";
import { parseFaultMode } from "./faults.mjs";
import {
  DEFAULT_DELETION_DELAY_SECONDS,
  MAX_DELETION_DELAY_SECONDS,
  MIN_DELETION_DELAY_SECONDS
} from "./lifecycle.mjs";

const FORBIDDEN_ENV_PATTERNS = [
  /^DATABASE_URL$/,
  /^PG[A-Z0-9_]*$/,
  /^POSTGRES_[A-Z0-9_]*$/,
  /^MAINTENANCE_DB_URL$/,
  /^MIGRATOR_DB_URL$/,
  /^SEC_ANCHOR_DB_URL$/,
  /^REDIS_[A-Z0-9_]*$/,
  /^AWS_[A-Z0-9_]*$/,
  /^VAULT_[A-Z0-9_]*$/,
  /^KMS_PROVIDER$/,
  /^KMS_AWS_[A-Z0-9_]*$/,
  /^KMS_VAULT_[A-Z0-9_]*$/
];

const TOKEN_ENV = Object.freeze({
  maintenance: "KMS_LOCAL_MAINTENANCE_TOKEN_FILE",
  kmsWorker: "KMS_LOCAL_KMS_WORKER_TOKEN_FILE"
});

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConfigError";
  }
}

function readTokenFile(filePath, label) {
  if (!filePath || typeof filePath !== "string") {
    throw new ConfigError(`${label} token file path is required`);
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    throw new ConfigError(`${label} token file is missing or inaccessible`);
  }
  if (!stat.isFile()) {
    throw new ConfigError(`${label} token path must be a regular file`);
  }
  if ((stat.mode & 0o077) !== 0) {
    throw new ConfigError(`${label} token file permissions must not grant group/other access (expected 0400)`);
  }
  let value;
  try {
    value = fs.readFileSync(filePath, "utf8").trim();
  } catch {
    throw new ConfigError(`${label} token file is not readable`);
  }
  if (value.length < 32 || /\s/.test(value)) {
    throw new ConfigError(`${label} token must be a single secret value of at least 32 characters`);
  }
  return value;
}

export function loadConfig(env = process.env) {
  if (env.KMS_ENV !== "local-dev-only") {
    throw new ConfigError("KMS_ENV must be exactly 'local-dev-only'");
  }

  for (const key of Object.keys(env)) {
    if (!env[key]) continue;
    if (FORBIDDEN_ENV_PATTERNS.some((pattern) => pattern.test(key))) {
      throw new ConfigError(`Forbidden database/Redis/cloud/provider environment variable present: ${key}`);
    }
  }

  const rawPort = env.PORT ?? "8088";
  if (!/^[0-9]{1,5}$/.test(rawPort)) {
    throw new ConfigError("PORT must be an integer between 1 and 65535");
  }
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError("PORT must be an integer between 1 and 65535");
  }

  // Secure bare-metal default: loopback only. Compose explicitly overrides
  // KMS_LOCAL_BIND_HOST=0.0.0.0 inside the isolated container network.
  const bindHost = env.KMS_LOCAL_BIND_HOST ?? "127.0.0.1";
  if (bindHost !== "0.0.0.0" && bindHost !== "127.0.0.1") {
    throw new ConfigError("KMS_LOCAL_BIND_HOST must be 127.0.0.1 (direct test) or 0.0.0.0 (container internal)");
  }

  const rawDeletionDelay = env.KMS_LOCAL_DELETION_DELAY_SECONDS ?? String(DEFAULT_DELETION_DELAY_SECONDS);
  if (!/^[0-9]{1,8}$/.test(rawDeletionDelay)) {
    throw new ConfigError(
      `KMS_LOCAL_DELETION_DELAY_SECONDS must be an integer between ${MIN_DELETION_DELAY_SECONDS} and ${MAX_DELETION_DELAY_SECONDS}`
    );
  }
  const deletionDelaySeconds = Number(rawDeletionDelay);
  if (
    !Number.isInteger(deletionDelaySeconds) ||
    deletionDelaySeconds < MIN_DELETION_DELAY_SECONDS ||
    deletionDelaySeconds > MAX_DELETION_DELAY_SECONDS
  ) {
    throw new ConfigError(
      `KMS_LOCAL_DELETION_DELAY_SECONDS must be an integer between ${MIN_DELETION_DELAY_SECONDS} and ${MAX_DELETION_DELAY_SECONDS}`
    );
  }

  const maintenanceToken = readTokenFile(env[TOKEN_ENV.maintenance], "maintenance-worker");
  const kmsWorkerToken = readTokenFile(env[TOKEN_ENV.kmsWorker], "kms-worker");
  if (maintenanceToken === kmsWorkerToken) {
    throw new ConfigError("maintenance-worker and kms-worker tokens must be distinct");
  }
  if (maintenanceToken.length < 32 || kmsWorkerToken.length < 32) {
    throw new ConfigError("Local KMS tokens must be CSPRNG secrets of at least 32 characters");
  }

  const faultMode = parseFaultMode(env);

  return Object.freeze({
    kmsEnv: "local-dev-only",
    port,
    bindHost,
    deletionDelaySeconds,
    faultMode,
    tokenFiles: Object.freeze({
      maintenance: env[TOKEN_ENV.maintenance],
      kmsWorker: env[TOKEN_ENV.kmsWorker]
    }),
    // Token values are kept only in memory; never logged/serialized by config helpers.
    tokens: Object.freeze({
      "maintenance-worker": maintenanceToken,
      "kms-worker": kmsWorkerToken
    })
  });
}

export function safeConfigSummary(config) {
  return {
    mode: config.kmsEnv,
    port: config.port,
    bindHost: config.bindHost,
    deletionDelaySeconds: config.deletionDelaySeconds,
    faultMode: config.faultMode,
    tokenFiles: {
      maintenance: config.tokenFiles.maintenance,
      kmsWorker: config.tokenFiles.kmsWorker
    }
  };
}
