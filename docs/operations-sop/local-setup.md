# Local setup

Needs Node 22.18, 24, 26 or later (dependency-cruiser refuses 23 and 25), pnpm (`corepack enable`), Docker running and the Supabase CLI (version 3 to deploy).

```bash
pnpm install
pnpm dev:start
```

`dev:start` starts Supabase, creates `supabase/functions/.env` and `apps/web/.env.local` if they are missing, writes the local Supabase keys into them and starts Next.js. Run it again whenever something looks out of place: it is safe to repeat.

| Service                  | Address                |
| ------------------------ | ---------------------- |
| App                      | http://localhost:3000  |
| Supabase API             | http://127.0.0.1:54321 |
| Supabase Studio          | http://127.0.0.1:54323 |
| Mailpit (captured email) | http://127.0.0.1:54324 |

A project made from the template has other ports: `pnpm supabase:status` shows them.

## Test users

The seed creates them. The password of all three is `Password123!`.

| Email               | Name            | App role | Org role      | Organization    |
| ------------------- | --------------- | -------- | ------------- | --------------- |
| admin@example.test  | Rachel Peterson | admin    | owner         | Northwind       |
| owner@example.test  | Andrew Philips  | standard | owner         | Acme            |
| member@example.test | Maya Scott      | standard | member, admin | Northwind, Acme |

There are also 10,000 people, `bulk-00001@example.test` to `bulk-10000@example.test`, with the same password, for lists and pagination. A database created before a change to the seed keeps its old accounts until `pnpm supabase:reset`, which deletes all local data.

## Email

```bash
pnpm email:status
pnpm email:mailpit   # captured, needed for the E2E tests
pnpm email:resend    # real mail, all of it to EMAIL_REDIRECT_TO; needs RESEND_API_KEY
```

## Migrations

```bash
pnpm supabase:migration:new <description>
pnpm supabase:migration:up      # apply the pending ones
pnpm supabase:gen:types         # after every schema change
pnpm supabase:reset             # erases local data, runs everything and the seed
```

How to write one: [../standards/database.md](../standards/database.md).

## Several worktrees at once

Each git worktree gets its own Supabase, data and ports. Memory allows about three or four at once. `dev:start` picks a free slot from 1 to 9 and adds ten times the slot to the Supabase ports and the slot to the app port; the main checkout is slot 0. Choose one with `SUPABASE_WORKTREE_SLOT=N pnpm dev:start`.

It moves only the ports from one below to eight above the `[api]` port of `supabase/config.toml`, so keep them all in that block. It also rewrites the `localhost` addresses of both env files and leaves any other address, except `NEXT_PUBLIC_SUPABASE_URL` in `apps/web/.env.local`, which always becomes the local one.

**Run `pnpm dev:start` before any Supabase command in a new worktree.** Until then its `supabase/config.toml` has the `project_id` of the main checkout, and `pnpm supabase:reset` or `supabase stop` act on that database. After it, the first line of the file is `# WORKTREE_SLOT=N`.

The script hides its change to `supabase/config.toml` from git. Edit and commit that file only from the main checkout. When a real change to it arrives from `dev`, note your slot, undo the local change, pull and start again on that slot. A plain `pnpm dev:start` would pick another one, because yours still has a database.

```bash
git update-index --no-skip-worktree supabase/config.toml
git checkout supabase/config.toml
```

Before you remove a worktree, look at the first line of its `supabase/config.toml`:

- **With the marker:** run `supabase stop --no-backup --project-id <project_id>`, with the `project_id` of that file, which ends in `-N`. It deletes the local data of that worktree.
- **Without it:** run nothing, because the worktree has no database of its own. If you just undid the change, start it on its slot again and follow the first case.

## When something does not start

- **A port is in use.** The script does not stop another project. Stop it yourself or use another slot.
- **Emails or login claims do not change after you edit an env file or an auth hook.** Supabase reads both only at start: `supabase stop && pnpm dev:start`.
