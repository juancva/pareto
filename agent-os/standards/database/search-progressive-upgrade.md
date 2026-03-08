# Search: Progressive Upgrade

Start simple, upgrade when performance demands it.
Upgrade trigger: query time > 200ms.

## Decision Table

| Data size | Method | Setup effort |
|-----------|--------|-------------|
| < 10K rows | `ILIKE '%term%'` | Zero — just works |
| 10K - 100K rows | `tsvector` + GIN index | Medium — add column + trigger + index |
| 100K+ or fuzzy | `pg_trgm` extension | Medium — enable extension + GIN index |

## ILIKE (starter)

```sql
SELECT * FROM resources
WHERE title ILIKE '%search_term%'
   OR description ILIKE '%search_term%';
```

## Full-Text Search (tsvector)

```sql
-- Add search vector column
ALTER TABLE resources ADD COLUMN search_vector tsvector;

-- Populate with weighted fields (A = highest priority)
UPDATE resources SET search_vector =
  setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('english', coalesce(description, '')), 'B');

-- GIN index for fast lookup
CREATE INDEX idx_resources_search ON resources USING GIN(search_vector);

-- Query
SELECT * FROM resources
WHERE search_vector @@ plainto_tsquery('english', 'search term')
ORDER BY ts_rank(search_vector, plainto_tsquery('english', 'search term')) DESC;
```

## Fuzzy Matching (pg_trgm)

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_resources_title_trgm ON resources USING GIN(title gin_trgm_ops);

SELECT * FROM resources
WHERE title % 'serch term'  -- tolerates typos
ORDER BY similarity(title, 'serch term') DESC;
```

## Rules

- Start with ILIKE — don't over-engineer search on day 1
- Upgrade when query time consistently > 200ms
- Weight title higher than description in full-text search
- Keep search vector updated via trigger on INSERT/UPDATE
