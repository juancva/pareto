# ADR-0098: Realtime Hooks — 4-Event Auth Lifecycle Contract

**Status:** Accepted
**Date:** 2026-05-22
**Deciders:** juancva
**Tech:** supabase, realtime, react

## Context

Across the review loop (slices 1, 3, 4, 7), four separate findings independently surfaced the same class of bug: realtime hooks missing handlers for one or more auth lifecycle events. Each was discovered as a distinct critical/should-fix in a different slice:

| Slice | Finding | Missing handler |
|---|---|---|
| 1 (C07) | Auth context + sign-up form | TOKEN_REFRESHED (channels die ~1h post-login) |
| 3 (S3-C04) | `useRealtimeProfile` | SIGNED_OUT-during-setup race (channel leak) |
| 4 (S4-C01) | 3 hooks: `useRealtimeChannel`, `useRealtimeProfile`, `useNotifications` | SIGNED_IN (cross-tab sign-in left channels dead) |
| 4 (S4-EC01) | `useNotifications` | SIGNED_OUT-during-setup race (same as S3-C04, different hook) |

The root cause was lack of a documented contract. Each hook author derived the auth listener pattern from scratch and naturally missed events that didn't fire in their dev environment. SIGNED_IN never fired during dev (the app started signed-out, signed-in once, and stayed) so it was never written. TOKEN_REFRESHED took >1h to manifest. SIGNED_OUT race required cross-tab testing.

The existing standard `supabase/realtime-cleanup.md` covered TOKEN_REFRESHED + SIGNED_OUT explicitly. The lessons from S3-C04 (signedOut race) and S4-C01 (SIGNED_IN) extended the contract but had not been codified.

## Decision

Codify the **4-event auth lifecycle contract** as a standalone standard (`supabase/realtime-auth-event-lifecycle.md`) and bake it into the canonical `useRealtimeChannel` factory in `packages/hooks/src/`. Every realtime hook MUST handle:

1. **TOKEN_REFRESHED** → tear down + re-subscribe
2. **SIGNED_IN** → tear down + re-subscribe (NOT a no-op; supabase-js fires SIGNED_IN, not TOKEN_REFRESHED, on initial sign-in)
3. **SIGNED_OUT** → tear down + clear refs + set signedOut flag
4. **USER_UPDATED** → no-op if hook only depends on user.id; refresh if hook depends on user profile data

Plus the **SIGNED_OUT-during-setup race guard**: hooks with async setup (e.g., `await getClaims()`) MUST check a `signedOut` flag BOTH before and after `.subscribe()` to prevent leaking channels for an ended session.

The canonical `useRealtimeChannel` factory implements all 5 guards (4 events + signedOut race). Hooks that cannot use the factory (because they need postgres_changes, presence, or a different lifecycle) MUST implement the contract manually with the reference pattern in the standard.

## Alternatives considered

**Alternative 1: Suppress SIGNED_IN handling (it's "redundant" with TOKEN_REFRESHED).** False premise: supabase-js fires SIGNED_IN exactly once on initial sign-in (after `signInWithPassword` succeeds) and does NOT fire TOKEN_REFRESHED at that moment. The first TOKEN_REFRESHED fires ~1h later when the access token expires. Cross-tab sign-in always fires SIGNED_IN in the other tab. Suppressing SIGNED_IN would re-introduce the S4-C01 bug.

**Alternative 2: Use a central `useAuthListener` hook that all realtime hooks subscribe to.** Would centralize the contract in one place. Tradeoff: each realtime hook needs different teardown/setup logic; a generic auth listener would need a complex registration API. Deferred until at least 5 hooks share enough lifecycle behavior to justify the abstraction.

**Chosen: codify the contract as a standard + implement in `useRealtimeChannel` factory + reference pattern in standard.** Easier to grep, easier to onboard. The factory covers ~80% of cases; the 20% that need manual implementation get the reference pattern.

## Consequences

- New realtime hooks MUST follow the 4-event contract OR use the factory.
- Future regressions in the 4 already-fixed hooks are caught by reviewers citing this ADR + the standard.
- Code reviewers can use the verification table in the standard as a checklist.
- Forks inherit the contract from day one. No more silent realtime death after 1h or cross-tab sign-out.

## Verification

```bash
# All realtime hooks should reference either the factory or the 4-event contract
grep -l "supabase.auth.onAuthStateChange" packages/hooks/src/ | \
  xargs grep -L "TOKEN_REFRESHED\|useRealtimeChannel"
# Expected: empty (every hook either uses the factory or handles TOKEN_REFRESHED+SIGNED_IN+SIGNED_OUT)
```

Manual: 2-tab test (sign out tab A, sign in tab B same user, verify tab A realtime resumes).

## Related

- `agent-os/standards/supabase/realtime-auth-event-lifecycle.md` (SSoT contract)
- `agent-os/standards/supabase/realtime-cleanup.md` (cleanup mechanics)
- `agent-os/standards/supabase/realtime-by-default.md` (policy of MUST subscribe)
- `agent-os/standards/supabase/auth-listener-sync-only.md` (sync requirement)
- Slice 1 C07, Slice 3 S3-C04, Slice 4 S4-C01 + S4-EC01 (4 originating findings)
