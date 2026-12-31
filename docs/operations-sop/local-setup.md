# Local setup

Needs the Node version of `.nvmrc` (22.18 and 26 work too), pnpm (`corepack enable`; from Node 25 run `npm install -g corepack` first), Docker running, `jq` for `pnpm test`, and Deno for `pnpm test:functions`, in the version that `DENO` names in `web-ci.yml`.

```bash
pnpm install
pnpm dev:start
```

`dev:start` starts Supabase, creates `supabase/functions/.env` and `apps/web/.env.local` if they are missing, writes the local Supabase keys into them and starts Next.js. Run it again whenever something looks out of place: it is safe to repeat. Plain `pnpm dev` uses a port that the auth redirect URLs do not have, and login breaks.

`dev:start` prints the address of the app, and `pnpm supabase:status` those of the Supabase API, Studio and Mailpit, which catches the email.

## Test users

The seed creates them when the local database is created: the first `pnpm dev:start` or `pnpm supabase:start`, and every `pnpm supabase:reset`. The password of all six is `Password123!`. `supabase/config.toml` keeps the seed off, because Supabase Branching applies that file to every preview branch and these passwords are public: `scripts/supabase.sh` turns it on, only for the local database, so a bare `supabase start` creates no users.

The Dev Toolbar, the button at the bottom right, opens any screen as one of them without a password: choose the user, and then the screen. A lock marks a page without access: open it as that user to test the refusal, or as a user who has access. It also opens Mailpit and Studio of this copy. The round button beside it shows the page at the size of a phone, a tablet or a desktop: only the size, not touch or the Safari engine. It works at the address that `dev:start` prints, not at `127.0.0.1`. The lists are `test-users.ts` and `screens.ts` in `apps/web/lib/dev-toolbar/`.

| Email                    | Name            | App role | Org role      | Organization    | Case                                              |
| ------------------------ | --------------- | -------- | ------------- | --------------- | ------------------------------------------------- |
| admin@example.test       | Rachel Peterson | admin    | owner         | Northwind       |                                                   |
| owner@example.test       | Andrew Philips  | standard | owner         | Acme            |                                                   |
| member@example.test      | Maya Scott      | standard | member, admin | Northwind, Acme |                                                   |
| owner-empty@example.test | Marcus Hill     | standard | owner         | Juniper Studio  | Nobody else in the organization                   |
| invited@example.test     | Sofia Turner    | standard |               |                 | A pending invitation to Northwind, in her screens |
| deactivated@example.test | Ethan Brooks    | standard | member        | Northwind       | Deactivated: the app refuses the login            |

Sofia leaves her case when she answers the invitation, or opens the dashboard, which creates an organization of her own. `pnpm supabase:reset` brings it back. Her invitation lasts ten years, on purpose, unlike the seven days of a real one.

There are also 10,000 people, `bulk-00001@example.test` to `bulk-10000@example.test`, with the same password, for lists and pagination. A database created before a change to the seed keeps its old accounts until `pnpm supabase:reset`, which deletes all local data.

Read the email of these accounts in Mailpit, or send real mail: [email-resend.md](email-resend.md#local-and-tests).

## Migrations

```bash
pnpm supabase:migration:new <description>
pnpm supabase:migration:up      # apply the pending ones
pnpm supabase:gen:types         # after every schema change
pnpm supabase:reset             # erases local data, runs everything and the seed
```

How to write one: [../standards/database.md](../standards/database.md).

`pnpm -w run supabase <command>` and every script above run the CLI version that `SUPABASE_CLI` names in `web-ci.yml`, whatever version the machine has: an older one ignores settings of `supabase/config.toml` without a warning.

## Several worktrees at once

Each git worktree gets its own Supabase, data and ports. Memory allows about three or four at once. `dev:start` picks a free slot from 1 to 9 and adds ten times the slot to the Supabase ports and the slot to the app port; the main checkout is always slot 0. In a worktree, choose one with `SUPABASE_WORKTREE_SLOT=N pnpm dev:start`.

It moves `inspector_port` and the ports from one below to eight above the `[api]` port of `supabase/config.toml`, so keep the rest in that block. It also rewrites the `localhost` addresses of both env files and leaves any other address, except `NEXT_PUBLIC_SUPABASE_URL` in `apps/web/.env.local`, which always becomes the local one.

**Run `pnpm dev:start` before any Supabase command in a new worktree.** Until then its `supabase/config.toml` has the `project_id` of the main checkout, so a bare `supabase db reset` or `supabase stop` acts on that database. The `pnpm` commands that use the local database refuse to run; `pnpm supabase:status` still runs, and shows the main checkout. After it, the first line of the file is `# WORKTREE_SLOT=N`.

The script hides its change to `supabase/config.toml` from git. Edit and commit that file only from the main checkout. When a real change to it arrives from `dev`, note your slot, undo the local change, pull and start again on that slot. A plain `pnpm dev:start` would pick another one, because yours still has a database.

```bash
git update-index --no-skip-worktree supabase/config.toml
git checkout supabase/config.toml
```

Before you remove a worktree, look at the first line of its `supabase/config.toml`:

- **With the marker:** run `pnpm supabase stop --no-backup --project-id <project_id>`, with the `project_id` of that file, which ends in `-N`. It deletes the local data of that worktree.
- **Without it:** run nothing, because the worktree has no database of its own. If you just undid the change, start it on its slot again and follow the first case.

## When something does not start

- **A port is in use.** The script does not stop another project. Stop it yourself. A worktree can also move to another slot: the script prints how.
- **Emails or login claims do not change after you edit an env file or an auth hook.** Supabase reads both only at start: `pnpm supabase:stop && pnpm dev:start`.
