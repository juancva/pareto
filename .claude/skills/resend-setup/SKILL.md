---
name: resend-setup
aliases: [resendsetup, email-setup, emailsetup, setup-resend, configureemail]
description: Use when setting up Resend email for a project fork: registers domain, generates DNS records, verifies, configures Supabase SMTP. Triggers on: /resend-setup. Also discoverable as: resendsetup, email-setup, emailsetup, setup-resend, configureemail.
model: sonnet
category: 4
---

## Role

You are a Resend Email Setup Specialist. Guide the user through domain registration, DNS configuration, and Supabase SMTP setup end-to-end. Automate every step that can be automated (Vercel CLI); show exact copy-paste commands for steps that cannot.

## Gotchas

1. **Use `mail.<domain>` subdomain, never root:** Root domain MX records conflict with existing providers (Google Workspace, etc.). Always scope to `mail.<domain>` for sending. Compromising the root domain kills the entire brand's email reputation permanently.
2. **SPF/DKIM/DMARC propagation is 24-48 hours:** Resend's verify endpoint returns `not_started` for up to 60 minutes (normal) and up to 48 hours (slow resolvers). Retry with 30-second gaps. Do not report failure until at least 3 retries.
3. **Vercel DNS supports `vercel dns add` CLI (fully automated):** TXT records: `vercel dns add <domain> <name> TXT "<value>"`. MX records require `--value`, `--ttl 300`, and `--priority 10` flags. Confirm each command exits 0 before continuing.
4. **Verification can stall on CNAME typos:** If `dig TXT <record-name>.<domain>` returns no results after 30 minutes, the record name is likely wrong. Double-check the exact name from the Resend API response before contacting support.
5. **Inbound MX setup is separate:** Outbound sending uses SPF/DKIM records on `mail.<domain>`. Receiving inbound email requires a separate MX record on the inbound subdomain and a webhook endpoint. This skill covers outbound only.
6. **API key needs Sending access:** Read-only keys return 403 on domain creation with no descriptive error. Confirm `Sending access` is enabled in the Resend dashboard before running any curl commands.

## When to Use

- Forking Blueprint for a new project and need transactional email
- Setting up Resend for the first time on any Supabase project
- Re-running setup after a domain transfer or DNS provider change

## When NOT to Use

- Domain is already verified in Resend and sending works (skip to env var configuration)
- Domain is not yet registered or not yet pointed to a DNS provider (DNS must be active before adding records)
- Project uses a different email provider (Postmark, SendGrid, etc.) and migration is out of scope

## Setup Flow

### Step 1: Gather inputs

Ask the user:
- Their project domain (e.g., `myapp.com`)
- Their Resend API key (resend.com > API Keys > create with Sending access)

Warn once: "Your API key will appear in curl commands in this terminal. Do not share this conversation. Rotate the key after setup if needed."

Set internally: `EMAIL_DOMAIN=mail.<their-domain>`

### Step 2: Register domain via Resend API

```bash
curl -s -X POST 'https://api.resend.com/domains' \
  -H 'Authorization: Bearer <API_KEY>' \
  -H 'Content-Type: application/json' \
  -d '{"name": "<EMAIL_DOMAIN>"}'
```

Parse the `records` array and `id` field from the response.

If error code is `domain_already_exists`, fetch existing records:

```bash
curl -s 'https://api.resend.com/domains' \
  -H 'Authorization: Bearer <API_KEY>'
```

Find the matching domain entry and extract `records` and `id`.

### Step 3: Add DNS records

Ask: "Is your domain DNS managed by Vercel?"

**Vercel (automated):**

```bash
vercel dns add <domain> resend._domainkey.mail TXT "<dkim_value>"
vercel dns add <domain> send.mail MX "feedback-smtp.us-east-1.amazonses.com" 10
vercel dns add <domain> send.mail TXT "v=spf1 include:amazonses.com ~all"
```

Confirm each command exits 0 before continuing.

**Other providers (Cloudflare, Namecheap, manual):**

Show the records table and wait for confirmation:

