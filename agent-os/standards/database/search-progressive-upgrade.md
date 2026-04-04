# Search: Progressive Upgrade

Start simple, upgrade when performance demands it.
Upgrade trigger: query time > 200ms.

## Decision Table

| Data size       | Method                 | Setup effort                          |
| --------------- | ---------------------- | ------------------------------------- |
| < 10K rows      | `ILIKE '%term%'`       | Zero — just works                     |
| 10K - 100K rows | `tsvector` + GIN index | Medium — add column + trigger + index |
| 100K+ or fuzzy  | `pg_trgm` extension    | Medium — enable extension + GIN index |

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

## pg_trgm Minimum Query Length

pg_trgm indexes use 3-character trigrams for matching. Queries shorter than 3 characters produce no useful trigrams and cause the GIN index to degrade to a full scan.

- **Backend:** RPC search parameters with < 3 chars produce degenerate index scans on 100K+ tables
- **Frontend:** `SearchInput` must enforce `minLength={3}` (default) when the underlying query uses pg_trgm. See `frontend/data-table-interactivity` for the UI standard
- **Exception:** exact-match filters (dropdowns, enums) have no length constraint since they don't use ILIKE

## Rules

- Start with ILIKE — don't over-engineer search on day 1
- Upgrade when query time consistently > 200ms
- Enforce `minLength >= 3` on UI search inputs backed by pg_trgm indexes
- Weight title higher than description in full-text search
- Keep search vector updated via trigger on INSERT/UPDATE
- **Accent-insensitive search is orthogonal** to tier upgrades. Use `immutable_unaccent()` at any tier. See `accent-insensitive-search` for the pattern
