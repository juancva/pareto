

---

<!-- SOURCE: agent-os/standards/supabase/realtime-by-default.md -->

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


---

<!-- SOURCE: agent-os/standards/supabase/realtime-auth-event-lifecycle.md -->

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


---

<!-- SOURCE: agent-os/standards/supabase/realtime-cleanup.md -->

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


---

<!-- SOURCE: agent-os/standards/global/data-fetching-strategy.md -->

# Data Fetching Strategy

Pick WHERE data fetching lives using the 3-tier decision tree below, then build it from ONE `queryOptions` factory per entity. The factory is the single source of truth shared by the server prefetch and the browser hook, so the cached shape and the cache key can never drift.

> **Enforced by:** Product-Minded Staff Engineer. Pairs with `entity-hook-ssot` (which owns WHO fetches each entity); this standard owns HOW the fetch is structured and WHERE it runs.

## 3-Tier Decision Tree

| Tier | Use when | Pattern |
|------|----------|---------|
| **RSC-only** | Static/one-shot data, no client interactivity, no realtime, no refetch | Server Component `await`s `supabase.rpc(...)` directly and renders. No React Query. |
| **Hybrid (DEFAULT for lists)** | Data needs client interactivity (filters, pagination, realtime) AND benefits from a server-rendered first paint | RSC `prefetchQuery` + `HydrationBoundary`, client `useQuery` via thin hook. Both call the SAME factory. |
| **Client-only** | Data behind an interaction (modal, lazy tab, "load more" panel) where a server prefetch would waste TTFB | Browser `useQuery` via the thin hook. No prefetch. |

- Admin tables and list pages are **Hybrid** by default: they have filters + realtime, and the user should see rows on first paint (no skeleton flash).
- "Could a user act on this data the moment it appears?" Yes -> needs React Query (Hybrid or Client-only). No -> RSC-only is enough.

## queryOptions Factory as SSoT

Every entity has ONE server-safe module `packages/hooks/src/queries/<entity>.ts` with NO `"use client"` directive. It exports: the raw + DTO types, a `mapper(raw, client)`, and `xQueryOptions(client, params?)`.

```ts
// packages/hooks/src/queries/admin-users.ts  (NO "use client")
import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@repo/db/types";

export function adminUsersQueryOptions(client: ParetoClient, params?: AdminUsersParams) {
  // Param defaults live HERE so the queryKey is identical on server and client.
  const filters = { page: params?.page ?? 1, pageSize: params?.pageSize ?? 20, /* ... */ };
  return queryOptions({
    queryKey: adminUsersKeys.list(filters),
    staleTime: CACHE_TIERS.FRESH,
    queryFn: async () => {
      const { data, error } = await client.rpc("get_admin_users", { /* ...filters */ });
      if (error) throw toAppError(error);
      return (data.data ?? []).map((r) => toAdminUser(r, client));
    },
    placeholderData: (prev) => prev, // client-only concern; prefetch ignores it
  });
}
```

The thin hook adds only realtime + the browser client:

```ts
// packages/hooks/src/use-admin-users.ts  ("use client")
export function useAdminUsers(params?: AdminUsersParams) {
  useRealtimeChannel({ channel: "admin-users-updates", event: "user_updated", invalidateKey: adminUsersKeys.all });
  return useQuery(adminUsersQueryOptions(createClient(), params));
}
```

The page prefetches with the SAME factory and a server client:

```ts
// apps/web/app/(app)/admin/users/page.tsx  (Server Component)
const queryClient = getQueryClient();
const supabase = await createClient();
await queryClient.prefetchQuery(adminUsersQueryOptions(supabase, params));
return <HydrationBoundary state={dehydrate(queryClient)}><AdminUsersTable /></HydrationBoundary>;
```

## The Shape-Match Footgun (CRITICAL)

If the page does NOT read the SAME params the client reads, the prefetch builds a DIFFERENT `queryKey`. The browser cache-misses, shows a skeleton, and refetches: the prefetch was wasted work AND the user still waits.

- Mitigation: extract a shared nuqs parser map in `search-params.ts` (NO `"use client"`) consumed by BOTH the client `useQueryStates` and the server `createLoader`, plus a shared `toXParams` mapper.
- Both sides feed the SAME `params` into the SAME factory, so the keys match byte for byte.

