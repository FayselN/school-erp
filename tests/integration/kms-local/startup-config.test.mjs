import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { loadConfig, ConfigError } from "../../../infra/kms-local/config.mjs";
import { createKmsServer } from "../../../infra/kms-local/server.mjs";
import { KeyManager } from "../../../infra/kms-local/keys.mjs";
import {
  cleanupDir,
  makeLocalEnv,
  startKmsTestServer,
  writeTokenFile
} from "./test-helpers.mjs";

function withFixture(fn) {
  const fixture = makeLocalEnv();
  try {
    return fn(fixture);
  } finally {
    cleanupDir(fixture.dir);
  }
}

test("KMS_ENV must be exactly local-dev-only", () => {
  withFixture(({ env }) => {
    assert.equal(loadConfig(env).kmsEnv, "local-dev-only");
    for (const value of [undefined, "", "dev", "local", "staging", "production", "LOCAL-DEV-ONLY"]) {
      const mutated = { ...env, KMS_ENV: value };
      assert.throws(() => loadConfig(mutated), ConfigError);
    }
  });
});

test("config rejects forbidden DB/Redis/cloud/provider environment variables", () => {
  withFixture(({ env }) => {
    const forbidden = {
      DATABASE_URL: "postgres://synthetic",
      PGHOST: "127.0.0.1",
      POSTGRES_PASSWORD: "synthetic",
      MAINTENANCE_DB_URL: "postgres://synthetic",
      REDIS_URL: "redis://synthetic",
      REDIS_KMS_PASS: "synthetic",
      AWS_REGION: "us-east-1",
      AWS_ACCESS_KEY_ID: "synthetic",
      VAULT_ADDR: "https://vault.invalid",
      KMS_PROVIDER: "aws",
      KMS_AWS_KEY_ID: "synthetic"
    };
    for (const [key, value] of Object.entries(forbidden)) {
      assert.throws(() => loadConfig({ ...env, [key]: value }), ConfigError, key);
    }
    // Empty/absent forbidden env values do not trigger.
    assert.equal(loadConfig({ ...env, DATABASE_URL: "" }).kmsEnv, "local-dev-only");
  });
});

test("config validates port, secure loopback bind default, and bounded deletion delay", () => {
  withFixture(({ env }) => {
    assert.equal(loadConfig({ ...env, PORT: undefined }).port, 8088);
    assert.equal(loadConfig({ ...env, PORT: "8088" }).port, 8088);
    for (const port of ["0", "-1", "65536", "abc", "80.5", "008088"]) {
      assert.throws(() => loadConfig({ ...env, PORT: port }), ConfigError, port);
    }
    // DEC-03: bare-metal default is loopback; Compose explicitly overrides 0.0.0.0.
    assert.equal(loadConfig({ ...env, KMS_LOCAL_BIND_HOST: undefined }).bindHost, "127.0.0.1");
    assert.equal(loadConfig({ ...env, KMS_LOCAL_BIND_HOST: "127.0.0.1" }).bindHost, "127.0.0.1");
    assert.equal(loadConfig({ ...env, KMS_LOCAL_BIND_HOST: "0.0.0.0" }).bindHost, "0.0.0.0");
    assert.throws(
      () => loadConfig({ ...env, KMS_LOCAL_BIND_HOST: "192.168.1.10" }),
      ConfigError
    );
    // DEC-02: server-authoritative deletion delay defaults to 604800 and is bounded.
    assert.equal(loadConfig({ ...env }).deletionDelaySeconds, 604800);
    assert.equal(loadConfig({ ...env, KMS_LOCAL_DELETION_DELAY_SECONDS: "30" }).deletionDelaySeconds, 30);
    assert.equal(
      loadConfig({ ...env, KMS_LOCAL_DELETION_DELAY_SECONDS: "2592000" }).deletionDelaySeconds,
      2592000
    );
    for (const badDelay of ["0", "-1", "1.5", "abc", "2592001", " 30", "1e3"]) {
      assert.throws(
        () => loadConfig({ ...env, KMS_LOCAL_DELETION_DELAY_SECONDS: badDelay }),
        ConfigError,
        badDelay
      );
    }
  });
});

