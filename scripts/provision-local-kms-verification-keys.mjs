#!/usr/bin/env node
// Local orchestration for CR-KMS-003 Option E1b verification-key provisioning.
//
// Fetches only the public material of the local kms-evidence-signing key through
// the authenticated local GetPublicKey helper (kms-worker bearer token), then
// invokes hardened security-owner functions through
// svc_kms_registry_login -> SET LOCAL ROLE kms_registry_provisioner on direct
// PostgreSQL 5432. The password travels only through PGPASSWORD and SQL is
// streamed to psql stdin; tokens/passwords/private material are never printed.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const KID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
const BASE64_32 = /^[A-Za-z0-9+/]{43}=$/;

function fail(message, code = 1) {
  console.error(`ERROR: ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const opts = {
    action: null,
    keyId: process.env.KMS_EVIDENCE_SIGNING_KEY_ID ?? null,
    retireOld: null,
    revokeKid: null,
    reason: null,
    dryRun: false,
    endpoint: process.env.KMS_LOCAL_ENDPOINT ?? "http://127.0.0.1:8088",
    tokenFile:
      process.env.KMS_LOCAL_TOKEN_FILE ??
      path.join(process.cwd(), ".secrets", "kms_local_kms_worker_token"),
    dbHost: process.env.KMS_REGISTRY_DB_HOST ?? "127.0.0.1",
    dbPort: process.env.KMS_REGISTRY_DB_PORT ?? "5432",
    dbName: process.env.KMS_REGISTRY_DB_NAME ?? "school_platform",
    registryPasswordFile: path.join(process.cwd(), ".secrets", "kms_registry_db_password")
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--register") opts.action = "register";
    else if (arg === "--retire-old") opts.retireOld = argv[++i] ?? null;
    else if (arg === "--revoke") opts.revokeKid = argv[++i] ?? null;
    else if (arg === "--reason") opts.reason = argv[++i] ?? null;
    else if (arg === "--key-id") opts.keyId = argv[++i] ?? null;
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--endpoint") opts.endpoint = argv[++i] ?? null;
    else if (arg === "--token-file") opts.tokenFile = argv[++i] ?? null;
    else if (arg === "--db-host") opts.dbHost = argv[++i] ?? null;
    else if (arg === "--db-port") opts.dbPort = argv[++i] ?? null;
    else if (arg === "--db-name") opts.dbName = argv[++i] ?? null;
    else if (arg === "--help" || arg === "-h") opts.action = "help";
    else fail(`Unknown argument: ${arg}`, 2);
  }
  return opts;
}

function usage() {
  console.log(`Usage:
  node scripts/provision-local-kms-verification-keys.mjs --register [--retire-old <kid>] [--key-id <kid>] [--dry-run]
  node scripts/provision-local-kms-verification-keys.mjs --retire-old <kid> [--dry-run]
  node scripts/provision-local-kms-verification-keys.mjs --revoke <kid> --reason <text> [--dry-run]
Options:
  --endpoint <url>       local kms-local endpoint (default http://127.0.0.1:8088)
  --token-file <path>    kms-worker 0400/0600 bearer token file (default .secrets/kms_local_kms_worker_token)
  --db-host/--db-port/--db-name  direct PostgreSQL target (default 127.0.0.1:5432/school_platform)
  --key-id <kid>         kms-evidence-signing key ID (or KMS_EVIDENCE_SIGNING_KEY_ID)
`);
}

function readSecretFile(filePath, label) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    fail(`${label} file is missing or inaccessible`);
  }
  if (!stat.isFile() || (stat.mode & 0o077) !== 0) {
    fail(`${label} file must be a regular file with no group/other access`);
  }
  let value;
  try {
    value = fs.readFileSync(filePath, "utf8").trim();
  } catch {
    fail(`${label} file is not readable`);
  }
  if (!value) fail(`${label} file is empty`);
  return value;
}

function readKmsWorkerToken(filePath) {
  const token = readSecretFile(filePath, "kms-worker token");
  if (token.length < 32 || /\s/.test(token)) {
    fail("kms-worker token is malformed");
  }
  return token;
}

function readRegistryPassword() {
  if (process.env.KMS_REGISTRY_DB_PASSWORD) {
    const value = process.env.KMS_REGISTRY_DB_PASSWORD;
    if (!/^[0-9a-fA-F]{32,}$/.test(value)) {
      fail("KMS_REGISTRY_DB_PASSWORD must be a generated hexadecimal secret (>=32 chars)");
    }
    return value;
  }
  const value = readSecretFile(
    path.join(process.cwd(), ".secrets", "kms_registry_db_password"),
    "KMS registry password"
  );
  if (!/^[0-9a-fA-F]{32,}$/.test(value)) {
    fail("KMS registry password must be a generated hexadecimal secret (>=32 chars)");
  }
  return value;
}

function validateLocalEndpoint(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail("Invalid --endpoint URL");
  }
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "kms-local"].includes(url.hostname)) {
    fail("Local KMS endpoint must be http://127.0.0.1, localhost, or kms-local");
  }
  if (url.username || url.password || url.search || url.hash) {
    fail("Local KMS endpoint must not contain credentials or query");
  }
  return url.origin + url.pathname.replace(/\/+$/, "");
}

async function fetchEvidencePublicKey({ endpoint, token, keyId }) {
  if (!keyId || !KID_PATTERN.test(keyId)) {
    fail("A valid kms-evidence-signing --key-id (or KMS_EVIDENCE_SIGNING_KEY_ID) is required");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  let response;
  try {
    response = await fetch(`${endpoint}/v1/keys/${encodeURIComponent(keyId)}/public-key`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: controller.signal,
      redirect: "error"
    });
  } catch {
    fail("Unable to reach local kms-local GetPublicKey endpoint");
  } finally {
    clearTimeout(timer);
  }
  const text = await response.text();
  if (!response.ok) {
    fail(`kms-local GetPublicKey refused request (HTTP ${response.status})`);
  }
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    fail("kms-local GetPublicKey returned invalid JSON");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    fail("kms-local GetPublicKey returned a non-object response");
  }
  for (const forbidden of ["privateKey", "privateKeyPem", "seed", "privateKeyBase64"]) {
    if (forbidden in body) fail("kms-local response contained private key material");
  }
  if (body.algorithm !== "Ed25519" || body.kid !== keyId || body.keyId !== keyId) {
    fail("kms-local public key response does not match requested kid/algorithm");
  }
  if (body.state !== "ENABLED") {
    fail("kms-evidence-signing public key is not ENABLED");
  }
  if (
    typeof body.publicKeyBase64 !== "string" ||
    !BASE64_32.test(body.publicKeyBase64) ||
    Buffer.from(body.publicKeyBase64, "base64").length !== 32
  ) {
    fail("kms-local returned an invalid 32-byte Ed25519 public key");
  }
  if (typeof body.publicKeyPem !== "string" || !body.publicKeyPem.includes("BEGIN PUBLIC KEY")) {
    fail("kms-local returned an invalid SPKI PEM public key");
  }
  return {
    kid: body.kid,
    publicKeyBase64: body.publicKeyBase64
  };
}

function sqlLiteral(value) {
  if (typeof value !== "string" || value.includes("\u0000")) {
    fail("Invalid SQL string value");
  }
  return `'${value.replace(/'/g, "''")}'`;
}

