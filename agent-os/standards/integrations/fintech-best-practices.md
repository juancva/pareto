# Fintech Best Practices

Financial data requires precision, idempotency, and immutable audit trails. One rounding error or duplicate charge erodes user trust permanently.

## Money Storage — Never FLOAT

```sql
-- BAD: floating point causes rounding errors
amount FLOAT,            -- 0.1 + 0.2 = 0.30000000000000004
price DOUBLE PRECISION,

-- GOOD: integers (cents) for currencies with decimals
amount_cents INTEGER,    -- $12.34 stored as 1234
-- OR exact decimals for precision-critical values
amount DECIMAL(12, 2),   -- 12 significant digits, 2 decimal places
```

```ts
// BAD
const total = 0.1 + 0.2; // 0.30000000000000004
await supabase.rpc('charge_user', { amount: total });

// GOOD — always work in cents
const totalCents = 10 + 20; // 30 cents = $0.30
await supabase.rpc('charge_user', { amount_cents: totalCents });

// Display only: convert at the last moment
const display = (totalCents / 100).toFixed(2); // "0.30"
```

## Idempotency Keys — Every Financial Mutation

```ts
// BAD: no idempotency — retries cause duplicate charges
await stripe.paymentIntents.create({ amount: 1000, currency: 'usd' });

// GOOD: idempotency key scoped to the operation
const idempotencyKey = `charge_${userId}_${orderId}_${Date.now()}`;
await stripe.paymentIntents.create(
  { amount: 1000, currency: 'usd' },
  { idempotencyKey }
);
```

```sql
-- DB-side deduplication — same key = same result, no duplicate row
CREATE UNIQUE INDEX ON transactions (idempotency_key);
```

## Audit Trails — Append Only, Never Overwrite

```sql
-- BAD: overwriting financial records destroys audit trail
UPDATE transactions SET amount = 1500 WHERE id = 'txn_123';

-- GOOD: append a correction, keep original
INSERT INTO transactions (
  parent_id,       -- points to original transaction
  type,            -- 'adjustment', 'refund', 'correction'
  amount_cents,
  reason,
  created_by
) VALUES ('txn_123', 'correction', 1500, 'price_update', auth.uid());
```

Every financial record must capture:
- `created_by` (user ID who initiated)
- `created_at` (timestamp, immutable)
- `type` (payment, refund, adjustment, correction)
- `idempotency_key` (for deduplication)
- Original values — never delete them

## Ask: DB-Backed vs Hardcoded?

Before hardcoding any financial value, ask: *"Could a business owner need to change this in production without a code push?"*

| Type | Store in DB? | Example |
|------|-------------|---------|
| Platform fee % | ✅ Yes | 15% → `app_settings.platform_fee_pct` |
| Trial days | ✅ Yes | 14 days → `app_settings.trial_days` |
| Max retries | Maybe | Low-risk, but DB if ops-adjusted |
| VAT rate (legal) | ❌ No | Fixed by law, hardcode with comment |
| Stripe API version | ❌ No | Code-coupled, pin in code |

## Rules

- **Money = integers (cents) or DECIMAL — never FLOAT or DOUBLE PRECISION**
- **Idempotency key for every financial operation** — payments, refunds, transfers, credits
- **Append-only audit trail** — never UPDATE or DELETE financial records
- **Server-side price verification** — never trust client-provided amounts (see `supabase/payment-security`)
- **Log with context** — `"Charge failed: user=u123, amount=1000, reason=insufficient_funds"` not `"Error occurred"`
- **Financial thresholds → DB settings table** when business owners may need to adjust them
- See also: `supabase/payment-security`, `database/idempotency-and-dedup`, `database/audit-fields`
