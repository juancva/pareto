# Idempotency, Duplicates & Slugs

Every mutation must be safe to retry. Every record must be uniquely identifiable. Every slug must be URL-safe.

> **Analogía:** Como un cajero automático — si presionas "retirar $100" y la pantalla se congela, no sabes si el dinero salió o no. Entonces presionas de nuevo. Un buen sistema te da los mismos $100, no te cobra $200. Eso es idempotencia.

## Idempotency: Safe to Retry

```
Rule: If the same operation runs twice, the result is the same as running it once.
```

### Client-Side: Prevent Double Submit

```tsx
// React Query handles this — isPending disables the button
function CreateProductForm() {
  const { mutate, isPending } = useCreateProduct();

  return (
    <form onSubmit={(e) => { e.preventDefault(); mutate(data); }}>
      <Button type="submit" disabled={isPending}>
        {isPending ? 'Creating...' : 'Create Product'}
      </Button>
    </form>
  );
}
```

### Server-Side: Idempotency Key

```sql
-- For critical operations (payments, orders, invites)
-- Client sends a unique key, server rejects duplicates

CREATE TABLE idempotency_keys (
  key         text PRIMARY KEY,
  result      jsonb,
  created_at  timestamptz DEFAULT now()
);

-- In your RPC/Edge Function:
-- 1. Check if key exists → return cached result
-- 2. If not, process and store result with key
-- 3. If key exists, return stored result (safe retry)
```

```ts
// Client generates key ONCE per user action (not per request)
const idempotencyKey = `create-order-${userId}-${Date.now()}`;

// Send with the request
await supabase.rpc('create_order', {
  p_idempotency_key: idempotencyKey,
  p_items: cartItems,
});
```

## Duplicate Prevention at DB Level

### UNIQUE Constraints

```sql
-- Prevent duplicate records at the database level
-- These ALWAYS work, even with race conditions

-- One review per user per product
ALTER TABLE reviews
  ADD CONSTRAINT unique_user_product_review
  UNIQUE (user_id, product_id);

-- One active subscription per user (soft-delete aware)
CREATE UNIQUE INDEX unique_active_subscription
  ON subscriptions (user_id)
  WHERE deleted_at IS NULL;
```

### ON CONFLICT (Upsert)

```sql
-- Insert if new, update if exists
INSERT INTO user_preferences (user_id, theme, language)
VALUES ($1, $2, $3)
ON CONFLICT (user_id)
DO UPDATE SET theme = EXCLUDED.theme, language = EXCLUDED.language;
```

```ts
// Supabase upsert
const { data } = await supabase
  .from('user_preferences')
  .upsert(
    { user_id: userId, theme: 'dark', language: 'es' },
    { onConflict: 'user_id' }
  );
```

### Handle Duplicate Errors Gracefully

```ts
// When a UNIQUE constraint fires, catch and handle
const { data, error } = await supabase.from('reviews').insert({
  user_id: userId,
  product_id: productId,
  rating: 5,
});

if (error?.code === '23505') {
  // PostgreSQL unique violation
  toast.error('You already reviewed this product');
} else if (error) {
  toast.error('Something went wrong');
}
```

## Slug Generation

```ts
// Generate URL-safe slugs from titles
function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')                    // Decompose accents (é → e + ´)
    .replace(/[\u0300-\u036f]/g, '')     // Remove accent marks
    .replace(/[^a-z0-9]+/g, '-')        // Replace non-alphanumeric with hyphens
    .replace(/^-|-$/g, '');              // Trim leading/trailing hyphens
}

// "Guía de Nutrición para Médicos!" → "guia-de-nutricion-para-medicos"
```

### Unique Slugs (Handle Collisions)

```sql
-- DB: slug must be unique per table
ALTER TABLE products ADD CONSTRAINT unique_product_slug UNIQUE (slug);
```

```ts
// Handle collision: append number suffix
async function getUniqueSlug(baseSlug: string): Promise<string> {
  let slug = baseSlug;
  let counter = 1;

  while (true) {
    const { data } = await supabase
      .from('products')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();

    if (!data) return slug; // No collision
    slug = `${baseSlug}-${counter++}`;
  }
}

// "guia-nutricion" → "guia-nutricion"     (if unique)
// "guia-nutricion" → "guia-nutricion-1"   (if taken)
// "guia-nutricion" → "guia-nutricion-2"   (if both taken)
```

## Race Condition Patterns

| Scenario | Prevention |
|----------|-----------|
| Two users buy last item simultaneously | Check stock in transaction (SELECT FOR UPDATE) |
| User double-clicks submit | Disable button + idempotency key |
| Two admins edit same record | Optimistic locking (version column) |
| Concurrent slug creation | UNIQUE constraint + retry with suffix |

```sql
-- Optimistic locking: prevent lost updates
UPDATE products
SET title = 'New Title', version = version + 1
WHERE id = $1 AND version = $2;  -- $2 = version the client last saw

-- If 0 rows updated → someone else changed it → show conflict
```

## Rules

- **Disable submit button while isPending** — React Query `isPending` handles this
- **Idempotency keys for critical mutations** — payments, orders, invites
- **UNIQUE constraints at DB level** — the only race-condition-proof duplicate prevention
- **Handle `23505` errors gracefully** — show user-friendly "already exists" message
- **Slugs must be URL-safe** — lowercase, no accents, hyphens instead of spaces
- **UNIQUE constraint on slugs** — append number suffix on collision
- **Optimistic locking for concurrent edits** — version column prevents lost updates
- See also: `payment-security` for Stripe-specific idempotency
- See also: `edge-function-design` for Edge Function idempotency pattern
- See also: `request-deduplication` for client-side React Query dedup
