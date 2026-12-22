# Integrations (Stripe, AI, email)

Mechanisms for Stripe payments, AI/LLM stack, transactional email (Resend), and RevenueCat IAP.

Siblings: `backend-layers.md` (where webhooks live), `mobile.md` (RevenueCat mobile context).
User-skill cross-ref: `fintech-principles.md` (money as integer, idempotency principle, append-only audit).

---

## Stripe

### Webhook: signature + replay prevention

```ts
// supabase/functions/stripe-webhook/index.ts
const sig = req.headers.get('stripe-signature')!
const body = await req.text()
// constructEventAsync required for Deno/Edge async runtime
let event: Stripe.Event
try {
  event = await stripe.webhooks.constructEventAsync(body, sig, WEBHOOK_SECRET)
} catch {
  return new Response('Bad signature', { status: 400 })
}
// Deduplicate before any side-effect
const { data: seen } = await supabase
  .from('stripe_events').select('id').eq('stripe_event_id', event.id).maybeSingle()
if (seen) return new Response('OK', { status: 200 })
await supabase.from('stripe_events').insert({ stripe_event_id: event.id })
// ... process event
```

⚠️ `constructEvent` (sync) throws in Deno. Use `constructEventAsync` always.

### Amount validation (server-side)

```ts
// BAD, client-supplied priceId is forgeable
// GOOD, load from DB, never accept amount from request body
const product = await supabase
  .from('products').select('stripe_price_id').eq('id', productId).single()
await stripe.checkout.sessions.create({
  line_items: [{ price: product.data.stripe_price_id, quantity: 1 }],
  metadata: { user_id: userId },  // ONLY Stripe->DB link inside webhooks
  automatic_tax: { enabled: true },
  mode: 'payment',
  ui_mode: 'embedded',
})
```

Money amounts in cents (`$29.00 = 2900`). Integer rule: `fintech-principles.md`.

### Idempotency keys + Connect charge model

Always pass `{ idempotencyKey: \`pi_${orderId}_${userId}\` }` as the second arg to Stripe mutations. WHY: retries are inevitable; no key = double charge.

Connect: use pure destination charge, do NOT combine `on_behalf_of` + `transfer_data.destination` pointing to the same account (ambiguous dashboard, hard to audit).

```ts
// GOOD
payment_intent_data: {
  application_fee_amount: feeInCents,
  transfer_data: { destination: sellerStripeAccountId },
  // no on_behalf_of
}
```

### Rules

- Checkout Sessions over Payment Intents; `ui_mode: 'embedded'` for React/Next.js.
- `sk_test_*` dev/staging only; `sk_live_*` production only.
- Restricted keys (`rk_*`) per service; never full `sk_*` to MCP/AI agents.
- Connect accounts: `controller` properties, not legacy `type: 'express'`.
- Keys from env vars, see `apps/web/.env.example`; never copy values here.
- Cross-ref: `backend-layers.md` (Edge Function, not Route Handler, for webhooks).
- AGENTS.md anchor: "Stripe webhooks: verify signature, prevent replay, validate amount."

---

## AI Provider (binding decision)

Three components that COMPOSE, not alternatives:

| Layer | Choice | Role |
|---|---|---|
| **Library** | Vercel AI SDK (`ai` package) | Streaming, tool calls, `useChat`/`useCompletion` React hooks |
| **Gateway** | OpenRouter (`@openrouter/ai-sdk-provider`) | Default provider; routes to any model; no lock-in |
| **Default model** | Latest Claude (e.g. `claude-sonnet-4-5`) | Set in `platform_settings`; admin-changeable without deploy |

✅ `gpt-4o-mini` as a hardcoded default (or fallback) is **dead**. Both tiers route through OpenRouter to a Claude model; do not carry the OpenAI default forward.

### Provider factory

```ts
// apps/web/lib/ai/provider.ts
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { customProvider } from 'ai'

export function createAIProvider(settings: AppSettings) {
  const openrouter = createOpenRouter({ apiKey: settings.openrouter_api_key })
  return customProvider({
    languageModels: {
      primary:  openrouter(settings.ai_model         ?? 'anthropic/claude-sonnet-4-5'),
      fallback: openrouter(settings.ai_fallback_model ?? 'anthropic/claude-haiku-4.5'),
    },
  })
}
```

