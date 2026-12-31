# Supabase projects

Work on the local project unless the user names preview or production.

| Environment | Project ID  | URL and keys                                             |
| ----------- | ----------- | -------------------------------------------------------- |
| Preview     | `<FILL_IN>` | `https://<FILL_IN>.supabase.co`, publishable `<FILL_IN>` |
| Production  | `<FILL_IN>` | `https://<FILL_IN>.supabase.co`, publishable `<FILL_IN>` |

## Before you touch a remote project

1. Before anything destructive (`execute_sql`, `apply_migration`, `supabase db push`, `supabase secrets set`), and before any operation in production, state the project and the expected effect, and wait for an explicit yes. Never assume that the user means production.
2. Compare the project ref in the command with the one you named.
3. Run one destructive operation at a time, never a batch. The Supabase MCP server reaches every project of the account.

## Commands

Always name the project with `--remote=<ref>`: without it, `functions` and `secrets` go to the linked project, and `db push` to the local database.

```bash
pnpm -w run supabase db push --remote=<ref>
```

Always run `pnpm -w run supabase`, never a bare `supabase`: the CLI on the PATH can be version 2, whose `db push` writes to the linked project.

## Deploys and secrets

Migrations go to local, then preview, then production, by hand: no workflow deploys them. Deploy them only with the command above: SQL that the dashboard or `execute_sql` runs leaves no history, so no check can see it.
