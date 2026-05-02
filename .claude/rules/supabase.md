---
paths:
  - "src/**/*.ts"
  - "src/**/*.tsx"
  - "apps/web/**/*.ts"
  - "apps/web/**/*.tsx"
  - "supabase/**/*"
---

# Supabase Standards

## Query Access (MANDATORY)
Edge Functions and application code MUST use `supabase.rpc('function')` for data access.
**NEVER** use `supabase.from('table')` for base tables.

## Project Targeting Safety (MANDATORY)

1. **Default target is ALWAYS dev** unless the user explicitly says "prod" or "production".
2. **Before ANY destructive operation** (`execute_sql`, `apply_migration`, `supabase db push`, `supabase secrets set`): state which project you're targeting and get user confirmation.
3. **Prod operations require explicit user confirmation** — never assume prod intent.
4. **MCP `SUPABASE_ACCESS_TOKEN` is account-scoped** — it can reach ALL projects in the account. You must self-enforce correct targeting.

## Prod Operations Checklist (MANDATORY before ANY prod operation)
1. Confirm project ref matches prod (NOT dev)
2. State the operation and expected impact to the user
3. Get explicit "yes" confirmation from the user
4. After execution, verify the result with a read-only query
5. Never batch multiple destructive operations — one at a time

## Environment & Deployment (MANDATORY)
- Never add prod secrets to `.env.local` — dev keys only
- **NEVER push migrations or deploy Edge Functions to prod from a local machine**
- Migrations flow: local → dev → prod via CI only
- Dev deploy: manual `supabase db push` / `functions deploy` is acceptable

## RLS Policy Economy (MANDATORY)
- **Fewer, well-designed policies > many granular policies.** Overly restrictive RLS breaks legitimate operations silently (HTTP 200, 0 rows).
- Before creating a new policy, check existing policies on the table: `SELECT policyname, cmd, qual, with_check FROM pg_policies WHERE tablename = '<table>'`
- Prefer reusable helper functions (`is_admin()`, `is_owner()`) over inline conditions duplicated across policies
- One policy per operation per role is the target. Don't split the same access pattern into multiple policies
- **Test both positive AND negative cases** — verify authorized users CAN access and unauthorized users CANNOT
- When in doubt, start with minimal policies and expand. It's easier to add access than to debug silent 0-row failures

## Project-Specific References
See project `.claude/rules/supabase-project.md` for project IDs, URLs, keys, and doc references.
