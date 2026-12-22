# ADR-0017: `current_setting('role', true)` returns 'none' for direct psql connections

Accepted, 2026-03-15.

## Context

Internal functions check that the caller is `service_role` or a trusted system connection. Seeds and
migrations connect directly with psql, where the setting is `'none'`, not `NULL` and not `'postgres'`, so
the check rejected them.

## Decision

Role guards go through `public.assert_internal_role(p_allow_direct)`. The default accepts `service_role`,
`supabase_admin` and `postgres`, and fails closed on `NULL`. Pass `p_allow_direct => true` only for functions
that seeds or migrations call: it also accepts `'none'`.

## Consequences

- Do not write the role check by hand in a new function; call the helper.
- `'none'` is specific to Supabase. Check it again when upgrading Postgres or the CLI.
