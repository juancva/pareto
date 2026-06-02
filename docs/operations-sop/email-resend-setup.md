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

## Local email routing (Send Email Hook active)

As of ADR-0126, all email (GoTrue auth emails AND the welcome email) is controlled by the `LOCAL_EMAIL_CAPTURE` env var.

### How the Send Email Hook routes email

The `send-email-hook` Deno Edge Function intercepts every GoTrue auth email (signup confirmation, magic link, password reset, email change, reauthentication) before delivery. Both it and the app-side welcome email (Route Handler) respect the same `LOCAL_EMAIL_CAPTURE` switch:

| `LOCAL_EMAIL_CAPTURE` | GoTrue auth emails | Welcome email |
|---|---|---|
| `true` | Mailpit at `http://127.0.0.1:54324` (captured, viewable in browser) | Mailpit (or dev-console fallback if `RESEND_API_KEY` unset) |
| unset / `false` | Resend (real delivery) | Resend (real delivery) |

**Human developer (real inbox):** set `LOCAL_EMAIL_CAPTURE=false` (or leave unset) in `.env.local` and `supabase/functions/.env` with a valid `RESEND_API_KEY`.

**AI agent / automated test:** set `LOCAL_EMAIL_CAPTURE=true`; all email is captured at `http://127.0.0.1:54324` via the Mailpit API (`GET /api/v1/messages`). Zero real email quota consumed.

### Setting the hook secret

`supabase/functions/.env` must include `SEND_EMAIL_HOOK_SECRET=v1,whsec_<base64>`. This is the shared HMAC secret between GoTrue and the hook function. Generate with:

```bash
echo "v1,whsec_$(openssl rand -base64 32)"
```

`supabase/config.toml` references it as `secrets = "env(SEND_EMAIL_HOOK_SECRET)"` under `[auth.hook.send_email]`.

### Env sourcing (important)

The Supabase bundled edge runtime reads function env from the **shell at `supabase start` time**. `scripts/dev-start.sh` sources `supabase/functions/.env` before calling `supabase start`. If you change `supabase/functions/.env` manually, run `supabase stop && supabase start` (not just `docker restart`) to pick up the new values.

See `docs/operations-sop/auth-rate-limits.md` for the full `LOCAL_EMAIL_CAPTURE` switch behavior and cross-references.
See `docs/decisions/0126-send-email-hook-migration.md` for the full architecture and production rollout steps.

---

## Limits, restrictions & troubleshooting

The exhaustive, source-cited reference lives in [`../integrations/email-resend.md`](../integrations/email-resend.md). Shortlist most relevant to setup/operations:

- **Free plan:** 100 emails/day, 3,000/month, 1 verified domain, 30-day log retention ([resend.com/pricing](https://resend.com/pricing)).
- **API rate limit:** 5 req/s per team. Over the limit returns HTTP 429 with `rate_limit_exceeded` + `retry-after` headers ([api-reference/rate-limit](https://resend.com/docs/api-reference/rate-limit.md)).
- **Domain not verified yet?** You can only send to the Resend account-owner's email until DNS is verified. Sends to other addresses return 200 and go nowhere visible ([llms-full](https://resend.com/docs/llms-full.txt)). Resend does NOT call this "sandbox" or "test mode"; do not search for those terms.
- **Default sender for the first smoke:** `onboarding@resend.dev` works without any domain setup, but only to the account-owner address.
- **Test addresses (for automated bounce/complaint scenarios):** `delivered@resend.dev`, `bounced@resend.dev`, `complained@resend.dev`, `suppressed@resend.dev` ([send-test-emails](https://resend.com/docs/dashboard/emails/send-test-emails.md)).
- **Supabase rate limit (independent of Resend):** `max_frequency` in `supabase/config.toml` (default 60s between auth emails to the SAME address). The second request inside the window returns HTTP 200 but sends no email.
- **First email to a new inbox usually lands in spam** (the sending domain is new to the recipient's mail server). Mark "Not spam" once.
- **Dashboard for delivery status:** [resend.com/emails](https://resend.com/emails). Free-plan log retention is 30 days.

---

## Welcome email: production delivery gap (deferred follow-up)

The welcome-email flow is COMPLETE and robust as of 2026-05-26. It is NOT new code work; the only remaining step is production env configuration.

**What is already done (do NOT rebuild):**

- `POST /api/auth/post-signup-email` (the welcome trigger) does: auth via `getUser`, idempotency (`has_welcome_email` pre-check + a unique index + the `log_email` 23505 guard), rate limiting, CORS, and honors the dynamic admin toggle `get_notification_flag('email_welcome_enabled')` (fail-open).
- `lib/email/index.ts` routes through Resend when `RESEND_API_KEY` is set, otherwise the dev-fallback logs to the console.
- Fired client-side from `sign-up-form.tsx` (the `if (data.session)` branch) under the zero-friction default.
- E2E coverage asserts the welcome row via the `has_welcome_email` RPC (`signup-direct-entry.spec.ts`). Note: locally the welcome does NOT reach Mailpit because the dev-fallback (console) is used while `RESEND_API_KEY` is unset.

**The ONLY gap (production):**

1. Set `RESEND_API_KEY` + `RESEND_FROM_EMAIL` in the production environment (Vercel project env vars).
2. Enable the `[auth.email.smtp]` section / Supabase Dashboard Custom SMTP per the section above (so GoTrue auth emails also use Resend in prod).
3. Smoke-test real delivery: sign up a throwaway address and confirm the welcome email arrives via Resend.

This is config + a delivery smoke test, not code. Deferred to the project owner (needs the production Resend secrets).

---

## References

- Resend docs: https://resend.com/docs
- React Email (templates): `/resend` skill, `react-email` skill
- Pareto email Edge Function: `docs/features/email.md` (when shipped)
