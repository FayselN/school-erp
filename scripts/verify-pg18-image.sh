#!/usr/bin/env bash
set -euo pipefail

# Verify the PostgreSQL 18 + pgsodium/pgaudit image, container-side secret
# access, and real pgsodium Ed25519 sign/verify behavior. Host secrets remain
# 0600/0700; the container copies the key into a root-owned-init tmpfs file
# owned/readable only by postgres.
#
# Bounded readiness checks detect container termination and capture diagnostic
# logs; temporary container/key resources are always cleaned up.
#
# Defaults define the approved verification run. The PG18_VERIFY_* overrides
# exist only for disposable failure-path testing against throwaway images/tags;
# normal verification runs must use the defaults.

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

IMAGE_TAG="${PG18_VERIFY_IMAGE_TAG:-sp-pg18:verify}"
DOCKERFILE="${PG18_VERIFY_DOCKERFILE:-infra/docker/postgres18-pgsodium.Dockerfile}"
READY_TIMEOUT_SECONDS="${PG18_VERIFY_READY_TIMEOUT:-120}"
READY_STABLE_PROBES="${PG18_VERIFY_STABLE_PROBES:-3}"

case "${READY_TIMEOUT_SECONDS}" in
  ''|*[!0-9]*) printf 'ERROR: PG18_VERIFY_READY_TIMEOUT must be a positive integer\n' >&2; exit 2 ;;
esac
case "${READY_STABLE_PROBES}" in
  ''|*[!0-9]*) printf 'ERROR: PG18_VERIFY_STABLE_PROBES must be a positive integer\n' >&2; exit 2 ;;
esac
[ "${READY_TIMEOUT_SECONDS}" -gt 0 ] || { printf 'ERROR: PG18_VERIFY_READY_TIMEOUT must be > 0\n' >&2; exit 2; }
[ "${READY_STABLE_PROBES}" -gt 0 ] || { printf 'ERROR: PG18_VERIFY_STABLE_PROBES must be > 0\n' >&2; exit 2; }

CONTAINER_NAME="${PG18_VERIFY_CONTAINER_NAME:-pg18-verify-test-$$}"
TMP_SECRETS_DIR="$(mktemp -d "${TMPDIR:-/tmp}/pg18-verify-secrets.XXXXXX")"
TMP_KEY="${TMP_SECRETS_DIR}/pgsodium_root_key"

chmod 700 "${TMP_SECRETS_DIR}"

cleanup() {
  docker rm -f "${CONTAINER_NAME}" >/dev/null 2>&1 || true
  rm -rf -- "${TMP_SECRETS_DIR}"
}
trap cleanup EXIT

diagnose() {
  printf 'ERROR: verification failed for container %s\n' "${CONTAINER_NAME}" >&2 || true
  if docker inspect "${CONTAINER_NAME}" >/dev/null 2>&1; then
    docker inspect -f 'container: status={{.State.Status}} running={{.State.Running}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} error={{.State.Error}}' "${CONTAINER_NAME}" >&2 || true
    printf '%s\n' "--- container logs (tail -n 120) ---" >&2 || true
    (docker logs "${CONTAINER_NAME}" 2>&1 || true) | tail -n 120 >&2 || true
  else
    printf '%s\n' "container ${CONTAINER_NAME} does not exist or was removed" >&2 || true
  fi
}

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  diagnose || true
  exit 1
}

on_error() {
  local rc="$1" line="$2"
  trap - ERR
  printf 'ERROR: verification failed at line %s (rc=%s)\n' "${line}" "${rc}" >&2 || true
  diagnose || true
  exit "${rc}"
}
trap 'on_error "$?" "$LINENO"' ERR

wait_for_postgres() {
  local phase="$1"
  local deadline=$((SECONDS + READY_TIMEOUT_SECONDS))
  local stable=0
  local status query_ok

  while [ "${SECONDS}" -lt "${deadline}" ]; do
    status="$(docker inspect -f '{{.State.Status}}' "${CONTAINER_NAME}" 2>/dev/null || printf 'missing')"
    if [ "${status}" != "running" ]; then
      fail "${phase}: container state is '${status}' (expected 'running')"
    fi

    if docker exec "${CONTAINER_NAME}" psql -U postgres -d verify_db -X -q -t -A -c 'SELECT 1' >/dev/null 2>&1; then
      stable=$((stable + 1))
      if [ "${stable}" -ge "${READY_STABLE_PROBES}" ]; then
        return 0
      fi
    else
      stable=0
    fi
    sleep 1
  done

  query_ok="$(docker inspect -f '{{.State.Status}}/{{.State.ExitCode}}' "${CONTAINER_NAME}" 2>/dev/null || printf 'missing')"
  fail "${phase}: timed out after ${READY_TIMEOUT_SECONDS}s waiting for stable PostgreSQL readiness (state=${query_ok})"
}

