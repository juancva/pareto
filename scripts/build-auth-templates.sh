#!/usr/bin/env bash
# scripts/build-auth-templates.sh
#
# Bake GoTrue auth email templates from React Email components.
#
# Estrategia A (primary): renders TypeScript React Email components to HTML
# via tsx, preserving GoTrue Go template variables verbatim.
#
# Estrategia B (fallback): if tsx is unavailable, falls back to sed-based
# substitution from .html.tmpl source files.
#
# See: scripts/render-auth-emails.ts (Estrategia A render logic)
# See: .claude/skills/setup-providers/scripts/build-auth-templates.sh (legacy entry)
#
# Spike result (2026-05-31): @react-email/render does NOT URL-encode
# {{ .ConfirmationURL }} — confirmed safe by reading @react-email/button
# source (plain prop spread to <a>, no encodeURIComponent called).
# ADR-0121: auth email design-system unification.
#
# GoTrue variables preserved verbatim in baked .html:
#   {{ .ConfirmationURL }} — one-time URL for all 4 auth flows
#   {{ .Email }}           — new email (email_change only)
#
# Brand placeholders substituted at bake time:
#   {{APP_NAME}}       — app name
#   {{SUPPORT_EMAIL}}  — support email address
#
# Usage:
#   bash scripts/build-auth-templates.sh "App Name" "support@example.com"
#
# Or via env vars:
#   APP_NAME="App Name" SUPPORT_EMAIL="s@example.com" bash scripts/build-auth-templates.sh
#
# Tooling: CLI-first per .claude/rules/tool-cli-first-policy.md.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
TEMPLATES_DIR="${PROJECT_ROOT}/supabase/templates"
WEB_DIR="${PROJECT_ROOT}/apps/web"
RENDER_SCRIPT="${SCRIPT_DIR}/render-auth-emails.ts"

# ── Resolve APP_NAME / SUPPORT_EMAIL ─────────────────────────────────────────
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

# ── Escape values for sed '#'-delimited replacement ──────────────────────────
escape_for_sed() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/&/\\&/g; s/#/\\#/g'
}

APP_NAME_ESCAPED="$(escape_for_sed "${APP_NAME}")"
SUPPORT_EMAIL_ESCAPED="$(escape_for_sed "${SUPPORT_EMAIL}")"

# ── Detect tsx ────────────────────────────────────────────────────────────────
if command -v tsx &>/dev/null; then
  TSX_CMD="tsx"
elif [ -f "${WEB_DIR}/node_modules/.bin/tsx" ]; then
  TSX_CMD="${WEB_DIR}/node_modules/.bin/tsx"
elif [ -f "${PROJECT_ROOT}/node_modules/.bin/tsx" ]; then
  TSX_CMD="${PROJECT_ROOT}/node_modules/.bin/tsx"
else
  TSX_CMD=""
fi

# ── Estrategia A: render via tsx ──────────────────────────────────────────────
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

# ── Estrategia B fallback: sed from .html.tmpl ────────────────────────────────
# Used when tsx is unavailable. Token values in .html.tmpl match styles.ts.
# Both strategies produce equivalent output when styles.ts and .tmpl stay in sync.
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
