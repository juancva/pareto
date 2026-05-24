# Worktree Safety

Rules for safe parallel development using git worktrees, whether via Claude Code native (`--worktree`, `isolation: worktree`) or manual orchestration (`/start-wave`).

## Anti-Patterns

- **Never `rm -rf` a worktree directory.** Use `git worktree remove <path>` followed by `git worktree prune`. Raw deletion leaves stale metadata in `.git/worktrees/`.
- **Never commit to the base branch while worktrees are active.** This changes the HEAD that worktree branches were created from, causing merge conflicts when reintegrating.
- **Never symlink dependencies into worktrees.** Symlinks break when the source moves and can corrupt the main branch. Use the package manager (`pnpm install`) in each worktree instead.
- **Never share `node_modules` or build caches between worktrees.** Each worktree needs its own copy to avoid cross-contamination.

## Required Practices

- **Add `.worktreeinclude` at repo root** listing gitignored files needed in worktrees (`.env.local`). This only applies to Claude Code native worktrees; manual orchestration must copy these files explicitly.
- **Add `.claude/worktrees/` to `.gitignore`** to prevent native worktree contents from appearing as untracked files.
- **Merge one worktree at a time** with verification (`tsc --noEmit && pnpm lint`) between merges. Batch merging hides which branch introduced a failure.
- **Clean up merged worktrees before starting new waves.** Stale worktrees waste disk (each carries its own `node_modules`).
- **Phases that share files should NOT run in parallel.** Review task file lists before launching. If two phases edit the same migration, component, or config file, serialize them.

## Concurrency

No fixed cap. Claude Code v2.1.145+ auto-isolates subagents with `isolation: worktree` and auto-cleans worktrees when no changes were made. Practical limit: each worktree carries its own `node_modules` (~500MB-2GB); monitor disk if running 5+ in parallel.

## Two Worktree Mechanisms

| Mechanism                                                | Creates worktree            | Handles .env                  | Installs deps                   | Cleans up           |
| -------------------------------------------------------- | --------------------------- | ----------------------------- | ------------------------------- | ------------------- |
| Claude Code native (`--worktree`, `isolation: worktree`) | Automatic                   | `.worktreeinclude`            | Manual or `WorktreeCreate` hook | Automatic on exit   |
| `/start-wave` (manual orchestration)                     | `git worktree add` via Bash | `cp .env.local` in skill step | `pnpm install` in skill step    | Step 3 of next wave |

Both use the same git primitive but at different scopes. Native worktrees are single-agent, session-scoped. `/start-wave` worktrees are multi-phase, wave-scoped.

## Merge Workflow (Post-Wave)

1. `git checkout dev`
2. `git merge feat/phase-{id}-{slug}`
3. Resolve conflicts if any
4. `npx tsc --noEmit && pnpm lint` (verify)
5. `git worktree remove trees/phase-{id} --force`
6. `git branch -d feat/phase-{id}-{slug}`
7. Repeat for next worktree
8. `git worktree prune` after all merges

## See also

- `supabase/worktree-db-isolation` (Supabase local-slot rule per worktree to avoid schema contention; sister to this file at the DB layer)
