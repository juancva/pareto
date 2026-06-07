---
ID: ADR-0129
TITLE: Role-Based Routing via app_role JWT Claim (Optimization, Not Hard Dependency)
AI_CONTEXT: Load when working on post-login redirect, role-based routing, proxy role-gating, the custom access token hook, or admin/portal area resolution.
DEPENDENCIES: [decisions/0032-proxy-jwt-only-no-db-calls.md, decisions/0041-url-parser-redirect-validation.md, decisions/0047-portal-url-structure-nested-routes.md, decisions/0115-area-relative-navigation.md]
---

# 129. Role-Based Routing via app_role JWT Claim (Optimization, Not Hard Dependency)

**Date:** 2026-06-07
**Status:** accepted

## Context and Problem Statement

`app_role` lived only in `public.profiles`, never in the JWT. Each login path resolved the role differently (or not at all): admin password login did not redirect to `/admin` because a `hasExplicitReturn=true` gate in `login-form.tsx` skipped `resolveRedirectByRole` whenever the proxy injected `return-url=/portal/dashboard`; the OAuth callback and OTP confirm routes never resolved role at all. The proxy (JWT-only per ADR-0032) could not role-gate. Every login paid a `get_my_profile` round-trip with a 3s timeout. This was a recurring source of fragility.

## Considered Options

- **Option A (rejected) -- Centralize the redirect helper only.** Fix the `hasExplicitReturn` gate and route all 3 login paths through one helper, keeping the DB round-trip. Cheaper and fully reversible, but the proxy can never role-gate at the edge, the 3s login timeout stays, and it does not address the root cause (role is not cheap or consistent to read at decision time).
- **Option B (chosen) -- Put `app_role` in the JWT via a Custom Access Token Hook, treated as an optimization layer over an always-present server-side correctness floor.**

## Decision Outcome

**Chosen:** Option B. The role becomes available in the token for free on every request, enabling instant role-aware redirect across all login paths and edge-level role-gating in the proxy, while a server-side floor keeps correctness intact.

Five parts:

1. **Custom Access Token Hook** (Postgres function) injects `app_role` as a JWT claim. Slot exists commented in `supabase/config.toml:357`. New migration.
2. **Proxy fast-path gating.** `lib/supabase/proxy.ts` reads the claim via `getClaims()` (already called per request) and role-gates at the edge without a DB round-trip.
3. **Single `resolveDestination({ role, returnUrl })` helper** consumed by all 3 login paths (`login-form.tsx`, `callback/route.ts`, `confirm/route.ts`).
4. **Staleness fix via existing realtime.** `useRealtimeProfile` (already subscribed to `user:{uid}:profile`, which fires on `app_role` change) calls `supabase.auth.refreshSession()` when the event arrives AND the role actually differs, minting a fresh JWT. Online window ~1-2s.
5. **Defense in depth.** Server-side `requireRole` + RLS remain the correctness floor. The proxy edge-gate is a fast-path UX optimization, NOT the security boundary.

**Key principle (from premortem):** the JWT claim is an OPTIMIZATION, never a hard dependency. When the claim is absent or stale (a fork that has not enabled the hook in prod, a broken hook), gating degrades to "the server catches it" via `requireRole`, and redirect degrades to `resolveRedirectByRole` (the current round-trip). Nothing breaks; it is only slower. Fail-safe direction: an absent claim is treated as NON-admin for gating, but `requireRole` is never removed.

### Consequences

- **Positive:** instant, consistent role-aware redirect across password / OAuth / OTP; proxy can role-gate at the edge with zero DB; the 3s login timeout disappears on the happy path; the whole class of "this path forgot to resolve the role" bugs is gone; forks inherit a proper RBAC pattern (code-as-context).
- **Positive:** leverages infra that already exists (the realtime profile channel, the owner-only RLS, the per-request `getClaims()`); the staleness fix is ~1 line.
- **Negative / trade-off accepted:** JWT staleness. A demoted/promoted user keeps the old role in the token until refresh. Mitigated by realtime -> `refreshSession()` (~2s online) and by the server-side `requireRole` floor (always live). Offline worst case is ~1h (access token TTL), backstopped by the server check, so it is never a security hole.
- **Negative:** auth infra surface grows. The hook runs as `supabase_auth_admin` and needs `GRANT EXECUTE` on the function + `GRANT SELECT` on `public.profiles`; a missing grant bricks ALL logins (not just admin). The claim MUST be named `app_role`, never `role` (collision with the reserved Postgres-role claim breaks RLS). The function must return the full claims object. Enabling the hook is manual and separate per environment (config.toml local, dashboard prod); no migration forces it, so the fork-guide / `setup-providers` must document it and `/smoke-test` must fail loudly when a JWT lacks `app_role`.

## Revisit triggers

This ADR should be reopened (superseded by a new ADR, not edited) when:

1. Supabase ships first-class role propagation into the JWT that removes the need for a custom hook (the hook becomes redundant infra to maintain).
2. An incident shows the ~1-2s online staleness window caused real damage despite the `requireRole` floor (would force shortening token TTL or a synchronous revocation path).
3. A fork needs role changes to take effect with zero staleness for offline users (would force a server-side session-revocation mechanism instead of the JWT-claim model).
