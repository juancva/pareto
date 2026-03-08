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

## When to Use Broadcast vs postgres_changes

```
postgres_changes: user can see the row AFTER the change
broadcast:        user CANNOT see the row after change (deactivation, deletion)
```
