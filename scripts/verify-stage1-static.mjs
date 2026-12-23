#!/usr/bin/env node
// Static Stage 1 validation derived from approved CI gates:
// docs/05-implementation/local-and-ci-environment-blueprint.md (v1.6 §7)
// docs/05-implementation/coding-standards-and-contract-generation.md (v1.2 §5.1)
// docs/05-implementation/wave-0-deliverable-1-scaffold.md (v1.1)

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const failures = [];
const warnings = [];
const ok = [];

function fail(message) {
  failures.push(message);
}
function warn(message) {
  warnings.push(message);
}
function pass(message) {
  ok.push(message);
}
function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}
function exists(rel) {
  return fs.existsSync(path.join(root, rel));
}
function requireNonEmpty(rel) {
  if (!exists(rel) || fs.statSync(path.join(root, rel)).size === 0) {
    fail(`Required file missing or empty: ${rel}`);
    return false;
  }
  return true;
}

// 1. Root package / pnpm pin / approved devDependencies.
try {
  const pkg = JSON.parse(read("package.json"));
  if (pkg.packageManager !== "pnpm@9.15.0") {
    fail(`package.json packageManager must be pnpm@9.15.0 (found ${pkg.packageManager})`);
  } else {
    pass("packageManager pinned to pnpm@9.15.0");
  }
  if (pkg.engines?.node !== ">=22.0.0 <23.0.0") {
    fail(`package.json engines.node mismatch: ${pkg.engines?.node}`);
  } else {
    pass("engines.node matches approved range");
  }
  const requiredScripts = [
    "dev",
    "build",
    "lint",
    "typecheck",
    "test:unit",
    "env:init",
    "contracts:generate",
    "db:migrate:stage-a",
    "db:migrate:stage-b",
    "db:adopt-legacy",
    "db:audit",
    "release:verify-gate2",
  ];
  for (const script of requiredScripts) {
    if (typeof pkg.scripts?.[script] !== "string" || pkg.scripts[script].trim() === "") {
      fail(`package.json missing approved script: ${script}`);
    }
  }
  pass(`package.json required scripts checked (${requiredScripts.length})`);
  for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) {
    if (String(version).includes("latest")) {
      fail(`Floating 'latest' dependency not allowed for ${name}`);
    }
  }
  pass("root devDependencies checked for floating 'latest'");
} catch (error) {
  fail(`Unable to parse package.json: ${error.message}`);
}

// 2. Workspace manifest and lockfile.
if (requireNonEmpty("pnpm-workspace.yaml")) {
  const workspace = read("pnpm-workspace.yaml");
  const requiredMembers = [
    "apps/api",
    "apps/worker",
    "apps/maintenance-worker",
    "apps/outbox-relay",
    "apps/kms-worker",
    "apps/web",
    "packages/*",
    "tests/*",
  ];
  for (const member of requiredMembers) {
    if (!workspace.includes(`- "${member}"`)) {
      fail(`pnpm-workspace.yaml missing workspace member: ${member}`);
    }
  }
  if (!workspace.includes("apps/mobile")) {
    fail("pnpm-workspace.yaml must document that apps/mobile is excluded");
  }
  pass("workspace members and Flutter exclusion documented");
}
requireNonEmpty("pnpm-lock.yaml");

// 3. Approved JSON configs.
for (const rel of [
  "turbo.json",
  "packages/tsconfig/base.json",
  "packages/contracts/openapi.json",
]) {
  if (!requireNonEmpty(rel)) continue;
  try {
    JSON.parse(read(rel));
    pass(`valid JSON: ${rel}`);
  } catch (error) {
    fail(`Invalid JSON in ${rel}: ${error.message}`);
  }
}

