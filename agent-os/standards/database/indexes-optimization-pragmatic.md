# Index Optimization (Pragmatic)

Add indexes when queries are slow. Don't index everything "just in case."

## Essential Indexes (Add on Day 1)

```sql
-- RLS columns -- if your RLS policy checks user_id, index it
CREATE INDEX idx_orders_user_id ON orders (user_id);
CREATE INDEX idx_messages_conversation_id ON messages (conversation_id);

-- Soft delete filter -- most queries exclude deleted rows
CREATE INDEX idx_products_active ON products (deleted_at) WHERE deleted_at IS NULL;

-- Sorting columns -- if you ORDER BY created_at DESC frequently
CREATE INDEX idx_orders_created_desc ON orders (created_at DESC);

-- Status columns -- partial index skips completed rows
CREATE INDEX idx_orders_status ON orders (status) WHERE status != 'completed';
```

## Composite Indexes

```sql
-- If you always filter by user_id AND status together:
CREATE INDEX idx_orders_user_status ON orders (user_id, status);

-- Column order matters! Most selective column first.
-- (user_id, status) -- good if each user has few orders
-- (status, user_id) -- bad if status has only 3 values
```

A composite index on `(A, B)` covers queries on `A` alone AND `(A, B)`. It does NOT cover `B` alone.

## Partial Indexes (Index Only What Matters)

```sql
-- Only index active products (skip soft-deleted)
CREATE INDEX idx_products_active ON products (name)
WHERE deleted_at IS NULL;

-- Only index pending orders (skip completed)
CREATE INDEX idx_orders_pending ON orders (created_at)
WHERE status = 'pending';
```

## EXPLAIN ANALYZE Workflow

```sql
EXPLAIN ANALYZE
SELECT * FROM orders WHERE user_id = 'uuid-here' ORDER BY created_at DESC LIMIT 20;

-- Read the output:
-- "Index Scan" or "Index Only Scan" -- fast, using index
-- "Seq Scan" -- scanning every row (slow on large tables)
-- "Sort" with high cost -- needs ORDER BY index
```

## Index Maintenance

```sql
-- Find unused indexes (bloat)
SELECT
  schemaname, tablename, indexname,
  idx_scan AS times_used,
  pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes
WHERE idx_scan = 0
ORDER BY pg_relation_size(indexrelid) DESC;
```

## Rules

- **Index RLS columns** -- user_id, org_id, any column in RLS policies
- **Index ORDER BY columns** -- on tables > 10K rows
- **EXPLAIN ANALYZE before adding** -- verify Seq Scan, don't guess
- **Partial indexes for filtered data** -- WHERE deleted_at IS NULL
- **Composite index order matters** -- most selective column first
- **Remove unused indexes** -- check `pg_stat_user_indexes` quarterly
- **Don't index small tables** -- < 1K rows don't benefit
- See also: `search-progressive-upgrade` for full-text search indexes
- See also: `query-anti-patterns` for when queries need fixing, not indexes
- See also: `migration-safety` for safely adding indexes in production