verify_secret_isolation() {
  local phase="$1"
  echo "Verifying container-side secret isolation (${phase})..."
  [ "$(docker exec "${CONTAINER_NAME}" stat -c '%a %U:%G' /run/sp-secrets)" = "700 postgres:postgres" ] \
    || fail "${phase}: runtime secret directory ownership/mode is not 700 postgres:postgres"
  [ "$(docker exec "${CONTAINER_NAME}" stat -c '%a %U:%G' /run/sp-secrets/pgsodium_root_key)" = "400 postgres:postgres" ] \
    || fail "${phase}: runtime secret file ownership/mode is not 400 postgres:postgres"
  docker exec --user postgres "${CONTAINER_NAME}" sh -c 'test -r /run/sp-secrets/pgsodium_root_key && cat /run/sp-secrets/pgsodium_root_key >/dev/null' \
    || fail "${phase}: postgres service user cannot read runtime tmpfs secret"
  if docker exec --user postgres "${CONTAINER_NAME}" sh -c 'cat /run/sp-host-secrets/pgsodium_root_key >/dev/null 2>&1'; then
    fail "${phase}: postgres service user can read the host secret mount"
  fi
  [ "$(stat -c '%a' "${TMP_SECRETS_DIR}")" = "700" ] || fail "${phase}: host secret directory permissions changed"
  [ "$(stat -c '%a' "${TMP_KEY}")" = "600" ] || fail "${phase}: host secret key permissions changed"
}

# 1. Generate ephemeral test key (never committed) with strict host permissions.
openssl rand -hex 32 > "${TMP_KEY}"
chmod 600 "${TMP_KEY}"
[ "$(stat -c '%a' "${TMP_SECRETS_DIR}")" = "700" ] || fail "temporary host secret directory is not mode 700"
[ "$(stat -c '%a' "${TMP_KEY}")" = "600" ] || fail "temporary host secret key is not mode 600"

# 2. Build image.
echo "Building PostgreSQL 18 + pgsodium/pgaudit verification image..."
docker build -f "${DOCKERFILE}" -t "${IMAGE_TAG}" .

# 3. Boot container with root-only host secret directory mounted read-only and
#    an ephemeral tmpfs destination for the service-readable copy.
echo "Starting verification container..."
docker run -d --name "${CONTAINER_NAME}" \
  -e POSTGRES_PASSWORD=verify_only_pass \
  -e POSTGRES_DB=verify_db \
  --tmpfs /run/sp-secrets:rw,noexec,nosuid,nodev,size=1m,mode=0700,uid=0,gid=0 \
  -v "${TMP_SECRETS_DIR}:/run/sp-host-secrets:ro" \
  -v "${ROOT_DIR}/infra/docker/container-secret-init.sh:/usr/local/bin/container-secret-init.sh:ro" \
  --entrypoint /bin/sh \
  "${IMAGE_TAG}" \
  /usr/local/bin/container-secret-init.sh \
    --source /run/sp-host-secrets/pgsodium_root_key \
    --dest /run/sp-secrets/pgsodium_root_key \
    --owner postgres:postgres \
    --mode 0400 \
    -- \
    /usr/local/bin/docker-entrypoint.sh \
    postgres >/dev/null

wait_for_postgres "initial startup"

# 4. Verify secret access security properties.
verify_secret_isolation "initial startup"

# 5. Verify extensions, pgaudit parameter, and real pgsodium Ed25519
#    sign/verify behavior (not merely function existence/key generation).
echo "Running PostgreSQL 18 extension and cryptographic sign/verify checks..."
docker exec -i "${CONTAINER_NAME}" psql -U postgres -d verify_db -v ON_ERROR_STOP=1 <<'SQL'
CREATE EXTENSION pgsodium;
CREATE EXTENSION pgaudit;
SHOW pgaudit.log_parameter;
SELECT uuidv7();

CREATE TABLE verify_crypto_state (
  id               integer PRIMARY KEY,
  public_key       bytea NOT NULL,
  secret_key       bytea NOT NULL,
  message          bytea NOT NULL,
  signature        bytea NOT NULL,
  other_public_key bytea NOT NULL
);

DO $$
DECLARE
  v_public             bytea;
  v_secret             bytea;
  v_other_public       bytea;
  v_message            bytea := convert_to('school-erp-pgsodium-signing-verification-v1', 'UTF8');
  v_tampered_message   bytea := convert_to('school-erp-pgsodium-signing-verification-v2', 'UTF8');
  v_signature          bytea;
  v_tampered_signature bytea;
