# Supabase Projects

> After you fork, replace every `<FILL_IN>`. See `docs/fork-guide.md`.

**Default target is ALWAYS local** unless user says "preview", "staging", or "prod".

## Local (default)

- **Project ID:** `project_id` in `supabase/config.toml`
- **URL and keys:** `pnpm supabase:status`. Each project has its own ports

## Preview / Staging

- **Project ID:** `<FILL_IN>` (create at supabase.com/dashboard)
- **URL:** `https://<FILL_IN>.supabase.co`
- **Anon Key:** `<FILL_IN>`

## Production

- **Project ID:** `<FILL_IN>` (create at supabase.com/dashboard)
- **URL:** `https://<FILL_IN>.supabase.co`
- **Anon Key:** `<FILL_IN>`

## Project Targeting Safety (MANDATORY)

1. **Before ANY destructive operation** (`execute_sql`, `apply_migration`, `supabase db push`, `supabase secrets set`): state which project you are targeting and get user confirmation.
2. **Prod operations require explicit user confirmation** — never assume prod intent.
3. **Always use `--project-ref`** in CLI commands — never rely on implicit linking.
4. **MCP token is account-scoped** — it can reach ALL projects. You must self-enforce correct targeting.

## CLI Commands (always use --project-ref)

```bash
supabase db push --project-ref <ref>
supabase secrets list --project-ref <ref>
supabase gen types typescript --project-id <ref> > packages/types/src/database.types.ts
```
