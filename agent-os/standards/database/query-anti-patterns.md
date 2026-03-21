# Database Query Anti-Patterns

AI generates queries that work but kill performance. Spot these before they hit production.

> **Analogía:** Como ir al supermercado 10 veces porque olvidaste algo cada vez (N+1), en vez de hacer UNA lista completa antes de salir. Cada ida extra es un query extra a la base de datos.

## N+1 Queries (The #1 Problem)

```ts
// ❌ BAD — 1 query for orders + N queries for users (N+1)
const { data: orders } = await supabase.from('orders').select('*');
for (const order of orders) {
  const { data: user } = await supabase.from('profiles').select('*').eq('id', order.user_id);
}

// ✅ GOOD — single query with join
const { data: orders } = await supabase
  .from('orders')
  .select('*, profiles(full_name, email)');

// ✅ GOOD — batch fetch if join isn't possible
const userIds = orders.map(o => o.user_id);
const { data: users } = await supabase
  .from('profiles')
  .select('*')
  .in('id', userIds); // Max 100 items per .in() — see batch-operation-limits
```

**How to detect:** If you see a `for` loop with a query inside, it's N+1.

## SELECT * When You Need 2 Columns

```ts
// ❌ BAD — fetches all columns including large TEXT/JSONB
const { data } = await supabase.from('products').select('*');

// ✅ GOOD — fetch only what you display
const { data } = await supabase.from('products').select('id, name, price, image_url');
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

## COUNT(*) for "Does It Exist?"

```ts
// ❌ BAD — counts all matching rows (scans entire result set)
const { count } = await supabase
  .from('orders')
  .select('*', { count: 'exact' })
  .eq('user_id', userId);
const hasOrders = count > 0;

// ✅ GOOD — fetch 1 row, check if exists (stops at first match)
const { data } = await supabase
  .from('orders')
  .select('id')
  .eq('user_id', userId)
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

## Quick Rejection Checklist

| Pattern | Problem | Fix |
|---------|---------|-----|
| Query inside a `for` loop | N+1 | JOIN or batch `.in()` |
| `select('*')` | Over-fetching | Name the columns you need |
| `DISTINCT` without explanation | Hides JOIN bug | Fix the relationship |
| `UPDATE`/`DELETE` without `WHERE` | Catastrophic | Always filter |
| `count: 'exact'` for existence check | Full scan | `.limit(1).maybeSingle()` |
| `ORDER BY` on unindexed column | Full sort | Add index |
| String compared to number/uuid | Index bypass | Match types |

## Rules

- **No queries in loops** — use JOINs or batch `.in()` (max 100 items)
- **Name your columns** — never `select('*')` in production queries
- **DISTINCT = smell** — fix the query, don't mask duplicates
- **Always WHERE** — no UPDATE/DELETE without filter
- **Existence ≠ count** — use `.limit(1).maybeSingle()` for "does it exist?"
- **Match types** — string ≠ number ≠ uuid. Implicit casts break indexes
- See also: `indexes-optimization-pragmatic` for indexing strategy
- See also: `batch-operation-limits` for `.in()` limits and DELETE batches
- See also: `search-progressive-upgrade` for full-text search patterns
- See also: `response-shaping` for the positive pattern (explicit columns per DTO tier)
