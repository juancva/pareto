# RevenueCat Integration Patterns

Server-side verification is the only trusted source for entitlement checks. Never gate access on client-reported entitlements.

## Architecture

```
Mobile App (Expo)            Supabase Edge Function          RevenueCat
─────────────────            ──────────────────────          ──────────
Purchase via SDK ──────────▶ Webhook (event received)  ◀─── Event fired
                             Verify signature
                             Upsert subscriptions table
                             Entitlement check ◀──────────── Server API call
```

## Entitlement Schema

```sql
CREATE TABLE subscriptions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id            TEXT NOT NULL,
  entitlement_id        TEXT NOT NULL,
  status                TEXT NOT NULL CHECK (status IN ('active', 'expired', 'grace_period', 'paused', 'trial')),
  expires_at            TIMESTAMPTZ,
  original_purchase_date TIMESTAMPTZ NOT NULL,
  environment           TEXT NOT NULL CHECK (environment IN ('sandbox', 'production')),
  store                 TEXT NOT NULL CHECK (store IN ('app_store', 'play_store', 'stripe', 'promotional')),
  revenuecat_event_id   TEXT UNIQUE,  -- idempotency key
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: users read their own rows, service_role writes
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users_read_own" ON subscriptions FOR SELECT USING (auth.uid() = user_id);
```

## Webhook Handler (Edge Function)

```ts
// supabase/functions/revenuecat-webhook/index.ts
import { createHmac } from 'crypto'

const WEBHOOK_SECRET = Deno.env.get('REVENUECAT_WEBHOOK_SECRET')!

Deno.serve(async (req) => {
  // 1. Verify signature FIRST — reject before any processing
  const signature = req.headers.get('x-revenuecat-signature')
  const body = await req.text()
  const expected = createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex')
  if (signature !== expected) return new Response('Unauthorized', { status: 401 })

  const event = JSON.parse(body)
  const eventId = event.event?.id

  // 2. Idempotency — deduplicate by event_id
  const { data: existing } = await supabase
    .from('subscriptions')
    .select('id')
    .eq('revenuecat_event_id', eventId)
    .maybeSingle()
  if (existing) return new Response('OK', { status: 200 })  // already processed

  // 3. Upsert subscription record
  await supabase.from('subscriptions').upsert({
    user_id: event.event.app_user_id,
    product_id: event.event.product_id,
    entitlement_id: event.event.entitlement_ids?.[0],
    status: mapEventToStatus(event.event.type),
    expires_at: event.event.expiration_at_ms
      ? new Date(event.event.expiration_at_ms).toISOString()
      : null,
    original_purchase_date: new Date(event.event.original_purchase_date_ms).toISOString(),
    environment: event.event.environment.toLowerCase(),
    store: event.event.store.toLowerCase(),
    revenuecat_event_id: eventId,
  }, { onConflict: 'user_id,product_id' })

  return new Response('OK', { status: 200 })
})
```

## Access Control Rules

- **Never gate on client entitlements** — always query `subscriptions` table via RPC
- **Server-side check pattern:**

```ts
// RPC: check_active_entitlement(p_entitlement_id text) RETURNS boolean
const { data: hasAccess } = await supabase.rpc('check_active_entitlement', {
  p_entitlement_id: 'premium'
})
```

- **RLS must block** unauthenticated reads — no public subscription data

## Environment & Env Vars

| Variable | Location | Notes |
|----------|----------|-------|
| `EXPO_PUBLIC_REVENUECAT_API_KEY` | `apps/mobile/.env.local` | Public key for Purchases SDK init |
| `REVENUECAT_WEBHOOK_SECRET` | Supabase Vault / Edge Function secret | NEVER `EXPO_PUBLIC_*` |

## Dev Client Requirement

RevenueCat SDK uses native StoreKit/Billing APIs — incompatible with Expo Go. Requires a Dev Client build. Run `eas build --profile development` before testing purchases.

## Sandbox Testing

- Use RevenueCat sandbox environment (`EXPO_PUBLIC_REVENUECAT_API_KEY` = sandbox key)
- Test with Apple Sandbox / Google Play test accounts — never real payment methods
- Webhook events from sandbox have `environment: "Sandbox"` — filter these out in production entitlement grants if needed

## Rules

- Signature verification is mandatory — reject without it
- Every webhook event must be deduped by `event_id`
- Access checks query the DB, never the SDK's cached entitlements
- `REVENUECAT_WEBHOOK_SECRET` lives in Supabase Vault, never in code
- Dev Client is required for any RevenueCat testing (not Expo Go)
- Sandbox keys never used in production builds
