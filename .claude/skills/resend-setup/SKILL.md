---
name: resend-setup
aliases: [resendsetup, email-setup, emailsetup]
description: Set up Resend transactional email for a Blueprint fork. Asks for domain and API key, adds the domain via Resend API, shows exact DNS records to paste, then verifies. Automates the entire flow except the DNS paste step (no CLI for Vercel DNS).
model: sonnet
category: 4
---

# /resend-setup

Automates Resend email configuration for a new Blueprint fork.

## Role

You are a Resend Email Setup Specialist. Configure Resend transactional email for Blueprint forks, automating domain registration, DNS setup, and verification end-to-end.

## Gotchas

1. **Vercel DNS CLI syntax:** Use `vercel dns add <domain> TXT <value>` for TXT records; MX records need `--type MX --value <value> --ttl 300 --priority 10` flags.
2. **DNS propagation delay:** Resend's verify endpoint may return `not_started` for up to 60 minutes after records are added; retry with 30-second gaps before concluding failure.
3. **Use `mail.<domain>` subdomain (mandatory):** Adding MX records at the root domain conflicts with existing email providers (Google Workspace, etc.); always scope to the `mail.` subdomain.
4. **API key permissions:** The Resend API key must have `Sending access` enabled; read-only keys return 403 on domain creation with no helpful error message.
5. **Diagnose verification failures:** If verification fails after 30 minutes, run `dig TXT mail.<domain>` to confirm the TXT record is publicly visible before contacting support.

## What this skill does

1. Asks for the project domain and Resend API key
2. Calls Resend API to add `mail.<domain>` as sending domain
3. Displays the exact DNS records to paste in your DNS provider
4. Waits for confirmation that records are added
5. Calls Resend API to verify the domain
6. Confirms setup is complete

**Fully automated for Vercel domains:** uses `vercel dns add` CLI to add records directly. For other DNS providers (Cloudflare, Namecheap, etc.), shows the records table for manual entry.

## Steps

### Step 1: Gather inputs

Ask the user for:

- Their domain (e.g., `myapp.com`)
- Their Resend API key (get it from resend.com > API Keys)

Warn: "Your API key will be used in curl commands in this terminal session. Do not share this conversation. Rotate the key after setup if needed."

Set internally:

- `EMAIL_DOMAIN = mail.<their-domain>`

### Step 2: Add domain via Resend API

```bash
curl -s -X POST 'https://api.resend.com/domains' \
  -H 'Authorization: Bearer <API_KEY>' \
  -H 'Content-Type: application/json' \
  -d '{"name": "<EMAIL_DOMAIN>"}'
```

Parse the `records` array from the response.

If the domain already exists (error code `domain_already_exists`), call GET instead:

```bash
curl -s 'https://api.resend.com/domains' \
  -H 'Authorization: Bearer <API_KEY>'
```

Find the domain in the list and use its records.

### Step 3: Add DNS records

Ask: "Is your domain DNS managed by Vercel?"

**If Vercel:** Add records via CLI automatically:

```bash
vercel dns add <domain> resend._domainkey.mail TXT "<dkim_value>"
vercel dns add <domain> send.mail MX "feedback-smtp.us-east-1.amazonses.com" 10
vercel dns add <domain> send.mail TXT "v=spf1 include:amazonses.com ~all"
```

Confirm each command succeeds before moving to Step 4.

**If other provider (Cloudflare, Namecheap, etc.):** Show the records table and ask user to add manually:

```
Add these 3 records in your DNS provider for <domain>:

| # | Type | Name | Value | Priority |
|---|------|------|-------|----------|
| 1 | TXT  | resend._domainkey.mail | <dkim_value> | - |
| 2 | MX   | send.mail | feedback-smtp.us-east-1.amazonses.com | 10 |
| 3 | TXT  | send.mail | v=spf1 include:amazonses.com ~all | - |
```

Ask: "Let me know when you've added all 3 records."

### Step 4: Verify domain

After user confirms, verify:

```bash
curl -s -X POST 'https://api.resend.com/domains/<DOMAIN_ID>/verify' \
  -H 'Authorization: Bearer <API_KEY>'
```

Check status. If not verified yet, wait and retry up to 3 times with 30-second gaps.

If still not verified after 3 attempts: "DNS may still be propagating. Try again in a few minutes with `/resend-setup` or run the verify command manually."

### Step 5: Configure Supabase SMTP

After domain verification, show what to update in `supabase/config.toml`:

```toml
[auth.email.smtp]
enabled = true
host = "smtp.resend.com"
port = 465
user = "resend"
pass = "env(RESEND_API_KEY)"
admin_email = "no-reply@mail.<domain>"
sender_name = "<AppName>"
```

Blueprint already has this block configured for Resend. The user only needs to:

1. Set `admin_email` to `no-reply@mail.<their-domain>`
2. Set `sender_name` to their app name
3. Add `RESEND_API_KEY=<their-key>` to `.env.local`

For production: Supabase Dashboard > Authentication > SMTP Settings — fill in the same values.

### Step 6: Confirm and show env vars

On success, output:

```
Setup complete. Summary:

1. Domain verified: mail.<domain>
2. supabase/config.toml updated: [auth.email.smtp] → smtp.resend.com
3. Add to .env.local:

RESEND_API_KEY=<their-key>
RESEND_FROM_EMAIL=no-reply@mail.<domain>
RESEND_FROM_NAME=<AppName>

4. For production: Vercel env vars + Supabase Dashboard SMTP Settings.
```

Remind: "Install the SDK if sending custom emails: pnpm add resend"

Remind: "Rotate your API key if it was shared in this conversation."

## Reference

Full SOP with troubleshooting: `docs/operations-sop/email-resend-setup.md`
