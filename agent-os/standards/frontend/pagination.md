# Pagination

Server-side pagination by default.
Infinite scroll only for feeds, timelines, or chat.

## Decision Guide

| Feature type                          | Pattern         | Why                                         |
| ------------------------------------- | --------------- | ------------------------------------------- |
| Data tables, admin lists              | Pagination      | User needs Previous/Next and jump to page N |
| Search results                        | Pagination      | User expects page numbers, total count      |
| Chat messages, activity feed          | Infinite scroll | Natural continuous reading                  |
| Image gallery, timeline               | Infinite scroll | Browse without interruption                 |
| API endpoints (third-party consumers) | Cursor (keyset) | Callers can be deep by design               |

## Standard Pagination UI Navigation

Pagination UIs always include three navigation modes:

- **Previous / Next** — move one page at a time
- **Jump to page N** — click any page number in the pagination bar
- **Total count display** — "Page 3 of 12" or "142 results"

These three modes require offset pagination (not cursor). Cursor cannot jump to arbitrary pages.

### Admin `DataTablePagination` (boilerplate)

For offset admin tables, the shared bar keeps **optional rows per page** (when `SHOW_ADMIN_ROWS_PER_PAGE_SELECT` is true, visible from `lg`), **compact total** (or full **Showing …** behind a flag; search **`BLUEPRINT_PAGINATION_RANGE_COPY`**), **Previous / Next**, and a **numbered rail** (`getOffsetPaginationItems`) at **all** breakpoints: no buttons when `pageCount === 0`, a single active **1** when `pageCount === 1`, ellipsis pattern when `pageCount > 1`. See `frontend/admin-ui-patterns` and ADR-0049.

**Runbook:** `docs/architecture/patterns/admin-table-pagination.md` (file map, restore steps, search strings).

**Visual hierarchy:** Summary lines use **`text-muted-foreground`**; “Rows per page” and “Page X of Y” use **`text-foreground`** + **`font-medium`**. No accent color on counts. Full table: `frontend/admin-ui-patterns` → **Pagination color and typography (Blueprint)**.

## Backend Strategy by Feature

| Feature                      | Backend pattern          | Frontend hook                              |
| ---------------------------- | ------------------------ | ------------------------------------------ |
| Data tables, admin, search   | Offset RPC + depth limit | `useQuery` with `page` in URL searchParams |
| Feeds, chat, infinite scroll | Cursor (keyset) RPC      | `useInfiniteQuery` with `getNextPageParam` |
| Public API                   | Cursor (keyset) RPC      | n/a (server-side)                          |

```ts
// Offset (page-number UI): page param lives in URL
const page = Number(searchParams.page) || 1;
const { data } = useQuery({
  queryKey: productKeys.list({ page, search }),
  queryFn: () => supabase.rpc("get_products", { p_page: page, p_size: 20 }),
});

// Cursor (infinite scroll): cursor from previous response
const { data, fetchNextPage, hasNextPage } = useInfiniteQuery({
  queryKey: feedKeys.list({ filter }),
  queryFn: ({ pageParam }) => supabase.rpc("get_feed", { p_cursor: pageParam }),
  initialPageParam: null,
  getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
});
```

## Rules

- Default page size: 20 (configurable) for **generic** app tables; **Blueprint admin** Users + Audit Logs use **`FIXED_ADMIN_TABLE_PAGE_SIZE` (10)** while rows-per-page UI is hidden (`docs/architecture/patterns/admin-table-pagination.md`).
- Offset list RPCs must return **`total`**, **`page`**, **`page_size`**, **`total_pages`** at the **root** next to **`data`** (flat, Stripe-style, snake_case); hooks map to camelCase for React (see `supabase/response-envelope`)
- Never use `.limit(10000)` as a workaround
- Page number in URL searchParams for shareability — see `state-management` for URL state patterns
- Offset always with depth limit (~50 pages) + filters that bound the result set
- Infinite scroll: use Supabase Infinite Query Hook — see reference below
- AI agent should recommend infinite scroll vs pagination based on feature type

## Cross-References

- `database/cursor-pagination` — SQL patterns for both offset and cursor, performance benchmarks, compound sort, bidirectional navigation
- `supabase/response-envelope` — list RPC contract: flat **snake_case** next to `data` (`total`, `page`, `page_size`, `total_pages` for offset; `has_more`, `next_cursor`, `prev_cursor?` for cursor)
- `supabase/rpc-first` — RPC function conventions for paginated queries
- `react-query/query-key-factory` — query key patterns for paginated data
- `frontend/state-management` — URL state for page params

Ref: https://supabase.com/ui/docs/infinite-query-hook
