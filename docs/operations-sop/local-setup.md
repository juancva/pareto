# Local setup

Needs the Node version of `.nvmrc`, pnpm (`corepack enable`), Docker running, `jq` for `pnpm test` and Deno, in the version of `web-ci.yml`, for `pnpm test:functions`.

```bash
pnpm install
pnpm dev:start
```

`dev:start` is safe to repeat: run it again whenever something looks out of place. Plain `pnpm dev` uses a port that the auth redirect URLs do not have, and login breaks.

## Test users

The seed creates those of `apps/web/lib/dev-toolbar/test-users.ts`, all with the password `Password123!`. The Dev Toolbar works at the address that `dev:start` prints, not at `127.0.0.1`.

A database keeps its old accounts after a change to the seed, until `pnpm supabase:reset`, which deletes all local data.

## Several worktrees at once

Each git worktree gets its own Supabase, data and ports, and `dev:start` picks a free slot from 1 to 9. Choose one with `SUPABASE_WORKTREE_SLOT=N pnpm dev:start`.

**Run `pnpm dev:start` before any Supabase command in a new worktree.** Until then a bare `supabase db reset` or `supabase stop` acts on the database of the main checkout.

The script hides its change to `supabase/config.toml` from git, so edit and commit that file only from the main checkout. When a change to it arrives from `dev`, undo the local one with the commands that `dev:start` prints, pull, and start again on the same slot.

Before you remove a worktree, look at the first line of its `supabase/config.toml`:

- **With the marker:** run `pnpm supabase stop --no-backup --project-id <project_id>`, with the `project_id` of that file, which ends in `-N`. It deletes the local data of that worktree.
- **Without it:** run nothing, because the worktree has no database of its own. If you just undid the change, start it on its slot again and follow the first case.

## When something does not start

Emails or login claims do not change after you edit an env file or an auth hook: Supabase reads both only at start: `pnpm supabase:stop && pnpm dev:start`.
