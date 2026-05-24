---
name: Worktree DB Isolation
description: Each git worktree running in parallel must target a distinct Supabase local slot to prevent schema contention.
domain: supabase
tech: [supabase, nextjs, expo]
status: accepted
---

# Worktree DB Isolation

When running two or more git worktrees in parallel (e.g., multiple builder agents in an `/execute-plan` wave), each worktree MUST target a separate Supabase local instance.

Shared slot 0 causes both port-binding failures (second worktree cannot start Supabase) and schema contention (an agent running a migration while another reads can produce inconsistent results or fail silently).

**Implementation contract:** [ADR-0102](../../../docs/decisions/0102-per-worktree-supabase-isolation.md). Source pattern from Brian Casel's `config/database.yml` auto-suffix by worktree path.

## Shipped Mechanism: In-place config.toml Mutation + skip-worktree

The Supabase CLI does not accept port overrides via flags or environment variables, and there is no `--config <file>` flag. The only knob that affects ports is `supabase/config.toml` itself. Therefore the isolation has to mutate `config.toml` in the worktree's working tree and hide that mutation from git.

### Slot model

Each worktree picks a numeric slot 0-9. Slot 0 is reserved for the main working tree. Worktrees use slots 1-9. All Supabase ports get an offset of `SLOT * 10`; `project_id` is suffixed with `-N`.

| Slot | API | Postgres | Studio | Mailpit | Pooler | Analytics | Inspector | project_id | Next port |
|---|---|---|---|---|---|---|---|---|---|
| 0 (main) | 54321 | 54322 | 54323 | 54324 | 54329 | 54327 | 8083 | `pareto` | 3000 |
| 1 | 54331 | 54332 | 54333 | 54334 | 54339 | 54337 | 8093 | `pareto-1` | 3001 |
| 2 | 54341 | 54342 | 54343 | 54344 | 54349 | 54347 | 8103 | `pareto-2` | 3002 |
| ... | +10 | +10 | +10 | +10 | +10 | +10 | +10 | `pareto-N` | 3000 + N |

The default Next.js dev port is `3000 + SLOT`. The Edge Runtime inspector port (`8083`) is also offset so two worktrees debugging edge functions in parallel do not collide.

### Slot detection precedence (in `scripts/dev-start.sh`)

1. **Explicit env override:** `SUPABASE_WORKTREE_SLOT=N` in `apps/web/.env.local` or the shell. Must be a single digit 0-9; non-numeric or out-of-range values abort startup with an error.
2. **Idempotency:** if `supabase/config.toml` already carries a `# WORKTREE_SLOT=N` marker, reuse that slot. The marker is the source of truth for "already configured worktrees".
3. **Path-based candidate:** parent dir must be literally `trees/` (not just any ancestor segment named "trees"). Then by precedence: `phase-N-...` numeric (mod 10), trailing digits in basename (mod 10), stable hash of basename mapped to slots 1-9. When `shasum` is missing or empty, the fallback returns a deterministic safe default (slot 2) so detection never aborts.
4. **Docker-aware first-free walk:** starting at the candidate, walk slots 1-9 in order, skipping any slot whose ports are bound by a foreign process OR whose marker is pinned in a sibling worktree's `config.toml`. The sibling-marker scan is the race mitigation that lets two worktrees start near-simultaneously without an external lock. If all 9 slots are taken, the script refuses to start with instructions to stop an unused worktree or pin a slot explicitly via `SUPABASE_WORKTREE_SLOT`.

### Mutation discipline

`apply_slot_offset_to_config()` in `scripts/dev-start.sh`:

1. Writes the marker comment + sed-rewritten body to a temp file (SIGINT-safe via trap).
2. Asserts every `port` / `shadow_port` / `inspector_port` line falls in the expected decade. If a Supabase CLI upgrade introduced a new port section the script does not know about, the assertion aborts loudly.
3. Atomically swaps the temp file into place (`mv`).
4. Runs `git update-index --skip-worktree supabase/config.toml`. If the git call fails, prints a loud warning (silent failure would let the offset leak into a future `git add .`).

### Recovery

When promoting a worktree, when upstream `dev` ships a `config.toml` change that needs to land locally, or when the slot needs to change:

```bash
git update-index --no-skip-worktree supabase/config.toml
git checkout supabase/config.toml
# now config.toml is restored to the committed version; re-run dev-start.sh
# to re-apply the slot offset if you are continuing in the worktree
pnpm dev:start
```

`scripts/dev-start.sh` prints this exact command in the startup banner of every non-zero slot, so the recovery path stays visible.

### Slot 0 contamination guard

If `WORKTREE_SLOT=0` (main repo) but `supabase/config.toml` carries any `# WORKTREE_SLOT=` marker, `dev-start.sh` refuses to start. This catches the case where a previous bad run skip-worktreed the main repo's config; without the guard, the contamination would be invisible until a port collision.

## Alternative Approaches (rejected)

| Approach | Why rejected |
|---|---|
| `--project-id` flag without port offset | Names Docker containers but ports still collide. Second worktree fails to start. |
| Separate `supabase/` directory per worktree via `--workdir` | Requires duplicating or symlinking migrations / functions / seed.sql. High maintenance and unfamiliar layout for forks. |
| Custom `supabase/config.toml` per worktree, untracked | Requires .gitignore changes and breaks the assumption that `config.toml` is the single source of truth for ports. |
| Supabase cloud preview branches per worktree | Eliminates local Docker entirely but adds account setup, network latency, and cost. Worth keeping as a fallback for forks that exceed the local-slot ceiling. |

## Override per worktree (highest priority)

```bash
# apps/web/.env.local in a specific worktree
SUPABASE_WORKTREE_SLOT=3
```

Use the explicit override when:
- You want a predictable slot regardless of worktree name.
- The auto-detected slot conflicts with another running worktree the detection cannot see (e.g., a daemon you started outside Docker).
- You are debugging the isolation logic itself.

A template lives at `.env.worktree.template` in the repo root.

## .worktreeinclude

`.worktreeinclude` copies `apps/web/.env.local` into native Claude Code worktrees, so `SUPABASE_WORKTREE_SLOT` is available without manual setup when using `claude --worktree`. For manual `git worktree add` flows, copy `.env.local` manually and edit if needed.

## Rules

- Never run two parallel worktrees against the same Supabase local slot.
- Slot 0 is reserved for the main working tree. Worktrees use slots 1+.
- `dev-start.sh` auto-detects slot from path when `SUPABASE_WORKTREE_SLOT` is unset; the marker in `supabase/config.toml` is the per-worktree source of truth thereafter.
- Practical RAM ceiling on 16-32 GB dev Macs is ~3-4 concurrent slots. Stop unused worktrees with `supabase stop --project-id pareto-N`.
- If the worktree count exceeds available local slots OR RAM, use Supabase cloud preview branches per worktree.
- When upstream `dev` merges a `supabase/config.toml` change (security tightening, new bucket, port rename), worktrees MUST undo + restore + re-apply. The dev-start.sh banner prints the undo command on every run.
- See also: `global/worktree-safety` for git worktree conventions.
- See also: `supabase/env-variables` for environment variable management.

## Related

- ADR-0102: per-worktree-supabase-isolation (canonical decision record + alternatives)
- Rule: `~/.claude/rules/worktree-by-default.md` (when to use worktrees)
- Rule: `~/.claude/rules/worktree-pending-merge-radar.md` (orphan worktree detection)
- Standard: `global/worktree-safety` (general git worktree topology)