function runProvisioningSql(sql, password, opts) {
  const { dryRun } = opts;
  if (dryRun) {
    console.log("DRY RUN: provisioning SQL validated; no database connection attempted.");
    return { status: 0, stdout: "", stderr: "" };
  }
  const args = [
    "-h",
    opts.dbHost,
    "-p",
    opts.dbPort,
    "-U",
    "svc_kms_registry_login",
    "-d",
    opts.dbName,
    "-v",
    "ON_ERROR_STOP=1",
    "--no-password",
    "-X"
  ];
  const res = spawnSync("psql", args, {
    input: sql,
    encoding: "utf8",
    env: { ...process.env, PGPASSWORD: password, PGOPTIONS: "-c statement_timeout=30s" }
  });
  if (res.error) fail(`Unable to invoke psql: ${res.error.message}`);
  return { status: res.status ?? 1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

function buildSql({ action, key, retireOld, revokeKid, reason }) {
  const lines = ["BEGIN;", "SET LOCAL ROLE kms_registry_provisioner;"];
  if (action === "register") {
    if (!key) fail("Missing fetched public key for register");
    lines.push(
      `SELECT auth.register_kms_evidence_verification_key(${sqlLiteral(key.kid)}, decode(${sqlLiteral(
        key.publicKeyBase64
      )}, 'base64'));`
    );
  }
  if (retireOld) {
    lines.push(`SELECT auth.retire_kms_evidence_verification_key(${sqlLiteral(retireOld)});`);
  }
  if (revokeKid) {
    lines.push(
      `SELECT auth.revoke_kms_evidence_verification_key(${sqlLiteral(revokeKid)}, ${sqlLiteral(reason)});`
    );
  }
  lines.push("COMMIT;", "");
  return lines.join("\n");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.action === "help") {
    usage();
    return;
  }
  if (opts.action !== "register" && !opts.retireOld && !opts.revokeKid) {
    usage();
    fail("One of --register, --retire-old, or --revoke is required", 2);
  }
  if (opts.revokeKid && !opts.reason) {
    fail("--revoke requires --reason");
  }
  if (opts.reason && opts.reason.trim().length === 0) {
    fail("--reason must be non-empty");
  }
  if (opts.reason && Buffer.byteLength(opts.reason.trim(), "utf8") > 512) {
    fail("--reason must be <= 512 characters");
  }
  for (const kid of [opts.retireOld, opts.revokeKid]) {
    if (kid !== null && !KID_PATTERN.test(kid)) {
      fail("Key ID must match ^[A-Za-z0-9._:-]{1,128}$");
    }
  }
  if (opts.action === "register" && opts.retireOld && opts.keyId === opts.retireOld) {
    fail("New evidence key ID must differ from --retire-old");
  }

  if (opts.action === "register") {
    const endpoint = validateLocalEndpoint(opts.endpoint);
    const token = readKmsWorkerToken(opts.tokenFile);
    const key = await fetchEvidencePublicKey({ endpoint, token, keyId: opts.keyId });
    const sql = buildSql({
      action: "register",
      key,
      retireOld: opts.retireOld,
      revokeKid: opts.revokeKid,
      reason: opts.reason
    });
    const password = readRegistryPassword();
    const result = runProvisioningSql(sql, password, opts);
    if (result.status !== 0) {
      if (
        opts.action === "register" &&
        /duplicate key value|23505|already registered/i.test(result.stderr) &&
        !opts.retireOld
      ) {
        // DEC-04 Option A: E1b provisioning login has zero SELECT privilege on
        // auth.kms_evidence_verification_keys, so equality of the stored public
        // key bytes cannot be verified here. Report existence-only semantics
        // explicitly and require operator verification through the approved
        // security-owner audit/query procedure before relying on the row.
        console.warn(
          "WARNING: Evidence verification key is already registered (existence-only duplicate no-op). " +
            "Stored public-key equality was NOT verified because kms_registry_provisioner has no table SELECT privilege. " +
            "Verify the registered public-key fingerprint via the approved sec_trust_anchor_owner audit/query procedure."
        );
        console.log(
          `Duplicate evidence verification key ${key.kid} treated as existence-only no-op (equality not verified).`
        );
        return;
      }
      fail("Provisioning failed (psql exit non-zero; details redacted to SQLSTATE/message only)", result.status || 1);
    }
    console.log(`Provisioned evidence verification key ${key.kid}.`);
    if (opts.retireOld) console.log(`Retired previous evidence verification key ${opts.retireOld}.`);
    return;
  }

  // Retire and/or revoke actions do not require kms-local access.
  const sql = buildSql({
    action: opts.action,
    key: null,
    retireOld: opts.retireOld,
    revokeKid: opts.revokeKid,
    reason: opts.reason
  });
  const password = readRegistryPassword();
  const result = runProvisioningSql(sql, password, opts);
  if (result.status !== 0) {
    fail("Provisioning failed (psql exit non-zero; details redacted to SQLSTATE/message only)", result.status || 1);
  }
  if (opts.retireOld) console.log(`Retired evidence verification key ${opts.retireOld}.`);
  if (opts.revokeKid) console.log(`Revoked evidence verification key ${opts.revokeKid}.`);
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : "Provisioning failed");
});
