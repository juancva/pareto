# ADR-0128: Tables are not exposed to the Data API unless granted

Accepted, 2026-06-07.

## Context

Supabase stopped granting new `public` tables to `anon` and `authenticated` automatically. Our baseline still had
the old default.

## Decision

- Default privileges for new objects are revoked. Every table or function a client can reach has its own `GRANT`.
- `anon` can read only `app_settings` and `legal_pages`.
- `authenticated` reads and writes user data under RLS, and only reads the log tables.
- `service_role` keeps the grants set per table by the logging migrations.

## Consequences

- A new object without a `GRANT` fails with `42501`. Rule: `.claude/rules/data-api-grant-alignment.md`.