```ts
// apps/web/app/(app)/admin/users/search-params.ts  (NO "use client")
export const adminUsersSearchParams = { search: parseAsString.withDefault(""), "page-size": parseAsInteger.withDefault(10), /* ... */ };
export function toAdminUsersParams(state): AdminUsersParams { return { pageSize: state["page-size"], /* ... */ }; }
```

```ts
// client: useQueryStates(adminUsersSearchParams, { history: "replace" }) -> toAdminUsersParams(filters)
// server: createLoader(adminUsersSearchParams)(searchParams) -> toAdminUsersParams(state)
```

## The "use client" Wall

```ts
// BAD: factory module carries "use client" -> a Server Component cannot prefetch from it
"use client";
export function adminUsersQueryOptions(/* ... */) { /* ... */ }
```

- The `queries/<entity>.ts` factory module MUST NOT carry `"use client"`: Server Components import it for prefetch.
- It MUST NOT import `next/headers` or a cookie-bound server client. The Supabase client is always passed in as an argument (`ParetoClient` from `@repo/db/types`).
- `"use client"` belongs ONLY on the thin hook file (`use-<entity>.ts`).

## HydrationBoundary over initialData

```ts
// GOOD: seed the exact cache slot the hook reads
<HydrationBoundary state={dehydrate(queryClient)}><Table /></HydrationBoundary>

// AVOID: initialData prop threaded through the tree
<Table initialData={rawRows} /> // scatters the payload, risks shape drift
```

- Prefer `prefetchQuery` + `dehydrate` + `HydrationBoundary`: it seeds the precise `queryKey` slot the hook reads, with the mapped DTO shape.
- `initialData` scatters the raw payload through props and re-introduces the shape-drift risk this whole pattern exists to kill.
- Use `initialData` ONLY when there is no QueryClient boundary available (rare).

## Does NOT cover

This standard covers the READ path (queries, prefetch, hydration). It does NOT cover:

- **Mutations:** use `useMutation` directly with `queryClient.invalidateQueries({ queryKey })` against the same key the factory produces. No mutation factory.
- **Infinite / cursor-paginated queries:** the factory pattern still applies, but use `infiniteQueryOptions` instead. See `database/cursor-pagination` for the cursor envelope.
- **Suspense / streaming:** orthogonal. Pair with `useSuspenseQuery` only when the page has a Suspense boundary; default is `useQuery`.
- **Server Actions:** out of scope (writes, not reads). See `global/backend-layer-selection` for when a Server Action is even valid.
- **Edge Function calls:** the factory can call them via `client.functions.invoke(...)`, but choose RPC first per `global/backend-layer-selection`.

## Enforcement

Path-scoped rule (auto-loaded for `apps/**`): `.claude/rules/entity-hook-ssot.md` (Trigger B detects raw `as <Entity>` casts in RSC without the mapper).

Reviewer agents that gate this standard:
- `frontend-reviewer`: every Hybrid page touches both server prefetch and client hook; verifies factory split, `"use client"` wall, shared nuqs SSoT.
- `db-reviewer`: when the diff adds/edits a `packages/hooks/src/queries/*.ts` file, checks queryFn shape + RPC contract.
- `code-reviewer`: catches `initialData` scatter and `next/headers` imports inside `packages/hooks/src/queries/**`.

Mechanical verification (grep heuristics; reviewer should run these on the diff):

```
# Critical: factory must NOT carry "use client" or import next/headers
grep -l "\"use client\"" packages/hooks/src/queries/         # MUST be empty
grep -l "from ['\"]next/headers" packages/hooks/src/queries/ # MUST be empty

# Critical: client/server must read same params
diff <(grep -E "^\s+(search|page|page-size|sort-by|sort-dir|role|status)" \
       apps/web/app/.../search-params.ts) \
     <(grep -E "useQueryStates" apps/web/components/.../<table>.tsx -A 5)

# Should-fix: prefer HydrationBoundary over initialData
grep -rn "initialData={" apps/web/app/                       # SHOULD be empty
```

## Violation severity

| Violation | Severity |
|---|---|
| Factory module carries `"use client"` | critical |
| Factory imports `next/headers` or `@/lib/supabase/server` | critical |
| RSC casts raw RPC response as `<DTO>` without the mapper | critical |
| Hybrid page reads different params than the client (no shared nuqs SSoT) | should-fix |
| Page uses `initialData` instead of `HydrationBoundary` | should-fix |
| Param defaults live in the page instead of the factory | should-fix |
| Browser hook missing `useRealtimeChannel` (mutable data) | critical (covered by `supabase/realtime-by-default`) |

