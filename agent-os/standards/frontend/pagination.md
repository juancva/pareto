# Pagination

Server-side pagination by default.
Infinite scroll only for feeds, timelines, or chat.

## Decision Guide

| Feature type | Pattern | Why |
|-------------|---------|-----|
| Data tables, admin lists | Pagination | User needs Previous/Next and jump to page N |
| Search results | Pagination | User expects page numbers, total count |
| Chat messages, activity feed | Infinite scroll | Natural continuous reading |
| Image gallery, timeline | Infinite scroll | Browse without interruption |
| API endpoints (third-party consumers) | Cursor (keyset) | Callers can be deep by design |

## Standard Pagination UI Navigation

Pagination UIs always include three navigation modes:
- **Previous / Next** — move one page at a time
- **Jump to page N** — click any page number in the pagination bar
- **Total count display** — "Page 3 of 12" or "142 results"

These three modes require offset pagination (not cursor). Cursor cannot jump to arbitrary pages.

## Backend Strategy by Feature

| Feature | Backend pattern | Frontend hook |
|---------|----------------|---------------|
| Data tables, admin, search | Offset RPC + depth limit | `useQuery` with `page` in URL searchParams |
| Feeds, chat, infinite scroll | Cursor (keyset) RPC | `useInfiniteQuery` with `getNextPageParam` |
| Public API | Cursor (keyset) RPC | n/a (server-side) |

```ts
// Offset (page-number UI): page param lives in URL
const page = Number(searchParams.page) || 1;
const { data } = useQuery({
  queryKey: productKeys.list({ page, search }),
  queryFn: () => supabase.rpc('get_products', { p_page: page, p_size: 20 }),
});

// Cursor (infinite scroll): cursor from previous response
const { data, fetchNextPage, hasNextPage } = useInfiniteQuery({
  queryKey: feedKeys.list({ filter }),
  queryFn: ({ pageParam }) => supabase.rpc('get_feed', { p_cursor: pageParam }),
  initialPageParam: null,
  getNextPageParam: (lastPage) => lastPage.pagination?.cursor ?? undefined,
});
```

## Rules

- Default page size: 20 (configurable)
- Always return `total_count` for pagination bar navigation
- Never use `.limit(10000)` as a workaround
- Page number in URL searchParams for shareability — see `state-management` for URL state patterns
- Offset always with depth limit (~50 pages) + filters that bound the result set
- Infinite scroll: use Supabase Infinite Query Hook — see reference below
- AI agent should recommend infinite scroll vs pagination based on feature type

## Cross-References

- `database/cursor-pagination` — SQL patterns for both offset and cursor, performance benchmarks, compound sort, bidirectional navigation
- `supabase/response-envelope` — cursor response format `{ data, pagination: { hasMore, cursor } }`
- `supabase/rpc-first` — RPC function conventions for paginated queries
- `react-query/query-key-factory` — query key patterns for paginated data
- `frontend/state-management` — URL state for page params

Ref: https://supabase.com/ui/docs/infinite-query-hook
