# Count Strategies

Choose the right count strategy based on pagination type and filter state. Wrong choice = redundant full scans on every page.

## Decision Table

| Scenario                          | Strategy                  | Performance                  | When to use                  |
| --------------------------------- | ------------------------- | ---------------------------- | ---------------------------- |
| Offset pagination (page numbers)  | `COUNT(*) OVER()`         | Single query, no extra scan  | Admin tables, search results |
| Cursor first page, filters active | Separate `COUNT(*)`       | One scan, cached by frontend | First load or filter change  |
| Cursor first page, no filters     | `pg_class.reltuples`      | Instant (catalog lookup)     | Large unfiltered tables      |
| Cursor subsequent pages           | Skip count, return `NULL` | Zero cost                    | Navigation after first page  |
| Existence check                   | `SELECT ... LIMIT 1`      | Stops at first row           | "Does X exist?" checks       |

## Offset: `COUNT(*) OVER()`

For offset pagination (page-number UI), embed the count in the main query as a window function:

```sql
SELECT *, COUNT(*) OVER() AS total
FROM (
  SELECT ... FROM products WHERE ... ORDER BY id LIMIT 20 OFFSET 40
) sub;
```

One query, one plan. No separate count scan. Used by `get_admin_users`.

## Cursor: "Count Once, Cache in Frontend"

Cursor pagination fetches `page_size + 1` rows (has_more detection), so `COUNT(*) OVER()` would only count those rows. Instead:

1. **First page** (`p_cursor IS NULL`): compute total count, return in `total_count`
2. **Subsequent pages** (`p_cursor IS NOT NULL`): skip count, return `total_count: null`
3. **Frontend**: cache totalCount from first page in `useState`, reset on filter change

```sql
IF p_cursor IS NULL THEN
  IF no_filters THEN
    -- Instant estimate (see pg_class.reltuples below)
    SELECT reltuples::int INTO v_total_count FROM pg_class WHERE relname = 'my_table';
  ELSIF no_search THEN
    -- Simple COUNT with btree-friendly filters
    SELECT COUNT(*)::int INTO v_total_count FROM my_table WHERE ...;
  ELSE
    -- Search active: UNION split for GIN (see below)
    SELECT COUNT(*)::int INTO v_total_count FROM (...UNION...) combined;
  END IF;
ELSE
  -- Subsequent pages: skip
  v_total_count := NULL;
END IF;
```

Frontend pattern (React):

```typescript
const [cachedTotalCount, setCachedTotalCount] = useState<number | undefined>();

// Update cache when first page returns a real count
useEffect(() => {
  if (data?.totalCount != null) setCachedTotalCount(data.totalCount);
}, [data?.totalCount]);

// Reset when filters change
useEffect(() => {
  setCachedTotalCount(undefined);
  // ... also reset cursor
}, [filters]);
```

## Estimated Count: `pg_class.reltuples`

For unfiltered first pages on large tables, avoid `COUNT(*)` entirely:

```sql
SELECT reltuples::int FROM pg_class WHERE relname = 'audit_logs';
```

- Updated by `ANALYZE` (runs automatically via autovacuum)
- Accurate within ~5% for large tables (acceptable for "~1,000,050 results" display)
- **Returns `-1` when the table has never been ANALYZEd** (common after `db reset` + seed in local dev). Always add a fallback:
  ```sql
  SELECT reltuples::int INTO v_total_count FROM pg_class WHERE relname = 'my_table';
  IF v_total_count < 0 THEN
    SELECT COUNT(*)::int INTO v_total_count FROM my_table;
  END IF;
  ```
- After bulk inserts in dev, run `ANALYZE tablename;` manually if reltuples is stale
- Only use for the "no filters" case; filtered counts need exact `COUNT(*)`

## UNION Split for Multi-Table Search COUNT

When search ILIKE conditions span two joined tables (e.g., `audit_logs` + `profiles`), a single OR query across the JOIN forces the planner into a Parallel Seq Scan because it cannot use GIN indexes on any branch.

