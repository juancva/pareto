---
name: revenuecat-expo
description: "Use when setting up RevenueCat IAP and subscriptions in Expo with Supabase server-side verification and paywall UI. Also discoverable as: revenuecatexpo, revenuecat-expo-es, expo-iap, iap-expo."
version: 1.0.0
category: 1
---

## Role

You are an In-App Purchase Specialist. Set up RevenueCat with Expo, Supabase webhook sync, and paywall UI.

# RevenueCat + Expo Integration

## When NOT to Use

- Web-only app (no iOS/Android builds): RevenueCat requires native modules, not available in Expo Go or web
- Using Stripe for in-app purchases on web: use `/upgrade-stripe` instead
- The project already has RevenueCat configured: jump to Step 5 for webhook sync or Step 6 for paywall UI

## Gotchas

- **Client-side entitlement checks are NOT access control.** `checkEntitlement()` is a UX hint only. Always verify server-side via the Supabase `has_active_subscription` RPC. Skipping this allows bypassing paywalls by modifying local state.
- **Expo Go does NOT support RevenueCat.** `react-native-purchases` requires native modules. You MUST use Expo Dev Client or a production build. The install will not error in Expo Go but purchases will silently fail.
- **Webhook secret is server-only.** `REVENUECAT_WEBHOOK_SECRET` must NEVER use the `EXPO_PUBLIC_` prefix. If it does, it leaks to the client bundle and anyone can forge webhook events.
- **EAS Build required after SDK install.** Running `npx expo install react-native-purchases` without rebuilding the dev client means the native module is missing at runtime. Always rebuild after adding native deps.
- **Sandbox renewals are fast.** Monthly subscriptions renew every 5 minutes in Apple Sandbox. Tests that assume real billing intervals will behave unexpectedly.

## Prerequisites

- Expo Dev Client (RevenueCat SDK requires native modules; incompatible with Expo Go)
- EAS Build configured
- Supabase project with Edge Functions enabled

## Step 1: Install SDK

```bash
npx expo install react-native-purchases
```

Rebuild Dev Client after installing:
```bash
eas build -p ios --profile development
```

## Step 2: Configure API Keys

```bash
# apps/mobile/.env.local
EXPO_PUBLIC_REVENUECAT_API_KEY=appl_xxxxx  # iOS
# EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY=goog_xxxxx  # Android (when ready)
```

Never use `NEXT_PUBLIC_*` prefix in mobile. Never commit API keys.

Server-side (Edge Function `.env`):
```
REVENUECAT_WEBHOOK_SECRET=whsec_xxxxx  # Never EXPO_PUBLIC_
REVENUECAT_API_KEY_V1=sk_xxxxx         # For server-side receipt verification
```

## Step 3: Initialize SDK

```typescript
// apps/mobile/lib/revenuecat.ts
import Purchases from 'react-native-purchases'
import { Platform } from 'react-native'

export function initRevenueCat() {
  const apiKey = Platform.select({
    ios: process.env.EXPO_PUBLIC_REVENUECAT_API_KEY,
    android: process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_API_KEY,
  })

  if (!apiKey) throw new Error('RevenueCat API key missing')

  Purchases.configure({ apiKey })
}

// Call in app/_layout.tsx useEffect, after auth state is resolved
export async function identifyUser(userId: string) {
  await Purchases.logIn(userId)
}

export async function logoutRevenueCat() {
  await Purchases.logOut()
}
```

## Step 4: Entitlements and Offerings

Configure in RevenueCat Dashboard:
- **Products**: map to App Store Connect / Google Play Console products
- **Entitlements**: logical access levels (e.g., `pro`, `premium`)
- **Offerings**: groups of packages shown to users (e.g., `default` offering with monthly + annual)

```typescript
// Fetch offerings for paywall
export async function getOfferings() {
  const offerings = await Purchases.getOfferings()
  return offerings.current // The "default" offering
}

// Purchase a package
export async function purchasePackage(pkg: PurchasesPackage) {
  const { customerInfo } = await Purchases.purchasePackage(pkg)
  return customerInfo
}

// Check entitlements (UX HINT ONLY, not access control)
export async function checkEntitlement(entitlementId: string): Promise<boolean> {
  const customerInfo = await Purchases.getCustomerInfo()
  return customerInfo.entitlements.active[entitlementId] !== undefined
}
```

**CRITICAL: Client-side entitlement checks are UX hints only.** Never use them for access control. Server-side verification via webhook sync is the source of truth.

## Step 5: Supabase Sync (Server-Side Verification)

### 5.1 Database Table

