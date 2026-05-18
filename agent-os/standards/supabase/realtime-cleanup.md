# Realtime Subscription Cleanup

**Use Realtime by default** for data that changes or benefits from instant UI updates (lists, statuses, notifications, counters). If Realtime adds complexity without clear UX value (static reports, one-time lookups), validate with the user before skipping it.

Every Supabase Realtime channel must be cleaned up on unmount.
Realtime hooks are side-effect-only (return `void`, no query state).

## Pattern

```ts
export function useRealtimeResource(resourceId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!resourceId) return;

    const channel = supabase
      .channel(`resource:${resourceId}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'resources', filter: `id=eq.${resourceId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: resourceKeys.detail(resourceId) });
        }
      )
      .subscribe();

    // MANDATORY: cleanup on unmount
    return () => {
      supabase.removeChannel(channel);
    };
  }, [resourceId, queryClient]);
}
```

## Async Setup Race Condition (Fast Unmount Leak)

When `setup()` is async (contains `await` before calling `.subscribe()`), the `useEffect` cleanup can execute **before** `setup()` assigns the channel to the outer ref. The result: a subscription that is never removed because the cleanup function sees `channel = null` and skips `removeChannel`.

**The trap:**

```ts
useEffect(() => {
  let channel: RealtimeChannel | null = null;
  let cancelled = false;

  async function setup() {
    const userId = await getUserId(); // <-- cleanup can fire HERE

    // If cancelled is already true at this point, the next line creates
    // a channel that will NEVER be cleaned up:
    channel = supabase.channel(`user-notifications:${userId}`).on(...).subscribe();
  }

  setup();

  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel); // channel is still null — leak!
  };
}, []);
```

**Correct pattern — assign to local first, check before promoting:**

