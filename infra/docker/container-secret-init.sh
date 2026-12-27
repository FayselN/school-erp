#!/bin/sh
# Container-side secret bootstrap for local/CI verification.
#
# The host .secrets/ directory stays 0700 and secret files stay 0600. Docker
# containers may run as different unprivileged UIDs, so a short root entrypoint
# copies the explicitly requested host secret from the read-only host mount
# (/run/sp-host-secrets, mode 0700 on the host) into a container-local tmpfs
# (/run/sp-secrets), sets ownership/mode for the service user, and then either
# execs the original entrypoint (which drops privileges itself) or drops to the
# requested service user before exec.
#
# Secret contents are never printed. The runtime copy is ephemeral (tmpfs) and
# read-only (mode 0400) for the service user.

set -eu
ORIG_UMASK="$(umask)"
umask 077

SOURCE=""
DEST=""
OWNER=""
MODE="0400"
EXTRA_SOURCE=""
EXTRA_DEST=""
EXTRA_OWNER=""
EXTRA_MODE="0400"
DROP_USER=""

usage() {
  printf '%s\n' "Usage: $0 --source PATH --dest PATH --owner USER:GROUP [--mode OCTAL] [--extra-source PATH --extra-dest PATH --extra-owner USER:GROUP [--extra-mode OCTAL]] [--drop-user USER] -- COMMAND [ARG...]" >&2
}

while [ $# -gt 0 ]; do
  case "$1" in
    --source)
      [ $# -ge 2 ] || { usage; exit 2; }
      SOURCE="$2"
      shift 2
      ;;
    --dest)
      [ $# -ge 2 ] || { usage; exit 2; }
      DEST="$2"
      shift 2
      ;;
    --owner)
      [ $# -ge 2 ] || { usage; exit 2; }
      OWNER="$2"
      shift 2
      ;;
    --mode)
      [ $# -ge 2 ] || { usage; exit 2; }
      MODE="$2"
      shift 2
      ;;
    --extra-source)
      [ $# -ge 2 ] || { usage; exit 2; }
      EXTRA_SOURCE="$2"
      shift 2
      ;;
    --extra-dest)
      [ $# -ge 2 ] || { usage; exit 2; }
      EXTRA_DEST="$2"
      shift 2
      ;;
    --extra-owner)
      [ $# -ge 2 ] || { usage; exit 2; }
      EXTRA_OWNER="$2"
      shift 2
      ;;
    --extra-mode)
      [ $# -ge 2 ] || { usage; exit 2; }
      EXTRA_MODE="$2"
      shift 2
      ;;
    --drop-user)
      [ $# -ge 2 ] || { usage; exit 2; }
      DROP_USER="$2"
      shift 2
      ;;
    --)
      shift
      break
      ;;
    *)
      printf 'ERROR: unknown argument: %s\n' "$1" >&2
      usage
      exit 2
      ;;
  esac
done

[ "$#" -gt 0 ] || { usage; exit 2; }
[ -n "${SOURCE}" ] || { usage; exit 2; }
[ -n "${DEST}" ] || { usage; exit 2; }
[ -n "${OWNER}" ] || { usage; exit 2; }
[ "$(id -u)" -eq 0 ] || {
  printf '%s\n' "ERROR: container-secret-init must start as root" >&2
  exit 1
}
[ -f "${SOURCE}" ] && [ -r "${SOURCE}" ] || {
  printf 'ERROR: mounted host secret is missing or unreadable: %s\n' "${SOURCE}" >&2
  exit 1
}

DEST_DIR="${DEST%/*}"
[ -n "${DEST_DIR}" ] || DEST_DIR="/"
[ -d "${DEST_DIR}" ] || {
  printf 'ERROR: runtime secret directory is missing (expected tmpfs mount): %s\n' "${DEST_DIR}" >&2
  exit 1
}

if [ -n "${EXTRA_SOURCE}" ] || [ -n "${EXTRA_DEST}" ] || [ -n "${EXTRA_OWNER}" ]; then
  [ -n "${EXTRA_SOURCE}" ] && [ -n "${EXTRA_DEST}" ] && [ -n "${EXTRA_OWNER}" ] || {
    usage
    exit 2
  }
  [ -f "${EXTRA_SOURCE}" ] && [ -r "${EXTRA_SOURCE}" ] || {
    printf 'ERROR: mounted host secret is missing or unreadable: %s\n' "${EXTRA_SOURCE}" >&2
    exit 1
  }
  EXTRA_DEST_DIR="${EXTRA_DEST%/*}"
  [ -n "${EXTRA_DEST_DIR}" ] || EXTRA_DEST_DIR="/"
  [ -d "${EXTRA_DEST_DIR}" ] || {
    printf 'ERROR: runtime secret directory is missing (expected tmpfs mount): %s\n' "${EXTRA_DEST_DIR}" >&2
    exit 1
  }
fi

TMP_DEST="${DEST_DIR}/.sp-secret.$$"
TMP_EXTRA_DEST=""
if [ -n "${EXTRA_DEST}" ]; then
  TMP_EXTRA_DEST="${EXTRA_DEST_DIR}/.sp-secret.$$"
fi
cleanup() {
  rm -f -- "${TMP_DEST}" "${TMP_EXTRA_DEST}" 2>/dev/null || true
}
trap cleanup EXIT HUP INT TERM

chown "${OWNER}" "${DEST_DIR}"
chmod 0700 "${DEST_DIR}"
cat -- "${SOURCE}" > "${TMP_DEST}"
chown "${OWNER}" "${TMP_DEST}"
chmod "${MODE}" "${TMP_DEST}"
mv -f -- "${TMP_DEST}" "${DEST}"
if [ -n "${EXTRA_SOURCE}" ]; then
  cat -- "${EXTRA_SOURCE}" > "${TMP_EXTRA_DEST}"
  chown "${EXTRA_OWNER}" "${TMP_EXTRA_DEST}"
  chmod "${EXTRA_MODE}" "${TMP_EXTRA_DEST}"
  mv -f -- "${TMP_EXTRA_DEST}" "${EXTRA_DEST}"
fi
TMP_DEST=""
TMP_EXTRA_DEST=""
trap - EXIT HUP INT TERM
# Restore the pre-bootstrap umask so the service entrypoint creates runtime
# directories with normal image permissions (important for gosu privilege drop).
umask "${ORIG_UMASK}"

if [ -n "${DROP_USER}" ]; then
  command -v su >/dev/null 2>&1 || {
    printf '%s\n' "ERROR: --drop-user requested but su is unavailable" >&2
    exit 1
  }
  # BusyBox su (pgbouncer image) and util-linux su both support this form.
  exec su -s /bin/sh "${DROP_USER}" -c 'exec "$0" "$@"' "$@"
fi

exec "$@"
