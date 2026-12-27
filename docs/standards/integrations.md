# Integrations (Stripe, AI, email)

Mechanisms for transactional email (Resend, built), Stripe payments and the AI stack (both **not built**: rules for the day a fork adds them).

Siblings: `backend-layers.md` (where webhooks live).
User-skill cross-ref: `fintech-principles.md` (money as integer, idempotency principle, append-only audit).

---

## Stripe (not built)

The repo has no Stripe code, tables or functions. The files named below do not exist yet.

**Inviolable:** verify the webhook signature and prevent replay on every Stripe endpoint.

### Webhook: signature + replay prevention

```ts
// supabase/functions/stripe-webhook/index.ts
const sig = req.headers.get("stripe-signature")!;
const body = await req.text();
// constructEventAsync required for Deno/Edge async runtime
let event: Stripe.Event;
try {
  event = await stripe.webhooks.constructEventAsync(body, sig, WEBHOOK_SECRET);
} catch {
  return new Response("Bad signature", { status: 400 });
}
// Inserts into stripe_events (stripe_event_id unique, status 'pending') and returns the stored status
const { data: status, error } = await supabase.rpc("start_stripe_event", { p_event_id: event.id });
if (error) return new Response("Not stored", { status: 500 });
if (status === "processed") return new Response("OK", { status: 200 });

try {
  await processEvent(event);
} catch (err) {
  await markEvent(event.id, "failed");
  trackError("stripe event failed", { event_id: event.id, error: String(err) });
  return new Response("Failed", { status: 500 });
}
await markEvent(event.id, "processed");
return new Response("OK", { status: 200 });
```

Mark the event `processed` only after the work is done. A 500 makes Stripe send it again, and a `pending` or `failed` event is processed again; only a `processed` one is skipped. `markEvent` never changes a `processed` event, or a late failure would undo it. Two deliveries can overlap, so `processEvent` must be safe to run twice: do its writes in one RPC with unique keys.

⚠️ `constructEvent` (sync) throws in Deno. Use `constructEventAsync` always.

### Amount validation (server-side)

```ts
// BAD, client-supplied priceId is forgeable
// GOOD, load from DB, never accept amount from request body
const product = await supabase
  .from("products")
  .select("stripe_price_id")
  .eq("id", productId)
  .single();
await stripe.checkout.sessions.create({
  line_items: [{ price: product.data.stripe_price_id, quantity: 1 }],
  metadata: { user_id: userId }, // ONLY Stripe->DB link inside webhooks
  automatic_tax: { enabled: true },
  mode: "payment",
  ui_mode: "embedded_page",
});
```

Money amounts in cents (`$29.00 = 2900`). Integer rule: `fintech-principles.md`.

### Idempotency keys + Connect charge model

Always pass `{ idempotencyKey: \`pi_${orderId}_${userId}\` }` as the second arg to Stripe mutations. Retries are inevitable, and without a key each retry charges again.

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

- Checkout Sessions over Payment Intents; `ui_mode: "embedded_page"` for React/Next.js.
- `sk_test_*` dev/staging only; `sk_live_*` production only.
- Restricted keys (`rk_*`) per service; never full `sk_*` to MCP/AI agents.
- Connect accounts: `controller` properties, not legacy `type: 'express'`.
- Keys from env vars; never copy values here.
- Cross-ref: `backend-layers.md` (Edge Function, not Route Handler, for webhooks).

---

## AI provider (not built, binding decision)

The repo has no AI code. When a fork adds it, use this stack.

Three components that COMPOSE, not alternatives:

| Layer             | Choice                                     | Role                                                         |
| ----------------- | ------------------------------------------ | ------------------------------------------------------------ |
| **Library**       | Vercel AI SDK (`ai` package)               | Streaming, tool calls, `useChat`/`useCompletion` React hooks |
| **Gateway**       | OpenRouter (`@openrouter/ai-sdk-provider`) | Default provider; routes to any model; no lock-in            |
| **Default model** | Latest Claude (e.g. `claude-sonnet-4-5`)   | Set in `app_settings`; admin-changeable without deploy       |

✅ `gpt-4o-mini` as a hardcoded default (or fallback) is **dead**. Both tiers route through OpenRouter to a Claude model; do not carry the OpenAI default forward.

### Provider factory

```ts
// apps/web/lib/ai/provider.ts
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { customProvider } from "ai";

export function createAIProvider(settings: AppSettings) {
  const openrouter = createOpenRouter({ apiKey: settings.openrouter_api_key });
  return customProvider({
    languageModels: {
      primary: openrouter(settings.ai_model ?? "anthropic/claude-sonnet-4-5"),
      fallback: openrouter(settings.ai_fallback_model ?? "anthropic/claude-haiku-4.5"),
    },
  });
}
```

`settings.ai_model` comes from `app_settings` table, never hardcode at call sites.

### Call patterns

```ts
const { text }   = await generateText({ model: provider('primary'), prompt })
const result     = streamText({ model: provider('primary'), prompt })  // -> toDataStreamResponse()
const { object } = await generateObject({ model: provider('primary'), schema: z.object({...}), prompt })
```

---

## Transactional Email (Resend)

### Architecture

| Email                                                                                                                                | Path                                                   | Sender                                             |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | -------------------------------------------------- |
| Auth (signup confirmation, invitation, recovery, magic link, reauthentication, email change, notices of a changed email or password) | Supabase Auth calls the **Send Email Hook** (ADR-0126) | `supabase/functions/send-email-hook/`              |
| Welcome                                                                                                                              | The app asks for it when a sign-up is complete         | `supabase/functions/send-welcome-email/`           |
| Invitation to an organization                                                                                                        | The app asks for it when an Owner or Org Admin invites | `supabase/functions/send-organization-invitation/` |

