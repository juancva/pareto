# First deploy checklist

Go through this once, before other people can reach the project. What repeats in every release is in [release-checklist.md](release-checklist.md).

`scripts/open-first-deploy-issue.sh` turns each numbered row into a checkbox of the GitHub issue "Before the first deploy", so keep the number and the check in the first two columns.

| #   | Check                                                                                 | How                                                                                                                                                                                                                                                                                                                                      | If you skip it                                                                                                   |
| --- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 1   | The function secrets have production values and no development one                    | `pnpm -w run supabase secrets list --remote=<ref>` names `ALLOWED_ORIGINS`, `NEXT_PUBLIC_SITE_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and `ENV`, and not `LOCAL_EMAIL_CAPTURE`. `ENV=production` is in no other project. Values: [email-resend.md](email-resend.md#set-it-up)                                                        | Every function that a browser calls fails, or no email goes out                                                  |
| 2   | Emails come from your verified domain                                                 | It has SPF, DKIM and DMARC in Resend. Reset a password and look at the sender                                                                                                                                                                                                                                                            | Mail reaches only the owner of the Resend account, or lands in spam                                              |
| 3   | Open sign-up is a decision                                                            | `enable_signup`: [fork-guide.md](../fork-guide.md#production)                                                                                                                                                                                                                                                                            | Strangers can register, or invited people cannot                                                                 |
| 4   | The hosted project has the auth settings of `[remotes.production]`                    | Fill that block from [fork-guide.md](../fork-guide.md#production). Then compare the project and settle the differences as that section says, never with `config push`                                                                                                                                                                    | A stolen session can move the account to another address, and a stranger can register an invited one             |
| 5   | The access token and send-email hooks are on                                          | [fork-guide.md](../fork-guide.md#connect-the-providers), [email-resend.md](email-resend.md#set-it-up)                                                                                                                                                                                                                                    | People log in and every request is refused, or nobody can finish a sign-up                                       |
| 6   | Notices of a changed email or password, leaked password protection and backups are on | In the Supabase dashboard. Leaked password protection needs the Pro plan or above. Backups do not include the files in Storage                                                                                                                                                                                                           | Nobody hears that their account changed, and lost data stays lost                                                |
| 7   | The project uses the new API keys                                                     | Settings, API Keys: a publishable key and a secret key. Once nothing uses the legacy `anon` and `service_role` keys, turn them off                                                                                                                                                                                                       | Edge Functions do not start                                                                                      |
| 8   | The Vault holds `project_url` and `secret_key`                                        | `select vault.create_secret('<value>', '<name>')`, once for each. The key starts with `sb_secret_`                                                                                                                                                                                                                                       | The daily job leaves old uploads in Storage, and says so in `system_logs`                                        |
| 9   | Public buckets are public on purpose                                                  | The `storage.buckets` rows in the migrations. `avatars` and `app-assets` are public                                                                                                                                                                                                                                                      | Anyone with the URL can see a profile picture                                                                    |
| 10  | The seed users do not exist in production                                             | Search `@example.test` in `auth.users`                                                                                                                                                                                                                                                                                                   | An admin account with a password published in this repo                                                          |
| 11  | The project has its first admin                                                       | [First admin](#first-admin)                                                                                                                                                                                                                                                                                                              | Nobody can open `/admin`                                                                                         |
| 12  | The landing page, share image, favicon, name, logo, contact and legal pages are yours | [Make it yours](../fork-guide.md#make-it-yours), with the support email, and [what is not in the migrations](../fork-guide.md#what-is-not-in-the-migrations)                                                                                                                                                                             | People see the landing page of the template, accept no terms, and write to a support address that does not exist |
| 13  | HSTS covers only the app's own host                                                   | Add `includeSubDomains` and `preload` in `apps/web/next.config.ts` only once every subdomain answers over HTTPS                                                                                                                                                                                                                          | Added too early, HTTP-only subdomains stay unreachable for up to two years                                       |
| 14  | The firewall limits the requests of each IP address                                   | In Vercel, Firewall, add a rate limit rule for each IP address. Start in log mode, because an office shares one address, and enforce it once it would block no real person. Exempt signed webhooks. The browser calls Supabase directly, without passing that firewall: set its own limits in the dashboard, Authentication, Rate Limits | One visitor can try every page and form without pause                                                            |
| 15  | Turnstile is on                                                                       | [Turnstile](#turnstile)                                                                                                                                                                                                                                                                                                                  | Rate limits by IP address are the only brake on password guessing and on trying many emails                      |
| 16  | A named person hears about an error and about a visit to the decoy path               | [Alerts](#alerts), once the app is [open](../fork-guide.md#open-it-to-people). Nothing links to the decoy, `/api/internal`. Do not block who opens it: any website can make its own visitors do it                                                                                                                                       | Nobody notices a failure, or someone looking for a way in                                                        |
| 17  | If the project calls an AI model, its key has a spend cap                             | At the provider, one key for each environment, each with a spend cap and an alert                                                                                                                                                                                                                                                        | A leaked key or a loop spends without limit                                                                      |
| 18  | If the project takes payments, a real one went through                                | Live keys restricted to what the app needs, the webhook in live mode, and one purchase and one refund in the database                                                                                                                                                                                                                    | People pay and the app does not know                                                                             |
| 19  | `main` only takes a pull request with green CI                                        | Review [security setup](../fork-guide.md#security-setup) with the owner. Verify the required checks on a pull request to main.                                                                                                                                                                                                           | Code that fails its tests can reach production                                                                   |
| 20  | Someone outside can report a vulnerability in private                                 | Put an address that a person reads in the `<FILL_IN>` of `.github/SECURITY.md`, and on the site. In a public repo you can also run `gh api -X PUT repos/{owner}/{repo}/private-vulnerability-reporting`                                                                                                                                  | Whoever finds a hole publishes it, or says nothing                                                               |
| 21  | The project has its final Supabase Auth address                                       | Decided [before the first login](../fork-guide.md#supabase). If it changes later, update `identity_private.issuers`: [portable-identity.md](portable-identity.md#the-issuer-of-a-new-project)                                                                                                                                            | Every login is refused after the change                                                                          |
| 22  | The reset link lives as long as its email says                                        | In the Supabase dashboard, Email OTP expiration equals 60 times `minutes_until_expiry` of `reset_password` in `supabase/functions/_shared/emails/catalog.ts`: 3600 seconds. A test compares only the values in the repo                                                                                                                  | The email promises a time that the link does not last                                                            |

Secrets: [secret-rotation.md](secret-rotation.md).

## First admin

Every sign-up is `standard` and only an admin can change a role, so the first one is made by hand, once. Sign up in the app with your own address and confirm it; with sign-up closed, create the account in the Supabase dashboard instead. Then run this in the SQL editor of the production project, and log out and in again. It answers with the id of the account, or with an error when the address has no confirmed `standard` account. Name every later admin in `/admin/users`.

```sql
SELECT identity_private.promote_to_admin('<your email>');
```

## Turnstile

Run these three steps in order: in another order nobody can log in. An agent can run them after you confirm the domain, the Cloudflare account and the Supabase project, because no command prints the secret. To turn it off, start in the Supabase dashboard, Authentication, Attack Protection.

1. Create the widget and give its site key to Vercel, for Production only, because the widget refuses the address of a preview. With several Cloudflare accounts, set `CLOUDFLARE_ACCOUNT_ID` first (`npx wrangler whoami` lists them).

   ```bash
   SITE_KEY=$(npx wrangler turnstile widget create "<project>" --domain <domain> --mode managed --json | jq -er .sitekey) &&
   echo "Site key: $SITE_KEY" &&
   vercel env add NEXT_PUBLIC_TURNSTILE_SITE_KEY production --value "$SITE_KEY" --no-sensitive --yes
   ```

2. Deploy to production, and check that the login still works.
3. Turn on the captcha. The folder declares nothing else, so no other setting changes. Put the site key of step 1 in the command. Read what `diff` shows, and then run the whole block again with `push --yes` in the place of `diff`.

   ```bash
   DIR=$(mktemp -d) && mkdir "$DIR/supabase" &&
   printf 'project_id = "<ref>"\n[auth.captcha]\nenabled = true\nprovider = "turnstile"\nsecret = "env(TURNSTILE_SECRET_KEY)"\n' > "$DIR/supabase/config.toml" &&
   TURNSTILE_SECRET_KEY=$(npx wrangler turnstile widget get "<site key>" --json | jq -er .secret) &&
   export TURNSTILE_SECRET_KEY &&
   pnpm -w run supabase config diff --workdir "$DIR" --remote=<ref>
   ```

## Alerts

Prove that a person hears about an error, before real users arrive.

1. Set `NEXT_PUBLIC_POSTHOG_KEY` in Vercel for production and in the function secrets, with `NEXT_PUBLIC_POSTHOG_HOST` if the project is not in the US cloud, and build the app after that.
2. In PostHog, Error tracking, Configuration, Alerting, create two notifications, for a new issue and for a reopened issue, sent to a channel that a named person reads.

   They cannot go by email. Without Slack or Discord, save a trends insight that counts `$exception` by the hour, and in Monitor, Alerts, create an hourly alert for more than 0, sent to that person. For the decoy path alone, filter it by `source` equal to `security.decoy`. This alert does not depend on resolving the issue.

3. Browser: accept the analytics cookies, since nothing is sent without them. Block `*get_admin_users*` in the network tools of the browser and search in `/admin/users`.
4. Server: send a broken form to `/login` in production. Next.js fails while it reads the form, before any action runs, so the only thing it writes is one row in `system_logs`.

   ```bash
   curl -X POST -H 'content-type: multipart/form-data; boundary=x' --data 'broken' https://<domain>/login
   ```

5. Edge Functions: send a request without a signature. The function refuses it, records it at most once a minute, and sends nothing.

   ```bash
   curl -X POST --data '{}' https://<ref>.supabase.co/functions/v1/send-email-hook
   ```

6. Decoy path: open `https://<domain>/api/internal`. It answers 404. Resolve the issue in PostHog, open the path again, and resolve it again. A visit alerts only while the issue is resolved.
7. The person confirms the five alerts: browser, server, Edge Function, and the two of the decoy path.

PostHog receives the uncaught errors of the browser, after consent, and of the Next.js server, and the ones logged with `alert: true`. From Edge Functions it receives what goes through `trackError`, at most ten a minute for each message, without the context. The rest is only in `system_logs`, or in the function logs when a function only calls `logger.error`.
