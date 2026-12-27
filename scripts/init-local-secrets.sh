#!/usr/bin/env bash
set -euo pipefail

# Initialize local-only development secrets required by infra/docker-compose.yml.
# Values are written to .gitignored files and are never printed to stdout/stderr.
# Requirements: docs/05-implementation/wave-0-deliverable-1-scaffold.md (v1.1),
# docs/05-implementation/local-and-ci-environment-blueprint.md (v1.6).

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env"
ENV_EXAMPLE="${ROOT_DIR}/.env.example"
SECRETS_DIR="${ROOT_DIR}/.secrets"
INFRA_ENV_LINK="${ROOT_DIR}/infra/.env"
ACL_TEMPLATE="${ROOT_DIR}/infra/redis/users.acl.template"

umask 077

die() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "Missing required command: $1"
}

require_cmd openssl
require_cmd node

[[ -f "${ENV_EXAMPLE}" ]] || die "Missing ${ENV_EXAMPLE}"
[[ -f "${ACL_TEMPLATE}" ]] || die "Missing ${ACL_TEMPLATE}"

TMP_FILES=()
cleanup() {
  if [[ ${#TMP_FILES[@]} -gt 0 ]]; then
    rm -f -- "${TMP_FILES[@]}"
  fi
}
trap cleanup EXIT

mkdir -p "${SECRETS_DIR}"
chmod 700 "${SECRETS_DIR}"

get_existing_env() {
  local key="$1" line=""
  if [[ -f "${ENV_FILE}" ]]; then
    line="$(grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 || true)"
  fi
  if [[ -n "${line}" ]]; then
    printf '%s' "${line#*=}"
  fi
}

generate_value() {
  local key="$1" existing=""
  existing="$(get_existing_env "${key}")"
  if [[ -n "${existing}" ]]; then
    printf -v "${key}" '%s' "${existing}"
  elif [[ "${key}" == "MINIO_ROOT_USER" ]]; then
    printf -v "${key}" '%s' "minio-local-admin"
  else
    printf -v "${key}" '%s' "$(openssl rand -hex 24)"
  fi
}

for key in \
  POSTGRES_SUPERUSER_PASSWORD \
  SVC_API_DB_PASSWORD \
  SVC_WORKER_DB_PASSWORD \
  PGBOUNCER_HEALTH_PASSWORD \
  REDIS_API_PASS \
  REDIS_MAINTENANCE_PASS \
  REDIS_KMS_PASS \
  REDIS_WORKER_PASS \
  REDIS_OUTBOX_PASS \
  MINIO_ROOT_USER \
  MINIO_ROOT_PASSWORD \
  KMS_REGISTRY_DB_PASSWORD
do
  generate_value "${key}"
done

# Hidden E1b provisioning password copy (mode 0600), kept consistent with .env.
REGISTRY_PASS_FILE="${SECRETS_DIR}/kms_registry_db_password"
TMP_REGISTRY_PASS="$(mktemp "${SECRETS_DIR}/.kms_registry_db_password.tmp.XXXXXX")"
TMP_FILES+=("${TMP_REGISTRY_PASS}")
printf '%s\n' "${KMS_REGISTRY_DB_PASSWORD}" > "${TMP_REGISTRY_PASS}"
chmod 600 "${TMP_REGISTRY_PASS}"
mv -f "${TMP_REGISTRY_PASS}" "${REGISTRY_PASS_FILE}"

# Local kms-local per-workload bearer tokens (distinct CSPRNG hex secrets,
# mode 0600). Existing valid values are preserved on rerun.
generate_token_file() {
  local path="$1" value=""
  if [[ -f "${path}" ]]; then
    value="$(tr -d '\n' < "${path}")"
    if ! printf '%s' "${value}" | grep -Eq '^[0-9a-fA-F]{64}$'; then
      die "Existing ${path} is not a 64-hex-character local token; refusing to overwrite"
    fi
  else
    value="$(openssl rand -hex 32)"
    local tmp
    tmp="$(mktemp "${SECRETS_DIR}/.kms-token.tmp.XXXXXX")"
    TMP_FILES+=("${tmp}")
    printf '%s\n' "${value}" > "${tmp}"
    chmod 600 "${tmp}"
    mv -f "${tmp}" "${path}"
  fi
  chmod 600 "${path}"
  printf '%s' "${value}"
}

MAINT_TOKEN_FILE="${SECRETS_DIR}/kms_local_maintenance_worker_token"
KMS_TOKEN_FILE="${SECRETS_DIR}/kms_local_kms_worker_token"
MAINT_TOKEN_VALUE="$(generate_token_file "${MAINT_TOKEN_FILE}")"
KMS_TOKEN_VALUE="$(generate_token_file "${KMS_TOKEN_FILE}")"
if [[ "${MAINT_TOKEN_VALUE}" == "${KMS_TOKEN_VALUE}" ]]; then
  die "Local kms-local maintenance-worker and kms-worker tokens must be distinct"
fi

# pgsodium root key: 32 random bytes as 64 hex characters, read-only mounted by Compose.
ROOT_KEY_FILE="${SECRETS_DIR}/pgsodium_root_key"
if [[ -f "${ROOT_KEY_FILE}" ]]; then
  if ! tr -d '\n' < "${ROOT_KEY_FILE}" | grep -Eq '^[0-9a-fA-F]{64}$'; then
    die "Existing ${ROOT_KEY_FILE} is not a 64-hex-character pgsodium root key; refusing to overwrite"
  fi
else
  openssl rand -hex 32 > "${ROOT_KEY_FILE}"
fi
chmod 600 "${ROOT_KEY_FILE}"

# Write root .env (mode 600), preserving existing generated values on re-run.
TMP_ENV="$(mktemp "${ROOT_DIR}/.env.tmp.XXXXXX")"
TMP_FILES+=("${TMP_ENV}")
{
  printf '%s\n' "# Generated locally by scripts/init-local-secrets.sh — LOCAL DEVELOPMENT ONLY."
  printf '%s\n' "# Do not commit. Values are unique to this machine and never displayed by the script."
  printf 'POSTGRES_SUPERUSER_PASSWORD=%s\n' "${POSTGRES_SUPERUSER_PASSWORD}"
  printf 'SVC_API_DB_PASSWORD=%s\n' "${SVC_API_DB_PASSWORD}"
  printf 'SVC_WORKER_DB_PASSWORD=%s\n' "${SVC_WORKER_DB_PASSWORD}"
  printf 'PGBOUNCER_HEALTH_PASSWORD=%s\n' "${PGBOUNCER_HEALTH_PASSWORD}"
  printf 'REDIS_API_PASS=%s\n' "${REDIS_API_PASS}"
  printf 'REDIS_MAINTENANCE_PASS=%s\n' "${REDIS_MAINTENANCE_PASS}"
  printf 'REDIS_KMS_PASS=%s\n' "${REDIS_KMS_PASS}"
  printf 'REDIS_WORKER_PASS=%s\n' "${REDIS_WORKER_PASS}"
  printf 'REDIS_OUTBOX_PASS=%s\n' "${REDIS_OUTBOX_PASS}"
  printf 'MINIO_ROOT_USER=%s\n' "${MINIO_ROOT_USER}"
  printf 'MINIO_ROOT_PASSWORD=%s\n' "${MINIO_ROOT_PASSWORD}"
  printf 'KMS_REGISTRY_DB_PASSWORD=%s\n' "${KMS_REGISTRY_DB_PASSWORD}"
} > "${TMP_ENV}"
chmod 600 "${TMP_ENV}"
mv -f "${TMP_ENV}" "${ENV_FILE}"

# Docker Compose resolves its default .env in the compose file's directory (infra/).
if [[ -L "${INFRA_ENV_LINK}" ]]; then
  ln -sfn ../.env "${INFRA_ENV_LINK}"
elif [[ -e "${INFRA_ENV_LINK}" ]]; then
  printf 'WARNING: %s exists as a regular file; leaving it in place.\n' "${INFRA_ENV_LINK}" >&2
else
  ln -s ../.env "${INFRA_ENV_LINK}"
fi

# SCRAM-SHA-256 verifier for PgBouncer userlist (PostgreSQL default 4096 iterations).
scram_verifier() {
  local password="$1"
  printf '%s' "${password}" | node -e '
const crypto = require("node:crypto");
const fs = require("node:fs");
const password = fs.readFileSync(0, "utf8");
const iterations = 4096;
const salt = crypto.randomBytes(16);
const salted = crypto.pbkdf2Sync(password, salt, iterations, 32, "sha256");
const clientKey = crypto.createHmac("sha256", salted).update("Client Key").digest();
const storedKey = crypto.createHash("sha256").update(clientKey).digest();
const serverKey = crypto.createHmac("sha256", salted).update("Server Key").digest();
process.stdout.write(
  `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`
);
'
}

# PgBouncer userlist: only svc_api_login, svc_worker_login, and pgbouncer_health.
TMP_USERLIST="$(mktemp "${SECRETS_DIR}/.pgbouncer_userlist.tmp.XXXXXX")"
TMP_FILES+=("${TMP_USERLIST}")
{
  printf '"svc_api_login" "%s"\n' "$(scram_verifier "${SVC_API_DB_PASSWORD}")"
  printf '"svc_worker_login" "%s"\n' "$(scram_verifier "${SVC_WORKER_DB_PASSWORD}")"
  printf '"pgbouncer_health" "%s"\n' "$(scram_verifier "${PGBOUNCER_HEALTH_PASSWORD}")"
} > "${TMP_USERLIST}"
chmod 600 "${TMP_USERLIST}"
mv -f "${TMP_USERLIST}" "${SECRETS_DIR}/pgbouncer_userlist.txt"

# Materialize Redis 7 ACL file from the checked-in template with local passwords.
# Redis ACL parser only accepts blank lines or lines beginning with "user";
# template comments are stripped from the generated runtime file.
TMP_ACL="$(mktemp "${SECRETS_DIR}/.redis_acl.tmp.XXXXXX")"
TMP_FILES+=("${TMP_ACL}")
REDIS_API_PASS="${REDIS_API_PASS}" \
REDIS_MAINTENANCE_PASS="${REDIS_MAINTENANCE_PASS}" \
REDIS_KMS_PASS="${REDIS_KMS_PASS}" \
REDIS_WORKER_PASS="${REDIS_WORKER_PASS}" \
REDIS_OUTBOX_PASS="${REDIS_OUTBOX_PASS}" \
node -e '
const fs = require("node:fs");
const [templatePath, outputPath] = process.argv.slice(1);
let acl = fs.readFileSync(templatePath, "utf8");
const vars = [
  "REDIS_API_PASS",
  "REDIS_MAINTENANCE_PASS",
  "REDIS_KMS_PASS",
  "REDIS_WORKER_PASS",
  "REDIS_OUTBOX_PASS"
];
for (const name of vars) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required value for ${name}`);
    process.exit(1);
  }
  acl = acl.split(`\${${name}}`).join(value);
}
const unresolved = acl.match(/\$\{[A-Z0-9_]+\}/g);
if (unresolved) {
  console.error(`Unresolved Redis ACL placeholders: ${unresolved.join(", ")}`);
  process.exit(1);
}
const lines = acl
  .split("\n")
  .map((line) => line.trimEnd())
  .filter((line) => line.trim() !== "" && !line.trimStart().startsWith("#"));
if (!lines.every((line) => line.startsWith("user "))) {
  console.error("Generated Redis ACL contains a line not beginning with \"user \"");
  process.exit(1);
}
fs.writeFileSync(outputPath, lines.join("\n") + "\n", { mode: 0o600 });
' "${ACL_TEMPLATE}" "${TMP_ACL}"
chmod 600 "${TMP_ACL}"
mv -f "${TMP_ACL}" "${SECRETS_DIR}/redis.acl"

chmod 600 "${ENV_FILE}" "${ROOT_KEY_FILE}" "${SECRETS_DIR}/pgbouncer_userlist.txt" "${SECRETS_DIR}/redis.acl" \
  "${REGISTRY_PASS_FILE}" "${MAINT_TOKEN_FILE}" "${KMS_TOKEN_FILE}"
chmod 700 "${SECRETS_DIR}"

printf '%s\n' "Local development secrets initialized (values not displayed):"
printf '%s\n' "  ${ENV_FILE} (mode 600)"
printf '%s\n' "  ${INFRA_ENV_LINK} -> ../.env"
printf '%s\n' "  ${SECRETS_DIR}/ (mode 700)"
printf '%s\n' "  ${ROOT_KEY_FILE} (mode 600)"
printf '%s\n' "  ${SECRETS_DIR}/pgbouncer_userlist.txt (mode 600, SCRAM-SHA-256)"
printf '%s\n' "  ${SECRETS_DIR}/redis.acl (mode 600)"
printf '%s\n' "  ${REGISTRY_PASS_FILE} (mode 600)"
printf '%s\n' "  ${MAINT_TOKEN_FILE} (mode 600)"
printf '%s\n' "  ${KMS_TOKEN_FILE} (mode 600)"
