#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# create-project-light.sh: Fork-light profile.
#
# Wraps create-project.sh, then archives non-foundational ADRs so the new
# project starts with ~10 ADRs (architectural inviolables) instead of ~95
# (full Pareto-as-product history).
#
# Usage: ./scripts/create-project-light.sh <project-name> [--no-github] [--no-squash]
#
# Examples:
#   ./scripts/create-project-light.sh my-saas
#   ./scripts/create-project-light.sh proof-of-concept --no-github
#
# Foundational ADR list: scripts/fork-profiles/foundational-adrs.txt
# Archived ADRs land in:  docs/archive/fork-light-adrs-archive/
#
# ADR: docs/decisions/0103-fork-light-profile.md
# =============================================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PARETO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_NAME="${1:-}"

if [[ -z "$PROJECT_NAME" ]]; then
  echo "Usage: ./scripts/create-project-light.sh <project-name> [--no-github] [--no-squash]"
  echo ""
  echo "Fork-light: inherits ~10 foundational ADRs, archives the rest."
  echo "See: scripts/fork-profiles/foundational-adrs.txt"
  exit 1
fi

FOUNDATIONAL_LIST="$SCRIPT_DIR/fork-profiles/foundational-adrs.txt"
if [[ ! -f "$FOUNDATIONAL_LIST" ]]; then
  echo "ERROR: $FOUNDATIONAL_LIST not found. Cannot determine which ADRs to preserve."
  exit 1
fi

TARGET_DIR="$HOME/code/$PROJECT_NAME"

# Delegate the heavy lifting (copy, port assignment, squash, git init, GitHub).
echo "=== Running create-project.sh (full profile baseline) ==="
"$SCRIPT_DIR/create-project.sh" "$@"

# At this point $TARGET_DIR exists, with an initial commit on main and dev.
echo ""
echo "=== Applying fork-light profile: filtering ADRs ==="

ADR_DIR="$TARGET_DIR/docs/decisions"
ARCHIVE_DIR="$TARGET_DIR/docs/archive/fork-light-adrs-archive"

if [[ ! -d "$ADR_DIR" ]]; then
  echo "WARNING: $ADR_DIR not found. Skipping ADR filter."
  exit 0
fi

mkdir -p "$ARCHIVE_DIR"

# Parse foundational IDs and build a grep pattern that matches "<ID>-" at
# filename start. Validate each ID is exactly 4 digits to prevent regex
# injection (a forker writing `.*` would silently match every ADR and turn
# fork-light into fork-full). Use `while read` instead of `for in $var` to
# avoid pathname expansion on tokens containing glob characters.
GREP_PATTERN=""
while IFS= read -r id; do
  if [[ ! "$id" =~ ^[0-9]{4}$ ]]; then
    echo "ERROR: invalid foundational ID '$id' in $FOUNDATIONAL_LIST (must be exactly 4 digits)."
    exit 1
  fi
  if [[ -z "$GREP_PATTERN" ]]; then
    GREP_PATTERN="^${id}-"
  else
    GREP_PATTERN="${GREP_PATTERN}|^${id}-"
  fi
done < <(grep -v '^[[:space:]]*#' "$FOUNDATIONAL_LIST" | awk 'NF{print $1}' | sort -u)

if [[ -z "$GREP_PATTERN" ]]; then
  echo "ERROR: no foundational IDs parsed from $FOUNDATIONAL_LIST. Aborting."
  exit 1
fi

KEPT=0
ARCHIVED=0

