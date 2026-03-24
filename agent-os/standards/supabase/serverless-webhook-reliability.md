# Serverless Webhook Reliability

Return 200 to webhook providers BEFORE non-critical processing. Separate critical path (DB writes, status updates) from non-critical path (emails, analytics, cleanup). Design for transient unavailability: cold starts, container recycling, deploys, infrastructure blips.

Applies to: Supabase Edge Functions, Cloudflare Workers, AWS Lambda, Vercel Edge Functions.

## Pattern 1: Response-First (default for all webhooks)

Every webhook handler and edge function taking > 500ms should acknowledge fast and delegate heavy work.

```ts
// BAD: process everything inline, respond after all steps
Deno.serve(async (req) => {
  const event = await verifySignature(req);
  await updatePurchase(event);        // critical
  await captureStripeFee(event);      // 1-2s
  await clearCart(event);             // 200ms
  await sendBuyerEmail(event);       // 2-3s
  await sendSellerEmails(event);     // 2-3s per seller
  return new Response('ok', { status: 200 });  // 6-10s later!
});

// GOOD: acknowledge fast, delegate heavy work
Deno.serve(async (req) => {
  const event = await verifySignature(req);
  await updatePurchase(event);        // critical, ~200ms

  // Respond 200 IMMEDIATELY (provider stops retrying)
  const response = new Response(JSON.stringify({ received: true }), { status: 200 });

  // Delegate non-critical work to separate function
  try {
    await supabase.functions.invoke('process-async', {
      body: { purchaseId: event.metadata.purchase_id }
    });
  } catch {
    await logWarn('webhook', 'Async processing deferred to reconciliation', { purchaseId });
  }

  return response;
});
```

**What goes in each phase:**

| Phase 1 (before 200) | Phase 2 (async, separate function) |
|---|---|
| Signature verification | Fee/commission capture |
| Event deduplication | Cart/session cleanup |
| Amount/currency verification | Email notifications |
| Status update (DB write) | Analytics/logging |
| Access grant/revoke | Audit trail enrichment |

## Pattern 2: Cold Start Mitigation

Reduce initialization overhead for serverless functions.

```ts
// BAD: create new client per request
Deno.serve(async (req) => {
  const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);  // ~3ms per request
  const supabase = createClient(url, key);                         // ~5ms per request
});

// GOOD: singleton at module scope
const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

Deno.serve(async (req) => {
  // Reuse module-level clients
});
```

- **Module-level singletons** for Stripe, Supabase clients (not per-request)
- **Lazy init** for optional SDKs (Sentry, analytics): initialize on first error, not at import
- **Keep-warm cron** for critical endpoints: ping every 5 minutes via Supabase Dashboard schedule

## Pattern 3: Webhook Queue (highest criticality)

For payment-critical flows where even response-first isn't enough.

```ts
// Edge function ONLY does: verify + queue + acknowledge
Deno.serve(async (req) => {
  const event = await verifySignature(req);

  // INSERT into queue table (the only DB write)
  await supabase.from('webhook_queue').insert({
    provider: 'stripe',
    event_id: event.id,
    event_type: event.type,
    payload: event,
    status: 'pending'
  });

  return new Response('ok', { status: 200 });  // ~100ms total
});

// Separate processor (cron every 30s) picks up and processes
```

Use only when: payment processing, access grants, financial mutations.

## Pattern 4: Reconciliation (safety net)

Catches ALL failure modes: cold starts, crashes, retry exhaustion, bugs.

```ts
// Cron every 15 minutes: find orphaned records
const stale = await supabase.rpc('get_stale_pending_purchases');

for (const purchase of stale) {
  const pi = await stripe.paymentIntents.retrieve(purchase.stripe_payment_intent_id);

  if (pi.status === 'succeeded') {
    await completePurchase(purchase.id);  // idempotent
    await logInfo('reconcile', `Reconciled purchase ${purchase.id} after ${delayMinutes}min`);
  }

  if (delayMinutes > 60) {
    await logError('reconcile', `Purchase stuck > 1 hour`, { purchaseId: purchase.id });
    // Triggers Sentry alert
  }
}
```

## Provider Timeout Reference

| Provider | Timeout | Retries | Max Duration |
|----------|---------|---------|-------------|
| Stripe | 20s | 16 | 72 hours |
| Resend | 15s | varies | varies |
| Clerk | 30s | varies | varies |
| Generic | 10-30s | 3-5 | hours to days |

## Decision Matrix

```
Edge function < 500ms?           --> No changes needed
Edge function 500ms - 2s?        --> Response-first pattern
Edge function > 2s?              --> Response-first + async function
Flow handles money/access?       --> Add reconciliation cron
Flow is payment-critical?        --> Consider webhook queue pattern
```

## Rules

- **Response-first by default** for ALL webhook handlers and edge functions > 500ms
- **Critical path only before 200**: signature, dedup, amount verification, status update
- **Non-critical work in separate function**: emails, fees, cleanup, analytics
- **Reconciliation cron for money flows**: find orphaned records, cross-reference with provider API
- **Idempotent handlers required**: reconciliation replays events, must be safe to run twice
- **Alert on reconciled items > 1 hour**: something is wrong if reconciliation catches stale records
- **Module-level singletons**: Stripe, Supabase clients at module scope, not per-request
- **Lazy init for optional SDKs**: Sentry, analytics on first use, not at import
- See also: `supabase/webhook-handling` for signature verification and dedup
- See also: `supabase/edge-function-design` for stateless/idempotent patterns
- See also: `supabase/background-jobs-async` for async processing patterns
- See also: `supabase/response-envelope` for response format
