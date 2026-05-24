# ADR-0102: Per-worktree Supabase Local Isolation

**Status:** Accepted
**Date:** 2026-05-23
**Deciders:** juancva
**Tech:** supabase, infrastructure, developer-experience

## Context

Pareto encourages parallel development across git worktrees: `/start-wave` creates one worktree per ready phase, and the `worktree-by-default.md` rule mandates a worktree for any 3+ file or risk-keyword change. Twelve builder/specialist agents declare `isolation: worktree` so the Claude Code harness spins them up automatically.

Until now, every worktree ran the same `pnpm dev:start` script that started Supabase Local on the fixed slot 0:

| Resource | Port | Project ID |
|---|---|---|
| API (PostgREST) | 54321 | `pareto` |
| Postgres | 54322 | `pareto` |
| Studio | 54323 | `pareto` |
| Mailpit | 54324 | `pareto` |
| Pooler | 54329 | `pareto` |

Two consequences in real use:

1. **Port collision.** The second worktree to run `pnpm dev:start` could not bind any Supabase port. The existing fallback in `dev-start.sh` (stop the other project) silently nuked the other worktree's Postgres state.
2. **Schema contention.** If both worktrees managed to share the same Postgres instance (e.g. by skipping the start step), an agent running `supabase migration up` in worktree A altered tables that worktree B was reading concurrently, producing inconsistent results and occasional hard failures.

