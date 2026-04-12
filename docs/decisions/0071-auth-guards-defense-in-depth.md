---
ID: ADR-0071
TITLE: Auth Guards as Defense-in-Depth in Server Actions
AI_CONTEXT: Load when implementing server actions or edge function invokers that require authentication
DEPENDENCIES: []
---

# 0071. Auth Guards as Defense-in-Depth in Server Actions

**Date:** 2026-04-12
**Status:** Accepted

## Context and Problem Statement

Blueprint's data layer is protected by Supabase RLS policies. However, server actions and the edge function invoker had no explicit auth check before calling RPCs. An unauthenticated call would fail at the RLS layer with an opaque Postgres error rather than a clear 401, and still incur the round-trip cost of an RPC invocation.

## Considered Options

- **RLS-only (status quo):** Rely entirely on RLS to reject unauthenticated requests. Simple, but produces unclear errors and wastes a network round-trip.
- **Auth guard as defense-in-depth (chosen):** Call `supabase.auth.getUser()` at the top of each server action and the edge invoker; return a typed `{ error }` with a clear message if no session exists. RLS remains the enforcement layer; the guard is the early-exit layer.

## Decision Outcome

**Chosen:** Auth guard as defense-in-depth. The pattern is applied consistently across:

- `apps/web/lib/actions/app-settings.ts`
- `apps/web/lib/actions/brand-settings.ts`
- `apps/web/lib/actions/onboarding.ts`
- `apps/web/lib/auth/server-actions.ts` (`recordConsent`)
- `apps/web/lib/supabase/edge.ts` (`invokeEdgeFunction`)

`apps/web/lib/storage/file-actions.ts` already followed this pattern before this ADR.

### Consequences

- Unauthenticated calls get a clear `"Authentication required"` error before any RPC is invoked.
- No wasted RPC round-trips for unauthenticated requests.
- RLS policies remain the authoritative data-layer enforcement — the guard does not replace them.
- Forkers of Blueprint get consistent, readable error messages in all server actions out of the box.
- New server actions and edge invokers must follow the same pattern (check `getUser()` first, return typed error if absent).
