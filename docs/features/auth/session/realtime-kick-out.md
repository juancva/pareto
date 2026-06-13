---
TITLE: Realtime Kick-Out (DeactivationGuard)
AI_CONTEXT: Load when working on account deactivation UX, the DeactivationGuard component, or the defense-in-depth stack for deactivated users (client kick + server boundary + RLS).
DEPENDENCIES:
  - ../README.md
  - ../../../architecture/technical-inventory/components.md
TECH: [nextjs, supabase]
STATUS: shipped:partial
---

# Realtime Kick-Out (DeactivationGuard)

## What is built

`DeactivationGuard` (`apps/web/components/deactivation-guard.tsx`) is a null-rendering client component mounted once in `apps/web/app/(app)/layout.tsx`. It watches `profile.isActive` from the canonical `useProfile()` hook and immediately signs the user out and hard-navigates to `/login?reason=deactivated` when the value transitions to `false`.

**Commit:** `641ba6a0 feat(auth): real-time kick for deactivated users`

## How it works

1. `useProfile()` already holds a realtime subscription via `useRealtimeProfile` (the `user:{uid}:profile` broadcast channel). When an admin deactivates a user the profile cache is invalidated, the hook refetches, and `profile.isActive` becomes `false`.
2. `DeactivationGuard` reacts to that change via `useEffect([profile?.isActive])`.
3. A `useRef(false)` guard (`kicked`) prevents re-runs within the same mount if a late cache update fires the effect again before navigation tears the page.
4. On `isActive === false`: shows a `toast.error`, calls `supabase.auth.signOut()`, then `window.location.replace("/login?reason=deactivated")` in the `.finally()` block (redirect runs even if `signOut` fails due to network error).
5. Falls through on `undefined` (loading) or `true` (active user).

## Architectural decisions

**No own realtime subscription.** The guard owns the kick logic, not the freshness. Entity-hook SSoT principle (ADR-0088): `useProfile()` is the one place that subscribes to the profile broadcast; the guard is just a consumer.

**`window.location.replace` over `router.replace`.** Hard navigation drops all stale client-side React Query cache and lands on `/login` with a clean slate. `router.replace` would keep the React tree alive with potentially stale data.

**Redirect even on `signOut` failure.** The server boundary (`requireActiveUser` in proxy.ts) and RLS already deny the deactivated user. A failed client-side sign-out is a UX inconvenience, not a security gap.

## Defense-in-depth stack

| Layer | Mechanism | When it fires |
|---|---|---|
| Client (UX accelerator) | `DeactivationGuard` toast + signOut + redirect | Within seconds of admin deactivation (realtime broadcast) |
| Server boundary | `requireActiveUser()` in proxy.ts | On every request after deactivation |
| Database | RLS policies deny deactivated users | On every DB query |

The client guard is the UX layer: users see the toast and are redirected immediately instead of hitting a silent 403 on the next action.

## Polling fallback (shipped 2026-06-09)

If the user is offline at the moment of deactivation the broadcast is missed. `DeactivationGuard` passes `pollIntervalMs: 10_000` to `useProfile`, which adds a React Query `refetchInterval` (runs only while the tab is focused) plus `refetchOnWindowFocus: "always"` (covers the refocus/`visibilitychange` case without a manual listener). Realtime remains the primary path; the poll only closes the missed-broadcast window. Verified live with the browser offline during the flip: the poll kicked within one cycle after reconnect.

## Pending (shipped:partial)

- **Mobile equivalent:** this component is web-only. Mobile needs its own equivalent (different navigation/signOut flow via Expo).

## Related

- `requireActiveUser` in `lib/supabase/proxy.ts`: server-side boundary check
- ADR-0088: entity-hook-ssot (why the guard does not own its own subscription)
- `useRealtimeProfile` in `packages/hooks`: the broadcast channel subscription the guard piggybacks on
