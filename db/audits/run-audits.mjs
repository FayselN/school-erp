#!/usr/bin/env node
// Post-migration audit runner: executes db/audits/sql/*.sql in order against
// migrated/local database using MIGRATOR_DB_URL (or AUDIT_DB_URL if provided).
// Each SQL file returns a single integer violation count (0 = PASS).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const sqlDir = path.join(root, "db/audits/sql");
const url = process.env.AUDIT_DB_URL || process.env.MIGRATOR_DB_URL;
if (!url) {
  console.error("ERROR: MIGRATOR_DB_URL or AUDIT_DB_URL is required");
  process.exit(2);
}
const files = fs.readdirSync(sqlDir).filter((f) => f.endsWith(".sql")).sort();
if (files.length === 0) {
  console.error("ERROR: no audit SQL files found");
  process.exit(2);
}
let failed = false;
for (const file of files) {
  const res = spawnSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-X", "-At", "-f", path.join(sqlDir, file)], {
    encoding: "utf8",
    env: process.env
  });
  if (res.error || res.status !== 0) {
    console.error(`FAILED ${file}: ${res.error?.message || res.stderr.trim()}`);
    failed = true;
    continue;
  }
  const out = res.stdout.trim().split("\n").filter(Boolean);
  const count = out[out.length - 1];
  if (count === "0") {
    console.log(`PASSED ${file}`);
  } else {
    console.error(`FAILED ${file}: violations=${count ?? "unknown"} output=${res.stdout.trim()}`);
    failed = true;
  }
}
if (failed) process.exit(1);
console.log("All database audits passed.");
