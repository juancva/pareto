# Supabase Projects

> **This is a template project.** Replace all `<FILL_IN>` placeholders with real values when forking.
> See `docs/fork-guide.md` for the full fork checklist.

**Default target is ALWAYS local** unless user says "preview", "staging", or "prod".

## Local (default)

- **Project ID:** `pareto` (from `supabase/config.toml`)
- **URL:** `http://127.0.0.1:54321`
- **Anon Key:** run `pnpm supabase:status` and copy the `anon key`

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
