#!/usr/bin/env node
// Node 22 built-in HTTP service for local-dev-only kms-local.
// Built-in modules only; no npm dependencies, DB, Redis, cloud, or Vault access.
import http from "node:http";
import { pathToFileURL } from "node:url";
import { loadConfig, safeConfigSummary } from "./config.mjs";
import { createLogger } from "./logger.mjs";
import { KeyManager } from "./keys.mjs";
import { LifecycleManager, MAX_SIGN_MESSAGE_BYTES } from "./lifecycle.mjs";
import { authenticate, authorizeOperation } from "./auth.mjs";
import { KmsError, errorEnvelope, invalidRequest, accessDenied } from "./errors.mjs";
import { parseFaultMode, applyFault } from "./faults.mjs";

export const MAX_REQUEST_BODY_BYTES = 128 * 1024;
const STRICT_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

const ROUTES = Object.freeze({
  describe: { method: "POST", operation: "DescribeKey", mutating: false },
  sign: { method: "POST", operation: "Sign", mutating: true },
  "schedule-deletion": { method: "POST", operation: "ScheduleKeyDeletion", mutating: true },
  "cancel-deletion": { method: "POST", operation: "CancelKeyDeletion", mutating: true },
  "public-key": { method: "GET", operation: "GetPublicKey", mutating: false }
});

function sendJson(res, status, body) {
  const payload = Buffer.from(JSON.stringify(body), "utf8");
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": payload.length,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  res.end(payload);
}

function readStrictJson(req, { allowEmpty = false } = {}) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_REQUEST_BODY_BYTES) {
        fail(invalidRequest("Request body exceeds maximum allowed size"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("error", () => fail(invalidRequest("Failed to read request body")));
    req.on("end", () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString("utf8");
      if (raw.length === 0) {
        if (allowEmpty) return resolve({});
        return reject(invalidRequest("JSON request body is required"));
      }
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
        return reject(invalidRequest("Content-Type must be application/json"));
      }
      let value;
      try {
        value = JSON.parse(raw);
      } catch {
        return reject(invalidRequest("Malformed JSON request body"));
      }
      if (value === null || typeof value !== "object" || Array.isArray(value)) {
        return reject(invalidRequest("JSON request body must be an object"));
      }
      resolve(value);
    });
  });
}

function assertExactKeys(obj, allowed, required = allowed) {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) throw invalidRequest(`Unknown request field: ${key}`);
  }
  for (const key of required) {
    if (!(key in obj)) throw invalidRequest(`Missing required request field: ${key}`);
  }
}

function decodeStrictBase64(value) {
  if (typeof value !== "string" || value.length === 0 || value.length % 4 !== 0 || !STRICT_BASE64.test(value)) {
    throw invalidRequest("messageBase64 must be canonical RFC 4648 base64 without whitespace");
  }
  const bytes = Buffer.from(value, "base64");
  if (bytes.toString("base64") !== value) {
    throw invalidRequest("messageBase64 must be canonical RFC 4648 base64 without whitespace");
  }
  return bytes;
}

function validateDescribeBody(body) {
  assertExactKeys(body, [], []);
}

function validateSignBody(body) {
  assertExactKeys(body, ["messageBase64", "messageType"]);
  if (body.messageType !== "RAW") throw invalidRequest("messageType must be RAW");
  const bytes = decodeStrictBase64(body.messageBase64);
  if (bytes.length === 0 || bytes.length > MAX_SIGN_MESSAGE_BYTES) {
    throw invalidRequest(`messageBase64 must decode to 1..${MAX_SIGN_MESSAGE_BYTES} bytes`);
  }
  return bytes;
}

function validateScheduleBody(body) {
  // scheduledAt is deliberately not an accepted field: deletion timing is
  // server-authoritative and client-supplied timestamps are rejected as 400.
  assertExactKeys(body, ["deletionDelaySeconds"], []);
  if ("deletionDelaySeconds" in body && !Number.isInteger(body.deletionDelaySeconds)) {
    throw invalidRequest("deletionDelaySeconds must be an integer");
  }
}

function validateCancelBody(body) {
  assertExactKeys(body, ["cancelledAt"], []);
  if ("cancelledAt" in body && typeof body.cancelledAt !== "string") {
    throw invalidRequest("cancelledAt must be an RFC 3339 UTC timestamp");
  }
}

