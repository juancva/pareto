# Webhook Handling: Receive, Log, Process, Recover

Every incoming webhook must be logged, verified, deduplicated, and safely processed.

> **Analogía:** Como recibir paquetes en un edificio — el portero (Edge Function) revisa la identificación del mensajero (signature), anota en el libro de registro (webhook_logs), y si ya recibiste ese paquete antes (duplicate), lo rechaza.

## The 4 Steps

```
1. VERIFY  → Check signature (provider-specific)
2. DEDUP   → Check if event_id already processed (webhook_logs table)
3. PROCESS → Execute business logic
4. LOG     → Record status (received → processing → processed → failed)
```

## Webhook Logs Table

```sql
CREATE TABLE webhook_logs (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider        text NOT NULL,               -- 'stripe', 'resend', 'clerk', etc.
  event_type      text NOT NULL,               -- 'checkout.session.completed'
  event_id        text NOT NULL,               -- Provider's unique event ID
  status          text NOT NULL DEFAULT 'received',  -- received → processing → processed → failed
  request_body    jsonb NOT NULL,              -- Full payload (sanitized, no PII)
  response_code   smallint,
  error_message   text,
  processing_ms   integer,
  attempts        smallint NOT NULL DEFAULT 1,
  created_at      timestamptz NOT NULL DEFAULT now(),
  processed_at    timestamptz,
  CONSTRAINT unique_provider_event UNIQUE (provider, event_id)
);

CREATE INDEX idx_webhook_logs_status ON webhook_logs (provider, status, created_at);
```

## Signature Verification by Provider

```ts
// Stripe
const event = await stripe.webhooks.constructEventAsync(
  rawBody, req.headers.get('stripe-signature')!, WEBHOOK_SECRET
);

// Resend (Svix)
const wh = new Webhook(RESEND_WEBHOOK_SECRET);
wh.verify(rawBody, {
  'svix-id': req.headers.get('svix-id')!,
  'svix-timestamp': req.headers.get('svix-timestamp')!,
  'svix-signature': req.headers.get('svix-signature')!,
});
```

## Response Codes That Providers Understand

| Your response | What the provider does |
|--------------|----------------------|
| **200** | Success. Stops retrying. |
| **400** | Bad request. Most providers stop retrying. |
| **401/403** | Auth failed. Provider may alert you. |
| **500** | Server error. Provider RETRIES. |
| **Timeout** | Provider RETRIES. Keep handler < 10s. |

> **Key rule:** Return 200 for duplicate events (already processed). Returning 500 for a duplicate causes infinite retry loops.

## Debugging Webhook Failures

```
1. "Was it received?"     → Check if event_id exists in webhook_logs
2. "Was signature valid?" → Check if status = 'failed' with 'Invalid signature'
3. "What did we get?"     → Read request_body column
4. "What went wrong?"     → Read error_message column
5. "Is it a duplicate?"   → Check attempts column (> 1 = retry)
```

## Rules

- **Log every webhook** — webhook_logs table is mandatory for debugging
- **Verify signatures ALWAYS** — never process an unverified webhook
- **Return 200 for duplicates** — prevents infinite retry loops
- **Return 500 only for real failures** — so the provider retries
- **Keep handlers fast (< 10s)** — offload heavy work to background jobs
- **Dead letter review weekly** — check failed webhooks, fix bugs, reprocess
- **Sanitize logs** — don't store credit card numbers or PII in request_body
- See also: `payment-security` for Stripe-specific price validation and mandatory tests
- See also: `edge-function-design` for Edge Function patterns
- See also: `idempotency-and-dedup` for general duplicate prevention
