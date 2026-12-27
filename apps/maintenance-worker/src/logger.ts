// Pino structured logger with mandatory secret/PII redaction (Doc 4.6).
import pino from "pino";

const REDACT_PATHS = [
  "authorization",
  "token",
  "bearerToken",
  "privateKey",
  "privateKeyPem",
  "seed",
  "password",
  "cookie",
  "messageBase64",
  "payload",
  "body",
  "envelope",
  "*.authorization",
  "*.token",
  "*.privateKey",
  "*.password",
  "*.messageBase64",
  "*.payload",
  "*.envelope"
];

export interface WorkerLogger {
  info(event: string, fields?: Record<string, unknown>): void;
  warn(event: string, fields?: Record<string, unknown>): void;
  error(event: string, fields?: Record<string, unknown>): void;
}

export function createMaintenanceWorkerLogger(
  level = process.env.LOG_LEVEL ?? "info"
): WorkerLogger {
  const base = pino({
    name: "maintenance-worker",
    level,
    redact: { paths: REDACT_PATHS, censor: "[REDACTED]" }
  });
  return {
    info(event, fields = {}) {
      base.info({ ...fields, event });
    },
    warn(event, fields = {}) {
      base.warn({ ...fields, event });
    },
    error(event, fields = {}) {
      base.error({ ...fields, event });
    }
  };
}

export { REDACT_PATHS };
