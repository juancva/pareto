#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../../../.." && pwd)"
TEMPLATES_DIR="${PROJECT_ROOT}/supabase/templates"

APP_NAME="${1:-${APP_NAME:-}}"
SUPPORT_EMAIL="${2:-${SUPPORT_EMAIL:-}}"

if [[ -z "${APP_NAME}" || -z "${SUPPORT_EMAIL}" ]]; then
  echo "[build-auth-templates] APP_NAME or SUPPORT_EMAIL not provided as args or env."
  echo "  Attempting to read from local Supabase DB via get_public_app_settings()..."

  DB_VALUES="$(psql postgresql://postgres:postgres@127.0.0.1:54322/postgres \
    -t -A \
    -c "SELECT app_name, support_email FROM get_public_app_settings();" 2>/dev/null || true)"

  if [[ -n "${DB_VALUES}" ]]; then
    DB_APP_NAME="$(echo "${DB_VALUES}" | cut -d'|' -f1 | xargs)"
    DB_SUPPORT_EMAIL="$(echo "${DB_VALUES}" | cut -d'|' -f2 | xargs)"
    APP_NAME="${APP_NAME:-${DB_APP_NAME}}"
    SUPPORT_EMAIL="${SUPPORT_EMAIL:-${DB_SUPPORT_EMAIL}}"
    echo "[build-auth-templates] Read from DB: APP_NAME='${APP_NAME}' SUPPORT_EMAIL='${SUPPORT_EMAIL}'"
  fi
fi

if [[ -z "${APP_NAME}" ]]; then
  echo "[build-auth-templates] ERROR: APP_NAME is required." >&2
  echo "  Provide it as arg 1, env APP_NAME, or ensure get_public_app_settings() is seeded." >&2
  exit 1
fi

if [[ -z "${SUPPORT_EMAIL}" ]]; then
  echo "[build-auth-templates] ERROR: SUPPORT_EMAIL is required." >&2
  echo "  Provide it as arg 2, env SUPPORT_EMAIL, or ensure get_public_app_settings() is seeded." >&2
  exit 1
fi

escape_for_sed() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/&/\\&/g; s/#/\\#/g'
}

APP_NAME_ESCAPED="$(escape_for_sed "${APP_NAME}")"
SUPPORT_EMAIL_ESCAPED="$(escape_for_sed "${SUPPORT_EMAIL}")"

TEMPLATES_BAKED=0
TEMPLATES_FAILED=0

for tmpl in "${TEMPLATES_DIR}"/*.html.tmpl; do
  [[ -f "${tmpl}" ]] || continue

  basename_noext="${tmpl%.html.tmpl}"
  output="${basename_noext}.html"

  if sed \
    -e "s#{{APP_NAME}}#${APP_NAME_ESCAPED}#g" \
    -e "s#{{SUPPORT_EMAIL}}#${SUPPORT_EMAIL_ESCAPED}#g" \
    "${tmpl}" > "${output}"; then
    echo "[build-auth-templates] Baked: $(basename "${output}")"
    TEMPLATES_BAKED=$((TEMPLATES_BAKED + 1))
  else
    echo "[build-auth-templates] ERROR: Failed to bake $(basename "${tmpl}")" >&2
    TEMPLATES_FAILED=$((TEMPLATES_FAILED + 1))
  fi
done

if [[ "${TEMPLATES_BAKED}" -eq 0 && "${TEMPLATES_FAILED}" -eq 0 ]]; then
  echo "[build-auth-templates] No .html.tmpl files found in ${TEMPLATES_DIR}" >&2
  exit 1
fi

if [[ "${TEMPLATES_FAILED}" -gt 0 ]]; then
  echo "[build-auth-templates] ${TEMPLATES_FAILED} template(s) failed to bake." >&2
  exit 1
fi

echo "[build-auth-templates] Done. ${TEMPLATES_BAKED} template(s) baked into ${TEMPLATES_DIR}/"
