# Email with Resend

How to set email up and what the provider does not tell you. How the code is built: [integrations.md](../standards/integrations.md).

## Two things that fail silently

1. **An unverified domain.** Until you add a domain to Resend and verify it, mail reaches only the address that owns the Resend account. Sends to anyone else return success and never arrive.
2. **The auth hook in production.** `supabase/config.toml` turns it on only for local Supabase. In a hosted project you turn it on by hand (below). Until then nobody can finish a sign-up, because the code comes only from our email, and Supabase sends its own unbranded mail, capped at about 2 per hour, and the third user of the hour gets nothing.

## Limits

Resend limits the emails of each day and month, the domains and the requests per second of each plan: [resend.com/pricing](https://resend.com/pricing). The free plan sends 100 emails a day, and every email shares them: a hundred invitations in a day leave no email for a sign-up code or a password reset. The app allows 500 App Invitations a day, so check the plan before you invite many people.

Supabase has its own limits, in `[auth.rate_limit]` and `[auth.email]` of `supabase/config.toml`:

- `email_sent`: auth emails per hour for the whole project. Raise it with your traffic.
- `max_frequency`: the wait between two auth emails to one address. A request before that sends nothing and asks the user to wait.

A hosted project does not read these values from the file by itself. Check them in the dashboard.

## Set it up

1. **Domain.** In Resend add a subdomain such as `mail.yourapp.com`, never the root domain, so a spam problem does not touch the reputation of the main one. Add the DNS records Resend shows and verify. Their names include the subdomain (`resend._domainkey.mail`, `send.mail`). In Cloudflare set them to DNS only; with DNS in Vercel, `vercel dns add` takes them. It usually takes minutes, sometimes two hours. Then add DMARC, or mail lands in spam: a TXT record `_dmarc.mail` with `v=DMARC1; p=none; rua=mailto:<your address>`.
2. **Key.** Create an API key with "Sending access" only. It cannot create domains or webhooks: do that in the dashboard, or with a "Full access" key that you delete right after.
3. **Functions.** They send every email, check the code of a sign-up and store files. In each hosted Supabase project, with its own values:

   ```bash
   SECRETS=$(mktemp) && cat > "$SECRETS" <<EOF
   SEND_EMAIL_HOOK_SECRET="v1,whsec_$(openssl rand -base64 32)"
   RESEND_API_KEY=
   RESEND_FROM_EMAIL=no-reply@mail.yourapp.com
   NEXT_PUBLIC_SITE_URL=
   ALLOWED_ORIGINS=
   EOF
   "${EDITOR:-vi}" "$SECRETS"
   ```

   Fill the file in the editor, so that no secret stays in the history of the shell. The links and the logo in the emails are built from `NEXT_PUBLIC_SITE_URL`, the address of the app. Keep that address and `supportEmail` of `supabase/functions/_shared/brand.ts` on the domain that sends: with another domain in the button, Gmail marked the password notice as suspicious and hid its logo. `ALLOWED_ORIGINS` lists every origin whose browser calls the functions, separated by commas: scheme and host, no path, never `*`. Without it the functions that a browser calls do not start. No email value goes in Vercel.

   Nothing is sent until you add a line that says who receives it. In Preview, `EMAIL_REDIRECT_TO=<your inbox>` sends every email there. In Production only, `ENV=production` sends each one to its real recipient. Then, in the same terminal:

   ```bash
   pnpm -w run supabase functions deploy --remote=<ref>
   pnpm -w run supabase secrets set --env-file "$SECRETS" --remote=<ref>
   ```

4. **Auth emails.** In the dashboard open Authentication, Hooks, Send Email, enter the URL of `send-email-hook` and the `SEND_EMAIL_HOOK_SECRET` of the file. Then delete the file: `rm "$SECRETS"`. Turn on the "Email address changed" and "Password changed" security notifications too, or nobody is told when an account changes email or password: `config.toml` turns them on only for local.

5. **Check.** Reset the password of a real account. The mail arrives from your domain with your app name, and the link opens your app.

**Delivery events (optional).** To store deliveries, bounces and complaints, create a webhook in Resend that points to `resend-webhook` and save its signing secret as `RESEND_WEBHOOK_SECRET`. Nothing acts on a bounce yet.

## Local and tests

`LOCAL_EMAIL_CAPTURE=true` sends every email to Mailpit, at the address that `pnpm email:status` prints, and none to real people. The `resend` mode needs `RESEND_API_KEY`, and every email goes to `EMAIL_REDIRECT_TO`, never to the user. Switch with `pnpm email:mailpit` and `pnpm email:resend`, which change `supabase/functions/.env` and restart Supabase.

**Never set it in production.** The hook would try to reach a local mail server, and every auth email would fail.

- Automated tests read Mailpit: `/api/v1/messages` at that address.
- To test real delivery, write to the addresses Resend simulates: `delivered@resend.dev`, `bounced@resend.dev`, `complained@resend.dev`, `suppressed@resend.dev`.
- With no domain yet, send from `onboarding@resend.dev` to the account owner.

## When something fails

| Symptom                                             | Cause                                                                                         |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Log says `Nothing was sent: outside production`     | `ENV=production` is missing in production, or `EMAIL_REDIRECT_TO` anywhere else               |
| Success, but nothing arrives                        | The domain is not verified, or it is in spam. The first mail to a new inbox often is          |
| Links open a local address or the wrong site        | `NEXT_PUBLIC_SITE_URL` in the function secrets                                                |
| A change in `supabase/functions/.env` has no effect | The local functions read it only at start: `pnpm supabase:stop && pnpm dev:start`             |
| Sign up fails with a hook error                     | The function returned an error, and Supabase has no fallback. Read its logs                   |
| Auth emails arrive, the welcome email does not      | `send-welcome-email` is not deployed, or `ALLOWED_ORIGINS` is missing in the function secrets |
