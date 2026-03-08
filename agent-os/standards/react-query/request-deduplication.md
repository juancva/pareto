# Request Deduplication & Concurrency Control

Prevent duplicate requests, race conditions, and wasted API calls.

## AbortSignal for Search Cancellation

```ts
// React Query passes AbortSignal automatically — always use it for search/filter queries
queryFn: async ({ signal }) => {
  const { data } = await supabase
    .rpc('search_products', { term: searchTerm })
    .abortSignal(signal); // Cancel if component unmounts or query re-runs

  return data;
},
```

## Mutation Deduplication (Prevent Double Submit)

```ts
function useCreateOrder() {
  const mutation = useMutation({
    mutationFn: createOrder,
  });

  return {
    ...mutation,
    // Prevent calling while already in-flight
    submit: mutation.isPending ? undefined : mutation.mutate,
  };
}

// In the UI — both visual AND functional guard
<Button
  onClick={() => submit?.(orderData)}
  disabled={isPending}
>
  {isPending ? 'Processing...' : 'Place Order'}
</Button>
```

## Race Condition Prevention

```ts
// GOOD: React Query handles stale responses via queryKey + AbortSignal
const { data } = useQuery({
  queryKey: ['search', debouncedTerm],
  queryFn: ({ signal }) => searchProducts(debouncedTerm, signal),
  enabled: debouncedTerm.length > 0,
});
```

## Rules

- **Mutations:** Disable trigger while `isPending` — both `disabled` prop AND conditional `submit`
- **Search/filter:** Always pass `AbortSignal` to cancel stale requests
- **Debounce input** before triggering queries (300-500ms for search)
- **Never** use raw `fetch` for data that React Query could manage
- See also: `frontend/client-rate-limiting` for debounce/throttle patterns