## Skip when

- Marketing / static / public pages with no user-specific data: RSC-only is fine; no factory needed.
- One-shot reads inside a Server Action (those return raw data to a form; not cached).
- Test fixtures and storybook stories.

## Rules

- One `queries/<entity>.ts` factory per entity; both prefetch and hook consume it.
- Param normalization (defaults) lives INSIDE the factory so the `queryKey` is identical server and client.
- Factory module: NO `"use client"`, NO `next/headers`, client passed as argument.
- Hybrid pages MUST read the same params (shared nuqs SSoT) the client reads, or the prefetch is wasted.
- Prefer `HydrationBoundary` over `initialData`.
- See also: `global/entity-hook-ssot` for WHO owns each entity hook.
- See also: `supabase/realtime-by-default` for the realtime subscription in the thin hook.
- See also: `react-query/query-key-factory` for queryKey structure and `react-query/staletime-tiers` for staleTime choice.
- See also: `global/backend-layer-selection` for choosing RPC vs Edge Function as the data source.
- Reference: `packages/hooks/src/queries/{legal,admin-users,admin-audit-logs}.ts`, pages `apps/web/app/(app)/admin/{settings,users,audit-logs}/page.tsx`. ADR-0113.
```


---

<!-- SOURCE: agent-os/standards/global/entity-hook-ssot.md -->

# Entity-Hook SSoT

**MANDATORY.** Every domain entity has ONE canonical hook in `packages/hooks/src/`. All client code that reads that entity MUST go through the hook. No exceptions without an authorized-skip comment.

## Why

Multiple consumers accessing the same entity through different paths (raw RPC, inline Supabase call, stale props) cause silent drift: when one path changes (a field added, a URL schema updated, a cache-bust added), the other paths break silently at runtime. The canonical hook is the single boundary where all transformations live.

This is the React Query + Supabase equivalent of Convex's reactive query model: discipline replaces native reactivity.

## What the canonical hook owns

For each domain entity, the canonical hook is the sole owner of:

1. **Query + RPC call** — one `supabase.rpc(...)` call per entity, wrapped in `useQuery`
2. **DTO mapping** — raw snake_case DB response → typed TypeScript object
3. **URL derivation** — storage paths → public URLs with cache-bust via `getPublicStorageUrl(client, bucket, path, updated_at)`
4. **Realtime subscription** — via `useRealtimeProfile`, `useRealtimeChannel`, or inline `supabase.channel(...)` per the Realtime-by-Default standard
5. **Cache invalidation** — `queryClient.invalidateQueries` in mutation hooks after writes

## Implementation: factory module + thin hook

The hook's ownership is implemented as a **two-file split** so the same logic feeds both the browser hook and any Server Component prefetch:

- `packages/hooks/src/queries/<entity>.ts` (NO `"use client"`): raw + DTO types, `mapper(raw, client)`, and `xQueryOptions(client, params?)`. The client is passed in as an argument (`ParetoClient`), never imported.
- `packages/hooks/src/use-<entity>.ts` (`"use client"`): the thin hook = `useRealtimeChannel(...)` + `useQuery(xQueryOptions(createClient(), params))`.

This is the mechanism; the full HOW/WHERE decision tree lives in `global/data-fetching-strategy`.

### The "use client" wall (MANDATORY)

The factory module (`queries/<entity>.ts`) MUST NOT carry `"use client"` and MUST NOT import `next/headers` or a cookie-bound server client. A Server Component imports it for prefetch; a `"use client"` directive there breaks that import. `"use client"` belongs only on the thin hook file.

### No raw DTO casts (MANDATORY)

A Server Component (or any caller) that needs the DTO shape MUST import the `mapper` from the factory module. NEVER cast the raw RPC response straight to the DTO type:

```ts
// BAD: raw snake_case cast to camelCase DTO — fields are silently undefined
const users = rawRows as AdminUser[];

