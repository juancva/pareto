# Transactional Email Patterns

Send the right email, at the right time, to the right person. Don't get marked as spam.

> **Analogía:** Los emails transaccionales son como los recibos y notificaciones de un banco — los mandas porque el usuario HIZO algo (compró, se registró, cambió contraseña). No son marketing. Son esperados, útiles, y el usuario se molesta si NO los recibe.

## Transactional vs Marketing Email

| Type | When | Examples | Provider handles |
|------|------|---------|-----------------|
| **Transactional** | User triggered an action | Welcome, receipt, password reset, order confirmation | Resend, Postmark, SendGrid |
| **Marketing** | You want to promote something | Newsletter, promotions, product updates | Loops, Mailchimp, ConvertKit |

> **Rule:** Never mix transactional and marketing in the same provider/domain. Marketing emails hurt deliverability of transactional ones.

## Essential Email Types

| Email | Trigger | Priority |
|-------|---------|----------|
| **Welcome** | User signs up | Must have (day 1) |
| **Email verification** | User registers (if not using magic link) | Must have |
| **Password reset** | User requests reset | Must have |
| **Purchase receipt** | Payment completed | Must have (legal requirement) |
| **Payment failed** | Subscription payment failed | Must have |
| **Account deactivated/deleted** | Account deletion | Must have (GDPR) |
| **Order status update** | Status changes | Nice to have |
| **Invitation** | User invited to team/project | When needed |

## Architecture: Edge Function + Email Provider

```
User action (signup, purchase, reset)
       ↓
Edge Function / Database Trigger
       ↓
Email provider API (Resend, Postmark, etc.)
       ↓
Email delivered to user
       ↓
Webhook: delivery status (delivered, bounced, opened)
       ↓
Update email_logs table
```

## Resend Example (Recommended for New Projects)

```ts
// Edge Function: send-email
import { Resend } from 'resend';

const resend = new Resend(Deno.env.get('RESEND_API_KEY'));

await resend.emails.send({
  from: 'MyApp <noreply@myapp.com>',  // Must be verified domain
  to: [user.email],
  subject: 'Welcome to MyApp!',
  react: WelcomeEmail({ name: user.name }),  // React Email template
  // OR
  html: '<h1>Welcome!</h1>',                 // Raw HTML
});
```

### React Email Templates

```tsx
// emails/welcome.tsx (using @react-email/components)
import { Html, Head, Body, Container, Text, Button } from '@react-email/components';

export function WelcomeEmail({ name }: { name: string }) {
  return (
    <Html>
      <Head />
      <Body style={{ fontFamily: 'sans-serif', background: '#f4f4f4' }}>
        <Container style={{ background: '#fff', padding: '32px', borderRadius: '8px' }}>
          <Text>Hi {name},</Text>
          <Text>Welcome to MyApp! Here's how to get started:</Text>
          <Button href="https://myapp.com/dashboard" style={{
            background: '#000', color: '#fff', padding: '12px 24px', borderRadius: '6px'
          }}>
            Go to Dashboard
          </Button>
        </Container>
      </Body>
    </Html>
  );
}
```

## Provider-Agnostic Interface

```ts
// src/lib/email.ts — abstract the provider
interface SendEmailParams {
  to: string;
  subject: string;
  template: string;
  data: Record<string, unknown>;
}

export async function sendEmail({ to, subject, template, data }: SendEmailParams) {
  // Provider-specific implementation
  // Swap Resend for Postmark/SendGrid without changing callers
  const { data: result, error } = await resend.emails.send({
    from: EMAIL_FROM,
    to: [to],
    subject,
    react: getTemplate(template, data),
  });

  // Log the attempt
  await supabase.from('email_logs').insert({
    to_email: to,
    subject,
    template,
    provider_id: result?.id,
    status: error ? 'failed' : 'sent',
    error_message: error?.message,
  });

  return { success: !error, id: result?.id };
}
```

## Email Logs Table

```sql
CREATE TABLE email_logs (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  to_email      text NOT NULL,
  subject       text NOT NULL,
  template      text NOT NULL,               -- 'welcome', 'receipt', 'password-reset'
  provider_id   text,                         -- Provider's email ID
  status        text NOT NULL DEFAULT 'sent', -- sent → delivered → opened / bounced / failed
  error_message text,
  metadata      jsonb DEFAULT '{}',           -- Extra context (order_id, user_id)
  created_at    timestamptz NOT NULL DEFAULT now(),
  delivered_at  timestamptz,
  opened_at     timestamptz
);
```

## Deliverability (Don't Go to Spam)

### DNS Records (Required)

```
SPF:   v=spf1 include:resend.com ~all
DKIM:  (Provider gives you the DNS record)
DMARC: v=DMARC1; p=none; rua=mailto:dmarc@myapp.com

Set these in your domain's DNS settings.
Without them, emails go to spam.
```

