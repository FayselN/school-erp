// DB-CHG-007-KMS contract verification harness (PLAN-W0-KMS-S3-001 §2.4).
//
// The harness validates the Stage B manifest/Stage A prerequisites, proves the
// Stage B runner fails closed on prerequisite P1, and executes the PG 18 SQL
// contract assertions against a disposable database. Stage B transition SQL
// tests remain BLOCKED while prerequisite P1 (baseline SQL 001-006) is
// unresolved; this harness never fabricates baseline SQL.
//
// Disposable PG 18 selection (either is accepted):
//   KMS_TEST_PG_ADMIN_URL=postgresql://postgres@127.0.0.1:5432/school_platform
//   KMS_TEST_PG_CONTAINER=sp-stage3-pgtest-20791
// Optional container overrides: KMS_TEST_PG_USER (default postgres),
// KMS_TEST_PG_DB (default school_platform).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const stageBDir = path.join(root, "db/migrations/stage-b-app");
const manifestPath = path.join(stageBDir, "manifest.json");
const contractSqlPath = path.join(root, "tests/db-verification/migrations/008-kms-contract.test.sql");

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function loadManifest() {
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

function p1Status(manifest) {
  const blockedEntries = manifest.entries.filter(
    (entry) =>
      entry.sha256 === null ||
      !fs.existsSync(path.join(stageBDir, entry.file))
  );
  const fabricated = manifest.entries.filter(
    (entry, idx) => idx < 6 && fs.existsSync(path.join(stageBDir, entry.file))
  );
  return {
    blocked: blockedEntries.length > 0,
    blockedFiles: blockedEntries.map((entry) => entry.file),
    fabricatedFiles: fabricated.map((entry) => entry.file)
  };
}

test("Stage 3 DB contract harness: manifest lineage, digests, and P1 status", () => {
  const manifest = loadManifest();
  assert.equal(manifest.stage, "stage-b-app");
  assert.equal(manifest.entries.length, 9, "manifest must have contiguous 001-009 entries");
  for (let i = 0; i < manifest.entries.length; i++) {
    const entry = manifest.entries[i];
    assert.equal(entry.seq, i + 1, `entry ${i} sequence must be contiguous`);
  }
  const e7 = manifest.entries[6];
  const e8 = manifest.entries[7];
  const e9 = manifest.entries[8];
  assert.equal(e7.file, "007_db_chg_007_stage_b.sql");
  assert.equal(e8.file, "008_db_chg_007_stage_b_kms_contract.sql");
  assert.equal(e8.migration_id, "DB-CHG-007-KMS");
  assert.equal(e8.migration_version, "1.0.0");
  assert.equal(e8.pre_fingerprint, "FP_DB_CHG_007_V1_4_8");
  assert.equal(e8.post_fingerprint, "FP_DB_CHG_007_KMS_V1_0_0");
  assert.equal(e8.applies_after, "007_db_chg_007_stage_b.sql");
  assert.equal(e9.file, "009_db_chg_007_stage_b_maintenance_state.sql");
  assert.equal(e9.migration_id, "DB-CHG-007-KMS");
  assert.equal(e9.migration_version, "1.1.0");
  assert.equal(e9.pre_fingerprint, "FP_DB_CHG_007_KMS_V1_0_0");
  assert.equal(e9.post_fingerprint, "FP_DB_CHG_007_KMS_V1_1_0");
  assert.equal(e9.applies_after, "008_db_chg_007_stage_b_kms_contract.sql");
  assert.equal(e9.source_change, "PLAN-W0-KMS-S3-REMEDIATION-001/APR-SQL-04");
  assert.equal(sha256File(path.join(stageBDir, e7.file)), e7.sha256, "Stage B 007 digest must match manifest");
  assert.equal(sha256File(path.join(stageBDir, e8.file)), e8.sha256, "Stage B 008 digest must match manifest");
  assert.equal(sha256File(path.join(stageBDir, e9.file)), e9.sha256, "Stage B 009 digest must match manifest");

  const stageA007 = path.join(root, "db/migrations/stage-a-security/007_db_chg_007_stage_a.sql");
  const stageA008 = path.join(root, "db/migrations/stage-a-security/008_db_chg_007_stage_a_kms_provisioning.sql");
  assert.equal(
    sha256File(stageA007),
    "ca7d23efba91f8ef01dc4338f2d9d6b31aeea96a8f60a741f6ff29ca38724aa5",
    "Stage A 007 must remain the verbatim frozen baseline digest"
  );
  assert.ok(fs.existsSync(stageA008), "Stage A 008 migration must exist");
  for (const rel of [
    "db/bootstrap/001_extensions_and_schemas.sql",
    "db/bootstrap/002_roles_and_privileges.sql",
    "db/bootstrap/003_kms_registry_provisioner.sql",
    "db/bootstrap/004_kms_registry_provisioner_login.sh"
  ]) {
    assert.ok(fs.existsSync(path.join(root, rel)), `bootstrap prerequisite missing: ${rel}`);
  }

  const status = p1Status(manifest);
  assert.deepEqual(
    status.fabricatedFiles,
    [],
    "missing P1 baseline files must never be fabricated/placeholder files"
  );
  if (status.blocked) {
    for (let i = 0; i < 6; i++) {
      assert.equal(manifest.entries[i].sha256, null);
      assert.match(String(manifest.entries[i].digest_status ?? ""), /BLOCKED_P1/);
    }
  }
});

test("Stage B runner fails closed on prerequisite P1 before any DB connection", (t) => {
  const manifest = loadManifest();
  const status = p1Status(manifest);
  if (!status.blocked) {
    t.skip("BLOCKED-P1-RESOLVED: baseline SQL present; Stage B chain execution requires disposable DB harness");
    return;
  }
  const env = { ...process.env };
  delete env.MIGRATOR_DB_URL;
  const res = spawnSync(process.execPath, [path.join(root, "db/runner/migrate-stage-b.mjs")], {
    cwd: root,
    env,
    encoding: "utf8"
  });
  assert.equal(res.status, 2, `runner must exit 2 on P1 blocker, got ${res.status}: ${res.stderr}`);
  assert.match(
    `${res.stdout}\n${res.stderr}`,
    /BLOCKED: prerequisite P1 unresolved/,
    "runner must report the P1 blocker without fabricating baseline SQL"
  );
});

function runContractSql() {
  const container = process.env.KMS_TEST_PG_CONTAINER;
  const url = process.env.KMS_TEST_PG_ADMIN_URL;
  const sql = fs.readFileSync(contractSqlPath, "utf8");
  if (container) {
    const user = process.env.KMS_TEST_PG_USER || "postgres";
    const db = process.env.KMS_TEST_PG_DB || "school_platform";
    return spawnSync(
      "docker",
      [
        "exec", "-i", container,
        "psql", "-U", user, "-d", db,
        "-X", "-v", "ON_ERROR_STOP=1", "-f", "-"
      ],
      { cwd: root, encoding: "utf8", input: sql, maxBuffer: 16 * 1024 * 1024 }
    );
  }
  if (url) {
    return spawnSync(
      "psql",
      [url, "-X", "-v", "ON_ERROR_STOP=1", "-f", "-"],
      { cwd: root, encoding: "utf8", input: sql, maxBuffer: 16 * 1024 * 1024 }
    );
  }
  return null;
}

test("008-kms-contract.test.sql executes on disposable PG 18 (Stage A always; Stage B when installed)", (t) => {
  if (!process.env.KMS_TEST_PG_CONTAINER && !process.env.KMS_TEST_PG_ADMIN_URL) {
    t.skip(
      "NOT RUN: no disposable PG 18 configured; set KMS_TEST_PG_CONTAINER or KMS_TEST_PG_ADMIN_URL"
    );
    return;
  }
  const res = runContractSql();
  assert.ok(res, "disposable PG configuration detected");
  const combined = `${res.stdout ?? ""}\n${res.stderr ?? ""}`;
  assert.equal(
    res.status,
    0,
    `008 SQL contract failed (exit ${res.status}):\n${combined.slice(-4000)}`
  );
  assert.match(combined, /ROLLBACK/, "contract script must finish by rolling back its synthetic transaction");
  const manifest = loadManifest();
  const status = p1Status(manifest);
  if (status.blocked) {
    assert.match(
      combined,
      /BLOCKED_STAGE_B_P1/,
      "Stage A-only run must explicitly report Stage B P1-blocked transition coverage"
    );
  }
});

test("Stage B 008/009 transition and maintenance-state assertions executed (not just skipped)", (t) => {
  const manifest = loadManifest();
  const status = p1Status(manifest);
  if (status.blocked) {
    t.skip(
      `BLOCKED: prerequisite P1 unresolved (${status.blockedFiles.join(", ")}); ` +
      "full Stage B 001-009 chain/tamper/competing-runner transition and maintenance-state tests cannot run without approved frozen baseline SQL"
    );
    return;
  }
  if (!process.env.KMS_TEST_PG_CONTAINER && !process.env.KMS_TEST_PG_ADMIN_URL) {
    t.skip("NOT RUN: disposable PG 18 not configured");
    return;
  }
  const res = runContractSql();
  const combined = `${res.stdout ?? ""}\n${res.stderr ?? ""}`;
  assert.equal(res.status, 0, `Stage B contract SQL failed:\n${combined.slice(-4000)}`);
  assert.doesNotMatch(combined, /BLOCKED_STAGE_B_P1/, "Stage B must be installed for this assertion");
});
