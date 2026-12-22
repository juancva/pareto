# ADR-0045: Auth forms are custom; Supabase UI auth components are rejected

Accepted, 2026-03-29.

## Context

Supabase UI ships ready-made auth forms. They bring their own browser client.

## Decision

Keep the custom forms. The bundled client would duplicate ours and add a second way to handle cookies next to
the session refresh in the proxy. The shadcn login blocks are used only as a layout reference.

## Consequences

- A new sign-in method is built with the existing primitives.
