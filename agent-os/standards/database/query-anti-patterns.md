# Database Query Anti-Patterns

AI generates queries that work but kill performance. Spot these before they hit production.

> **Analogía:** Como ir al supermercado 10 veces porque olvidaste algo cada vez (N+1), en vez de hacer UNA lista completa antes de salir. Cada ida extra es un query extra a la base de datos.

## N+1 Queries (The #1 Problem)

```ts
// ❌ BAD — 1 query for orders + N queries for users (N+1)
const { data: orders } = await supabase.from("orders").select("*");
for (const order of orders) {
  const { data: user } = await supabase.from("profiles").select("*").eq("id", order.user_id);
}

// ✅ GOOD — single query with join
const { data: orders } = await supabase.from("orders").select("*, profiles(full_name, email)");

// ✅ GOOD — batch fetch if join isn't possible
const userIds = orders.map((o) => o.user_id);
const { data: users } = await supabase.from("profiles").select("*").in("id", userIds); // Max 100 items per .in() — see batch-operation-limits
```

**How to detect:** If you see a `for` loop with a query inside, it's N+1.

## SELECT \* When You Need 2 Columns

```ts
// ❌ BAD — fetches all columns including large TEXT/JSONB
const { data } = await supabase.from("products").select("*");

// ✅ GOOD — fetch only what you display
const { data } = await supabase.from("products").select("id, name, price, image_url");
```

**Rule:** Select the columns you render. Especially avoid `select('*')` on tables with JSONB, TEXT, or BYTEA columns.

## DISTINCT Abuse

```sql
-- ❌ BAD — DISTINCT hides a JOIN bug (duplicates from bad relationship)
SELECT DISTINCT p.name, p.price FROM products p
JOIN categories c ON c.id = p.category_id;

-- ✅ GOOD — fix the JOIN or use GROUP BY with intention
SELECT p.name, p.price FROM products p
WHERE p.category_id = $1;
```

**Rule:** If you need DISTINCT, ask WHY there are duplicates first. Usually it's a bad JOIN.

## Missing WHERE on UPDATE/DELETE

```sql
-- ❌ CATASTROPHIC — updates ALL rows
UPDATE products SET price = 2900;

-- ✅ GOOD — always WHERE
UPDATE products SET price = 2900 WHERE id = $1;

-- ❌ DANGEROUS — deletes all orders
DELETE FROM orders;

-- ✅ GOOD — always WHERE + LIMIT for batch ops
DELETE FROM orders WHERE status = 'expired' AND created_at < now() - interval '30 days';
```

## COUNT(\*) for "Does It Exist?"

```ts
// ❌ BAD — counts all matching rows (scans entire result set)
const { count } = await supabase
  .from("orders")
  .select("*", { count: "exact" })
  .eq("user_id", userId);
const hasOrders = count > 0;

// ✅ GOOD — fetch 1 row, check if exists (stops at first match)
const { data } = await supabase
  .from("orders")
  .select("id")
  .eq("user_id", userId)
  .limit(1)
  .maybeSingle();
const hasOrders = !!data;
```

## Subquery Where JOIN Works

```sql
-- ❌ BAD — correlated subquery (runs per row)
SELECT * FROM products
WHERE category_id IN (SELECT id FROM categories WHERE active = true);

-- ✅ GOOD — JOIN (executed once)
SELECT p.* FROM products p
JOIN categories c ON c.id = p.category_id
WHERE c.active = true;
```

## Ordering Without Index

```sql
-- ❌ SLOW — ORDER BY on non-indexed column (full table sort)
SELECT * FROM products ORDER BY popularity DESC LIMIT 20;

-- ✅ FIX — add index for frequently sorted columns
CREATE INDEX idx_products_popularity ON products (popularity DESC);

-- Then the same query is fast:
SELECT * FROM products ORDER BY popularity DESC LIMIT 20;
```

See `indexes-optimization-pragmatic` for when to add indexes.

## Implicit Type Casts

```sql
-- ❌ BAD — comparing text to integer (implicit cast, index ignored)
SELECT * FROM products WHERE id = '123';

-- ✅ GOOD — matching types
SELECT * FROM products WHERE id = 123;

-- ❌ BAD in Supabase client — passing string for UUID
.eq('id', someStringThatMightNotBeUuid)

-- ✅ GOOD — validate before querying
if (!isValidUuid(id)) return { error: 'Invalid ID' };
```

## `uuid::text ILIKE` in OR Conditions

