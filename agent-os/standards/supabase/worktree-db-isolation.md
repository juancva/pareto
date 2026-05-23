---
name: Worktree DB Isolation
description: Each git worktree running in parallel must target a distinct Supabase local slot to prevent schema contention.
domain: supabase
tech: [supabase, nextjs, expo]
status: accepted
---

# Worktree DB Isolation

When running two or more git worktrees in parallel (e.g., multiple builder agents in an
`/execute-plan` wave), each worktree MUST target a separate Supabase local instance.

Shared slot 0 causes schema contention: one agent running a migration while another agent
reads can produce inconsistent results or fail silently.

Source: synthesis.md CP-01 (build-new reverse engineering, 2026-05-23).
Pattern adapted from Brian Casel's `config/database.yml` auto-suffix by worktree path.

## Recommended Approach: ENV Override per Worktree

The simplest approach is to read `SUPABASE_PROJECT_SUFFIX` from the environment and
append it when selecting the local Supabase project reference.

### How it works

Supabase CLI local dev supports multiple named slots (`pareto-0`, `pareto-1`, etc.) via
`supabase/config.toml`. Each slot binds to a different port range.

Each worktree sets `SUPABASE_WORKTREE_SLOT` in its `.env.local`:

```bash
# apps/web/.env.local (main worktree, slot 0)
SUPABASE_WORKTREE_SLOT=0

# trees/phase-5a/apps/web/.env.local (worktree for phase 5A, slot 1)
SUPABASE_WORKTREE_SLOT=1
```

### dev-start.sh auto-detection

`scripts/dev-start.sh` detects the worktree slot automatically from the working directory
path when `SUPABASE_WORKTREE_SLOT` is not already set:

```bash
# scripts/dev-start.sh (excerpt)
detect_worktree_slot() {
  # If already set by caller, respect it
  if [ -n "$SUPABASE_WORKTREE_SLOT" ]; then
    echo "$SUPABASE_WORKTREE_SLOT"
    return
  fi

  # Detect from path: trees/phase-1/ -> slot 1, main repo -> slot 0
  local root
  root=$(git rev-parse --show-toplevel 2>/dev/null)
  if echo "$root" | grep -q "/trees/phase-"; then
    # Extract numeric suffix from path: trees/phase-5a -> 5
    echo "$root" | grep -oE 'phase-[0-9]+' | grep -oE '[0-9]+' | head -1
  else
    echo "0"
  fi
}

SLOT=$(detect_worktree_slot)
export SUPABASE_WORKTREE_SLOT="$SLOT"
pnpm supabase start --project-id "pareto-${SLOT}"
```

### supabase/config.toml slots

Define additional slots for worktree use:

```toml
# supabase/config.toml

# Main slot (always present)
[db]
port = 54322
shadow_port = 54320

# Additional slots for parallel worktrees
# Uncomment and configure as needed per active worktree count
# [db.slot1]
# port = 54332
# shadow_port = 54330
```

## Alternative Approach: Separate Supabase CLI Project per Worktree

For teams with Supabase cloud accounts, each worktree can target a separate preview branch:

```bash
# In the worktree
export SUPABASE_PROJECT_REF="<preview-branch-ref>"
supabase db push --project-ref "$SUPABASE_PROJECT_REF"
```

This approach has higher setup cost but eliminates local port conflicts entirely.
Recommended only if local multi-slot configuration proves unstable.

## .worktreeinclude (already present in Pareto)

Pareto's `.worktreeinclude` copies `apps/web/.env.local` into native Claude Code worktrees.
This means `SUPABASE_WORKTREE_SLOT` is available in each worktree without manual setup
when using `claude --worktree`.

For manual `git worktree add` flows, copy `.env.local` manually:

```bash
git worktree add trees/phase-5 -b feat/phase-5-slug dev
cp apps/web/.env.local trees/phase-5/apps/web/.env.local
# Then edit SUPABASE_WORKTREE_SLOT=1 in the copied file
```

## Rules

- Never run two parallel worktrees against the same Supabase local slot.
- Slot 0 is reserved for the main working tree. Worktrees use slots 1+.
- `dev-start.sh` auto-detects slot from path when `SUPABASE_WORKTREE_SLOT` is unset.
- If the worktree count exceeds available local slots, use Supabase cloud preview branches.
- See also: `global/worktree-safety` for git worktree conventions.
- See also: `supabase/env-variables` for environment variable management.
