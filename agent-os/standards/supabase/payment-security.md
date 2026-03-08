# Payment Security

Golden rule: NEVER trust client-provided prices or amounts.
Always fetch from database. Always verify webhooks.

## Price Validation

```sql
-- In RPC: always fetch price from DB, ignore client
CREATE FUNCTION create_checkout(p_resource_id uuid)
AS $$
  SELECT price FROM resources WHERE id = p_resource_id;
  -- Use THIS price, not what the frontend sent
$$;
```

## Webhook Security

- Verify Stripe signature on every webhook
- Check timestamp (reject events > 5 min old)
- Idempotency key on every mutation
- If key format changes (bug fix), version the key

## Idempotency (Webhook Dedup)

Use the generic `webhook_logs` table from `webhook-handling` — it handles ALL providers (Stripe, Resend, etc.) with a single pattern:

```sql
-- See webhook-handling for the full webhook_logs table
-- Key columns: provider, event_id, status (received → processing → processed → failed)
-- UNIQUE constraint on (provider, event_id) prevents double-processing

-- Before processing: check if event_id already exists
-- If status = 'processed': return 200 (stop retrying)
-- If new: insert with status = 'processing', then process, then update to 'processed'
```

> **Don't create a separate `stripe_events` table** — use `webhook_logs` for all providers. One table, one pattern, one debugging workflow. See `webhook-handling` for full implementation.

## Mandatory Webhook Tests

Every webhook handler must have these 3 tests:
1. **Signature verification** — reject invalid signatures
2. **Replay attack** — reject duplicate `event_id` (idempotency)
3. **Amount verification** — confirm amounts match DB, not client

## Test Data Isolation

- Mark test purchases with `test_ch_` prefix
- Database constraint: exclude test data from metrics
- Never mix test and production Stripe keys

## Rules

- Frontend NEVER sends prices, amounts, or fees
- All financial calculations in RPC/Edge Functions
- Webhook handlers are idempotent
- RLS: INSERT + UPDATE policies must match (symmetry)
