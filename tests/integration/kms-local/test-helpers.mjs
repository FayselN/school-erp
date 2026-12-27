import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../../../infra/kms-local/config.mjs";
import { createKmsServer } from "../../../infra/kms-local/server.mjs";
import { KeyManager } from "../../../infra/kms-local/keys.mjs";
import { LifecycleManager } from "../../../infra/kms-local/lifecycle.mjs";

export const silentLogger = {
  info() {},
  warn() {},
  error() {}
};

export function makeTempTokenDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kms-local-test-"));
  fs.chmodSync(dir, 0o700);
  return dir;
}

export function writeTokenFile(dir, name, value = crypto.randomBytes(32).toString("hex"), mode = 0o400) {
  const filePath = path.join(dir, name);
  fs.writeFileSync(filePath, value, { mode });
  fs.chmodSync(filePath, mode);
  return { filePath, value };
}

export function cleanupDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Best effort test cleanup.
  }
}

export function makeLocalEnv({ maintenanceToken, kmsWorkerToken, extra = {} } = {}) {
  const dir = makeTempTokenDir();
  const maint = writeTokenFile(
    dir,
    "maintenance.token",
    maintenanceToken ?? crypto.randomBytes(32).toString("hex")
  );
  const kms = writeTokenFile(
    dir,
    "kms-worker.token",
    kmsWorkerToken ?? crypto.randomBytes(32).toString("hex")
  );
  const env = {
    KMS_ENV: "local-dev-only",
    PORT: "8088",
    KMS_LOCAL_BIND_HOST: "127.0.0.1",
    KMS_LOCAL_MAINTENANCE_TOKEN_FILE: maint.filePath,
    KMS_LOCAL_KMS_WORKER_TOKEN_FILE: kms.filePath,
    ...extra
  };
  return {
    dir,
    env,
    tokens: {
      maintenance: maint.value,
      kmsWorker: kms.value
    }
  };
}

export async function startKmsTestServer(options = {}) {
  const fixture = makeLocalEnv(options);
  const config = options.config ?? loadConfig(fixture.env);
  const keyManager =
    options.keyManager ??
    new KeyManager({
      ...(options.now ? { now: options.now } : {}),
      ...(options.generateId ? { generateId: options.generateId } : {}),
      ...(options.generateKeyPair ? { generateKeyPair: options.generateKeyPair } : {})
    });
  const lifecycle =
    options.lifecycle ??
    new LifecycleManager({
      keyManager,
      ...(options.now ? { now: options.now } : {}),
      defaultDeletionDelaySeconds: config.deletionDelaySeconds
    });
  const { server } = createKmsServer({
    config,
    keyManager,
    lifecycle,
    logger: silentLogger,
    faultMode: options.faultMode ?? config.faultMode
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    baseUrl,
    server,
    config,
    keyManager,
    lifecycle,
    tokens: fixture.tokens,
    keyIdFor(purpose, index = 0) {
      return keyManager.listKeys().filter((key) => key.keyPurpose === purpose)[index]?.keyId;
    },
    async close() {
      await new Promise((resolve) => server.close(resolve));
      keyManager.shutdown();
      cleanupDir(fixture.dir);
    }
  };
}

export async function requestJson(baseUrl, method, route, { token, body, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (token !== undefined) requestHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined) requestHeaders["Content-Type"] = "application/json";
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: requestHeaders,
    ...(body !== undefined
      ? { body: typeof body === "string" ? body : JSON.stringify(body) }
      : {})
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, headers: response.headers, text, json };
}

export async function signViaKms({ baseUrl, token, keyId, messageBytes }) {
  const res = await requestJson(baseUrl, "POST", `/v1/keys/${encodeURIComponent(keyId)}/sign`, {
    token,
    body: {
      messageBase64: Buffer.from(messageBytes).toString("base64"),
      messageType: "RAW"
    }
  });
  return res;
}