# Iterate ADR files. Skip README.md and the archive/ subfolder.
shopt -s nullglob
for adr in "$ADR_DIR"/*.md; do
  fname=$(basename "$adr")
  [[ "$fname" == "README.md" ]] && continue

  if echo "$fname" | grep -Eq "$GREP_PATTERN"; then
    KEPT=$((KEPT + 1))
  else
    mv "$adr" "$ARCHIVE_DIR/"
    ARCHIVED=$((ARCHIVED + 1))
  fi
done
shopt -u nullglob

# Write the archive index.
cat > "$ARCHIVE_DIR/INDEX.md" <<'EOF'
# Fork-Light ADR Archive

These Architecture Decision Records were inherited from the Pareto upstream
template and archived here by `scripts/create-project-light.sh` because they
documented Pareto-as-product history rather than architectural inviolables.

They are kept (not deleted) so you can:

- Read them for context if you hit a similar decision.
- Promote one back to `docs/decisions/` if you adopt the pattern.
- Reference upstream Pareto evolution without re-deriving the rationale.

## What stays in `docs/decisions/`

Foundational ADRs (architectural inviolables) listed in
`scripts/fork-profiles/foundational-adrs.txt`. Examples: logging primitives,
RLS strategy, backend layer hierarchy, monorepo structure contract,
entity-hook SSoT, cross-platform parity.

## What lives here

Everything else: phase scoping, UI placement, feature roadmaps, and the
gradual evolution of Pareto from auth-only to its current shape.

## Upstream reference

Full Pareto ADR history: https://github.com/juancva/pareto/tree/main/docs/decisions

## Re-promote an ADR

```bash
mv docs/archive/fork-light-adrs-archive/00NN-*.md docs/decisions/
# Then add its ID to scripts/fork-profiles/foundational-adrs.txt (optional,
# only matters if you re-run create-project-light.sh against this repo).
```
EOF

echo "  Kept (foundational):  $KEPT ADRs in docs/decisions/"
echo "  Archived (historical): $ARCHIVED ADRs in docs/archive/fork-light-adrs-archive/"

if [[ "$ARCHIVED" -eq 0 ]]; then
  echo "WARN: no ADRs archived (foundational list covers all current ADRs). Skipping commit."
  exit 0
fi

# Commit the profile delta on BOTH branches so main (the "forkable snapshot"
# per CLAUDE.md branch strategy) and dev start in the same fork-light state.
# create-project.sh leaves the working tree on 'dev'.
cd "$TARGET_DIR"

# Verify create-project.sh actually initialized a git repo before committing.
if ! git rev-parse --git-dir >/dev/null 2>&1; then
  echo "ERROR: $TARGET_DIR is not a git repository. create-project.sh likely failed; not committing."
  exit 1
fi

git add docs/decisions docs/archive
COMMIT_MSG="chore: apply fork-light profile (archive $ARCHIVED historical ADRs)"

# Stage 1: commit on the current branch (dev).
if ! git commit -m "$COMMIT_MSG"; then
  echo "WARN: commit on $(git rev-parse --abbrev-ref HEAD) failed (likely no changes or pre-commit hook). Files moved but not committed."
  exit 0
fi
DEV_COMMIT=$(git rev-parse HEAD)

# Stage 2: replay the same change on main so the "ultra-clean forkable" branch
# reflects the profile too. Use cherry-pick to keep one commit, identical SHA tree.
if git show-ref --verify --quiet refs/heads/main; then
  git checkout main >/dev/null 2>&1
  if ! git cherry-pick "$DEV_COMMIT" >/dev/null 2>&1; then
    echo "WARN: cherry-pick to main failed. main remains at upstream Pareto baseline; dev has the archive."
    git cherry-pick --abort >/dev/null 2>&1 || true
  fi
  git checkout dev >/dev/null 2>&1
fi

# Push both branches if create-project.sh published a remote.
if git rev-parse --abbrev-ref --symbolic-full-name @{u} >/dev/null 2>&1; then
  for branch in main dev; do
    if git show-ref --verify --quiet "refs/heads/$branch"; then
      if ! git push origin "$branch" 2>/dev/null; then
        echo "Note: push of '$branch' failed; run 'git push origin $branch' manually."
      fi
    fi
  done
fi

echo ""
echo "=== Fork-light profile applied ==="
echo ""
echo "Edit scripts/fork-profiles/foundational-adrs.txt and re-run this script"
echo "against a fresh project to customize what is kept."
