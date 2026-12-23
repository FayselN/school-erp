#!/usr/bin/env bash
set -euo pipefail

# 1. Generate ephemeral test key (never committed)
TMP_KEY="$(mktemp)"
trap 'rm -f "${TMP_KEY}"; docker rm -f pg18-verify-test >/dev/null 2>&1 || true' EXIT
openssl rand -hex 32 > "${TMP_KEY}"
chmod 600 "${TMP_KEY}"

# 2. Build image
docker build -f infra/docker/postgres18-pgsodium.Dockerfile -t sp-pg18:verify .

# 3. Boot container with runtime-mounted secret (no host port exposure required)
docker run -d --name pg18-verify-test \
  -e POSTGRES_PASSWORD=verify_only_pass \
  -e POSTGRES_DB=verify_db \
  -v "${TMP_KEY}:/run/secrets/pgsodium_root_key:ro" \
  sp-pg18:verify

until docker exec pg18-verify-test pg_isready -U postgres -d verify_db >/dev/null 2>&1; do sleep 1; done

# 4. Verify extensions, required functions, and pgaudit parameter
docker exec -i pg18-verify-test psql -U postgres -d verify_db -v ON_ERROR_STOP=1 <<'SQL'
CREATE EXTENSION pgsodium;
CREATE EXTENSION pgaudit;
SHOW pgaudit.log_parameter;
SELECT uuidv7();
SELECT to_regprocedure('pgsodium.crypto_sign_verify_detached(bytea,bytea,bytea)') IS NOT NULL AS has_verify_fn;
SELECT pgsodium.crypto_sign_new_keypair() IS NOT NULL AS keypair_ok;
SQL

# 5. Restart container and re-verify key management & extension stability
docker restart pg18-verify-test
until docker exec pg18-verify-test pg_isready -U postgres -d verify_db >/dev/null 2>&1; do sleep 1; done

docker exec -i pg18-verify-test psql -U postgres -d verify_db -v ON_ERROR_STOP=1 <<'SQL'
SHOW pgaudit.log_parameter;
SELECT pgsodium.crypto_sign_new_keypair() IS NOT NULL AS post_restart_ok;
SQL
