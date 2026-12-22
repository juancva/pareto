# ADR-0102: Each worktree has its own local Supabase

Accepted, 2026-05-23.

## Context

Two worktrees shared the same ports and database, so one stopped the other or changed its tables.

## Decision

Each worktree takes a slot from 0 to 9; the main checkout is 0. `scripts/dev-start.sh` picks it, adds ten times
the slot to the Supabase ports and the slot to 3000, adds the slot to `project_id`, and marks
`supabase/config.toml` as `skip-worktree` so the change is never committed.

## Consequences

- Data is not shared between slots. Memory, not slots, sets the limit: about three or four at once.
- `skip-worktree` also hides real changes to `config.toml` that arrive from `dev`. When one arrives, run the
  undo command that `dev:start` prints, pull, and start again.