**Why it happens:** GIN BitmapOr works on individual conditions within a single table. When an OR includes conditions from two tables (via JOIN), the planner falls back to scanning the full table and applying the filter post-join.

**Fix: UNION split.** Separate conditions by table so each part can independently use its GIN indexes:

```sql
SELECT COUNT(*)::int FROM (
  -- Part 1: conditions on main table (GIN BitmapOr)
  SELECT al.id FROM audit_logs al
  WHERE al.action ILIKE '%' || v_search || '%'
     OR al.entity_type ILIKE '%' || v_search || '%'
     OR al.entity_id ILIKE '%' || v_search || '%'

  UNION

  -- Part 2: conditions on related table (GIN BitmapOr on profiles)
  SELECT al.id FROM audit_logs al
  JOIN profiles p ON al.user_id = p.id
  WHERE p.first_name ILIKE '%' || v_search || '%'
     OR p.last_name ILIKE '%' || v_search || '%'
     OR p.email ILIKE '%' || v_search || '%'
) combined;
```

`UNION` (not `UNION ALL`) deduplicates IDs that match both parts.

| Approach (1M rows, "jones") | Time    | Index usage                 |
| --------------------------- | ------- | --------------------------- |
| Single OR across JOIN       | ~2085ms | Parallel Seq Scan (no GIN)  |
| Subquery `user_id IN (...)` | ~637ms  | Seq Scan + hashed SubPlan   |
| UNION split                 | ~210ms  | GIN BitmapOr on both tables |

**When to use UNION split:**

- Search ILIKE conditions span 2+ joined tables
- Main table has >100K rows
- GIN trgm indexes exist on the ILIKE columns

**When NOT needed:**

- All ILIKE conditions are on one table (GIN BitmapOr works natively)
- Small tables (<10K rows) where seq scan is already fast
- Data fetch with LIMIT (cursor index drives the scan; see below)

**Data fetch vs COUNT:** UNION split benefits COUNT (must scan all matches). Data fetch with cursor pagination (ORDER BY + LIMIT 21) does not need UNION because the cursor index drives the scan order and stops early (~225 rows scanned for 9% selectivity).

## Existence Check: `LIMIT 1`

Never use `COUNT(*)` to check if something exists:

```sql
-- BAD: scans all matching rows
SELECT COUNT(*) FROM orders WHERE user_id = $1;

-- GOOD: stops at first match
SELECT 1 FROM orders WHERE user_id = $1 LIMIT 1;
```

## UUID Search Optimization

Never use `uuid_column::text ILIKE '%search%'` in OR conditions. The runtime cast creates an expression without a GIN index, forcing the planner to seq scan the entire table. Even when other conditions in the OR have GIN indexes, one unindexable branch poisons the whole OR.

**Fix:** detect UUID-shaped input and use exact equality:

```sql
v_is_uuid := p_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

-- In WHERE:
OR (v_is_uuid AND al.id = p_search::uuid)  -- exact match, uses pkey
-- NOT: OR al.id::text ILIKE '%' || v_search || '%'  -- kills all GIN indexes
```

Text searches like "jones" are never UUID-shaped, so the `al.id` condition is skipped entirely, allowing GIN indexes on the remaining columns to work.

## Rules

- **Offset tables**: always `COUNT(*) OVER()` (single query)
- **Cursor tables**: count on first page only; cache in frontend
- **Unfiltered large tables**: `pg_class.reltuples` for instant estimated count
- **Existence**: never COUNT for yes/no checks
- **Frontend cache**: reset `cachedTotalCount` on every filter change to avoid stale counts
- **Dev workflow**: run `ANALYZE` after bulk seeds for accurate `reltuples`
- **Multi-table search COUNT**: use UNION split so each table's GIN indexes work independently
- **Never `uuid::text ILIKE`**: use UUID pattern detection + exact equality instead
- See also: `database/cursor-pagination` for cursor SQL patterns
- See also: `database/query-anti-patterns` for COUNT as existence check, UUID cast, and multi-table ILIKE
- See also: `supabase/response-envelope` for `total_count` field in cursor responses
- See also: `frontend/pagination` for offset vs cursor UI decision
