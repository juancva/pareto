# Resend DNS reference (provider-specific)

Used by `setup-resend` Step 2. Outbound sending only (inbound MX is out of scope).

## Rules

- **Use the `mail.<domain>` subdomain, never the root.** Root MX records conflict with existing
  providers (Google Workspace, etc.) and compromising the root kills brand email reputation.
- These calls need the setup key, with **Full access** (`setup-resend` Step 2). A Sending access key gets `401 restricted_api_key`.
- SPF/DKIM propagation is 24-48h; Resend returns `not_started` for up to 60 min (normal), up to
  48h on slow resolvers. Retry with 30s gaps; do not report failure before 3 retries.

## Step A: register the domain

```bash
curl -s -X POST 'https://api.resend.com/domains' \
  -H "Authorization: Bearer $RESEND_SETUP_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"name": "mail.<domain>"}'
```

Parse `id` + `records[]`. On `domain_already_exists`, GET `https://api.resend.com/domains` and
extract the matching entry's `records` + `id`.

## Step B: add DNS records

Ask: "Is your domain DNS managed by Vercel?"

**Vercel (automated):**

```bash
vercel dns add <domain> resend._domainkey.mail TXT "<dkim_value>"
vercel dns add <domain> send.mail MX "feedback-smtp.us-east-1.amazonses.com" 10
vercel dns add <domain> send.mail TXT "v=spf1 include:amazonses.com ~all"
```

Confirm each command exits 0 before continuing.

**Other providers** (Cloudflare, Namecheap, manual): show the table and wait for confirmation.

| #   | Type | Name                   | Value                                 | Priority |
| --- | ---- | ---------------------- | ------------------------------------- | -------- |
| 1   | TXT  | resend._domainkey.mail | `<dkim_value from API>`               | -        |
| 2   | MX   | send.mail              | feedback-smtp.us-east-1.amazonses.com | 10       |
| 3   | TXT  | send.mail              | v=spf1 include:amazonses.com ~all     | -        |

- **Cloudflare:** Dashboard > DNS > Add record. Proxy status must be DNS only (orange cloud OFF)
  for MX and DKIM.
- **Namecheap:** Advanced DNS > Add New Record. For TXT paste the full value including quotes.
- **Manual:** exact names/values come from the Resend API response.

## Step C: verify

```bash
curl -s -X POST 'https://api.resend.com/domains/<DOMAIN_ID>/verify' \
  -H "Authorization: Bearer $RESEND_SETUP_KEY"
```

(`setup-resend` Step 3 owns the timeout-aware poll loop.)

## Troubleshooting

| Error                      | Cause                                 | Fix                                                                  |
| -------------------------- | ------------------------------------- | -------------------------------------------------------------------- |
| `401 restricted_api_key`   | key can only send                     | use the setup key with Full access                                   |
| `domain_already_exists`    | registered in a prior run             | GET domains, reuse records, skip creation                            |
| verify stuck `not_started` | propagation delay or record-name typo | `dig TXT resend._domainkey.mail.<domain>`, compare with API response |
| `vercel dns add` non-zero  | domain not on Vercel / CLI not authed | `vercel whoami`, else manual entry                                   |

Resend API docs: https://resend.com/docs/api-reference/domains
Email guide: `docs/integrations/email-resend.md`