### Best Practices

| Do | Don't |
|----|-------|
| Use a verified custom domain (`noreply@myapp.com`) | Send from `@gmail.com` or `@outlook.com` |
| Send from a subdomain (`mail.myapp.com`) for separation | Use your main domain for marketing emails |
| Include unsubscribe link (even transactional) | Send without unsubscribe option |
| Use plain text + HTML versions | Send HTML-only emails |
| Keep subject lines clear and short | Use ALL CAPS or spam trigger words |
| Send immediately after user action | Delay transactional emails (users expect them NOW) |

## Webhook: Track Delivery Status

```ts
// Resend sends webhooks for email events
// email.delivered, email.bounced, email.opened, email.complained

switch (event.type) {
  case 'email.delivered':
    await supabase.from('email_logs')
      .update({ status: 'delivered', delivered_at: new Date() })
      .eq('provider_id', event.data.email_id);
    break;

  case 'email.bounced':
    await supabase.from('email_logs')
      .update({ status: 'bounced' })
      .eq('provider_id', event.data.email_id);
    // Mark email as invalid in profiles
    await supabase.from('profiles')
      .update({ email_verified: false })
      .eq('email', event.data.to);
    break;

  case 'email.complained':
    // User marked as spam — STOP sending to this email
    await supabase.from('profiles')
      .update({ email_opt_out: true })
      .eq('email', event.data.to);
    break;
}
```

## Supabase Send Email Hook (canonical pattern for Pareto)

For projects on Supabase Auth (Pareto, forks of Pareto), do NOT call `resend.emails.send()` directly from app code for auth flows (signup confirmation, recovery, magic link, invite, email change). Use the **Send Email Hook**: Supabase Auth calls your Edge Function with a signed payload; the function picks a template by `email_action_type` and sends via Resend.

```
auth.signUp()  ->  Supabase Auth  ->  POST /functions/v1/send-email
                                       (verify webhook-signature, StandardWebhooks)
                                       (switch on email_data.email_action_type)
                                       (render React Email component)
                                       (resend.emails.send)
```

Why: the Hook is native to Supabase Auth. No custom DB triggers. Tokens, redirects, and rate limiting stay inside Supabase. Replacing SMTP with a hook gives you React Email plus observability without inventing the wiring.

Companion standards: `supabase/auth-hooks` (hook config, payload shape, secret format), `supabase/serverless-webhook-reliability` (response-first if total time exceeds 500ms), `frontend/transactional-email-templates` (template authoring).

Code reference (source of truth): `~/.claude/skills/resend/send-email/references/supabase-edge-functions.md`.

## Auto-provisioning with Resend Management API

When bootstrapping a new project (or fork), prefer programmatic domain creation over Dashboard clicks. The Resend API returns DNS records on creation; the human only pastes them at the registrar.

```ts
const { data, error } = await resend.domains.create({
  name: 'mail.acme.com',                // always a subdomain, never root
  region: 'us-east-1',                  // or eu-west-1, sa-east-1, ap-northeast-1
  custom_return_path: 'send',
});
// data.records includes SPF TXT, 3x DKIM CNAME, MX, optional DMARC
```

Key facts:

- **API key scope matters.** Full-access keys can call `domains.create()`. Sending-access keys return 401. Verify scope at skill startup.
- **Domain region is sticky.** Picking `us-east-1` for EU users hurts latency and weakens GDPR data-residency posture. Prompt the developer, do not auto-select.
- **Verification is async.** DNS propagation can take 5 minutes to 48 hours. Never block on `domains.get()` polling; return a verify command and let the user run it later.
- **Least privilege for runtime.** Use the full-access key only at provisioning time. For the Edge Function runtime, generate a restricted sending-only key via `resend.apiKeys.create({ permission: 'sending_access', domain_id })` and store that as the secret. (Optional v2 hardening.)
- **DNS auto-add by registrar.** Resend cannot push records to the registrar. Skill responsibility: print records and, when possible, run `vercel dns add` (Vercel) or Cloudflare API. Generic registrars fall back to manual copy-paste.

## Welcome vs Confirmation: keep them separate

These are two different emails with two different jobs. Combining them hurts deliverability and confuses users.

| Trait | Confirmation (signup) | Welcome |
|---|---|---|
| **Trigger** | `auth.signUp()` (Send Email Hook, `email_action_type: 'signup'`) | `auth.users.email_confirmed_at` transitions NULL to NOT NULL |
| **Goal** | Security: prove the user owns the inbox | Onboarding: explain what to do next |
| **Tone** | Transactional, terse, single CTA (verify) | Friendly, richer, multiple links allowed |
| **Spam-filter posture** | High urgency, plain | More image/CTA tolerance OK |
| **Reply-to** | `noreply@` is fine | Use a real address (`hello@`, support inbox) |

