# Email with Resend

**An unverified domain fails silently.** Until you add a domain to Resend and verify it, mail reaches only the address that owns the Resend account. Sends to anyone else return success and never arrive.

## Limits

Check the plan of Resend before you invite many people: every email shares its daily limit, so a hundred invitations on the free plan leave none for a sign-up code or a password reset.

In a hosted project set the auth emails per hour in the dashboard, Authentication, Rate Limits: it does not read `email_sent` from the file.

## Set it up

1. **Domain.** In Resend add a subdomain such as `mail.yourapp.com`, never the root domain, so a spam problem does not touch the reputation of the main one. Add the DNS records Resend shows and verify. Their names include the subdomain (`resend._domainkey.mail`, `send.mail`). In Cloudflare set them to DNS only; with DNS in Vercel, `vercel dns add` takes them. It usually takes minutes, sometimes two hours. Then add DMARC, or mail lands in spam: a TXT record `_dmarc.mail` with `v=DMARC1; p=none; rua=mailto:<your address>`.
2. **Key.** Create an API key with "Sending access" only.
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

   Fill the file in the editor. `NEXT_PUBLIC_SITE_URL` is the address of the app. Keep it and `supportEmail` of `supabase/functions/_shared/brand.ts` on the domain that sends: with another domain in the button, Gmail marked an email as suspicious. `ALLOWED_ORIGINS` lists the origins of the app, separated by commas, with no path and never `*`. A protected Preview needs `EMAIL_ASSETS_URL` (`.env.example`).

   Nothing is sent until you add a line that says who receives it. In Preview, `EMAIL_REDIRECT_TO=<your inbox>` sends every email there. In Production only, `ENV=production` sends each one to its real recipient. Without one of the two the log says `Nothing was sent`. Then, in the same terminal:

   ```bash
   pnpm -w run supabase functions deploy --remote=<ref>
   pnpm -w run supabase secrets set --env-file "$SECRETS" --remote=<ref>
   ```

4. **Auth emails.** In the dashboard open Authentication, Hooks, Send Email, enter the URL of `send-email-hook` and the `SEND_EMAIL_HOOK_SECRET` of the file. Then delete the file: `rm "$SECRETS"`. Turn on the "Email address changed" and "Password changed" security notifications too, or nobody is told when an account changes email or password: `config.toml` turns them on only for local.

**Delivery events (optional).** In Resend create a webhook that points to `resend-webhook`, and save its signing secret as `RESEND_WEBHOOK_SECRET`.

## Local

`pnpm email:mailpit` and `pnpm email:resend` choose where local email goes. Never set `LOCAL_EMAIL_CAPTURE` in production: the hook would try to reach a local mail server, and every auth email would fail.