// 4. Lock-order inventory structural validation (G2-04).
if (requireNonEmpty("docs/lock-order-inventory.yaml")) {
  const inventory = read("docs/lock-order-inventory.yaml");
  if (!/^version:\s*["']?1\.0\.0["']?\s*$/m.test(inventory)) {
    fail("docs/lock-order-inventory.yaml version must be 1.0.0");
  }
  if (!/^gate_ref:\s*["']?G2-04["']?\s*$/m.test(inventory)) {
    fail("docs/lock-order-inventory.yaml gate_ref must be G2-04");
  }
  const foundLevels = [...inventory.matchAll(/^  - level:\s*(\d+)\s*$/gm)].map((m) => Number(m[1]));
  const expected = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  if (JSON.stringify(foundLevels) !== JSON.stringify(expected)) {
    fail(`docs/lock-order-inventory.yaml levels mismatch: found [${foundLevels.join(", ")}]`);
  } else {
    pass("lock-order inventory defines Levels 1-9 in order");
  }
}

// 5. CODEOWNERS protected-path coverage (placeholders allowed by approved v1.1).
if (requireNonEmpty(".github/CODEOWNERS")) {
  const codeowners = read(".github/CODEOWNERS");
  const requiredPaths = [
    "/db/bootstrap/",
    "/db/migrations/stage-a-security/",
    "/apps/kms-worker/",
    "/apps/maintenance-worker/",
    "/packages/kms-adapter/",
    "/infra/redis/users.acl.template",
    "/db/migrations/stage-b-app/",
    "/docs/lock-order-inventory.yaml",
    "/packages/contracts/openapi.json",
    "/apps/web/src/generated/api/",
    "/apps/mobile/lib/generated/api/",
  ];
  for (const protectedPath of requiredPaths) {
    const pattern = new RegExp(`^${protectedPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+\\S+`, "m");
    if (!pattern.test(codeowners)) {
      fail(`.github/CODEOWNERS missing owner for protected path: ${protectedPath}`);
    }
  }
  pass(`CODEOWNERS protected-path coverage checked (${requiredPaths.length})`);
  if (/@org\/[a-z-]+/.test(codeowners)) {
    warn("CODEOWNERS contains approved @org/* placeholders; GitHub team existence verification remains pending real repository handles");
  }
}

// 6. ESLint boundary configuration load/shape check.
if (requireNonEmpty("eslint.config.mjs")) {
  try {
    const moduleUrl = pathToFileURL(path.join(root, "eslint.config.mjs")).href;
    const config = (await import(moduleUrl)).default;
    const elements = config?.[0]?.settings?.["boundaries/elements"] ?? [];
    const types = new Set(elements.map((entry) => entry.type));
    for (const requiredType of ["kernel", "domain-facade", "domain-internal", "worker", "kms-worker", "web"]) {
      if (!types.has(requiredType)) {
        fail(`eslint.config.mjs missing boundaries element type: ${requiredType}`);
      }
    }
    const rules = config?.[0]?.rules ?? {};
    for (const rule of [
      "boundaries/no-unknown-files",
      "boundaries/no-unknown",
      "boundaries/element-types",
    ]) {
      const ruleConfig = rules[rule];
      const severity = Array.isArray(ruleConfig) ? ruleConfig[0] : ruleConfig;
      if (severity !== "error") {
        fail(`eslint.config.mjs rule must be error: ${rule}`);
      }
    }
    const kmsBan = config?.[1]?.rules?.["no-restricted-imports"];
    if (!JSON.stringify(kmsBan ?? null).includes('"pg"')) {
      fail("eslint.config.mjs missing apps/kms-worker PostgreSQL driver ban");
    }
    pass("eslint boundary config loaded with required element types/rules");
  } catch (error) {
    fail(`Unable to load eslint.config.mjs (run pnpm install first): ${error.message}`);
  }
}

// 7. Required D1 scaffold artifacts non-empty and script modes.
const requiredArtifacts = [
  "AGENTS.md",
  "README.md",
  ".env.example",
  ".gitignore",
  ".github/CODEOWNERS",
  "infra/docker/postgres18-pgsodium.Dockerfile",
  "infra/docker-compose.yml",
  "infra/pgbouncer/pgbouncer.ini",
  "infra/redis/users.acl.template",
  "scripts/verify-pg18-image.sh",
  "scripts/init-local-secrets.sh",
];
for (const rel of requiredArtifacts) {
  requireNonEmpty(rel);
}
for (const script of ["scripts/verify-pg18-image.sh", "scripts/init-local-secrets.sh"]) {
  if (exists(script) && (fs.statSync(path.join(root, script)).mode & 0o111) === 0) {
    fail(`Script is not executable: ${script}`);
  }
}
pass(`required D1 artifacts checked (${requiredArtifacts.length})`);

// 8. Migration manifest validation activates only once W0-D2 manifest exists.
if (exists("db/migrations/stage-b-app/manifest.json")) {
  try {
    JSON.parse(read("db/migrations/stage-b-app/manifest.json"));
    pass("migration manifest is valid JSON (full digest/immutability checks run in Stage 3)");
  } catch (error) {
    fail(`Invalid db/migrations/stage-b-app/manifest.json: ${error.message}`);
  }
} else {
  warn("db/migrations/stage-b-app/manifest.json not present yet (Wave 0 Deliverable 2 pending)");
}

for (const line of ok) console.log(`PASS ${line}`);
for (const line of warnings) console.log(`WARN ${line}`);
for (const line of failures) console.error(`FAIL ${line}`);
if (failures.length > 0) {
  console.error(`Stage 1 static verification failed with ${failures.length} error(s).`);
  process.exit(1);
}
console.log("Stage 1 static verification passed.");