// GOOD: import and apply the canonical mapper
const users = rawRows.map((r) => toAdminUser(r, client));
```

A raw `as <Entity>` cast in an RSC is the exact snake_case/camelCase drift this standard exists to prevent: it compiles, then renders blank fields at runtime.

### Seeding initial data: HydrationBoundary, not initialData

When a Server Component pre-loads an entity for first paint, seed it via `prefetchQuery(xQueryOptions(serverClient, params))` + `dehydrate` + `HydrationBoundary`. Do NOT thread an `initialData` prop down the tree: that re-scatters the raw payload and risks shape drift. See `global/data-fetching-strategy` (HydrationBoundary over initialData).

## Current canonical hooks (READ-path)

| Entity | Hook | Location |
|--------|------|----------|
| Profile (own user) | `useProfile()` | `packages/hooks/src/use-profile.ts` |
| Admin user list | `useAdminUsers()` | `packages/hooks/src/use-admin-users.ts` |
| Admin audit logs | `useAdminAuditLogs()` | `packages/hooks/src/use-admin-audit-logs.ts` |
| Notifications | `useNotifications()` | `packages/hooks/src/use-notifications.ts` |
| App settings | `useAppSettings()` | `packages/hooks/src/use-app-settings.ts` |
| Legal pages | `useLegalPages()` | `packages/hooks/src/use-legal-pages.ts` |
| Notification flags | `useNotificationFlags()` | `packages/hooks/src/use-notification-flags.ts` |

When a new entity is added, create `packages/hooks/src/use-{entity}.ts` following the pattern in `use-profile.ts` and add it to this table.

## Scope: READ-path only

The rule enforces the READ-path (queries that feed UI). It does NOT apply to:

- **Mutation hooks** that have no mobile equivalent yet (e.g., `useAdminUpdateProfile` in `apps/web/lib/hooks/`) — moving them to `packages/hooks` adds overhead without value until mobile needs them
- **Fire-and-forget RPCs** that produce no UI state (heartbeat `touch_*`, analytics `track_*`, log `log_*`)
- **Server Components (RSC)** — these can call `supabase.rpc(...)` directly because they don't use React Query; however, if they transform the raw response to a DTO shape, they MUST import the mapper from the canonical package (do not duplicate the mapping logic)
- **Server Actions and auth guards** — cookie-bound server clients have no client equivalent; these are exempt
- **Anon-safe helpers** (`lib/settings/get-public-app-settings.ts`) — these run without a QueryClient and cannot use the hook
- **RSC prefetch for SEO/initial data** — acceptable with justified comment

## Enforcement

### At write time (edit-time rule)

Rule: `.claude/rules/entity-hook-ssot.md`

When code under `apps/web/**` or `apps/mobile/**` calls `supabase.rpc("get_<entity>")` or `supabase.from("<entity_table>")` for a listed entity WITHOUT importing the canonical hook, the rule fires:

```
[entity-hook-ssot: should-fix] {file}:{line} bypasses canonical hook `{useX}`.
Use `{useX}()` from `@repo/hooks` instead.
Server-side exception: add authorized-skip comment if intentional.
```

### At review time (/code-review)

Code reviewers check for bypasses as item 16 in the review checklist.

### Authorized skip

When a server-side bypass is legitimate (RSC prefetch, auth guard, anon helper), add:

```ts
// entity-hook-ssot: bypass — {reason} — authorized by {name} on {YYYY-MM-DD}
```

This silences both the edit-time rule and the review check.

## Adding a new entity

1. Create `packages/hooks/src/queries/{entity}.ts` (NO `"use client"`) following `queries/legal.ts` or `queries/admin-users.ts`:
   - raw + DTO types
   - `to{Entity}(raw, client)` mapper, using `getPublicStorageUrl(...)` for any storage paths
   - `{entity}QueryOptions(client, params?)` built with `queryOptions({ queryKey, staleTime, queryFn })`; param defaults INSIDE the factory
2. Create `packages/hooks/src/use-{entity}.ts` (`"use client"`) as a thin hook: `useRealtimeChannel(...)` (per `supabase/realtime-by-default`) + `return useQuery({entity}QueryOptions(createClient(), params))`
3. Export both from `packages/hooks/src/index.ts` (factory first, then hook)
4. Add row to the canonical hooks table above
5. If the entity is shown on a Hybrid page, prefetch with the SAME factory + a shared nuqs param SSoT (see `global/data-fetching-strategy`)
6. For mutations, create `packages/hooks/src/use-update-{entity}.ts` (or `apps/web/lib/hooks/` if web-only)

## Cross-references

- Fetch strategy (HOW/WHERE, factory split, prefetch): `agent-os/standards/global/data-fetching-strategy.md`
- Realtime subscription: `agent-os/standards/supabase/realtime-by-default.md`
- RPC-first access: `agent-os/standards/global/backend-layer-selection.md`
- Storage URL cache-bust: `packages/db/src/storage.ts::getPublicStorageUrl`
- Canonical realtime pattern: `packages/hooks/src/use-realtime-profile.ts`


---

<!-- SOURCE: agent-os/standards/supabase/client-selection.md -->

# Supabase Client Selection

Three clients exist — never mix them. Using the wrong one will cause auth bugs or runtime errors.

## Which client to use

| Where your code runs                     | Import from                                   |
| ---------------------------------------- | --------------------------------------------- |
| Component with `"use client"` at the top | `@/lib/supabase/client`                       |
| Server Component (no `"use client"`)     | `@/lib/supabase/server`                       |
| Inside `proxy.ts` only                   | `@/lib/supabase/proxy` — do not use elsewhere |

## Rules

- Always call `createClient()` **inside the function body** — never at module/file level
- Never import `@/lib/supabase/server` in a client component — Next.js will throw an error
- The server client is `async` — you must `await createClient()`

## Examples

```tsx
// ✅ Server Component
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const supabase = await createClient(); // await required, inside function
  const { data } = await supabase.auth.getClaims();
}

// ✅ Client Component
import { createClient } from "@/lib/supabase/client";

export function MyForm() {
  const supabase = createClient(); // no await, inside function
}

// ❌ Never — global client breaks Fluid compute
const supabase = createClient();
export default async function Page() { ... }
```

## How to tell which component you're in

If the file starts with `"use client"` → use `@/lib/supabase/client`
If the file has no directive (or `"use server"`) → use `@/lib/supabase/server`

## Mobile Client

On React Native (Expo), import `createClient` from **`@repo/db`**. Metro resolves `packages/db/src/client.native.ts`: it uses `@supabase/supabase-js` with an **expo-secure-store adapter** and a **singleton** (safe on mobile; never do this on Next.js server).

Env vars are read from **`process.env`** inside the package (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). The mobile app validates them at startup in `apps/mobile/src/lib/env.ts` (Zod). Do not use `@/env` inside `packages/db` (no Next.js alias there).

Canonical implementation: `packages/db/src/client.native.ts` (export `createClient()`, not a module-level client).

Key differences from web:

| Rule                 | Web                                 | Mobile                                        |
| -------------------- | ----------------------------------- | --------------------------------------------- |
| Singleton OK?        | No (Fluid compute, new per request) | Yes (single JS context, singleton is correct) |
| Token storage        | Cookies (via server client)         | expo-secure-store                             |
| `detectSessionInUrl` | true (default)                      | false (no browser URL bar)                    |
| Token refresh        | Automatic via proxy.ts              | Automatic via AppState listener               |

### Mobile client contract

The mobile client in `packages/db` exports via platform resolution:

```jsonc
// packages/db/package.json
{
  "exports": {
    ".": {
      "react-native": "./src/client.native.ts",  // SecureStore singleton
      "browser": "./src/client.web.ts",           // cookie-based, new per request
      "default": "./src/client.web.ts"
    },
    "./errors": "./src/errors.ts",
    "./types": "./src/client.ts"
  }
}
```

Metro picks `react-native` condition automatically. Next.js webpack picks `browser` or `default`.

The native client uses a **singleton with a null-guard**:

```ts
let client: ReturnType<typeof createSupabaseClient<Database>> | null = null;

export function createClient() {
  if (client) return client;
  // ... create and assign
  return client;
}
```

Singleton is safe on mobile because there is no Fluid Compute -- a single JS context runs for the app lifetime. On web, always create a new client per request.

The `@repo/db` package uses `peerDependenciesMeta` to avoid phantom peer warnings:

```jsonc
"peerDependenciesMeta": {
  "@supabase/ssr": { "optional": true },      // web only
  "expo-secure-store": { "optional": true }   // mobile only
}
```

Web apps install `@supabase/ssr`; mobile apps install `expo-secure-store`. Neither gets a warning for the missing peer.

### AppState token refresh

```ts
import { AppState } from "react-native";

AppState.addEventListener("change", (state) => {
  if (state === "active") {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
```

Tokens refresh when the app returns to the foreground, and unnecessary network calls stop when backgrounded.
