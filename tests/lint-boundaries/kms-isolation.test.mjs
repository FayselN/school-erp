import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(root, rel));

function sourceFiles(dir) {
  const out = [];
  const absolute = path.join(root, dir);
  for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...sourceFiles(rel));
    else if (/\.(ts|mjs|js)$/.test(entry.name)) out.push(rel);
  }
  return out;
}

test("kms-worker imports no PostgreSQL/DB driver and carries no DB dependencies or env", () => {
  const prohibitedImport = /from\s+["'](?:pg|pg-[^"']*|postgres|postgres-[^"']*|drizzle-orm[^"']*|prisma[^"']*|kysely|slonik|@neondatabase\/[^"']+)["']/;
  for (const rel of sourceFiles("apps/kms-worker/src")) {
    const text = read(rel);
    assert.equal(prohibitedImport.test(text), false, `${rel} imports a prohibited DB driver`);
    assert.equal(/require\(\s*["'](?:pg|postgres|ioredis|bullmq|@aws-sdk)/.test(text), false, `${rel} uses require`);
  }
  const pkg = JSON.parse(read("apps/kms-worker/package.json"));
  for (const section of ["dependencies", "devDependencies"]) {
    for (const dep of Object.keys(pkg[section] ?? {})) {
      assert.equal(
        ["pg", "postgres", "drizzle-orm", "prisma", "kysely", "slonik"].includes(dep),
        false,
        `apps/kms-worker/package.json declares prohibited DB dependency ${dep}`
      );
    }
  }
  const envExample = read("apps/kms-worker/.env.example")
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");
  assert.equal(/DATABASE_URL|POSTGRES_|PGHOST|PGUSER|svc_maintenance_login|svc_sec_anchor_login/.test(envExample), false);
});

test("kms-local is dependency-free and imports only Node built-ins/relative modules", () => {
  const files = sourceFiles("infra/kms-local");
  assert.ok(files.length >= 8);
  for (const rel of files) {
    const text = read(rel);
    for (const match of text.matchAll(/import\s+(?:[^"']+\s+from\s+)?["']([^"']+)["']/g)) {
      const spec = match[1];
      assert.equal(
        spec.startsWith("node:") || spec.startsWith("./") || spec.startsWith("../"),
        true,
        `${rel} has non-builtin import ${spec}`
      );
      assert.equal(/^(?:pg|postgres|ioredis|redis|bullmq|@aws-sdk|vault|node-fetch|axios|undici)$/.test(spec), false, `${rel} imports ${spec}`);
    }
    assert.equal(/require\s*\(/.test(text), false, `${rel} uses require`);
    assert.equal(/\bfetch\s*\(/.test(text), false, `${rel} performs outbound fetch`);
    assert.equal(/\bhttps?\.request\s*\(|\bnet\.connect\s*\(|\bdgram\./ .test(text), false, `${rel} performs outbound network calls`);
  }
  assert.equal(exists("infra/kms-local/package.json"), false, "kms-local must not require npm dependencies");
});

test("no private key export/persistence or public-key Redis distribution path exists", () => {
  for (const rel of [...sourceFiles("infra/kms-local"), ...sourceFiles("apps/kms-worker/src"), ...sourceFiles("apps/maintenance-worker/src")]) {
    const text = read(rel);
    assert.equal(
      /-----BEGIN PRIVATE KEY-----|writeFileSync\([^)]*private|appendFileSync\([^)]*private/.test(text),
      false,
      `${rel} contains private-key export/persistence`
    );
    assert.equal(
      /privateKeyPem\s*:|privateKeyBase64\s*:|\bseedBase64\s*:/.test(text),
      false,
      `${rel} exposes private key fields`
    );
  }
  // kms-local responses/metadata never serialize the private KeyObject.
  const keysText = read("infra/kms-local/keys.mjs");
  assert.equal(/privateKey\s*:/.test(keysText), false);
  assert.match(keysText, /#privateKey/);
  assert.equal(read("infra/kms-local/logger.mjs").includes("private|seed|secret|password"), true);

  for (const rel of ["apps/kms-worker/src/redis.ts", "apps/maintenance-worker/src/failure-cache.ts"]) {
    assert.equal(/publicKey|public-key|getPublicKey/i.test(read(rel)), false, `${rel} references public keys`);
  }
  assert.equal(/redis|ioredis|bullmq/i.test(read("apps/kms-worker/src/public-key-cache.ts")), false);
  assert.equal(/redis|ioredis|bullmq/i.test(read("apps/maintenance-worker/src/response-verifier.ts")), false);
});

test("all Stage 3 package dependencies are pinned (no ranges/latest)", () => {
  for (const rel of [
    "packages/jcs-vectors/package.json",
    "packages/kms-adapter/package.json",
    "apps/kms-worker/package.json",
    "apps/maintenance-worker/package.json"
  ]) {
    const pkg = JSON.parse(read(rel));
    for (const section of ["dependencies", "devDependencies"]) {
      for (const [name, version] of Object.entries(pkg[section] ?? {})) {
        assert.equal(typeof version, "string", `${rel} ${name}`);
        assert.equal(version.includes("latest"), false, `${rel} ${name} uses latest`);
        if (version !== "workspace:*") {
          assert.match(version, /^\d+\.\d+\.\d+$/, `${rel} ${name} must be pinned exact version, got ${version}`);
        }
      }
    }
  }
});

test("Compose and Docker isolate kms-local to loopback/local-dev-only with no DB/Redis access", () => {
  const compose = read("infra/docker-compose.yml");
  const match = /^  kms-local:\n([\s\S]*?)(?=^  [a-z0-9-]+:\n|^volumes:)/m.exec(compose);
  assert.ok(match, "kms-local service block missing");
  const block = match[1];
  assert.match(block, /"127\.0\.0\.1:8088:8088"/);
  assert.match(block, /KMS_ENV:\s*local-dev-only/);
  assert.match(block, /read_only:\s*true/);
  assert.equal(/DATABASE_URL|POSTGRES_|PGHOST|REDIS_|MAINTENANCE_DB_URL/.test(block), false);
  assert.equal(block.includes("0.0.0.0:8088"), false);
  const dockerfile = read("infra/docker/kms-local.Dockerfile");
  assert.match(dockerfile, /^FROM node:22\.[0-9.]+-[a-z0-9-]+@sha256:[0-9a-f]{64}$/m);
  assert.match(dockerfile, /^USER node$/m);
  assert.equal(/npm install|pnpm|apt-get|curl|wget/.test(dockerfile.replace(/^#.*$/gm, "")), false);
});

test("Repository hygiene excludes secrets/transcripts and Compose mounts per-file service secrets", () => {
  assert.equal(exists(".dockerignore"), true, "Root .dockerignore missing");
  const dockerignoreLines = read(".dockerignore")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
  for (const required of [".secrets", ".env", ".git", "node_modules", "session_history.json"]) {
    assert.equal(dockerignoreLines.includes(required), true, `.dockerignore excludes ${required}`);
  }
  const gitignoreLines = read(".gitignore")
    .split("\n")
    .map((line) => line.trim());
  assert.equal(gitignoreLines.includes("session_history.json"), true, ".gitignore ignores session_history.json");

  const compose = read("infra/docker-compose.yml");
  assert.equal(/\.\.\/\.secrets:\/run\/sp-host-secrets/.test(compose), false, "Compose mounts whole .secrets directory");
  for (const [service, mounts] of Object.entries({
    postgres: [
      "../.secrets/pgsodium_root_key:/run/sp-host-secrets/pgsodium_root_key:ro",
      "../.secrets/kms_registry_db_password:/run/sp-host-secrets/kms_registry_db_password:ro"
    ],
    pgbouncer: ["../.secrets/pgbouncer_userlist.txt:/run/sp-host-secrets/pgbouncer_userlist.txt:ro"],
    redis: ["../.secrets/redis.acl:/run/sp-host-secrets/redis.acl:ro"],
    "kms-local": [
      "../.secrets/kms_local_maintenance_worker_token:/run/sp-host-secrets/kms_local_maintenance_worker_token:ro",
      "../.secrets/kms_local_kms_worker_token:/run/sp-host-secrets/kms_local_kms_worker_token:ro"
    ]
  })) {
    const match = new RegExp(`^  ${service}:\\n([\\s\\S]*?)(?=^  [a-z0-9-]+:\\n|^volumes:)`, "m").exec(compose);
    assert.ok(match, `${service} service block missing`);
    for (const mount of mounts) {
      assert.equal(match[1].includes(mount), true, `${service} missing per-file secret mount ${mount}`);
    }
  }
  const postgresBlock = /^  postgres:\n([\s\S]*?)(?=^  [a-z0-9-]+:\n|^volumes:)/m.exec(compose)?.[1] ?? "";
  assert.equal(/\bKMS_REGISTRY_DB_PASSWORD:/.test(postgresBlock), false, "postgres env exposes registry password");
  assert.match(postgresBlock, /KMS_REGISTRY_DB_PASSWORD_FILE:\s*\/run\/sp-secrets\/kms_registry_db_password/);
  assert.match(postgresBlock, /--extra-source[\s\S]*\/run\/sp-host-secrets\/kms_registry_db_password/);
  const bootstrap004 = read("db/bootstrap/004_kms_registry_provisioner_login.sh");
  assert.match(bootstrap004, /KMS_REGISTRY_DB_PASSWORD_FILE/);
  assert.match(bootstrap004, /set only one of/);

  const rootPkg = JSON.parse(read("package.json"));
  const directScript = rootPkg.scripts?.["test:kms-local"] ?? "";
  for (const file of [
    "auth-public-key.test.mjs",
    "operations-lifecycle.test.mjs",
    "envelopes-jcs.test.mjs",
    "startup-config.test.mjs",
    "worker-replay.test.mjs"
  ]) {
    assert.equal(directScript.includes(`tests/integration/kms-local/${file}`), true, `test:kms-local missing ${file}`);
  }
  assert.equal(directScript.includes("test-helpers.mjs"), false, "test:kms-local must exclude test-helpers.mjs");
  let workerReplayRuns = 0;
  for (const rel of [
    "apps/kms-worker/package.json",
    "apps/maintenance-worker/package.json",
    "packages/kms-adapter/package.json",
    "packages/jcs-vectors/package.json",
    "tests/lint-boundaries/package.json"
  ]) {
    const scripts = Object.values(JSON.parse(read(rel)).scripts ?? {});
    for (const script of scripts) {
      assert.equal(String(script).includes("test-helpers.mjs"), false, `${rel} runs test-helpers.mjs`);
      if (String(script).includes("worker-replay.test.mjs")) workerReplayRuns++;
    }
  }
  assert.equal(workerReplayRuns, 1, "worker-replay.test.mjs must run in exactly one workspace test:unit script");
});

test("eslint boundary rules pass for Stage 3 packages", () => {
  const eslintBin = path.join(root, "node_modules/.bin/eslint");
  assert.equal(fs.existsSync(eslintBin), true, "eslint binary missing");
  const res = spawnSync(
    eslintBin,
    [
      "apps/kms-worker/src",
      "apps/maintenance-worker/src",
      "packages/kms-adapter/src",
      "packages/jcs-vectors/src"
    ],
    { cwd: root, encoding: "utf8" }
  );
  assert.equal(
    res.status,
    0,
    `eslint failed:\n${res.stdout}\n${res.stderr}`
  );
});
