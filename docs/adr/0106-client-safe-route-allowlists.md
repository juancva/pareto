# ADR-0106: Route lists live in a module the browser can import

Accepted, 2026-05-24.

## Context

Client Components imported route constants from `lib/supabase/proxy.ts`, which imports a `server-only` module. The
production build failed; `pnpm dev` showed nothing for days.

## Decision

Route lists live in `apps/web/lib/auth/routes.ts`, which imports nothing server-only. In general: when a client
file needs a constant from a server module, move the constant to its own client-safe module.

## Consequences

- Run `pnpm build` after moving an import across that border. `pnpm dev` does not catch the error.
- `lib/supabase/proxy.ts` re-exports the lists. New code imports from `lib/auth/routes`.
