# Local setup

Needs Node 22.18 or later, pnpm (`corepack enable`), Docker running and the Supabase CLI.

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

In a fork the ports are different. `create-project.sh` printed them; `pnpm supabase:status` shows them again.

## Test users

The seed creates them. The password of all three is `Password123!`.

| Email              | Name            | App role | Org role      | Organization    |
| ------------------ | --------------- | -------- | ------------- | --------------- |
| admin@example.com  | Rachel Peterson | admin    | owner         | Northwind       |
| owner@example.com  | Andrew Philips  | standard | owner         | Acme            |
| member@example.com | Maya Scott      | standard | member, admin | Northwind, Acme |

There are also 10,000 people, `bulk-00001@example.com` to `bulk-10000@example.com`, with the same password, for lists and pagination. A database created before a change to the seed keeps its old accounts until `pnpm supabase:reset`, which deletes all local data.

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

Each git worktree gets its own Supabase and its own ports, so one does not stop the other or change its tables. Data is not shared between them, and memory allows about three or four at once. The main checkout uses slot 0. In a linked worktree, wherever it lives, `dev:start` picks a free slot from 1 to 9, adds ten times the slot to the Supabase ports and the slot to the app port. It moves the ports from one below to eight above the `[api]` port, so keep them all in that block. The base ports are the ones in `supabase/config.toml`; `dev:start` also writes the local addresses of both env files from them. In `supabase/functions/.env`, and in `NEXT_PUBLIC_SITE_URL` of `apps/web/.env.local`, it changes only a `localhost` or `127.0.0.1` address and leaves any other. `NEXT_PUBLIC_SUPABASE_URL` in `apps/web/.env.local` always becomes the local URL. Force one, from 1 to 9, with `SUPABASE_WORKTREE_SLOT=N pnpm dev:start`.

In a worktree the script rewrites `supabase/config.toml` and hides that change from git. Do not commit the file from there. The same setting hides real changes to the file that arrive from `dev`: when one arrives, undo it, pull, and start again. Commit your own edits of the file from the main checkout. To undo it, note the slot in the first line of the file, then:

```bash
git update-index --no-skip-worktree supabase/config.toml
git checkout supabase/config.toml
```

To return to that slot, start with `SUPABASE_WORKTREE_SLOT=N pnpm dev:start`: a plain `pnpm dev:start` skips a slot that still has a database, running or stopped, yours too.

A worktree whose `supabase/config.toml` has no slot marker, `# WORKTREE_SLOT=N`, in its first line still has the `project_id` of the main checkout. Every Supabase command there, `pnpm supabase:reset` and `supabase stop` too, acts on the main checkout's database. Run `pnpm dev:start` first.

Before you remove a worktree, look at that first line:

- **With the marker:** run `supabase stop --no-backup --project-id <project_id>`, with the `project_id` of that file, which ends in `-N`. This stops the worktree's database and deletes its local data.
- **Without it:** run nothing, the worktree has no database of its own. The exception is one where you just undid the change: start it on its slot again, which puts the marker back, and follow the first case.

## When something does not start

- **A port is in use.** The script stops instead of killing another project's process. Stop it yourself or use another slot.
- **Emails or login claims do not change after you edit an env file or an auth hook.** Supabase reads both only at start: `supabase stop && pnpm dev:start`.
- **Never add a `middleware.ts`.** Next.js 16 uses `proxy.ts`, and the two conflict.
