# ADR-0032: The proxy reads the token and never calls the database

Accepted, 2026-03-29.

## Context

`apps/web/proxy.ts` runs on every request. A database call there would slow all of them.

## Decision

The proxy uses only the token. Checks that need the database, such as a deactivated user, run in server guards
when the page renders.

## Consequences

- A deactivated user with a valid token reaches the guard, which redirects before any data renders.
- Each protected page must call its guard. The proxy's role check is only a shortcut (ADR-0129).
