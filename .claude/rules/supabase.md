---
paths:
  - "apps/web/**/*.ts"
  - "apps/web/**/*.tsx"
  - "supabase/**/*"
---

# Supabase Standards

## Query Access (MANDATORY)

Use `supabase.rpc('function')` for every write from a client and every read that a screen shows.
`supabase.from('table')` only reads one row by key to decide access, in server code that uses the service role and
that the owner approved. Detail: `docs/standards/supabase-rpc-rls.md` section 1.

## Prod Operations Checklist (MANDATORY before ANY prod operation)

1. Confirm project ref matches prod (NOT dev)
2. State the operation and expected impact to the user
3. Get explicit "yes" confirmation from the user
4. After execution, verify the result with a read-only query
5. Never batch multiple destructive operations — one at a time

## Environment & Deployment (MANDATORY)

- Never add prod secrets to `.env.local` — dev keys only
- No workflow deploys to prod. Push migrations and deploy Edge Functions to prod from a local machine only with the checklist above: an explicit yes and the project named with `--remote=<ref>`
- Migrations flow: local → dev → prod
- Dev deploy: manual `supabase db push --remote=<ref>` / `supabase functions deploy --remote=<ref>` is acceptable

## RLS Policy Economy (MANDATORY)

- **Fewer, well-designed policies > many granular policies.** Overly restrictive RLS breaks legitimate operations silently (HTTP 200, 0 rows).
- Before creating a new policy, check existing policies on the table: `SELECT policyname, cmd, qual, with_check FROM pg_policies WHERE tablename = '<table>'`
- Prefer reusable helper functions (`is_admin()`, `my_memberships()`) over inline conditions duplicated across policies
- One policy per operation per role is the target. Don't split the same access pattern into multiple policies
- **Test both positive AND negative cases** — verify authorized users CAN access and unauthorized users CANNOT
- When in doubt, start with minimal policies and expand. It's easier to add access than to debug silent 0-row failures

## After a migration, function or policy change (MANDATORY)

Run `pnpm supabase:migration:up`, `pnpm supabase:gen:types` and the integration tests, and call the changed function as a user who may and one who may not. Do not leave it as a suggestion.

## Project targeting

`.claude/rules/supabase-project.md`.
