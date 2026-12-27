#!/usr/bin/env bash
set -euo pipefail

# Idempotent bootstrap helper for the CR-KMS-003 E1b dedicated provisioning
# login: svc_kms_registry_login (LOGIN NOINHERIT, direct 5432) -> member only of
# kms_registry_provisioner. Runs under cluster superuser. The password is read
# from KMS_REGISTRY_DB_PASSWORD or KMS_REGISTRY_DB_PASSWORD_FILE (exactly one,
# fail closed if both are set) and is never printed or passed in process
# arguments; SQL is streamed to psql on stdin and the secret is bound through
# psql's \getenv + :'variable' literal quoting (never shell-interpolated SQL).
#
# Refuses an existing inconsistent role (wrong attributes or extra memberships).

SECRET_ENV_SET=0
SECRET_FILE_SET=0
if [[ -n "${KMS_REGISTRY_DB_PASSWORD+x}" ]]; then
  SECRET_ENV_SET=1
fi
if [[ -n "${KMS_REGISTRY_DB_PASSWORD_FILE+x}" ]]; then
  SECRET_FILE_SET=1
fi
if (( SECRET_ENV_SET && SECRET_FILE_SET )); then
  printf 'ERROR: set only one of KMS_REGISTRY_DB_PASSWORD or KMS_REGISTRY_DB_PASSWORD_FILE\n' >&2
  exit 1
fi
if (( ! SECRET_ENV_SET && ! SECRET_FILE_SET )); then
  printf 'ERROR: KMS_REGISTRY_DB_PASSWORD or KMS_REGISTRY_DB_PASSWORD_FILE must be set for bootstrap 004\n' >&2
  exit 1
fi

if (( SECRET_FILE_SET )); then
  SECRET_FILE="${KMS_REGISTRY_DB_PASSWORD_FILE}"
  if [[ ! -f "${SECRET_FILE}" || ! -r "${SECRET_FILE}" ]]; then
    printf 'ERROR: KMS_REGISTRY_DB_PASSWORD_FILE must be a readable regular file\n' >&2
    exit 1
  fi
  if ! LC_ALL=C tr -d '\000' < "${SECRET_FILE}" | cmp -s - "${SECRET_FILE}"; then
    printf 'ERROR: KMS_REGISTRY_DB_PASSWORD_FILE must not contain NUL bytes\n' >&2
    exit 1
  fi
  RAW_SECRET="$(cat -- "${SECRET_FILE}"; printf x)"
  RAW_SECRET="${RAW_SECRET%x}"
  # Accept at most one optional trailing newline from a text secret file.
  if [[ "${RAW_SECRET}" == *$'\n' ]]; then
    RAW_SECRET="${RAW_SECRET%$'\n'}"
  fi
  KMS_REGISTRY_DB_PASSWORD="${RAW_SECRET}"
  export KMS_REGISTRY_DB_PASSWORD
  unset RAW_SECRET SECRET_FILE
fi

# Whole-string validation: reject newlines/CR/control or any non-hex content
# before psql is invoked (Bash cannot carry NUL in an environment value).
if [[ "${KMS_REGISTRY_DB_PASSWORD}" == *$'\n'* || "${KMS_REGISTRY_DB_PASSWORD}" == *$'\r'* ]]; then
  printf 'ERROR: KMS_REGISTRY_DB_PASSWORD must be a single-line generated hexadecimal secret (>=32 chars)\n' >&2
  exit 1
fi
if ! [[ "${KMS_REGISTRY_DB_PASSWORD}" =~ ^[0-9a-fA-F]+$ ]] || (( ${#KMS_REGISTRY_DB_PASSWORD} < 32 )); then
  printf 'ERROR: KMS_REGISTRY_DB_PASSWORD must be a generated hexadecimal secret (>=32 chars)\n' >&2
  exit 1
fi

PSQL_ARGS=(-v ON_ERROR_STOP=1 --no-password)
if [[ -z "${PGHOST:-}${PGPORT:-}${PGUSER:-}${PGDATABASE:-}" ]]; then
  PSQL_ARGS+=(-U postgres -d school_platform)
fi

cat <<'SQL' | psql "${PSQL_ARGS[@]}"
\set ON_ERROR_STOP on
\getenv kms_registry_db_password KMS_REGISTRY_DB_PASSWORD
BEGIN;
DO $$
DECLARE
  v_role RECORD;
BEGIN
  SELECT * INTO v_role FROM pg_catalog.pg_roles WHERE rolname = 'svc_kms_registry_login';
  IF NOT FOUND THEN
    CREATE ROLE svc_kms_registry_login LOGIN NOINHERIT;
  ELSIF NOT v_role.rolcanlogin OR v_role.rolinherit OR v_role.rolsuper OR v_role.rolcreatedb
        OR v_role.rolcreaterole OR v_role.rolbypassrls THEN
    RAISE EXCEPTION 'Bootstrap 004 abort: existing svc_kms_registry_login has inconsistent attributes'
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'kms_registry_provisioner') THEN
    RAISE EXCEPTION 'Bootstrap 004 abort: kms_registry_provisioner missing (run bootstrap 003 first)'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_auth_members m
    JOIN pg_catalog.pg_roles granted ON granted.oid = m.roleid
    JOIN pg_catalog.pg_roles member ON member.oid = m.member
    WHERE member.rolname = 'svc_kms_registry_login'
      AND (granted.rolname <> 'kms_registry_provisioner'
           OR m.inherit_option
           OR NOT m.set_option
           OR m.admin_option)
  ) THEN
    RAISE EXCEPTION 'Bootstrap 004 abort: svc_kms_registry_login has unexpected role memberships or options'
      USING ERRCODE = '23514';
  END IF;

  EXECUTE 'GRANT kms_registry_provisioner TO svc_kms_registry_login WITH SET TRUE, INHERIT FALSE';
END $$;

ALTER ROLE svc_kms_registry_login PASSWORD :'kms_registry_db_password';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_auth_members m
    JOIN pg_catalog.pg_roles granted ON granted.oid = m.roleid
    JOIN pg_catalog.pg_roles member ON member.oid = m.member
    WHERE granted.rolname = 'kms_registry_provisioner'
      AND member.rolname = 'svc_kms_registry_login'
      AND NOT m.inherit_option
      AND m.set_option
      AND NOT m.admin_option
  ) THEN
    RAISE EXCEPTION 'Bootstrap 004 abort: svc_kms_registry_login missing exact kms_registry_provisioner membership'
      USING ERRCODE = '23514';
  END IF;
  IF pg_catalog.pg_has_role('svc_kms_registry_login', 'kms_registry_provisioner', 'MEMBER') IS NOT TRUE THEN
    RAISE EXCEPTION 'Bootstrap 004 abort: svc_kms_registry_login missing kms_registry_provisioner membership'
      USING ERRCODE = '23514';
  END IF;
  IF pg_catalog.pg_has_role('svc_kms_registry_login', 'app_owner', 'MEMBER')
     OR pg_catalog.pg_has_role('svc_kms_registry_login', 'sec_trust_anchor_owner', 'MEMBER')
     OR pg_catalog.pg_has_role('svc_kms_registry_login', 'app_runtime', 'MEMBER') THEN
    RAISE EXCEPTION 'Bootstrap 004 abort: svc_kms_registry_login holds unexpected memberships'
      USING ERRCODE = '23514';
  END IF;
END $$;
COMMIT;
SQL
