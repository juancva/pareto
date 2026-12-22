# ADR-0062: Backend layers: RPC, Edge Function, Route Handler, Server Action

Accepted, 2026-04-09.

## Context

Supabase and Next.js offer four places for backend logic. Without one rule, each fork picks differently and
repeats the same mistakes: billing webhooks that break with a Vercel rollback, SQL logic outside RLS.

## Decision

Use the simplest layer that fits, in this order:

| Layer         | Use it for                                                                 |
| ------------- | -------------------------------------------------------------------------- |
| RPC           | Anything SQL can express. RLS applies, no cold start, any client           |
| Edge Function | Webhooks, and logic that SQL cannot express and any client may need        |
| Route Handler | AI streaming, heavy Node-only packages, public endpoints such as OG images |
| Server Action | Only when at least 95% sure that only the web app will call it for 2 years |

Never a Route Handler that only forwards to an Edge Function: two hops, two bills, two ways to fail.

## Consequences

- Webhooks survive a rollback of the web app, because they do not live in it.
- AI streaming stays tied to the web deploy. Accepted for the Node ecosystem it brings.
- The detail is in `docs/standards/backend-layers.md`.