```sql
-- supabase/migrations/YYYYMMDDHHMMSS_create_subscriptions.sql
CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rc_customer_id text NOT NULL,
  product_id text NOT NULL,
  entitlement_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'expired', 'cancelled', 'billing_retry', 'paused', 'grace_period')),
  store text NOT NULL CHECK (store IN ('app_store', 'play_store', 'stripe', 'promotional')),
  environment text NOT NULL CHECK (environment IN ('sandbox', 'production')),
  expires_at timestamptz,
  original_purchase_date timestamptz,
  event_id text UNIQUE NOT NULL, -- idempotency: dedup by RC event ID
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id)
);

CREATE INDEX idx_subscriptions_user_status ON subscriptions(user_id, status);
CREATE INDEX idx_subscriptions_rc_customer ON subscriptions(rc_customer_id);
```

### 5.2 Webhook Edge Function

```typescript
// supabase/functions/revenuecat-webhook/index.ts
import { createClient } from '@supabase/supabase-js'

const WEBHOOK_SECRET = Deno.env.get('REVENUECAT_WEBHOOK_SECRET')!

Deno.serve(async (req) => {
  // 1. Verify signature
  const authHeader = req.headers.get('Authorization')
  if (authHeader !== `Bearer ${WEBHOOK_SECRET}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  // 2. Parse event
  const event = await req.json()
  const { type, event: eventData } = event

  // 3. Response-first pattern: return 200 before heavy processing
  // RevenueCat retries on non-2xx; acknowledge fast
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // 4. Idempotency: skip if event_id already processed
  const eventId = eventData.id
  const { data: existing } = await supabase
    .from('subscriptions')
    .select('id')
    .eq('event_id', eventId)
    .maybeSingle()

  if (existing) {
    return Response.json({ data: null, error: null }) // Already processed
  }

  // 5. Map RC event to subscription record
  const rcAppUserId = eventData.app_user_id
  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('rc_customer_id', rcAppUserId)
    .single()

  if (!profile) {
    console.error(`No profile for RC user: ${rcAppUserId}`)
    return Response.json({ data: null, error: 'User not found' }, { status: 200 })
  }

  // 6. Upsert subscription
  await supabase.from('subscriptions').upsert({
    user_id: profile.id,
    rc_customer_id: rcAppUserId,
    product_id: eventData.product_id,
    entitlement_id: eventData.entitlement_ids?.[0] ?? 'unknown',
    status: mapRCEventToStatus(type),
    store: eventData.store,
    environment: eventData.environment,
    expires_at: eventData.expiration_at_ms ? new Date(eventData.expiration_at_ms) : null,
    original_purchase_date: eventData.original_purchase_date_ms
      ? new Date(eventData.original_purchase_date_ms) : null,
    event_id: eventId,
  }, { onConflict: 'event_id' })

  return Response.json({ data: null, error: null })
})

function mapRCEventToStatus(type: string): string {
  const map: Record<string, string> = {
    INITIAL_PURCHASE: 'active',
    RENEWAL: 'active',
    CANCELLATION: 'cancelled',
    EXPIRATION: 'expired',
    BILLING_ISSUE: 'billing_retry',
    PRODUCT_CHANGE: 'active',
  }
  return map[type] ?? 'active'
}
```

### 5.3 RPC for Access Check (Server-Side)

```sql
CREATE OR REPLACE FUNCTION has_active_subscription(p_user_id uuid, p_entitlement text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE user_id = p_user_id
      AND entitlement_id = p_entitlement
      AND status = 'active'
      AND (expires_at IS NULL OR expires_at > now())
  );
$$;
```

## Step 6: Paywall UI

Use react-native-reusables components for the paywall. Keep it simple:

```typescript
// apps/mobile/components/paywall.tsx
import { View, Text, Pressable } from '@/tw'
import { getOfferings, purchasePackage } from '@/lib/revenuecat'

export function Paywall({ onPurchaseComplete }: { onPurchaseComplete: () => void }) {
  // Fetch offerings, display packages, handle purchase
  // Use react-native-reusables Card, Button components
  // Show price from package.product.priceString (localized)
}
```

## Step 7: Testing

- **Sandbox**: RevenueCat sandbox mode + Apple Sandbox Account (Settings > App Store > Sandbox Account)
- **Never** test with production API keys
- Sandbox subscriptions renew faster (monthly = 5 min in sandbox)
- Use RevenueCat Dashboard > Customers to verify events arrive

## Project Overrides (this template)

- **Supabase client**: use `@repo/db` (resolves to `client.native.ts` with expo-secure-store), not `@supabase/supabase-js` directly
- **Env vars**: `EXPO_PUBLIC_REVENUECAT_*` for mobile; `REVENUECAT_WEBHOOK_SECRET` for Edge Functions (no public prefix)
- **Observability**: wrap purchase events with `trackEvent('subscription_purchased', { product_id, price })` from `lib/observability/` (never PostHog directly)
- **Logging**: `logError()` in all catch blocks, `logAudit()` for subscription state changes (active, cancelled, expired)
- **Platform resolution**: if subscription checking code is shared between web (Stripe) and mobile (RevenueCat), use `.web.ts` / `.native.ts` split
- **Design system**: paywall UI uses react-native-reusables components (Card, Button, Text), not raw RN components
- **Standard**: `integrations/revenuecat-patterns` for full pattern reference
