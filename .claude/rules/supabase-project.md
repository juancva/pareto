# Supabase Projects

> After you fork, replace every `<FILL_IN>`. See `docs/fork-guide.md`.

**Default target is ALWAYS local** unless user says "preview", "staging", or "prod".

## Local (default)

- **Project ID:** `project_id` in `supabase/config.toml`
- **URL and keys:** `pnpm supabase:status`. Each project has its own ports

## Preview / Staging

- **Project ID:** `<FILL_IN>` (create at supabase.com/dashboard)
- **URL:** `https://<FILL_IN>.supabase.co`
- **Publishable Key:** `<FILL_IN>`

## Production

- **Project ID:** `<FILL_IN>` (create at supabase.com/dashboard)
- **URL:** `https://<FILL_IN>.supabase.co`
- **Publishable Key:** `<FILL_IN>`

## Project Targeting Safety (MANDATORY)

1. **Before ANY destructive operation** (`execute_sql`, `apply_migration`, `supabase db push`, `supabase secrets set`): state which project you are targeting and get user confirmation.
2. **Prod operations require explicit user confirmation** — never assume prod intent.
3. **Always name the project with `--remote=<ref>`** in CLI commands. Never rely on implicit linking: a bare `--remote` means the linked project, and without it `db`, `migration` and `gen types` run on the local database. Only `supabase link` takes `--project-ref <ref>`.
4. **MCP token is account-scoped** — it can reach ALL projects. You must self-enforce correct targeting.

## CLI Commands (always use --remote=<ref>)

They need CLI 3, the version pinned as `SUPABASE_CLI` in `.github/workflows/web-ci.yml`. Check `supabase --version` first: on CLI 2 `--remote` does not exist and a bare `db push` writes to the linked project.

```bash
supabase db push --remote=<ref>
supabase secrets list --remote=<ref>
supabase gen types typescript --remote=<ref> > packages/types/src/database.types.ts
```
