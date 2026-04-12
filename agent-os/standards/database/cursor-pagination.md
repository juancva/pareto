# Cursor Pagination

Offset pagination degrades O(N) at depth — the database reads and discards N rows before returning results.
Use keyset (cursor) pagination for feeds and APIs. Use offset for page-number UIs where Previous/Next/jump-to-page navigation is required.

> **Analogy:** Offset is like asking a librarian "skip 5,000 books then give me the next 20" — they still count every book. Cursor is like "start after _Moby Dick_" — instant, regardless of position.

## When to Use Which

| UX need                                                                    | Result set         | Strategy                                                   |
| -------------------------------------------------------------------------- | ------------------ | ---------------------------------------------------------- |
| Page navigation (Previous / Next / jump to page N) — tables, admin, search | Bounded by filters | Offset + restrictive filters + depth limit (~50 pages max) |
| Infinite scroll / Load more — feeds, chat, timeline                        | Any                | Cursor (keyset)                                            |
| API endpoints for third-party consumers                                    | Any                | Cursor (keyset)                                            |
| Bare OFFSET without filters or depth limit                                 | Any                | **Never** — kills database at depth                        |

- Offset is safe when filters bound the result set. Show "Refine your search" at the depth limit.
- Never layer offset on top of cursor: `WHERE id > cursor OFFSET 40` still scans 40 rows.

## Simple Keyset (Sort by Unique Column)

```sql
-- BAD: scans and discards N rows before returning
SELECT * FROM products ORDER BY id LIMIT 20 OFFSET 100000;
-- 2,221ms at 100K offset (Shopify benchmark)

-- GOOD: index-direct, constant time regardless of depth
SELECT * FROM products
WHERE id > $1       -- $1 = last_id from previous page
ORDER BY id ASC
LIMIT 21;           -- page_size + 1 to detect has_more
```

- If `results.length > page_size` then `has_more = true`. Drop the extra item before returning.
- No separate COUNT query needed.

## Compound Sort (Non-Unique Column + ID Tiebreaker)

Always add `id` as tiebreaker when sorting by non-unique columns (title, price, created_at with duplicates).

**Approach A — OR pattern** (works with mixed ASC/DESC):

```sql
SELECT * FROM products
WHERE (title > $1) OR (title = $1 AND id > $2)
ORDER BY title ASC, id ASC
LIMIT 21;
```

**Approach B — ROW comparison** (preferred when all sorts are same direction):

```sql
SELECT * FROM products
WHERE (title, id) > ($1, $2)
ORDER BY title ASC, id ASC
LIMIT 21;
```

- ROW comparison requires a composite index: `CREATE INDEX ON products (title, id)`
- Use OR pattern when sort directions differ (ASC + DESC mix)

## Opaque Cursor Encoding

Never expose raw column values to clients — they reveal schema and can be forged.
Encode all ORDER BY fields into a single opaque token:

```sql
-- Encode (in RPC, at response time)
encode(convert_to(
  json_build_object('title', v_last_title, 'id', v_last_id)::text,
  'UTF8'
), 'base64')

-- Decode (on next request)
(convert_from(decode(p_cursor, 'base64'), 'UTF8')::json)->>'title'
```

Response format follows `supabase/response-envelope` (flat snake_case next to `data`):

```json
{ "data": [...], "has_more": true, "next_cursor": "eyJ0...", "prev_cursor": null }
```

For bidirectional navigation, populate both cursor tokens when the UI needs Previous:

```json
{ "data": [...], "has_more": true, "next_cursor": "eyJ0...", "prev_cursor": "eyJ1..." }
```

## Bidirectional Cursors (Previous/Next Buttons)

Invert ORDER BY and comparison operators to navigate backward:

```sql
-- Forward (next page)
WHERE id > $last_id ORDER BY id ASC

-- Backward (prev page) — then reverse the result set in application code
WHERE id < $first_id ORDER BY id DESC
```

- Store `first_id` and `last_id` of the current page client-side (or encode in `prev`/`next` cursor tokens)
- Not needed for infinite scroll (forward-only by design)

## RPC Skeleton

Short pattern — see `supabase/rpc-first` for full function conventions:

```sql
CREATE OR REPLACE FUNCTION get_products_paginated(
  p_cursor  text    DEFAULT NULL,
  p_size    int     DEFAULT 20
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  -- Decode p_cursor; SELECT ... LIMIT p_size + 1; trim extra row; build next_cursor from last row.
  -- Return flat keys per `supabase/response-envelope` (no nested `pagination` object).
  RETURN jsonb_build_object(
    'data', '[]'::jsonb,
    'has_more', false,
    'next_cursor', null
  );
END; $$;
```

## Performance Reference

| Offset depth | Offset  | Cursor | Speedup  |
| ------------ | ------- | ------ | -------- |
| 1,000        | 39ms    | 5ms    | 8x       |
| 10,000       | 216ms   | 5ms    | 43x      |
| 100,000      | 2,221ms | 5ms    | **444x** |

Source: https://shopify.engineering/pagination-relative-cursors

## Rules

- **Cursor for feeds/APIs** — constant time at any depth, no page jumping needed
- **Offset for page-number UI** — always with restrictive filters + depth limit (~50 pages)
- **Never bare OFFSET** on unbounded result sets — add filters or switch to cursor
- **Fetch `page_size + 1`** to detect `has_more` without a COUNT query. Exception: when the UI requires a total count display, use the "count once, cache in frontend" pattern from `database/count-strategies`
- **Opaque cursors only** — never expose raw column values to clients
- **Cursor must encode all ORDER BY fields** — missing a field produces wrong or skipped results
- **DESC sort inverts operators**: use `<` instead of `>`
- **Nullable sort columns**: handle NULLs explicitly (NULLs sort last in ASC by default in Postgres)
- **Composite index required** for compound sort cursors — match ORDER BY exactly
- **Xano**: apply same concepts using native `page`/`per_page` params and filter system — same rules, Xano abstracts the SQL
- See also: `frontend/pagination` for UI pattern decision (when Previous/Next/jump is needed)
- See also: `supabase/response-envelope` for cursor response format
- See also: `supabase/rpc-first` for full RPC function conventions
- See also: `database/query-anti-patterns` for offset as anti-pattern context
- See also: `database/indexes-optimization-pragmatic` for composite index strategy
