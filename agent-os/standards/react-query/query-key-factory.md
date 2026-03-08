# Query Key Factory

Centralize all React Query keys in a factory object per domain.
Never use inline string arrays in hooks.

## Pattern

```ts
// src/lib/query-keys/products.ts
export const productKeys = {
  all: ['products'] as const,
  list: (filters: ProductFilters) => [...productKeys.all, 'list', filters] as const,
  detail: (id: string) => [...productKeys.all, 'detail', id] as const,
  reviews: (productId: string) => [...productKeys.all, productId, 'reviews'] as const,
};
```

## Rules

- One factory file per domain: `products`, `users`, `orders`, `dashboard`
- Keys are hierarchical: `[scope, resource, ...params]`
- Filters go as the LAST element (object), never spread
- Use `as const` for type safety
- Invalidate by prefix: `queryClient.invalidateQueries({ queryKey: adminKeys.users.all() })`

## Anti-patterns

```ts
// BAD: inline string arrays
queryKey: ['admin', 'users', page, search]

// BAD: filters spread into key
queryKey: ['admin', 'users', page, pageSize, search, filter]

// GOOD: factory + filter object
queryKey: productKeys.list({ page, pageSize, search, filter })

// BAD: two hooks sharing the same key with different queryFn
// useDownloads: queryKey: ['library', user?.id], queryFn: fetchDownloads
// useCart:      queryKey: ['library', user?.id], queryFn: fetchCart
// → Cache collision — React Query returns cached data from the WRONG hook

// GOOD: ONE canonical queryFn per key, use `select` for consumer-specific transforms
const useLibrary = () => useQuery({
  queryKey: libraryKeys.all(user?.id),
  queryFn: fetchLibraryData,  // single source of truth
});

const useDownloads = () => useQuery({
  ...useLibrary.options,
  select: (data) => data.downloads,  // consumer-specific transform
});
```

Ref: https://tkdodo.eu/blog/effective-react-query-keys