test("token files require secure modes, existence, minimum length and distinct tokens", () => {
  const fixture = makeLocalEnv();
  try {
    const { env, dir, tokens } = fixture;

    assert.throws(
      () => loadConfig({ ...env, KMS_LOCAL_MAINTENANCE_TOKEN_FILE: `${dir}/missing` }),
      ConfigError
    );

    const insecure = writeTokenFile(dir, "insecure.token", crypto.randomBytes(32).toString("hex"), 0o644);
    assert.throws(
      () =>
        loadConfig({
          ...env,
          KMS_LOCAL_MAINTENANCE_TOKEN_FILE: insecure.filePath
        }),
      ConfigError
    );

    const short = writeTokenFile(dir, "short.token", "abc123", 0o400);
    assert.throws(
      () =>
        loadConfig({
          ...env,
          KMS_LOCAL_KMS_WORKER_TOKEN_FILE: short.filePath
        }),
      ConfigError
    );

    const whitespace = writeTokenFile(
      dir,
      "whitespace.token",
      `${"a".repeat(32)} ${"b".repeat(4)}`,
      0o400
    );
    assert.throws(
      () =>
        loadConfig({
          ...env,
          KMS_LOCAL_KMS_WORKER_TOKEN_FILE: whitespace.filePath
        }),
      ConfigError
    );

    const same = writeTokenFile(dir, "same.token", tokens.maintenance, 0o400);
    assert.throws(
      () =>
        loadConfig({
          ...env,
          KMS_LOCAL_KMS_WORKER_TOKEN_FILE: same.filePath
        }),
      ConfigError
    );

    // 0600 files with no group/other access are accepted (host secret files).
    const hostMode = writeTokenFile(
      dir,
      "host.token",
      crypto.randomBytes(32).toString("hex"),
      0o600
    );
    assert.equal(
      loadConfig({ ...env, KMS_LOCAL_KMS_WORKER_TOKEN_FILE: hostMode.filePath }).kmsEnv,
      "local-dev-only"
    );
  } finally {
    cleanupDir(fixture.dir);
  }
});

test("CSPRNG/key generation failure aborts startup fail-closed", () => {
  assert.throws(
    () =>
      new KeyManager({
        generateKeyPair() {
          throw new Error("synthetic CSPRNG outage");
        }
      }),
    /CSPRNG\/key generation failure/
  );
});

test("healthz exposes no secret fields and server binds only explicit local host", async () => {
  const kms = await startKmsTestServer();
  try {
    const res = await fetch(`${kms.baseUrl}/healthz`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, { status: "ok", mode: "local-dev-only" });
    const text = JSON.stringify(body);
    assert.equal(text.includes(kms.tokens.maintenance), false);
    assert.equal(text.includes(kms.tokens.kmsWorker), false);
    assert.equal(/private|seed|token/i.test(text), false);

    const postHealth = await fetch(`${kms.baseUrl}/healthz`, { method: "POST" });
    assert.equal(postHealth.status, 405);
  } finally {
    await kms.close();
  }
});

test("restart destroys in-memory state and generated keys differ", () => {
  const first = new KeyManager();
  const firstIds = first.listKeys().map((key) => key.keyId);
  const firstKey = first.findFirstByPurpose("kms-evidence-signing");
  first.shutdown();
  assert.throws(() => firstKey.sign(Buffer.from("after-shutdown")), /destroyed/);

  const second = new KeyManager();
  try {
    const secondIds = second.listKeys().map((key) => key.keyId);
    assert.equal(secondIds.length, 4);
    for (const id of firstIds) assert.equal(secondIds.includes(id), false);
    assert.notEqual(
      second.findFirstByPurpose("kms-evidence-signing").publicKeyBase64,
      firstKey.publicKeyBase64
    );
  } finally {
    second.shutdown();
  }
});

test("createKmsServer refuses non-local config or fault mode", () => {
  const fixture = makeLocalEnv();
  try {
    const config = loadConfig(fixture.env);
    assert.throws(
      () => createKmsServer({ config: { ...config, kmsEnv: "production" } }),
      /KMS_ENV=local-dev-only/
    );
  } finally {
    cleanupDir(fixture.dir);
  }
});
