#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
TEMPLATES_DIR="${PROJECT_ROOT}/supabase/templates"
WEB_DIR="${PROJECT_ROOT}/apps/web"
RENDER_SCRIPT="${SCRIPT_DIR}/render-auth-emails.ts"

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
  exit 1
fi
if [[ -z "${SUPPORT_EMAIL}" ]]; then
  echo "[build-auth-templates] ERROR: SUPPORT_EMAIL is required." >&2
  exit 1
fi

escape_for_sed() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/&/\\&/g; s/#/\\#/g'
}

APP_NAME_ESCAPED="$(escape_for_sed "${APP_NAME}")"
SUPPORT_EMAIL_ESCAPED="$(escape_for_sed "${SUPPORT_EMAIL}")"

if command -v tsx &>/dev/null; then
  TSX_CMD="tsx"
elif [ -f "${WEB_DIR}/node_modules/.bin/tsx" ]; then
  TSX_CMD="${WEB_DIR}/node_modules/.bin/tsx"
elif [ -f "${PROJECT_ROOT}/node_modules/.bin/tsx" ]; then
  TSX_CMD="${PROJECT_ROOT}/node_modules/.bin/tsx"
else
  TSX_CMD=""
fi

RENDER_EXIT=1

if [[ -n "${TSX_CMD}" && -f "${RENDER_SCRIPT}" ]]; then
  echo "[build-auth-templates] Estrategia A: rendering via tsx..."

  APP_NAME="${APP_NAME}" \
  SUPPORT_EMAIL="${SUPPORT_EMAIL}" \
  OUTPUT_DIR="${TEMPLATES_DIR}" \
  "${TSX_CMD}" --tsconfig "${WEB_DIR}/tsconfig.json" \
    "${RENDER_SCRIPT}" 2>&1 && RENDER_EXIT=0 || RENDER_EXIT=$?
else
  if [[ -z "${TSX_CMD}" ]]; then
    echo "[build-auth-templates] WARNING: tsx not found. Falling back to Estrategia B." >&2
  fi
  if [[ ! -f "${RENDER_SCRIPT}" ]]; then
    echo "[build-auth-templates] WARNING: ${RENDER_SCRIPT} not found. Falling back to Estrategia B." >&2
  fi
fi

if [[ "${RENDER_EXIT}" -eq 0 ]]; then
  echo "[build-auth-templates] Estrategia A succeeded. 4 templates rendered."
  echo "[build-auth-templates] Done. Templates in ${TEMPLATES_DIR}/"
  exit 0
fi

echo "[build-auth-templates] Falling back to Estrategia B (sed from .html.tmpl)..."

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
    echo "[build-auth-templates] Baked (B): $(basename "${output}")"
    TEMPLATES_BAKED=$((TEMPLATES_BAKED + 1))
  else
    echo "[build-auth-templates] ERROR: Failed to bake $(basename "${tmpl}")" >&2
    TEMPLATES_FAILED=$((TEMPLATES_FAILED + 1))
  fi
done

if [[ "${TEMPLATES_BAKED}" -eq 0 && "${TEMPLATES_FAILED}" -eq 0 ]]; then
  echo "[build-auth-templates] ERROR: No .html.tmpl files found in ${TEMPLATES_DIR}" >&2
  exit 1
fi

if [[ "${TEMPLATES_FAILED}" -gt 0 ]]; then
  echo "[build-auth-templates] ${TEMPLATES_FAILED} template(s) failed to bake." >&2
  exit 1
fi

echo "[build-auth-templates] Done (Estrategia B). ${TEMPLATES_BAKED} template(s) baked."
