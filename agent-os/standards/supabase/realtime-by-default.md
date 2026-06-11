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

### RSC boundary: the two-primitive system (Next.js App Router)

Realtime coverage MUST NOT stop at the React Query hook layer. When a server
component fetches a mutable entity, pick ONE of two named mechanisms
(ubiquitous language, defined in root `CONTEXT.md`):

**Golden rule: mutable data NEVER travels as a static RSC prop into a client
component.** A static prop freezes the value at request time; the entity's
realtime subscription keeps updating the hook cache while the prop silently
rots. Either the client component reads the canonical hook (Mechanism A) or
the surface is RSC-pure and a listener refreshes it (Mechanism B).

Decision tree:

```
Server component fetches a mutable entity. Who renders it?
├── A client component renders it (sidebar user, header avatar, any
│   interactive surface)
│   └── Mechanism A "Live Query" (universal DEFAULT)
│       Client component consumes the canonical entity hook (realtime
│       included). The RSC seeds the cache: prefetchQuery / setQueryData
│       with the SAME queryOptions factory + HydrationBoundary (ADR-0113).
│       If the RSC already fetched the row (auth guard), seed with
│       setQueryData(keys, mapper(raw, client)) -- zero extra fetch.
│       Exemplar: NavUser (apps/web/app/(app)/layout.tsx +
│       apps/web/components/nav-user.tsx).
├── Only server components render it (RSC-pure, often anon: legal pages,
│   marketing navbar/footer, root <title>)
│   └── Mechanism B "Live Refresh"
│       Mount ONE <RealtimeRefreshListener channel event /> in the CLOSEST
│       layout covering the consumers. Broadcast ping -> debounced (1s)
│       router.refresh() -> server fetches re-execute. Pair with a
│       tag-cached fetch helper (React.cache + unstable_cache + tag) and
│       updateTag() in the mutating server action.
│       Exemplars: app-settings (root layout) and legal pages
│       (apps/web/app/legal/layout.tsx + lib/legal/get-legal-page.ts).
└── NEVER both mechanisms for the same UI (redundant, double cost).
```

Mechanism B hard-won details (all verified live, do not relax):

- **`updateTag()`, not `revalidateTag()`, in the mutating server action.**
  Next 16 `revalidateTag(tag, profile)` is stale-while-revalidate: the FIRST
  request after invalidation (the listener's debounced refresh) is served the
  OLD entry and no later refresh follows -- the live push silently no-ops.
  `updateTag` hard-expires the tag (read-your-writes).
- **Keep the 1s deferred/debounced refresh.** The DB trigger broadcasts at
  UPDATE commit, BEFORE the server action reaches its cache invalidation; an
  immediate refresh wins that race and re-serves the stale entry.
- **Anon surfaces need a `realtime.messages` SELECT policy** for the topic
  (`FOR SELECT TO anon, authenticated USING (realtime.topic() = '...')`),
  plus the SQUASH NOTE convention (pg_dump drops realtime policies).
- Generic listener: `apps/web/components/realtime/realtime-refresh-listener.tsx`
  (inherits the 4-event auth lifecycle, `supabase/realtime-auth-event-lifecycle`).

Pair Mechanism B with `router.refresh()` inside the mutation success handler so
the user who triggered the change sees their own update instantly, without
waiting for the broadcast roundtrip.

Do NOT convert each server consumer to a client component with a hook just to
get realtime: that breaks SSR, multiplies subscriptions, and adds hydration
flicker. That is what Mechanism B exists for.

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
- `global/data-fetching-strategy.md`: queryOptions factory + HydrationBoundary (Mechanism A seeding)
- `/supabase-realtime` skill: implementation walkthrough
- `~/.claude/rules/realtime-by-default.md`: edit-time enforcement rule (flags missing subscriptions)
- `.claude/rules/realtime-rsc-boundary.md`: edit-time enforcement of the RSC boundary (project)
- CLAUDE.md "Realtime by default" section: project-level policy declaration
- ADR "Realtime RSC boundary: two-primitive system (Live Query / Live Refresh)"