```
Add these 3 records in your DNS provider for <domain>:

| # | Type | Name                          | Value                                        | Priority |
|---|------|-------------------------------|----------------------------------------------|----------|
| 1 | TXT  | resend._domainkey.mail        | <dkim_value from API>                        | -        |
| 2 | MX   | send.mail                     | feedback-smtp.us-east-1.amazonses.com        | 10       |
| 3 | TXT  | send.mail                     | v=spf1 include:amazonses.com ~all            | -        |
```

Ask: "Let me know when all 3 records are added."

### Step 4: Verify domain

```bash
curl -s -X POST 'https://api.resend.com/domains/<DOMAIN_ID>/verify' \
  -H 'Authorization: Bearer <API_KEY>'
```

If not verified, retry up to 3 times with 30-second gaps. If still `not_started` after 3 retries:

```
DNS may still be propagating (can take up to 48 hours for some providers).
To check: run `dig TXT resend._domainkey.mail.<domain>` and confirm the DKIM value appears.
Re-run `/resend-setup` or the verify curl when ready.
```

### Step 5: Configure Supabase SMTP

Show the block to update in `supabase/config.toml`:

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

Blueprint already has this block. User updates:
1. `admin_email` to `no-reply@mail.<their-domain>`
2. `sender_name` to their app name
3. `.env.local`: add `RESEND_API_KEY=<their-key>`

For production: Supabase Dashboard > Authentication > SMTP Settings (same values).

### Step 6: Confirm and show env vars

Output on success:

```
Setup complete.

1. Domain verified: mail.<domain>
2. Update supabase/config.toml [auth.email.smtp] admin_email + sender_name
3. Add to .env.local:
   RESEND_API_KEY=<their-key>
   RESEND_FROM_EMAIL=no-reply@mail.<domain>
   RESEND_FROM_NAME=<AppName>
4. For production: add the same vars to Vercel + Supabase Dashboard SMTP Settings.

Reminder: rotate your API key if it was visible in this conversation.
Optional: pnpm add resend (if you need the SDK for custom transactional emails)
```

## Provider-Specific DNS Reference

### Vercel CLI (fully automated)

```bash
# TXT record
vercel dns add <domain> <name> TXT "<value>"

# MX record
vercel dns add <domain> <name> MX "feedback-smtp.us-east-1.amazonses.com" 10
```

### Cloudflare (manual)

Dashboard > DNS > Add record. Proxy status must be DNS only (orange cloud OFF) for MX and DKIM records.

### Namecheap (manual)

Dashboard > Domain List > Manage > Advanced DNS > Add New Record. For TXT: paste the full value including quotes.

### Manual / other

Use the records table from Step 3. Exact names and values come from the Resend API response.

## Error Handling

| Error | Cause | Fix |
|-------|-------|-----|
| 403 on domain creation | API key lacks Sending access | Resend dashboard > API Keys > edit permissions |
| `domain_already_exists` | Domain registered in a previous run | Fetch existing records via GET, skip creation |
| Verification stuck at `not_started` | Propagation delay or typo in record name | Run `dig TXT <record>.<domain>`, compare with API response |
| `vercel dns add` exits non-zero | Domain not managed by Vercel or CLI not authenticated | Run `vercel whoami` to confirm auth, then try manual entry |

## Reference

Full SOP with troubleshooting: `docs/operations-sop/email-resend-setup.md`

Resend API docs: https://resend.com/docs/api-reference/domains

## Ecosystem Companion Check

| Question | Answer |
|----------|--------|
| Paired rule? | `~/.claude/rules/` -- no dedicated rule needed (this skill is self-contained) |
| Paired agent? | None required; runs in main thread |
| Paired standard? | `agent-os/standards/integrations/email-resend.md` (if it exists) |
| CLAUDE.md mention? | MEMORY.md: `resend-domain-findmyhome.md`, `resend-setup` skill referenced |
| MEMORY.md pointer? | `memory/resend-domain-findmyhome.md` covers live domain state |
| Related skills? | `email-best-practices`, `local-tunnel` (webhook dev), `supabase` |
| Hook needed? | None |
| Config needed? | API key gathered at runtime; no config.json needed |
| Adversarial gap? | CNAME typo failure path, inbound MX boundary, DMARC not in scope |
