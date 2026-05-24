# Realtime Hooks: 4-Event Auth Lifecycle

MANDATORY policy: every hook that subscribes to a Supabase Realtime channel MUST handle the full 4-event auth lifecycle (TOKEN_REFRESHED, SIGNED_IN, SIGNED_OUT, USER_UPDATED) plus the SIGNED_OUT-during-setup race guard.

This is the consolidated codification of slice 1 C07 + slice 3 S3-C04 + slice 4 S4-C01/S4-EC01 + slice 7 S7-EC08. Reference: `supabase/realtime-cleanup.md` (cleanup mechanics), `supabase/realtime-by-default.md` (policy of MUST subscribe), `supabase/auth-listener-sync-only.md` (sync requirement).

## Rules

1. **4-event coverage:** every `supabase.auth.onAuthStateChange` listener that owns a realtime channel MUST handle:
   - `TOKEN_REFRESHED` → re-subscribe (broadcast channels do NOT auto-rejoin)
   - `SIGNED_IN` → re-subscribe (initial sign-in fires SIGNED_IN, NOT TOKEN_REFRESHED)
   - `SIGNED_OUT` → tear down channel + clear refs
   - `USER_UPDATED` → if hook depends on user profile data (display name, role, avatar), refresh; if only depends on user.id, no-op

2. **SIGNED_OUT race guard:** for hooks with ASYNC setup (e.g., `getClaims()` before `subscribe()`), maintain a `signedOut` flag in the effect closure. Check it BOTH before `subscribe()` AND after `.subscribe()` resolves. Without the post-subscribe check, sign-out during in-flight setup leaks a channel for the just-ended session.

3. **Synchronous listener requirement:** the callback to `onAuthStateChange` MUST be sync. Async work (setup, teardown) MUST fire-and-forget via `void setupChannel()` to satisfy `supabase/auth-listener-sync-only.md`.

4. **Channel cleanup on unmount:** return cleanup function from useEffect that:
   - Sets `cancelled = true`
   - Calls `supabase.removeChannel(channel)` if non-null
   - Calls `authSubscription.unsubscribe()`

5. **Cross-tab consistency:** SIGNED_OUT/SIGNED_IN from another tab fires in this tab. The 4-event coverage ensures both tabs reach the same state.

## Why this exists

The 4 events were discovered piecemeal across slices:
- Slice 1 C07 (auth context, sign-up form): TOKEN_REFRESHED missing → realtime channels silently died ~1h post-login.
- Slice 3 S3-C04 (`useRealtimeProfile`): SIGNED_OUT race during setup → channel leaked for ended session.
- Slice 4 S4-C01 (3 realtime hooks): SIGNED_IN missing → cross-tab sign-in left channels torn down.
- Slice 4 S4-EC01 (`useNotifications`): same SIGNED_OUT race as S3-C04.

Each hook independently rediscovered subsets of the contract. Codifying the 4-event lifecycle prevents future hooks from drifting.

## Code pattern (reference)

```ts
useEffect(() => {
  const supabase = createClient();
  let channel: ReturnType<typeof supabase.channel> | null = null;
  let cancelled = false;
  let signedOut = false;

  const setup = async () => {
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    // Pre-await gate: short-circuit if sign-out fired
    if (!userId || cancelled || signedOut) return;

    if (channel) supabase.removeChannel(channel);

    const ch = supabase.channel(`user:${userId}:topic`, { config: { private: true } })
      .on("broadcast", { event: "x" }, handler)
      .subscribe();

    // Post-subscribe gate: SIGNED_OUT may have fired during .subscribe()
    if (cancelled || signedOut) {
      supabase.removeChannel(ch);
      return;
    }
    channel = ch;
  };

  void setup();

  const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
    // 4-event coverage
    if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") {
      signedOut = false;
      void setup();
    } else if (event === "SIGNED_OUT") {
      signedOut = true;
      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }
    }
    // USER_UPDATED: handle only if hook depends on profile data beyond user.id
  });

  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel);
    subscription.unsubscribe();
  };
}, [/* deps */]);
```

## Skip when

- Hook uses `useRealtimeChannel` factory (it already implements all 5 guards)
- Static/lookup data with `// realtime: skipped` authorization comment

## Verification

Manual: open the app in two browser tabs. Sign out from tab A. Sign in from tab B with the same or different user. In tab A, verify (via DevTools Network or component state) that realtime channels in tab A torn down on SIGNED_OUT and re-subscribed on SIGNED_IN.

Unit tests: mock `onAuthStateChange` callback ref, fire each event, assert channel state transitions.

## Related

- `agent-os/standards/supabase/realtime-by-default.md` (policy of MUST subscribe)
- `agent-os/standards/supabase/realtime-cleanup.md` (cleanup mechanics)
- `agent-os/standards/supabase/auth-listener-sync-only.md` (sync requirement)
- `docs/decisions/0098-realtime-hooks-4-event-lifecycle.md` (ADR-0098: Realtime hooks lifecycle contract)
