# Realtime by Default

MANDATORY policy: every UI component that displays mutable data MUST use Supabase Realtime.
Skipping requires a valid reason from the approved list AND explicit human authorization.

**Stack scope:** this policy is Supabase-app-scoped. For a non-Supabase fork, it is N/A; substitute the stack's realtime equivalent or skip (matches `review-foundations-axis` Section 4).

This standard defines the POLICY (what and why). For cleanup patterns, channel naming, and
broadcast triggers, see `supabase/realtime-cleanup.md`. For implementation skill: `/supabase-realtime`.

## Rules

1. Any hook or component that fetches mutable Supabase data (via `supabase.rpc()`, React Query, or `supabase.from().select()`) and renders it in the UI MUST have a corresponding Realtime subscription.
2. Skipping Realtime requires ALL three: (a) a valid reason, (b) human authorization, (c) the skip comment in code.
3. Live data features (notifications, chat, order status, presence, dashboards) are CRITICAL; skipping is a UX defect.
4. Realtime hooks are side-effect-only (invalidate cache, return `void`). They do not replace the data-fetching hook.
5. Initial hydration is always via query/RPC. Realtime catches changes AFTER subscription.

## Valid Skip Reasons (exhaustive list)

| Reason | Example |
|--------|---------|
| Static lookup data (changes monthly or less) | `countries`, `currencies`, `roles`, `feature_flags` |
| Server-rendered page with no client mount | RSC that never hydrates on client |
| One-time form submission (no data display) | Sign-up form, contact form |
| File/blob content (not row data) | PDF viewer, image gallery from Storage |
| Explicit user-triggered refresh is the UX | "Pull to refresh" feed by design decision |
| Cost constraint documented in ADR | High-frequency table where Realtime cost exceeds budget |

Any reason NOT on this list requires discussion before acceptance.

## Authorization Comment Format

Place directly above the query or hook call:

```ts
// realtime: skipped -- {reason from table above} -- authorized by {name} on {YYYY-MM-DD}
const { data } = useMyQuery();
```

The comment must include all three parts (reason, name, date). Without all three, the skip is unauthorized and reviewers must flag it.

## What Counts as "Realtime Implemented"

A file satisfies the policy if ANY of these patterns exist:

```ts
// Pattern 1: Direct channel subscription
supabase.channel('entity:id')

// Pattern 2: Project realtime hook
useRealtimeChannel('entity:id')

// Pattern 3: Generic channel hook
useChannel('entity:id')

// Pattern 4: Authorized skip
// realtime: skipped -- static lookup -- authorized by Juan on 2026-04-10
```

The subscription does not need to be in the same file as the query, but it must cover the same data scope (same table/entity, same filter). A companion `useRealtime*` hook in a sibling file counts.

## Implementation Patterns

### postgres_changes (default: user can see the row after change)

```ts
export function useRealtimeOrders(userId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`user-orders:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['orders', userId] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);
}
```

### broadcast (RLS blocks visibility after change)

Use when the user cannot SELECT the row after the mutation (deactivation, deletion, admin settings, role removal). Requires a SECURITY DEFINER trigger calling `realtime.send()`.

```ts
export function useRealtimeAppSettings() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel('app-settings-updates')
      .on('broadcast', { event: 'settings_changed' }, () => {
        queryClient.invalidateQueries({ queryKey: ['app-settings'] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}
```

The DB trigger pattern for broadcast is documented in `supabase/realtime-cleanup.md` (Broadcast Channel Pattern section).

### Auth and Private Channels

For user-scoped data, use `private: true` on the broadcast trigger (requires JWT). For app-wide public data (settings, announcements), use `private: false`.

Channel authorization uses Supabase RLS on the `realtime` schema. No additional config needed when `postgres_changes` is used (RLS on the source table is the auth layer).

### Server-rendered consumers (Next.js App Router)

When the consumer is a server component reading data via `unstable_cache`/`'use cache'` (typical for SEO-critical layouts: sidebar, navbar, footer, root `<title>`), do NOT convert each consumer to a client component with `usePublicAppSettings`. That breaks SSR, multiplies subscriptions, and adds hydration flicker.

Canonical pattern: mount ONE small client `<{Entity}RealtimeListener />` in the root layout. The listener subscribes to the broadcast channel and calls `router.refresh()` on event. Server fetches re-execute, every server-rendered consumer (current and future) picks up the new value live, no per-consumer wiring.

Reference implementation: `apps/web/components/realtime/app-settings-listener.tsx` (covers `app_settings` for sidebar, marketing/legal navbar+footer, root title, and any future server consumer).

Pair with `router.refresh()` inside the mutation success handler so the user who triggered the change sees their own update instantly, without waiting for the broadcast roundtrip.

### Cleanup (MANDATORY)

Every `supabase.channel()` call MUST have a corresponding `supabase.removeChannel(channel)` in the useEffect cleanup. Leaking channels causes memory issues and stale subscriptions. Full cleanup patterns: `supabase/realtime-cleanup.md`.

## Severity Tiers for Enforcement

| Data type | Severity if missing |
|-----------|-------------------|
| Notifications, chat, messages | critical |
| Order/payment/booking status | critical |
| Presence, collaboration state | critical |
| Real-time scores, feeds, dashboards | critical |
| Mutable lists (products, users, logs) | should-fix |
| Admin settings, feature toggles | should-fix |
| User profile (own) | should-fix |

## Anti-Patterns

| Anti-pattern | Why it fails | Fix |
|--------------|-------------|-----|
| Polling with `setInterval` | Wastes resources, delayed updates | Replace with Realtime subscription |
| `refetchInterval` in React Query | Same as polling | Remove interval, add Realtime hook |
| Realtime without initial hydration | Misses data from before subscription | Always query on mount, then subscribe |
| Channel without cleanup | Memory leak, stale handlers | `return () => supabase.removeChannel(channel)` |
| `postgres_changes` on RLS-blocked rows | Silent no-op; user never sees the event | Use broadcast via SECURITY DEFINER trigger |

## Related

- `supabase/realtime-cleanup.md`: channel naming, cleanup patterns, broadcast triggers, hydration
- `/supabase-realtime` skill: implementation walkthrough
- `~/.claude/rules/realtime-by-default.md`: edit-time enforcement rule (flags missing subscriptions)
- CLAUDE.md "Realtime by default" section: project-level policy declaration
