# Email with Resend

How to set email up and what the provider does not tell you. How the code is built: [integrations.md](../standards/integrations.md).

## Two things that fail silently

1. **An unverified domain.** Until you add a domain to Resend and verify it, mail reaches only the address that owns the Resend account. Sends to anyone else return success and never arrive.
2. **The auth hook in production.** `supabase/config.toml` turns it on only for local Supabase. In a hosted project you turn it on by hand (below). Until then nobody can finish a sign-up, because the code comes only from our email, and Supabase sends its own unbranded mail, capped at about 2 per hour, and the third user of the hour gets nothing.

## Limits

Checked in 2026-06. Look at [resend.com/pricing](https://resend.com/pricing) again before you rely on them.

| Limit (free plan)    | Value                                              |
| -------------------- | -------------------------------------------------- |
| Emails               | 100 per day, 3,000 per month                       |
| Verified domains     | 1                                                  |
| Log retention        | 30 days                                            |
| API requests         | 5 per second per team, then 429 with `retry-after` |
| Recipients per email | 50                                                 |

Supabase has its own limits, in `[auth.rate_limit]` and `[auth.email]` of `supabase/config.toml`:

- `email_sent = 30`: auth emails per hour for the whole project. Raise it with your traffic.
- `max_frequency = "60s"`: one auth email per address per minute. A second request inside the minute sends nothing and shows the user a "wait about a minute" message.

A hosted project does not read these values from the file by itself. Check them in the dashboard.

## Set it up

1. **Domain.** In Resend add a subdomain such as `mail.yourapp.com`, never the root domain, so a spam problem does not touch the reputation of the main one. Add the DNS records Resend shows and verify. Their names include the subdomain (`resend._domainkey.mail`, `send.mail`). In Cloudflare set them to DNS only; with DNS in Vercel, `vercel dns add` takes them. It usually takes minutes, sometimes two hours. Then add DMARC, or mail lands in spam: a TXT record `_dmarc.mail` with `v=DMARC1; p=none; rua=mailto:<your address>`.
2. **Key.** Create an API key with "Sending access" only. It cannot create domains or webhooks: do that in the dashboard, or with a "Full access" key that you delete right after.
3. **Functions.** They send every email, check the code of a sign-up and store files. In the hosted Supabase project:

   ```bash
   HOOK_SECRET="v1,whsec_$(openssl rand -base64 32)"
   supabase functions deploy --remote=<ref>
   supabase secrets set --remote=<ref> \
     ENV=production \
     SEND_EMAIL_HOOK_SECRET="$HOOK_SECRET" \
     RESEND_API_KEY=<key> \
     RESEND_FROM_EMAIL=no-reply@mail.yourapp.com \
     NEXT_PUBLIC_SITE_URL=https://yourapp.com \
     ALLOWED_ORIGINS=https://yourapp.com
   ```

   `ENV=production` belongs in the production project only. In a preview or staging project leave it out and set `EMAIL_REDIRECT_TO=<your inbox>`: every email then goes to that address. With neither, nothing is sent and the function logs `EMAIL_REDIRECT_TO`.

   `NEXT_PUBLIC_SITE_URL` is the address of the app: the links in the emails are built from it. `ALLOWED_ORIGINS` lists every origin whose browser calls the functions, separated by commas: scheme and host, no path, never `*`. The command replaces the whole list. Without it the functions that a browser calls do not start. No email value goes in Vercel.

4. **Auth emails.** In the dashboard open Authentication, Hooks, Send Email, enter the URL of `send-email-hook` and the same secret. In macOS `pbcopy <<< "$HOOK_SECRET"` copies it without printing it. Turn on the "Email address changed" and "Password changed" security notifications too, or nobody is told when an account changes email or password: `config.toml` turns them on only for local.

5. **Check.** Reset the password of a real account. The mail arrives from your domain with your app name, and the link opens your app.

**Delivery events (optional).** To store deliveries, bounces and complaints, create a webhook in Resend that points to `resend-webhook` and save its signing secret as `RESEND_WEBHOOK_SECRET`. Nothing acts on a bounce yet.

## Local and tests

`LOCAL_EMAIL_CAPTURE=true` sends every email to Mailpit (http://127.0.0.1:54324) and none to real people. In `resend` mode every email goes to `EMAIL_REDIRECT_TO`, never to the user. Switch with `pnpm email:mailpit` and `pnpm email:resend`, which change `supabase/functions/.env` and restart Supabase.

**Never set it in production.** The hook would try to reach a local mail server, and every auth email would fail.

- Automated tests read Mailpit: `GET http://127.0.0.1:54324/api/v1/messages`.
- To test real delivery, write to the addresses Resend simulates: `delivered@resend.dev`, `bounced@resend.dev`, `complained@resend.dev`, `suppressed@resend.dev`.
- With no domain yet, send from `onboarding@resend.dev` to the account owner.

## When something fails

| Symptom                                             | Cause                                                                                         |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Log says `RESEND_API_KEY is not set`                | The key is missing in the function secrets, so nothing was sent                               |
| Log says `Nothing was sent: outside production`     | `ENV=production` is missing in production, or `EMAIL_REDIRECT_TO` anywhere else               |
| Success, but nothing arrives                        | The domain is not verified, or it is in spam. The first mail to a new inbox often is          |
| Links open port 54321 or the wrong site             | `NEXT_PUBLIC_SITE_URL` in the function secrets                                                |
| A change in `supabase/functions/.env` has no effect | The local functions read it only at start: `supabase stop && pnpm dev:start`                  |
| Sign up fails with a hook error                     | The function returned an error, and Supabase has no fallback. Read its logs                   |
| Auth emails arrive, the welcome email does not      | `send-welcome-email` is not deployed, or `ALLOWED_ORIGINS` is missing in the function secrets |
| DKIM does not verify                                | The record name must include the subdomain: `resend._domainkey.mail`                          |