Build-new (Brian Casel's Rails template) avoids this by auto-suffixing the DB name in `config/database.yml` from the worktree path. Pareto needs the same outcome with the Supabase Local tool surface: each worktree must run a fully isolated Supabase instance.

Standard guiding the choice: [agent-os/standards/supabase/worktree-db-isolation.md](../../agent-os/standards/supabase/worktree-db-isolation.md).

## Decision

Each worktree picks a numeric `SUPABASE_WORKTREE_SLOT` (0-9). Slot 0 is reserved for the main working tree. `scripts/dev-start.sh` auto-detects the slot, applies a port offset of `SLOT * 10` to every Supabase port in the worktree's local copy of `supabase/config.toml`, suffixes `project_id` with `-N`, and marks the file as `skip-worktree` in git so the offset is never committed. The Next.js dev port defaults to `3000 + SLOT`.

| Slot | API | Postgres | Studio | Mailpit | Pooler | Analytics | project_id | Next port |
|---|---|---|---|---|---|---|---|---|
| 0 (main) | 54321 | 54322 | 54323 | 54324 | 54329 | 54327 | `pareto` | 3000 |
| 1 | 54331 | 54332 | 54333 | 54334 | 54339 | 54337 | `pareto-1` | 3001 |
| 2 | 54341 | 54342 | 54343 | 54344 | 54349 | 54347 | `pareto-2` | 3002 |
| ... | +10 each | | | | | | `pareto-N` | 3000 + N |

Slot detection precedence in `dev-start.sh`:

1. Explicit `SUPABASE_WORKTREE_SLOT` env var (highest priority).
2. Repository root path matches `trees/phase-N-*` (extracts `N`, modulo 10).
3. Trailing digits in the basename of the repository root (`feat-x-3` -> 3).
4. Stable hash of the basename mapped to slots 1-9 (slot 0 stays reserved).

Configuration mutation is idempotent: `dev-start.sh` writes a marker comment (`# WORKTREE_SLOT=N ...`) at the top of `supabase/config.toml` on first apply. Subsequent runs detect the marker and skip the rewrite. A stale marker for a different slot aborts the script with instructions to `git checkout supabase/config.toml` and re-run.

## Alternatives considered

| Option | Why rejected |
|---|---|
| **Single shared Supabase, document discipline** | Status quo. Schema contention is real and humans forget. Worktrees are supposed to be a no-think isolation primitive. |
| **`--project-id` flag only (no port offset)** | The standard's initial sketch. Solves Docker container naming but does NOT solve port binding; second worktree still fails to start. |
| **Separate `supabase/` directory per worktree via `--workdir`** | Requires duplicating or symlinking `migrations/`, `functions/`, `seed.sql` into a sibling directory per worktree. Higher maintenance and unfamiliar layout for forks. |
| **Supabase cloud preview branches per worktree** | Eliminates local Docker entirely but adds account setup, network latency, and cost. Worth keeping as a fallback for forks that exceed the local-slot ceiling. |
| **Custom `supabase/config.toml` per worktree, untracked** | Requires `.gitignore` change and breaks the assumption that `config.toml` is the single source of truth for ports. |

Chosen approach mutates the working-tree copy of `config.toml` in place and shields it with `git update-index --skip-worktree`. Mutation is contained to the worktree, recoverable via `git update-index --no-skip-worktree supabase/config.toml && git checkout supabase/config.toml`, and idempotent across re-runs.

## Consequences

**Positive:**
- Design ceiling of 10 parallel slots with zero port collisions and zero schema contention. Practical cap on a 16-32 GB dev Mac is roughly 3-4 concurrent slots (each Supabase stack is Postgres + PostgREST + GoTrue + Studio + Realtime + Edge Runtime + Mailpit, easily 1.5-3 GB per slot per `memory/dev-environment-tuning.md`); the binding constraint is RAM, not slot exhaustion.
- No new dependencies, no Supabase cloud account required.
- Works with `claude --worktree` (native isolation) and with manual `git worktree add` flows.
- The slot is observable from `pnpm supabase:status` (ports), `docker ps` (container names contain `-N`), and the dev-start.sh banner.
- Race mitigation: first-run slot detection also scans sibling worktrees' `config.toml` markers, so two near-simultaneous `pnpm dev:start` invocations land on different slots without an external lock.

**Negative:**
- Each active slot is a separate Postgres + Studio + Mailpit + Edge Runtime stack. Stop unused worktrees with `supabase stop --project-id pareto-N` to free RAM before reaching the practical 3-4 slot cap.
- Slot DBs do NOT share state. Auth users created in slot 0 do not exist in slot 1. Worktrees that need real data must `pnpm supabase:reset` to reseed.
- **Upstream config drift (load-bearing):** `git update-index --skip-worktree` hides legitimate upstream changes to `supabase/config.toml`. If `dev` merges a security tightening (e.g., `enable_signup = false`, OTP changes, JWT expiry, new storage bucket), the worktree silently keeps the stale local version. Mitigation requires manual hygiene: when a known config change lands on `dev`, run the undo sequence in the worktree, pull, then let dev-start.sh re-apply the offset. The dev-start.sh banner prints the exact undo command on every run to keep this visible.
- The `--skip-worktree` flag itself is sticky: certain operations (`git stash`, `git reset --hard`, some `git checkout` flows) can re-materialize the tracked content. Treat the worktree as a single-purpose checkout; do not reuse it for unrelated work.

**Out of scope (future work, not in this ADR):**
- Cross-slot data seeding (a script that snapshots slot 0 and restores into slot N).
- `pnpm supabase:gen:types` slot awareness (today it uses the running instance via `supabase status`; works as long as the worktree's config.toml is the modified one).
- Mobile parallel dev (`apps/mobile`) currently consumes the slot's API URL via `apps/web/.env.local` -> `pnpm sync-env:mobile`. Multi-slot mobile flows are not yet validated.

## Implementation

- `scripts/dev-start.sh`: `detect_worktree_slot()` + `apply_slot_offset_to_config()`. Slot is exported via `SUPABASE_WORKTREE_SLOT` so subcommands inherit it.
- `.env.worktree.template`: documented override file. Merge into `apps/web/.env.local` to pin a specific slot.
- Standard: [agent-os/standards/supabase/worktree-db-isolation.md](../../agent-os/standards/supabase/worktree-db-isolation.md) (already existed; this ADR is the implementation contract).

## Validation

Smoke test (manual, captured during PR review):

1. From two terminals, run `pnpm dev:start` in `trees/build-new-worktree-db/` and the main repo.
2. `pnpm supabase:status` from each surfaces different ports.
3. `docker ps` shows `supabase_db_pareto` and `supabase_db_pareto-N` running simultaneously.
4. A migration applied in worktree N does not appear in slot 0.

## References

- Standard: [agent-os/standards/supabase/worktree-db-isolation.md](../../agent-os/standards/supabase/worktree-db-isolation.md)
- Source pattern: build-new reverse engineering report ([docs/research/2026-05-23-build-new-reverse-engineering.md](../research/2026-05-23-build-new-reverse-engineering.md) CP-01).
- Handoff: [docs/research/2026-05-23-handoffs/02-worktree-db-isolation.md](../research/2026-05-23-handoffs/02-worktree-db-isolation.md).
- Related rules: `~/.claude/rules/worktree-by-default.md`, `~/.claude/rules/worktree-pending-merge-radar.md`.
- Related ADRs: ADR-0059 (monorepo structure), ADR-0091 (fork-time index filter).