Every email leaves through `supabase/functions/_shared/send-email-transport.ts`. The web app sends none.

`double_confirm_changes` is on in `supabase/config.toml`, because the current password of an email change is checked only in the browser: the link to the current address is what stops a stolen session from taking the account. An email change therefore sends two emails: Supabase Auth names the hashes backwards, so `token_hash_new` goes to the current address and `token_hash` to the new one. Supabase Auth asks for both links only while `enable_confirmations` is on too, as in production; with it off, as locally, both links arrive but the first one opened makes the change. With `double_confirm_changes` off, only the new address gets a link. A person who lost the old mailbox needs an admin to change the address. If one of the two fails the hook answers 502, and a retry within five minutes with the same hashes repeats only that one. Sign-up (ADR-0145) sends six digits that `create_sign_up_code` makes, reauthentication sends the ten of Supabase Auth, and neither has a link. To refuse an email with a reason that the person reads, the hook answers 200 with `{error: {http_code, message}}`: Supabase Auth relays only those two, and `toAppError()` finds the message.

The hook has a template for every action it accepts. For any other, such as the phone, identity or MFA notifications, it sends nothing, logs `no_template_for_action` and answers 422. Those notifications are off in `supabase/config.toml`; Supabase Auth completes the change even when the hook refuses one, so add the template before you turn one on.

`invite` has a template too: Supabase sends that one when you invite a user from its dashboard or `auth.admin.inviteUserByEmail`. There is no screen for it. After a user confirms an email change, Supabase Auth's own `email_changed` notification makes the hook write to the old address. An address changed by an admin does not trigger it. Its `password_changed` notification tells the person that their password was set or changed; the hook skips it in the hour after the email is confirmed, because a sign-up saves its password then. A retry can send that notice twice: nothing in it tells a retry from a second change, and a missed one is worse. There is no database trigger that sends email.

The app asks for the welcome email when the sign-up form signs the person in, at once or after the code, and when a session from an OAuth provider starts less than five minutes after its account was created. Both times come from Supabase Auth. A later sign-in asks for nothing.

`send-welcome-email` verifies the session like the storage functions do and writes only to that user, at the address Supabase Auth returns, once it is confirmed. It takes no parameters and prints no text the user wrote: anyone can sign up with another person's address, so a name in the email would carry a stranger's message. The app waits at most three seconds for it, and a failure is logged without stopping the signup. It sends nothing when `has_welcome_email` finds an earlier one or the `email_welcome_enabled` flag is off. Two requests at the same moment both pass that check, so each send carries the `Idempotency-Key` `welcome-email/<user id>`: for 24 hours Resend sends one email per key and ignores the rest.

`send-organization-invitation` creates the invitation as the caller, through `invite_to_organization()`, and writes to the invited address. It names the inviter by their confirmed address, not by the name they typed. The name of the organization is text a stranger can choose: it stays out of the subject, and its dots, slashes and at signs are broken so that no mail app turns it into a link. The code of the link goes only in the email, never in the answer or the logs. Real environments need email confirmation on (ADR-0144).

`email_logs` holds every email that was sent. The transport writes the row after the send, in the background, so Supabase Auth and the app do not wait for it: recipient, subject, template and provider id, never the body, a link or a token. A row that cannot be written is logged and changes nothing else. Auth emails carry no `user_id`, because Supabase Auth calls the hook before it commits the new user.

The hook's only authentication is the webhook signature with its time window, so `verify_jwt` is off for it. It remembers sent emails in memory, so a retry that lands on another instance can send twice; that is accepted. `email_logs` is append-only: the delivery events are in `email_events`.

**Logo.** `supabase/storage/app-assets/branding/email-logo.png`, served from a public bucket with a URL built from `SUPABASE_URL`. It is a file and not a setting, because the template has one brand per project. It must be a PNG: mail clients do not render SVG. Without a base URL the email shows the app name as text.

With `LOCAL_EMAIL_CAPTURE=true` the transport delivers to Mailpit instead of Resend. Never set it in production: users would receive nothing. With neither that flag nor `RESEND_API_KEY`, it returns `EMAIL_004` and logs it, so the failure is visible.

**Real recipients only in production.** The transport writes to the real recipient only when the function secret `ENV` is `production`. Anywhere else, an unset `ENV` included, it writes only to `EMAIL_REDIRECT_TO`, with a warning in the log each time, and without that address it returns `EMAIL_005` and logs it.

### Email template quality (3-layer checklist)

| Layer             | Critical invariants                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| L1 rendering      | Inline CSS only; no flex/grid; system font stack; VML buttons for Outlook                                                                   |
| L2 content        | Subject <=60 chars; one CTA; anti-enumeration copy on auth emails (L2-07 critical)                                                          |
| L3 deliverability | SPF/DKIM/DMARC day 1; plain-text part always; click-tracking OFF on auth emails (L3-03); one-time links reach the reader unmodified (L3-04) |

⚠️ L3-03: Resend click-tracking rewrites hrefs, GoTrue one-time tokens break. Disable for all auth emails.
How to compose a template (EmailLayout, tokens): `email-design` skill.

### Deliverability rules

- SPF/DKIM/DMARC on day 1; verified custom domain required.
- Separate providers/domains for transactional vs marketing.
- Include `html` + `text` on every send. Bounces and complaints arrive at `supabase/functions/resend-webhook/` and are stored in `email_events`; nothing acts on them yet. The row keeps the email id, the type and the time, never the rest of the event, which can carry links and addresses.