```sql
-- ❌ BAD — runtime cast has no GIN index; poisons the entire OR → Parallel Seq Scan on 1M rows
WHERE al.action ILIKE '%jones%'
   OR al.entity_type ILIKE '%jones%'
   OR al.id::text ILIKE '%jones%'    -- ← this one kills ALL GIN indexes

-- ✅ GOOD — detect UUID input, use exact equality; text searches skip al.id entirely
v_is_uuid := p_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
WHERE al.action ILIKE '%jones%'
   OR al.entity_type ILIKE '%jones%'
   OR (v_is_uuid AND al.id = p_search::uuid)  -- exact match, uses pkey
```

**Why:** `uuid::text` is a runtime expression. GIN trigram indexes only work on stored column values, not on computed expressions. When any OR branch requires a seq scan, the planner abandons GIN on all branches.

## Multi-Table ILIKE OR in JOIN

```sql
-- ❌ BAD — OR across two joined tables → planner cannot use GIN on either
SELECT COUNT(*) FROM audit_logs al
LEFT JOIN profiles p ON al.user_id = p.id
WHERE p.first_name ILIKE '%jones%'
   OR al.action ILIKE '%jones%';    -- GIN on action exists but NOT used

-- ✅ GOOD — UNION split: each part uses its own GIN indexes
SELECT COUNT(*) FROM (
  SELECT al.id FROM audit_logs al WHERE al.action ILIKE '%jones%'
  UNION
  SELECT al.id FROM audit_logs al
  JOIN profiles p ON al.user_id = p.id WHERE p.first_name ILIKE '%jones%'
) combined;
```

**Benchmark (1M rows):** Single OR across JOIN: ~2085ms. UNION split: ~210ms (10x faster).

## Quick Rejection Checklist

| Pattern                              | Problem                              | Fix                             |
| ------------------------------------ | ------------------------------------ | ------------------------------- |
| Query inside a `for` loop            | N+1                                  | JOIN or batch `.in()`           |
| `select('*')`                        | Over-fetching                        | Name the columns you need       |
| `DISTINCT` without explanation       | Hides JOIN bug                       | Fix the relationship            |
| `UPDATE`/`DELETE` without `WHERE`    | Catastrophic                         | Always filter                   |
| `count: 'exact'` for existence check | Full scan                            | `.limit(1).maybeSingle()`       |
| `ORDER BY` on unindexed column       | Full sort                            | Add index                       |
| String compared to number/uuid       | Index bypass                         | Match types                     |
| `uuid::text ILIKE` in OR             | Kills all GIN indexes in that OR     | UUID detection + exact equality |
| Multi-table ILIKE OR via JOIN        | Planner abandons GIN for both tables | UNION split by table            |

## Rules

- **No queries in loops** — use JOINs or batch `.in()` (max 100 items)
- **Name your columns** — never `select('*')` in production queries
- **DISTINCT = smell** — fix the query, don't mask duplicates
- **Always WHERE** — no UPDATE/DELETE without filter
- **Existence ≠ count** — use `.limit(1).maybeSingle()` for "does it exist?"
- **Match types** — string ≠ number ≠ uuid. Implicit casts break indexes
- **Never `uuid::text ILIKE`** — use UUID pattern detection + exact equality
- **Split multi-table ILIKE ORs** — UNION so each table's GIN indexes work independently
- See also: `indexes-optimization-pragmatic` for indexing strategy
- See also: `batch-operation-limits` for `.in()` limits and DELETE batches
- See also: `search-progressive-upgrade` for full-text search patterns
- See also: `response-shaping` for the positive pattern (explicit columns per DTO tier)
- See also: `count-strategies` for UNION split COUNT and UUID search optimization

## Silent RLS Update Failure

Supabase returns HTTP 200 with an empty array (not an error) when RLS blocks an UPDATE. Checking only `error` misses the case where 0 rows were affected.

```ts
// ❌ BAD — RLS block looks like success; error is null but nothing was updated
const { error } = await supabase.from('table').update({ ... }).eq('id', id);
if (error) throw error; // silently passes even when RLS blocked the write

// ✅ GOOD — chain .select('id').single() to detect zero-row updates
const { data: updated, error } = await supabase
  .from('table')
  .update({ ... })
  .eq('id', id)
  .select('id')
  .single();

if (error || !updated) {
  // RLS blocked, row not found, or other failure
  throw new Error('Update failed or was blocked by RLS');
}
```

**Why it matters:** Without `.select().single()`, a missing or RLS-blocked row produces `{ data: [], error: null }`. The caller assumes success. Data is silently not written. This is especially dangerous in file metadata updates, user profile mutations, and any table with row-level ownership policies.

**Rule:** Always chain `.select('id').single()` (or another column) after `.update()` on tables with RLS policies. Check both `error` AND `!updated`.

See also: `rls-pragmatic` for INSERT/UPDATE RLS parity. See also: `rls-silent-failures` for SELECT/DELETE silent failure patterns.
