# API Versioning: Evolve Without Breaking

RPC functions and Edge Functions evolve. Without a strategy, changes break clients.

## Never Rename Exposed Columns

```sql
-- SAFE: Add new column with default
ALTER TABLE products ADD COLUMN rating numeric DEFAULT 0;

-- DANGEROUS: Rename column (breaks all clients)
ALTER TABLE products RENAME COLUMN title TO name;  -- DON'T
-- Instead: add new column, copy data, deprecate old
```

## Deprecate Before Removing

```sql
-- Step 1: Create new function alongside old
CREATE FUNCTION get_products_v2(...) RETURNS ... AS $$ ... $$;

-- Step 2: Deprecate old function (add comment, log usage)
COMMENT ON FUNCTION get_products IS 'DEPRECATED: use get_products_v2';

-- Step 3: Migrate all clients to v2

-- Step 4: Remove old function (only after ALL clients migrated)
DROP FUNCTION get_products;
```

## Edge Function Versioning

```ts
// Prefer new function path over header versioning (easier to monitor)
// supabase/functions/get-products/index.ts      (v1, existing)
// supabase/functions/get-products-v2/index.ts   (v2, new)
```

## Rules

- **Never rename columns** exposed through RPC — add new column, copy data, deprecate old
- **Deprecate before removing** — mark old functions with COMMENT, log usage, wait for migration
- **Edge Functions:** prefer new function path over header versioning (easier to monitor)
- **Database migrations:** use `migration-safety` standard for risk classification
- **Communicate:** announce breaking changes in PR notes and changelogs