BEGIN
  SELECT public, secret INTO v_public, v_secret FROM pgsodium.crypto_sign_new_keypair();
  IF v_public IS NULL OR v_secret IS NULL
     OR octet_length(v_public) <> 32 OR octet_length(v_secret) <> 64 THEN
    RAISE EXCEPTION 'unexpected Ed25519 keypair shape (public=% secret=% bytes)',
      octet_length(v_public), octet_length(v_secret);
  END IF;

  SELECT public INTO v_other_public FROM pgsodium.crypto_sign_new_keypair();

  v_signature := pgsodium.crypto_sign_detached(v_message, v_secret);
  IF octet_length(v_signature) <> 64 THEN
    RAISE EXCEPTION 'unexpected Ed25519 detached signature length: %', octet_length(v_signature);
  END IF;

  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message, v_public) IS NOT TRUE THEN
    RAISE EXCEPTION 'original message/signature verification failed';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_tampered_message, v_public) IS TRUE THEN
    RAISE EXCEPTION 'modified message was accepted';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message, v_other_public) IS TRUE THEN
    RAISE EXCEPTION 'incorrect public key was accepted';
  END IF;

  v_tampered_signature := set_byte(v_signature, 0, get_byte(v_signature, 0) # 1);
  IF v_tampered_signature = v_signature THEN
    RAISE EXCEPTION 'failed to mutate signature for negative test';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_tampered_signature, v_message, v_public) IS TRUE THEN
    RAISE EXCEPTION 'modified signature was accepted';
  END IF;

  INSERT INTO verify_crypto_state(id, public_key, secret_key, message, signature, other_public_key)
  VALUES (1, v_public, v_secret, v_message, v_signature, v_other_public);

  RAISE NOTICE 'cryptographic checks passed: generated keypair, signed message, verified original, rejected modified message/wrong public key/modified signature';
END $$;
SQL

PGAUDIT_PARAM="$(docker exec "${CONTAINER_NAME}" psql -U postgres -d verify_db -X -q -t -A -c "SHOW pgaudit.log_parameter")"
[ "${PGAUDIT_PARAM}" = "off" ] || fail "pgaudit.log_parameter is '${PGAUDIT_PARAM}', expected 'off'"

# 6. Restart container and re-verify secret isolation, extension stability, and
#    persisted/fresh cryptographic checks.
echo "Restarting verification container..."
docker restart "${CONTAINER_NAME}" >/dev/null
wait_for_postgres "post-restart startup"
verify_secret_isolation "post-restart startup"

echo "Running post-restart cryptographic checks..."
docker exec -i "${CONTAINER_NAME}" psql -U postgres -d verify_db -v ON_ERROR_STOP=1 <<'SQL'
SHOW pgaudit.log_parameter;

DO $$
DECLARE
  v_state             verify_crypto_state%ROWTYPE;
  v_message           bytea := convert_to('school-erp-pgsodium-post-restart-message-v1', 'UTF8');
  v_signature         bytea;
  v_tampered_signature bytea;
BEGIN
  SELECT * INTO STRICT v_state FROM verify_crypto_state WHERE id = 1;

  IF pgsodium.crypto_sign_verify_detached(v_state.signature, v_state.message, v_state.public_key) IS NOT TRUE THEN
    RAISE EXCEPTION 'post-restart persisted original message/signature verification failed';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_state.signature, v_state.message || convert_to('-tampered', 'UTF8'), v_state.public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart modified message was accepted';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_state.signature, v_state.message, v_state.other_public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart incorrect public key was accepted';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(set_byte(v_state.signature, 0, get_byte(v_state.signature, 0) # 1), v_state.message, v_state.public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart modified signature was accepted';
  END IF;

  v_signature := pgsodium.crypto_sign_detached(v_message, v_state.secret_key);
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message, v_state.public_key) IS NOT TRUE THEN
    RAISE EXCEPTION 'post-restart fresh signature verification failed';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message || convert_to('-tampered', 'UTF8'), v_state.public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart fresh signature accepted modified message';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_signature, v_message, v_state.other_public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart fresh signature accepted incorrect public key';
  END IF;
  v_tampered_signature := set_byte(v_signature, 0, get_byte(v_signature, 0) # 1);
  IF v_tampered_signature = v_signature THEN
    RAISE EXCEPTION 'failed to mutate fresh signature for negative test';
  END IF;
  IF pgsodium.crypto_sign_verify_detached(v_tampered_signature, v_message, v_state.public_key) IS TRUE THEN
    RAISE EXCEPTION 'post-restart fresh signature accepted modified signature';
  END IF;

  RAISE NOTICE 'post-restart cryptographic checks passed: persisted signature verified, fresh signature verified, modified message/wrong public key/modified signature rejected';
END $$;
SQL

PGAUDIT_PARAM="$(docker exec "${CONTAINER_NAME}" psql -U postgres -d verify_db -X -q -t -A -c "SHOW pgaudit.log_parameter")"
[ "${PGAUDIT_PARAM}" = "off" ] || fail "post-restart pgaudit.log_parameter is '${PGAUDIT_PARAM}', expected 'off'"

echo "PASSED: PostgreSQL 18 image, pgsodium/pgaudit runtime checks, real Ed25519 cryptographic verification, and container-side secret isolation verified."
