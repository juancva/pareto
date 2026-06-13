---
TITLE: Worktree Merge Lifecycle
AI_CONTEXT: Load when managing git worktrees — creating, merging, or cleaning up after a multi-phase feature wave.
DEPENDENCIES: []
TECH: [global, nextjs]
---

# Worktree Merge Lifecycle

Step-by-step procedure for creating, using, and cleaning up git worktrees in this monorepo. Covers both Claude Code native worktrees and manual wave orchestration.

Principle-level rules (never `rm -rf`, never share `node_modules`, etc.) live in the `standards` user skill. This document is the operational procedure.

---

## Two worktree mechanisms

| Mechanism | Creates worktree | Handles .env | Installs deps | Cleans up |
|---|---|---|---|---|
| Claude Code native (`isolation: worktree`) | Automatic | `.worktreeinclude` | Manual or `WorktreeCreate` hook | Automatic on exit if no changes |
| Manual wave (`git worktree add`) | `git worktree add` via Bash | `cp .env.local` explicitly | `pnpm install` per worktree | Step 3 of next wave |

Both use the same git primitive at different scopes. Native worktrees are single-agent, session-scoped. Manual worktrees are multi-phase, wave-scoped.

---

## Procedure: create a manual worktree

```bash
# 1. From the repo root, create the worktree on a new branch
git worktree add trees/phase-1-auth-refactor feat/phase-1-auth-refactor

# 2. Copy environment files (not in .worktreeinclude for manual worktrees)
cp apps/web/.env.local trees/phase-1-auth-refactor/apps/web/.env.local

# 3. Install dependencies
cd trees/phase-1-auth-refactor
pnpm install
```

⚠️ Never symlink `node_modules` from the main tree. Each worktree needs its own copy.

⚠️ Never create two worktrees editing the same migration, component, or config file in parallel. Review task file lists before launching. Serialize phases that share files.

---

## Procedure: post-wave merge (one worktree at a time)

Run this sequence for each worktree. Never batch-merge — batch merging hides which branch introduced a failure.

```bash
# 1. Checkout dev
git checkout dev

# 2. Merge the feature branch
git merge feat/phase-1-auth-refactor

# 3. Resolve conflicts if any
# (edit conflicting files, then git add + git merge --continue)

# 4. Verify — zero new errors required before proceeding
npx tsc --noEmit && pnpm lint

# 5. Remove the worktree
git worktree remove trees/phase-1-auth-refactor --force

# 6. Delete the feature branch
git branch -d feat/phase-1-auth-refactor

# 7. Repeat steps 1-6 for the next worktree

# 8. After ALL worktrees are merged, prune stale metadata
git worktree prune
```

## Procedure: cleanup after failed or abandoned wave

```bash
# List all worktrees (includes stale ones after rm-rf accidents)
git worktree list

# Remove a worktree by path
git worktree remove trees/phase-2-payments --force

# If the directory was already deleted manually, prune stale metadata directly
git worktree prune

# Verify no stale worktrees remain
git worktree list
```

## Disk space

Each worktree carries its own `node_modules` (~500MB-2GB for this monorepo). Monitor disk when running 5+ worktrees in parallel.

```bash
# Check worktree sizes
du -sh trees/*/
```

Clean up merged worktrees before starting a new wave.

---

## .worktreeinclude (native worktrees only)

The `.worktreeinclude` file at repo root lists gitignored files that Claude Code native worktrees should copy automatically. Current content covers `apps/web/.env.local`. Do not add secrets or credential files beyond what is already listed.

Manual worktrees (wave orchestration) must copy these files explicitly in the setup step — `.worktreeinclude` only applies to the Claude Code native mechanism.

---

## Rules

- Never `git worktree remove` without `--force` on a dirty tree: commit or stash first, then remove
- Never commit to the base branch (`dev`) while worktrees are active — changes the HEAD that worktree branches were created from, causing merge conflicts at reintegration
- Never share `node_modules` or build caches between worktrees
- Merge one worktree at a time with `tsc + lint` verification between merges
- Phases editing the same file must run serially, not in parallel
- Clean up all merged worktrees before starting a new wave
