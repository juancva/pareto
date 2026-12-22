# ADR-0043: Logging out does not keep the return URL

Accepted, 2026-03-29.

## Context

When a session expires, the user returns to the same page after logging in. Should a deliberate logout do that?

## Decision

No. A deliberate logout goes to `/login` with no `return-url`. Only an expired session keeps it.

## Consequences

- On a shared device, the next person does not see where the previous one was: a path can reveal data.