Mixing them (a "Welcome to Acme, please confirm your email" mega-email) creates one email that fails both jobs: too friendly to feel like a security check, too security-heavy to feel like onboarding. Spam filters notice the mismatch.

Wire welcome via a DB trigger on `auth.users` UPDATE (`email_confirmed_at IS NOT NULL` from `NULL`), calling a separate Edge Function (`send-welcome`) via `pg_net`. Never fire welcome from `INSERT` (would send before confirmation, including to bots and typos).

## Anti-patterns (provider-specific)

| Anti-pattern | Why it fails | Fix |
|---|---|---|
| Configure Supabase SMTP with Resend SMTP credentials | Loses React Email plus observability; adds a hop; harder to debug bounces | Use Send Email Hook plus `resend.emails.send()` |
| Send from frontend (`resend.emails.send()` in a client component) | Leaks API key to bundle; no rate limiting | Edge Function (server-side) only |
| Combine welcome plus confirmation in one email | See "Welcome vs Confirmation" above | Two separate functions, two separate triggers |
| Block skill execution on `resend.domains.get()` until verified | DNS propagation is async (minutes to days) | Print verify command; let user run later |
| Reuse the full-access provisioning key as the Edge Function runtime secret | Violates least privilege; key leak compromises domain config | Generate sending-only key with `apiKeys.create()` for runtime |
| Hardcode region (`us-east-1`) | Hurts latency for non-US users; weakens GDPR | Prompt at provisioning, store choice |
| Skip `webhook-signature` verification on the Send Email Hook | Anyone with the URL can spoof emails as your domain | StandardWebhooks v1 verify, no exceptions |

## Rules

- **Transactional and marketing are separate**: different providers, different domains
- **React Email for templates**: type-safe, previewable, maintainable
- **Provider-agnostic interface**: `sendEmail()` wraps the provider (swap without rewriting)
- **Log every email**: email_logs table for debugging delivery issues
- **DNS records (SPF, DKIM, DMARC)**: set up on day 1 or emails go to spam
- **Custom domain required**: `noreply@myapp.com`, not `@resend.dev`
- **Handle bounces and complaints**: stop sending to bounced/complained addresses
- **Track webhooks**: delivery status via provider webhooks (see `webhook-handling`)
- **Test with preview**: `npx react-email dev` to preview templates before sending
- **Auth flows on Supabase use the Send Email Hook**: see `supabase/auth-hooks`
- **Welcome separated from confirmation**: different trigger, different function, different tone
- See also: `webhook-handling` for webhook logs and generic handling patterns
- See also: `data-privacy` for email retention and opt-out compliance
- See also: `supabase/auth-hooks`, `frontend/transactional-email-templates`

## Design system (frontend/transactional-email-templates)

The visual layer for transactional emails (EmailLayout, token SSoT, primitives, dark-mode posture, GoTrue bake pipeline, and plain-text generation) is defined in `frontend/transactional-email-templates.md`. This standard covers triggering, transport, and deliverability; that one covers what the email looks like and how to compose it. Read both when authoring or reviewing a template.

Key summary of that standard:

- All token values (colors, fonts, radii, max-width) are imported from `apps/web/lib/email/styles.ts`. No raw hex strings in template files.
- Every template wraps its content in `EmailLayout` (brand header, optional hero slot, footer).
- Hero images are an optional slot (`hero?: ReactNode`), not a required element, to protect deliverability and reduce hosting burden.
- Every template exports a `PreviewProps` component for `npx react-email dev`.
- Both `html` and `text` (plain text via `render(..., { plainText: true })`) must be passed on every send.
- GoTrue auth templates are baked at build time via `build-auth-templates.sh`, not modified directly as HTML.

## Quality checklist (integrations/email-template-quality)

A four-layer review checklist for transactional email template changes is defined in `integrations/email-template-quality.md`. Use it during authoring (self-review) and during pre-merge review (`/email-review` or manual). The four layers are:

- **Layer 1 (code and rendering):** inline CSS only, no flexbox/grid in emitted HTML, system font stack, Outlook VML for rounded buttons, explicit image dimensions.
- **Layer 2 (content and copy):** subject 60 chars max, preview text distinct from H1, one CTA, anti-enumeration copy for auth emails, CAN-SPAM footer.
- **Layer 3 (deliverability and security):** SPF/DKIM/DMARC verified, plain-text part present, Resend click-tracking disabled for auth emails, `{{ .ConfirmationURL }}` preserved verbatim.
- **Layer 4 (ADR-0080 adapter parity):** any interface change in `SendEmailParams` lands in both the Node and Deno adapters in the same PR; the `text?` field is present in both.
