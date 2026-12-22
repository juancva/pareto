# ADR-0080: Code that exists twice, for Node and Deno, stays equal

Accepted, 2026-05-05.

## Context

Edge Functions run on Deno and cannot import from `apps/web`. Some utilities therefore have two versions. The
Node rate limiter was once hardened and the Deno one was forgotten.

## Decision

Both versions keep the same signature, return shape and security properties; the internals may differ. A change
to one lands in the other in the same branch. It applies to:

- `apps/web/lib/security/rate-limit.ts` and `supabase/functions/_shared/rate-limit.ts`
- `apps/web/lib/email/` and the email files in `supabase/functions/_shared/`, plus the email templates
- the storage constants, which a test compares

## Consequences

- One change costs two edits. That is cheaper than a silent difference in a security control.
- Do not create a second version of something only one runtime uses.
