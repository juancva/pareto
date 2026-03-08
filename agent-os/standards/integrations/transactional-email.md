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

## Rules

- **Transactional and marketing are separate** — different providers, different domains
- **React Email for templates** — type-safe, previewable, maintainable
- **Provider-agnostic interface** — `sendEmail()` wraps the provider (swap without rewriting)
- **Log every email** — email_logs table for debugging delivery issues
- **DNS records (SPF, DKIM, DMARC)** — set up on day 1 or emails go to spam
- **Custom domain required** — `noreply@myapp.com`, not `@resend.dev`
- **Handle bounces and complaints** — stop sending to bounced/complained addresses
- **Track webhooks** — delivery status via provider webhooks (see `webhook-handling`)
- **Test with preview** — `npx react-email dev` to preview templates before sending
- See also: `webhook-handling` for webhook logs and generic handling patterns
- See also: `data-privacy` for email retention and opt-out compliance
