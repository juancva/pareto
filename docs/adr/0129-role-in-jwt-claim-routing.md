# ADR-0129: The app role travels in the token, as a shortcut

Accepted, 2026-06-07.

## Context

The role lived only in the database. Each login path resolved it differently, some not at all, and the proxy
could not use it.

## Decision

A Custom Access Token hook adds `app_role` to the token. The proxy and all login paths use it to choose the
destination. It is never the security boundary: `requireRole` and RLS decide. Without the claim, the user is
treated as not admin.

## Consequences

- The token can be old. When the profile changes, the browser refreshes it; offline it can lag up to an hour.
- The claim must be named `app_role`. `role` is reserved, and using it breaks RLS.
- If the hook lacks its grants, every login fails.
- The hook is enabled by hand in each hosted project: see `docs/fork-guide.md`.
