# Stripe Integration Patterns

Server-side first. Never trust the client. Checkout Sessions over Payment Intents.

> **Analogía:** Stripe es como un cajero de banco — tú (el server) le dices al cajero cuánto cobrar y a quién. Nunca dejas que el cliente le diga al cajero cuánto cobrar.

## Architecture: Server-First

```
Frontend (browser)           Server (Edge Function / RPC)      Stripe
─────────────────           ────────────────────────────      ──────
Click "Buy" ──────────────▶ Create Checkout Session ─────────▶ Stripe creates session
                            (price from DB, not from client)
Redirect to Stripe URL ◀──── Return session.url
User pays on Stripe ─────────────────────────────────────────▶ Payment processed
                            Webhook receives event ◀──────────── checkout.session.completed
                            Update DB (order, access, etc.)
```

## Key Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Payment API | **Checkout Sessions** (not Payment Intents) | Handles UI, 3D Secure, tax, receipts automatically |
| Checkout mode | **Embedded** (`ui_mode: 'embedded'`) for React/Next.js | User stays on your site. Redirect for simpler cases |
| Tax | **`automatic_tax: { enabled: true }`** always | Stripe handles rates and compliance per jurisdiction |
| Billing management | **Customer Portal** (Stripe-hosted) | Don't build your own subscription management UI |
| Webhook verification | **`constructEventAsync`** (not `constructEvent`) | Required for Deno/Edge Functions (async runtimes) |
| API keys | **Restricted keys** (`rk_*`) per service | Full `sk_*` only where absolutely necessary |
| Connect accounts | **`controller` properties** (not `type: 'express'`) | Current pattern — granular control over dashboard, fees, losses |

## Checkout Session Essentials

```ts
const session = await stripe.checkout.sessions.create({
  mode: 'payment',              // 'payment' | 'subscription' | 'setup'
  ui_mode: 'embedded',          // Or omit for redirect mode
  line_items: [{ price: priceId, quantity: 1 }],  // priceId from DB, NEVER from frontend
  automatic_tax: { enabled: true },
  metadata: { user_id: userId, product_id: productId },  // Critical: your DB link
  return_url: `${origin}/checkout/return?session_id={CHECKOUT_SESSION_ID}`,
});
```

> **Amounts are in CENTS.** $29.00 = `2900`. Always attach `metadata` with `user_id` — it's the ONLY link between Stripe webhooks and your DB.

## Webhook Events to Handle

| Event | Your action |
|-------|-------------|
| `checkout.session.completed` | Grant access, create order |
| `invoice.payment_succeeded` | Extend subscription access |
| `invoice.payment_failed` | Notify user, start grace period |
| `customer.subscription.deleted` | Revoke access after period ends |
| `charge.refunded` | Revoke access, update order |
| `account.updated` (Connect) | Update seller onboarding status |

See `webhook-handling` for the generic handler pattern and `payment-security` for verification + idempotency.

## Stripe Connect (Marketplaces)

### Account Creation

```ts
const account = await stripe.accounts.create({
  controller: {
    losses: { payments: 'application' },
    fees: { payer: 'application' },
    stripe_dashboard: { type: 'express' },
    requirement_collection: 'stripe_hosted',
  },
  capabilities: { transfers: { requested: true }, card_payments: { requested: true } },
  country: 'US',
  email: seller.email,
  metadata: { user_id: seller.id },
});
```

### Connect Charge Types

| Charge type | Who is merchant | Best for |
|-------------|-----------------|----------|
| **Direct** (with `stripeAccount` header) | Seller | Marketplaces where sellers own the relationship |
| **Destination** (with `transfer_data`) | Platform | Platforms that control pricing |

## Connect: Charge Model Gotcha

Usar `on_behalf_of: seller` + `transfer_data.destination: seller` (misma cuenta) funciona, pero genera dashboard confuso. Evitar en proyectos nuevos.

**BAD — confuso:**
```ts
payment_intent_data: {
  on_behalf_of: sellerStripeAccountId,       // ← misma cuenta que destination
  application_fee_amount: Math.round(fee * 100),
  transfer_data: { destination: sellerStripeAccountId },
}
// Dashboard: Transfer $10 bruto + $2 fee deducido SEPARADO del balance del seller
// Seller net: $8 ✅ — pero difícil de auditar
```

**GOOD — pure destination charge (recomendado):**
```ts
payment_intent_data: {
  application_fee_amount: Math.round(fee * 100),
  transfer_data: { destination: sellerStripeAccountId },
  // Sin on_behalf_of
}
// Dashboard: Transfer $8 neto directamente → claro y auditable
```

> **Regla:** Al usar `application_fee_amount` con Stripe Connect, NO combinar `on_behalf_of` + `transfer_data.destination` misma cuenta. Usar pure destination charge.

## Rules

- **Checkout Sessions first** — not Payment Intents (unless custom UI is mandatory)
- **Embedded Checkout for React/Next.js** — `ui_mode: 'embedded'`
- **Server-side only** — never create sessions from browser
- **Prices from DB** — never accept amounts from frontend (see `payment-security`)
- **`automatic_tax: { enabled: true }`** — on every Checkout Session
- **Metadata on everything** — `user_id` on Sessions, Customers, Subscriptions
- **Amounts in cents** — $29 = `2900`
- **Test keys for dev/staging** — `sk_test_*` only. `sk_live_*` only in production
- **Restricted keys** — `rk_*` per service, never full `sk_*` for MCP/AI tools
- **`constructEventAsync`** — async verification in Deno/Edge Functions
- **Connect: `controller` properties** — not legacy `type: 'express'`
- See also: `payment-security` for webhook verification + idempotency + mandatory tests
- See also: `webhook-handling` for generic handler pattern
