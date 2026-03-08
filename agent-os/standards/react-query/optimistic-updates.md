# Optimistic Updates

Use optimistic UI only for reversible, low-risk operations.
Never for creates, multi-step mutations, or financial operations.

## Decision Matrix

| Operation | Optimistic? | Why |
|-----------|-------------|-----|
| Remove from cart | Yes | Reversible, instant rollback |
| Toggle active/inactive | Yes | Single boolean flip |
| Reorder list items | Yes | Local state only |
| Create resource | No | Multi-step, file uploads, no undo |
| Process payment | No | Financial, irreversible |
| Update price | No | Business-critical value |

## Pattern (reversible operation)

```ts
onMutate: async (itemId: string) => {
  // 1. Cancel in-flight queries
  await queryClient.cancelQueries({ queryKey: cartKeys.all(userId) });
  // 2. Snapshot for rollback
  const previous = queryClient.getQueryData(cartKeys.all(userId));
  // 3. Optimistic update
  queryClient.setQueryData(cartKeys.all(userId), (old) =>
    old?.filter((i) => i.id !== itemId)
  );
  return { previous };
},
onError: (_err, _id, context) => {
  // 4. Rollback on failure
  if (context?.previous) {
    queryClient.setQueryData(cartKeys.all(userId), context.previous);
  }
},
onSettled: () => {
  // 5. Always re-sync with server
  queryClient.invalidateQueries({ queryKey: cartKeys.all(userId) });
},
```

## Rules

- Always cancel in-flight queries first (`cancelQueries`)
- Always snapshot before update (for rollback)
- Always invalidate in `onSettled` (re-sync regardless of success/failure)
- Show toast on error with rollback confirmation
- Never optimistic-update financial data or multi-step operations

## Rollback Patterns (Advanced)

```ts
// For list operations (add/remove item)
onMutate: async (newItem) => {
  await queryClient.cancelQueries({ queryKey });
  const previous = queryClient.getQueryData(queryKey);

  queryClient.setQueryData(queryKey, (old: Item[]) => [...old, {
    ...newItem,
    id: 'temp-' + Date.now(), // Temporary ID until server confirms
    _optimistic: true,        // Flag for UI styling (show as pending)
  }]);

  return { previous };
},
onSuccess: (serverItem, _vars, context) => {
  // Replace temp item with server-confirmed item
  queryClient.setQueryData(queryKey, (old: Item[]) =>
    old.map(i => i._optimistic ? serverItem : i)
  );
},
```

## Conflict Resolution

| Scenario | Strategy |
|----------|----------|
| Server rejects optimistic update | Rollback + toast with reason |
| Another user modified the same data | `onSettled` invalidation re-syncs |
| Network timeout (unknown state) | Rollback + show "Check status" action |

- When rollback fires, show toast: "Action failed — reverted" with context
- Never leave UI in optimistic state without timeout — if `onSettled` doesn't fire in 10s, force invalidation