```ts
useEffect(() => {
  let channel: RealtimeChannel | null = null;
  let cancelled = false;

  async function setup() {
    const userId = await getUserId();
    if (cancelled) return; // guard after every await

    // Assign to LOCAL variable first
    const ch = supabase
      .channel(`user-notifications:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: notificationKeys.list(userId) })
      )
      .subscribe();

    // Check again BEFORE promoting to outer ref
    if (cancelled) {
      supabase.removeChannel(ch); // cleanup the just-created channel
      return;
    }

    channel = ch; // safe to promote now
  }

  setup();

  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel);
  };
}, [userId, queryClient]);
```

**Rule:** Always assign `.subscribe()` to a **local** `ch` variable, then check `cancelled` before assigning to the outer `channel` ref. If already cancelled, call `removeChannel(ch)` immediately.

Reference implementation: `packages/hooks/src/use-notifications.ts` — `useRealtimeNotifications`.

## Channel Naming Convention

| Scope | Format | Example |
|-------|--------|---------|
| Single record | `entity:id` | `resource:abc-123` |
| User-scoped list | `scope-entity:userId` | `seller-sales:abc-123` |
| Admin global | `admin-entity-realtime` | `admin-resources-realtime` |
| Broadcast | `entity-updates` | `app-settings-updates` |

## When to Use Realtime (Decision Guide)

| Data type | Use Realtime? | Why |
|-----------|--------------|-----|
| Lists (products, orders, users) | **Yes** (default) | Instant updates when data changes |
| Status indicators (online, order status) | **Yes** | Users expect instant feedback |
| Notifications / counters | **Yes** | Core UX expectation |
| Chat / messaging | **Yes** | Mandatory for conversational UX |
| Static reports / analytics | **No** — validate with user | Data changes infrequently, polling or manual refresh is sufficient |
| One-time lookups (settings page) | **No** — validate with user | Data loaded once, rarely changes |
| File uploads / heavy resources | **No** | Use polling or webhooks instead |

> **Rule:** Default to Realtime. If you decide NOT to use it, document why and validate with the user.

## Rules

- Realtime hooks are separate files from data hooks
- They return `void` — no query state, only cache invalidation
- Always `removeChannel()` in useEffect cleanup
- Channel names must be unique and deterministic
- Use `postgres_changes` when RLS allows the user to see the change
- Use `broadcast` (via DB trigger) when RLS blocks visibility after update

## Realtime is NOT a Durable Queue

Realtime is a change signal, not a guaranteed delivery system. Design accordingly:

- **Initial read (hydration):** Always query/RPC to load current state on mount. Realtime only catches changes AFTER subscription.
- **Reconnect:** Clients disconnect (network, sleep, tab background). Missed changes are possible. Re-hydrate on reconnect.
- **Idempotent handlers:** Realtime may deliver the same event twice. Handlers must be safe to run multiple times.

```ts
// Pattern: hydrate + subscribe
useEffect(() => {
  // 1. Initial read (catches everything before subscription)
  queryClient.invalidateQueries({ queryKey: keys.list() });

  // 2. Subscribe for future changes
  const channel = supabase
    .channel('entity-updates')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'entity' },
      () => queryClient.invalidateQueries({ queryKey: keys.list() })
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}, []);
```

**DO NOT use Realtime as:** a job queue, a guaranteed delivery system, or a replacement for server-side authorization.

## Auth event handling (CRITICAL: silent failure mode)

Supabase rotates the JWT every ~1h via `TOKEN_REFRESHED`. A channel set up on first mount with the OLD JWT keeps its connection, but downstream RLS evaluation on `realtime.messages` uses the OLD claims. After rotation, broadcasts targeting `private=true` channels can silently stop delivering events for the rest of the session. No error, no warning: the UI just stops updating.

Every Realtime hook in a long-lived component MUST handle:

1. **`TOKEN_REFRESHED`**: tear down + re-subscribe with the new token
2. **`SIGNED_OUT`**: tear down (the user has no session)

```ts
export function useRealtimeResource(resourceId: string) {
  const queryClient = useQueryClient();
  const supabase = createClient();

  useEffect(() => {
    if (!resourceId) return;
    let currentChannel: ReturnType<typeof supabase.channel> | null = null;

    async function subscribe() {
      if (currentChannel) {
        supabase.removeChannel(currentChannel);
        currentChannel = null;
      }
      currentChannel = supabase
        .channel(`resource:${resourceId}`, { config: { private: true } })
        .on('postgres_changes', { /* ... */ }, () => {
          queryClient.invalidateQueries({ queryKey: ['resource', resourceId] });
        })
        .subscribe();
    }

    void subscribe();

    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'TOKEN_REFRESHED') void subscribe();
      else if (event === 'SIGNED_OUT' && currentChannel) {
        supabase.removeChannel(currentChannel);
        currentChannel = null;
      }
    });

    return () => {
      authSub.subscription.unsubscribe();
      if (currentChannel) supabase.removeChannel(currentChannel);
    };
  }, [resourceId, queryClient]);
}
```

**Why this matters:** the bug is invisible in normal testing (sessions <1h) and only surfaces after the user keeps the app open past the token rotation. Pareto iter-6 Wave 3 caught this in `useRealtimeNotifications`; the same fix had already been applied independently in `useRealtimeChannel` and `useRealtimeProfile`. Codifying here prevents the fourth hook from drifting the same way.

## Broadcast Channel Pattern (RLS-Bypassing Notifications)

Use `realtime.send()` via SECURITY DEFINER trigger when `postgres_changes` can't deliver — typically when RLS blocks visibility after the change (deactivation, role removal, public settings).

```sql
CREATE OR REPLACE FUNCTION public.broadcast_settings_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, realtime AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('event', 'settings_changed', 'key', NEW.key, 'value', NEW.value),
    'settings_changed',       -- event name
    'app-settings-updates',   -- channel name
    false                     -- private: false = public channel (no JWT needed)
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_settings_change
  AFTER UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION broadcast_settings_change();
```

**`private` parameter:**
- `true` (default): requires JWT — use for user-specific notifications
- `false`: public channel — use for app-wide settings, Terms/Privacy updates

## When to Use Broadcast vs postgres_changes

```
postgres_changes: user can see the row AFTER the change
broadcast:        user CANNOT see the row after change (deactivation, deletion)
                  OR notification must reach users who lack RLS access to the table
```
