# Supabase projects

The target of every command is the local project, unless the user names preview, staging or production.

| Environment | Project ID                             | URL and keys                                             |
| ----------- | -------------------------------------- | -------------------------------------------------------- |
| Local       | `project_id` in `supabase/config.toml` | `pnpm supabase:status`. Each project has its own ports   |
| Preview     | `<FILL_IN>`                            | `https://<FILL_IN>.supabase.co`, publishable `<FILL_IN>` |
| Production  | `<FILL_IN>`                            | `https://<FILL_IN>.supabase.co`, publishable `<FILL_IN>` |

Replace each `<FILL_IN>` after you fork: `docs/fork-guide.md`.

## Before you touch a remote project

1. Before anything destructive (`execute_sql`, `apply_migration`, `supabase db push`, `supabase secrets set`), and before any operation in production, state the project and the expected effect, and wait for an explicit yes. Never assume that the user means production.
2. Check that the project ref is the one you named.
3. Run one destructive operation at a time, never a batch.
4. Verify the result with a read-only query.

The token of the Supabase MCP server reaches every project of the account: only these steps stop a wrong target.

## Commands

Name the project with `--remote=<ref>`: a bare `--remote` means the linked project, and without it `db`, `migration` and `gen types` run on the local database. Only `supabase link` takes `--project-ref <ref>`.

```bash
pnpm -w run supabase db push --remote=<ref>
pnpm -w run supabase functions deploy --remote=<ref>
pnpm -w run supabase secrets list --remote=<ref>
```

Run them as written, from any folder of the repo: `pnpm -w run supabase` uses the CLI version pinned as `SUPABASE_CLI` in `.github/workflows/web-ci.yml`. A bare `supabase`, or `pnpm supabase` inside a package, runs the CLI on the PATH: CLI 2 has no `--remote`, and its bare `db push` writes to the linked project.

## Deploys and secrets

- Migrations go to local, then preview, then production. No workflow deploys to production: push migrations and Edge Functions from a local machine, with the steps above.
- Never put a production secret in `.env.local`.
