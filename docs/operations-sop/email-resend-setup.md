---
TITLE: Email Setup with Resend
AI_CONTEXT: Load when setting up transactional email for a Pareto fork, configuring Resend domains, or troubleshooting email deliverability.
DEPENDENCIES:
  - ../integrations/
TECH: [resend, email]
---

# Email Setup with Resend

Step-by-step SOP for configuring transactional email on a new Pareto fork using Resend.

**Automation:** If you are using Claude Code, run `/resend-setup` instead of following this guide manually. The skill does all the API calls and adds DNS records automatically via `vercel dns add` (if domain is on Vercel). No manual DNS step needed.

---

## Why Resend

- Developer-first API (clean SDK, great DX)
- Free tier: 3,000 emails/month, 100/day
- Built-in SPF/DKIM/DMARC setup
- Webhooks for bounces, opens, delivery events

---

## Domain Strategy

Always use a **subdomain** for email, not the root domain.

| Setup           | Recommendation                                 |
| --------------- | ---------------------------------------------- |
| Root domain     | `myapp.com` — for the web app only             |
| Email subdomain | `mail.myapp.com` — for all transactional email |

**Why:** Email reputation is separate from web reputation. If transactional emails get flagged as spam (e.g., during early testing), the root domain is not affected. This also keeps DNS cleaner.

---

## Prerequisites

- Domain purchased and DNS managed (Vercel, Cloudflare, etc.)
- Resend account at [resend.com](https://resend.com)

---

## Step 1: Add domain in Resend

1. Go to **Resend > Domains > Add Domain**
2. Enter `mail.yourdomain.com` (not the root domain)
3. Resend shows a table of DNS records to add

---

## Step 2: Add DNS records

For each record Resend shows, add it in your DNS provider.

Typical records (exact values come from Resend):

| Type | Name                     | Value                                   | TTL  |
| ---- | ------------------------ | --------------------------------------- | ---- |
| TXT  | `resend._domainkey.mail` | DKIM public key                         | Auto |
| MX   | `send.mail`              | `feedback-smtp.us-east-1.amazonses.com` | 60   |
| TXT  | `send.mail`              | `v=spf1 include:amazonses.com ~all`     | 60   |

**Vercel DNS (CLI):** `vercel dns add <domain> <name> <type> "<value>" [priority]`
**Vercel DNS (dashboard):** Dashboard > Domains > select domain > DNS Records > Add.

---

## Step 3: Verify domain in Resend

1. Go back to **Resend > Domains > your domain**
2. Click **Verify DNS Records**
3. Wait for all records to show green

DNS propagation: usually 5-30 minutes. Can take up to 2 hours.

---

## Step 4: Create API key

1. **Resend > API Keys > Create API Key**
2. Name: `{project-name}-prod`
3. Permission: **Sending access** (least privilege) or Full access if you need domain management
4. Copy the key (shown only once)

---

## Step 5: Configure the project

Add to `.env.local`:

```
RESEND_API_KEY=re_xxxxxxxxxxxx
RESEND_FROM_EMAIL=no-reply@mail.yourdomain.com
RESEND_FROM_NAME=YourAppName
```

Add to Vercel environment variables (Settings > Environment Variables) for production.

---

## Step 6: Install the SDK

```bash
pnpm add resend
```

---

## Step 7: Test

Send a test email using the Resend dashboard (Domains > Send Test Email) or via the API:

```bash
curl -X POST 'https://api.resend.com/emails' \
  -H 'Authorization: Bearer $RESEND_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
    "from": "YourApp <no-reply@mail.yourdomain.com>",
    "to": "your-personal@email.com",
    "subject": "Test email",
    "html": "<p>Setup complete.</p>"
  }'
```

---

## Troubleshooting

| Symptom                    | Cause              | Fix                                                                                  |
| -------------------------- | ------------------ | ------------------------------------------------------------------------------------ |
| Domain stuck "not_started" | DNS not propagated | Wait 30 min, click Verify again                                                      |
| DKIM fails but SPF passes  | Wrong DKIM name    | Check that name includes `.mail` suffix (e.g., `resend._domainkey.mail`)             |
| Emails going to spam       | Missing DMARC      | Add TXT record: `_dmarc.mail` -> `v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com` |
| 401 on API calls           | Wrong key in env   | Verify `RESEND_API_KEY` in `.env.local` matches Resend dashboard                     |

---

## Step 8: Configure Supabase auth emails

Supabase auth emails (signup confirmation, password reset, magic link) are sent via SMTP. Pareto pre-configures this in `supabase/config.toml`.

**Update `supabase/config.toml`:**

```toml
[auth.email.smtp]
enabled = true
host = "smtp.resend.com"
port = 465
user = "resend"
pass = "env(RESEND_API_KEY)"
admin_email = "no-reply@mail.yourdomain.com"
sender_name = "YourAppName"
```

Replace `mail.yourdomain.com` with your verified Resend domain and `YourAppName` with your project name.

**Add `RESEND_API_KEY` to `.env.local`** (local dev):

```
RESEND_API_KEY=re_xxxxxxxxxxxx
```

**For production (Supabase Dashboard):**

1. Go to Supabase Dashboard > Authentication > SMTP Settings
2. Enable Custom SMTP
3. Fill in: host `smtp.resend.com`, port `465`, user `resend`, password = your Resend API key
4. Set sender email to `no-reply@mail.yourdomain.com` and sender name to your app name

After this, auth emails will route through Resend instead of Supabase's default email service.

---

## Local email routing (pre-Send-Email-Hook)

In local dev, two distinct email paths exist with different routing:

### GoTrue native emails (confirmation, magic link, password reset, email change)

GoTrue is the Supabase auth server. Its emails (signup confirmation, magic links, password resets, email-change notifications) route to **Mailpit** at `http://127.0.0.1:54324`.

This happens because SMTP is intentionally disabled in `supabase/config.toml` for local dev (the `[auth.email.smtp]` section is commented out). GoTrue falls back to the local inbucket service, which Mailpit serves. No extra configuration needed.

### Welcome email (app-side via Resend SDK)

The welcome email is sent by the Next.js app, not by GoTrue. It is triggered by a Route Handler that calls the Resend SDK directly after a user signs up.

Because it uses the Resend SDK (not GoTrue), it **bypasses Mailpit** and goes to the **real inbox**, even in local dev, as long as `RESEND_API_KEY` is set in `.env.local`.

During local development, either leave `RESEND_API_KEY` unset (the welcome email call will fail silently or error) or use a Resend test key pointing at a personal inbox.

### After Phase B (Send Email Hook)

The Send Email Hook will intercept GoTrue email sends at the Postgres level and route them through a unified handler. The env var `LOCAL_EMAIL_CAPTURE=true` will route all emails (GoTrue and app-side) to Mailpit, consuming zero real Resend quota during local development.

See `docs/operations-sop/auth-rate-limits.md` §5 for the full `LOCAL_EMAIL_CAPTURE` switch behavior.

---

## References

- Resend docs: https://resend.com/docs
- React Email (templates): `/resend` skill, `react-email` skill
- Pareto email Edge Function: `docs/features/email.md` (when shipped)