`settings.ai_model` comes from `platform_settings` table, never hardcode at call sites.

### Call patterns

```ts
const { text }   = await generateText({ model: provider('primary'), prompt })
const result     = streamText({ model: provider('primary'), prompt })  // -> toDataStreamResponse()
const { object } = await generateObject({ model: provider('primary'), schema: z.object({...}), prompt })
```
### Token logging

Route via `logAnalytics()` / `system_logs` (ADR-0022), not a separate `events` table:

```ts
const { text, usage } = await generateText({ model: provider('primary'), prompt })
await logAnalytics({ event: 'ai.completion', metadata: { ...usage, model: settings.ai_model } })
```

---

## Transactional Email (Resend)

### Architecture

Auth flows (signup confirmation, recovery, magic link, invite, email change): use the **Send Email Hook**, Supabase Auth POSTs to the Edge Function; handler selects template by `email_action_type` and calls Resend. Never call `resend.emails.send()` directly from app code for auth flows.

Non-auth transactional email: call `sendEmail()` wrapper from an Edge Function or DB trigger.

### Provider-agnostic wrapper

```ts
// apps/web/lib/email/index.ts
interface SendEmailParams {
  to: string; subject: string; template: string
  data: Record<string, unknown>
  text?: string  // plain-text part, required (L3-02, ADR-0121)
}

export async function sendEmail(params: SendEmailParams) {
  const { data: result, error } = await resend.emails.send({
    from: EMAIL_FROM, to: [params.to], subject: params.subject,
    react: getTemplate(params.template, params.data), text: params.text,
  })
  await supabase.from('email_logs').insert({
    ...params, provider_id: result?.id, status: error ? 'failed' : 'sent',
  })
  return { success: !error, id: result?.id }
}
```

⚠️ ADR-0080: any `SendEmailParams` change lands in BOTH the Node adapter AND the Deno adapter (`supabase/functions/send-email/index.ts`) in the same PR. `text?` must be in both (ADR-0121).

### Welcome vs confirmation

Fire welcome from `email_confirmed_at` NULL -> NOT NULL UPDATE (DB trigger + `pg_net`). Never from INSERT (sends to bots/typos). Two functions, two triggers, two tones.

### Email template quality (4-layer checklist)

| Layer | Critical invariants |
|---|---|
| L1 rendering | Inline CSS only; no flex/grid; system font stack; VML buttons for Outlook |
| L2 content | Subject <=60 chars; one CTA; anti-enumeration copy on auth emails (L2-07 critical) |
| L3 deliverability | SPF/DKIM/DMARC day 1; plain-text part always; click-tracking OFF on auth emails (L3-03); `{{.ConfirmationURL}}` verbatim (L3-04) |
| L4 adapter parity | `SendEmailParams` in both adapters same PR (all checks critical, ADR-0080) |

⚠️ L3-03: Resend click-tracking rewrites hrefs, GoTrue one-time tokens break. Disable for all auth emails.
Email design system (EmailLayout, tokens, GoTrue bake pipeline): `email-design` skill.

### Deliverability rules

- SPF/DKIM/DMARC on day 1; verified custom domain required.
- Separate providers/domains for transactional vs marketing.
- Include `html` + `text` on every send; bounce -> `email_verified = false`; complaint -> `email_opt_out = true`.

---

## RevenueCat (Mobile IAP)

### Server-verification-only

```ts
// BAD, client SDK cache is spoofable
if ((await Purchases.getCustomerInfo()).entitlements.active['premium']) { ... }

// GOOD, query DB via RPC; RLS blocks unauthenticated reads
const { data: hasAccess } = await supabase.rpc('check_active_entitlement', {
  p_entitlement_id: 'premium',
})
```

### Webhook: signature + idempotency

Pattern: HMAC verify (`x-revenuecat-signature`) -> 401 on mismatch -> dedupe `event.id` against `revenuecat_event_id TEXT UNIQUE` column -> upsert `subscriptions` table.

Schema pointer: `subscriptions` table in migrations. RLS: users `SELECT` own rows; writes via `service_role` only.

- `REVENUECAT_WEBHOOK_SECRET` in Supabase Vault; NEVER `EXPO_PUBLIC_*`.
- Dev Client required (native StoreKit/Billing; Expo Go incompatible).
- Sandbox keys never used in production.

Full mobile context: `mobile.md`.