export function createKmsServer({
  config,
  keyManager = new KeyManager(),
  lifecycle,
  logger = createLogger(),
  faultMode = config.faultMode
}) {
  if (!config || config.kmsEnv !== "local-dev-only") {
    throw new Error("kms-local requires KMS_ENV=local-dev-only");
  }
  if (faultMode !== "none" && config.kmsEnv !== "local-dev-only") {
    throw new Error("Fault injection only allowed in local-dev-only");
  }
  const manager =
    lifecycle ??
    new LifecycleManager({
      keyManager,
      defaultDeletionDelaySeconds: config.deletionDelaySeconds
    });
  const server = http.createServer(async (req, res) => {
    const started = Date.now();
    let workload = "unauthenticated";
    let operation = "unknown";
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      if (url.pathname === "/healthz") {
        if (req.method !== "GET") {
          sendJson(res, 405, errorEnvelope(invalidRequest("Method not allowed")));
          return;
        }
        sendJson(res, 200, { status: "ok", mode: "local-dev-only" });
        return;
      }

      // All non-health endpoints require a valid workload bearer token first.
      workload = authenticate(req.headers.authorization, config.tokens);

      const match = /^\/v1\/keys\/([^/]+)\/(describe|sign|schedule-deletion|cancel-deletion|public-key)$/.exec(url.pathname);
      if (!match) {
        throw invalidRequest("Unknown local KMS route");
      }
      let keyId;
      try {
        keyId = decodeURIComponent(match[1]);
      } catch {
        throw invalidRequest("Invalid keyId percent-encoding");
      }
      if (!/^[A-Za-z0-9._:-]{1,128}$/.test(keyId)) {
        throw invalidRequest("Invalid keyId format");
      }
      const route = ROUTES[match[2]];
      operation = route.operation;
      if (req.method !== route.method) {
        sendJson(res, 405, errorEnvelope(invalidRequest("Method not allowed")));
        return;
      }
      authorizeOperation(workload, operation);

      let body = {};
      if (route.method === "POST") {
        body = await readStrictJson(req, { allowEmpty: true });
      }
      if (route.operation === "DescribeKey") validateDescribeBody(body);
      else if (route.operation === "Sign") body = validateSignBody(body);
      else if (route.operation === "ScheduleKeyDeletion") validateScheduleBody(body);
      else if (route.operation === "CancelKeyDeletion") validateCancelBody(body);

      // Authorize key purpose before any state refresh or lifecycle mutation,
      // and return the identical 403 KMS_ACCESS_DENIED envelope for unknown
      // keys and wrong-purpose keys so key existence is never disclosed.
      let key;
      try {
        key = manager.peek ? manager.peek(keyId) : manager.getExisting(keyId);
      } catch (error) {
        if (error instanceof KmsError && error.errorCode === "KMS_KEY_NOT_FOUND") {
          throw accessDenied("KMS access denied");
        }
        throw error;
      }
      authorizeOperation(workload, operation, key.keyPurpose);
      if (manager.refresh) manager.refresh(key);

      if (faultMode !== "none") applyFault(faultMode, operation, key);

      let response;
      if (route.operation === "DescribeKey") response = manager.describe(keyId);
      else if (route.operation === "Sign") response = manager.sign(keyId, body);
      else if (route.operation === "ScheduleKeyDeletion") response = manager.scheduleDeletion(keyId, body);
      else if (route.operation === "CancelKeyDeletion") response = manager.cancelDeletion(keyId, body);
      else response = manager.publicKey(keyId);

      logger.info("kms_operation", {
        workload,
        operation,
        keyId: response.keyId,
        keyPurpose: key.keyPurpose,
        state: response.state ?? key.state
      });
      sendJson(res, 200, response);
    } catch (error) {
      if (error instanceof KmsError) {
        logger.warn("kms_operation_rejected", {
          workload,
          operation,
          errorCode: error.errorCode,
          status: error.httpStatus
        });
        if (!res.headersSent) sendJson(res, error.httpStatus, errorEnvelope(error));
      } else {
        logger.error("kms_internal_error", { workload, operation, errorType: error?.name || "Error" });
        if (!res.headersSent) {
          sendJson(res, 500, errorEnvelope(new KmsError("KMS_INTERNAL_ERROR", "Unexpected internal KMS error")));
        }
      }
    } finally {
      logger.info("http_request", {
        workload,
        operation,
        method: req.method,
        status: res.statusCode,
        durationMs: Date.now() - started
      });
    }
  });

  server.on("clientError", (_err, socket) => {
    if (socket.writable) socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
  });

  return { server, keyManager, lifecycle: manager, logger };
}

export async function startServer({ env = process.env } = {}) {
  const config = loadConfig(env);
  const logger = createLogger();
  const keyManager = new KeyManager();
  const faultMode = parseFaultMode(env);
  const { server } = createKmsServer({ config, keyManager, logger, faultMode });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(config.port, config.bindHost, () => {
      server.off("error", reject);
      resolve();
    });
  });
  logger.info("kms_local_started", safeConfigSummary(config));
  for (const key of keyManager.listKeys()) {
    logger.info("kms_key_initialized", { keyId: key.keyId, keyPurpose: key.keyPurpose, state: key.state });
  }

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    logger.info("kms_local_shutdown", { signal });
    server.close(() => {
      keyManager.shutdown();
      process.exit(0);
    });
    setTimeout(() => {
      keyManager.shutdown();
      process.exit(1);
    }, 5000).unref();
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
  return { server, keyManager, config, logger };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch((error) => {
    // Do not dump config or secrets; startup errors are safe diagnostics.
    console.error(JSON.stringify({ level: "error", service: "kms-local", event: "startup_failed", message: error?.message || "startup failed" }));
    process.exit(1);
  });
}
