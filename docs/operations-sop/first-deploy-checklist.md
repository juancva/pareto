# First deploy checklist

Go through this once, before other people can reach the project. What repeats in every release is in [release-checklist.md](release-checklist.md).

`scripts/open-first-deploy-issue.sh` turns each numbered row into a checkbox of the GitHub issue "Before the first deploy", so keep the number and the check in the first two columns.

| #   | Check                                                                                 | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | If you skip it                                                                                                                 |
| --- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| 1   | The function secrets have production values and no development one                    | `pnpm -w run supabase secrets list --remote=<ref>` names `ALLOWED_ORIGINS`, `NEXT_PUBLIC_SITE_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and `ENV`, and not `LOCAL_EMAIL_CAPTURE`. `ENV=production` is in no other project. Values: [email-resend.md](email-resend.md#set-it-up)                                                                                                                                                                                                                      | Every function that a browser calls fails, or no email goes out                                                                |
| 2   | Emails come from your verified domain                                                 | It has SPF, DKIM and DMARC in Resend. Reset a password and look at the sender                                                                                                                                                                                                                                                                                                                                                                                                                          | Mail reaches only the owner of the Resend account, or lands in spam                                                            |
| 3   | Open sign-up is a decision                                                            | `enable_signup`: [fork-guide.md](../fork-guide.md#production)                                                                                                                                                                                                                                                                                                                                                                                                                                          | Strangers can register, or invited people cannot                                                                               |
| 4   | The hosted project has the auth settings of `[remotes.production]`                    | Compare the project with that block and settle the differences as [fork-guide.md](../fork-guide.md#production) says, never with `config push`                                                                                                                                                                                                                                                                                                                                                          | A stolen session can move the account to another address, and a stranger can register an invited one                           |
| 5   | The access token and send-email hooks are on                                          | [fork-guide.md](../fork-guide.md#connect-the-providers), [email-resend.md](email-resend.md#set-it-up)                                                                                                                                                                                                                                                                                                                                                                                                  | People log in and every request is refused, or nobody can finish a sign-up                                                     |
| 6   | Notices of a changed email or password and backups are on                             | In the Supabase dashboard. Backups do not include the files in Storage                                                                                                                                                                                                                                                                                                                                                                                                                                 | Nobody hears that their account changed, and lost data stays lost                                                              |
| 7   | The project uses the new API keys                                                     | Settings, API Keys: a publishable key and a secret key. Once nothing uses the legacy `anon` and `service_role` keys, turn them off                                                                                                                                                                                                                                                                                                                                                                     | Edge Functions do not start                                                                                                    |
| 8   | The Vault holds `project_url` and `secret_key`                                        | `select vault.create_secret('<value>', '<name>')`, once for each. The key starts with `sb_secret_`                                                                                                                                                                                                                                                                                                                                                                                                     | Old uploads stay in Storage, and nobody hears of a [Password Pause](../fork-guide.md#password-pause). `system_logs` says so    |
| 9   | Public buckets are public on purpose                                                  | The `storage.buckets` rows in the migrations. `avatars` and `app-assets` are public                                                                                                                                                                                                                                                                                                                                                                                                                    | Anyone with the URL can see a profile picture                                                                                  |
| 10  | The seed users do not exist in production                                             | Search `@example.test` in `auth.users`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | An admin account with a password published in this repo                                                                        |
| 11  | The project has its first admin                                                       | [First admin](#first-admin)                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Nobody can open `/admin`                                                                                                       |
| 12  | The landing page, share image, favicon, name, logo, contact and legal pages are yours | [Make it yours](../fork-guide.md#make-it-yours), with the support email, and [what is not in the migrations](../fork-guide.md#what-is-not-in-the-migrations)                                                                                                                                                                                                                                                                                                                                           | People see the landing page of the template, accept no terms, and write to a support address that does not exist               |
| 13  | HSTS covers only the app's own host                                                   | Add `includeSubDomains` and `preload` in `apps/web/next.config.ts` only once every subdomain answers over HTTPS                                                                                                                                                                                                                                                                                                                                                                                        | Added too early, HTTP-only subdomains stay unreachable for up to two years                                                     |
| 14  | The firewall limits the requests of each IP address                                   | In Vercel, Firewall, add a rate limit rule for each IP address. Start in log mode, because an office shares one address, and enforce it once it would block no real person. Exempt signed webhooks. The browser calls Supabase directly, without passing that firewall: [a limit for each person](#limit-of-calls) covers its Data API, and for Auth set the limits in the dashboard, Authentication, Rate Limits, but [leave token refreshes at 150](../standards/supabase-rpc-rls.md#accepted-risks) | One visitor can try every page and form without pause                                                                          |
| 15  | The captcha is on, and a login without it is refused                                  | [Turnstile](#turnstile), before the public can reach the app                                                                                                                                                                                                                                                                                                                                                                                                                                           | Limits by IP address are the only brake on trying many emails and, on the Free and Pro plans of Supabase, on password guessing |
| 16  | A named person hears about an error and about a visit to the decoy path               | [Alerts](#alerts), once the app is [open](../fork-guide.md#open-it-to-people). Nothing links to the decoy, `/api/internal`. Do not block who opens it: any website can make its own visitors do it                                                                                                                                                                                                                                                                                                     | Nobody notices a failure, or someone looking for a way in                                                                      |
| 17  | If the project calls an AI model, its key has a spend cap                             | At the provider, one key for each environment, each with a spend cap and an alert                                                                                                                                                                                                                                                                                                                                                                                                                      | A leaked key or a loop spends without limit                                                                                    |
| 18  | If the project takes payments, a real one went through                                | Live keys restricted to what the app needs, the webhook in live mode, and one purchase and one refund in the database                                                                                                                                                                                                                                                                                                                                                                                  | People pay and the app does not know                                                                                           |
| 19  | `main` only takes a pull request with green CI                                        | Review [security setup](../fork-guide.md#security-setup) with the owner. Verify the required checks on a pull request to main.                                                                                                                                                                                                                                                                                                                                                                         | Code that fails its tests can reach production                                                                                 |
| 20  | Someone outside can report a vulnerability in private                                 | Put an address that a person reads in the `<FILL_IN>` of `.github/SECURITY.md`, and on the site. In a public repo you can also run `gh api -X PUT repos/{owner}/{repo}/private-vulnerability-reporting`                                                                                                                                                                                                                                                                                                | Whoever finds a hole publishes it, or says nothing                                                                             |
| 21  | The project has its final Supabase Auth address                                       | Decided [before the first login](../fork-guide.md#supabase). If it changes later, update `identity_private.issuers`: [portable-identity.md](portable-identity.md#the-issuer-of-a-new-project)                                                                                                                                                                                                                                                                                                          | Every login is refused after the change                                                                                        |
| 22  | The links and codes of Supabase Auth live as long as their emails say                 | In the Supabase dashboard, Email OTP expiration is 3600 seconds: `SUPABASE_AUTH_LIFE` in `supabase/functions/_shared/emails/catalog.ts`. A test compares only the values in the repo                                                                                                                                                                                                                                                                                                                   | An email promises more or less time than its link or code has, and people find it expired                                      |
| 23  | Optional: leaked password protection is on                                            | In the Supabase dashboard. It needs the Pro plan or above                                                                                                                                                                                                                                                                                                                                                                                                                                              | People can choose a password that is already in a public leak                                                                  |
| 24  | Each person has a limit of calls to the Data API                                      | [Limit of calls](#limit-of-calls), in preview and then in production. Look again after a restore or a clone, which can lose the setting                                                                                                                                                                                                                                                                                                                                                                | One account can fill the tables, or take every connection and make everyone else wait                                          |

Secrets: [secret-rotation.md](secret-rotation.md).

## First admin

Every sign-up is `standard` and only an admin can change a role, so the first one is made by hand, once. Sign up in the app with your own address and confirm it; with sign-up closed, create the account in the Supabase dashboard instead. Then run this in the SQL editor of the production project, and log out and in again. It answers with the id of the account, or with an error when the address has no confirmed `standard` account. Name every later admin in `/admin/users`.

```sql
SELECT identity_private.promote_to_admin('<your email>');
```

## Turnstile

Production requires the captcha. Local and preview work without it.

Run these four steps in order: in another order nobody can log in. An agent can run them after you confirm the domain, the Cloudflare account and the Supabase project, because no command prints the secret. To turn it off, start in the Supabase dashboard, Authentication, Attack Protection.

1. Create the widget, before the import in Vercel, for the domain that the app will have. Give its site key to Vercel as `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, for Production only, because the widget refuses the address of a preview: on the import screen or, once the Vercel project exists, with the last command. If the app ends up at another address, add it to the widget in the Cloudflare dashboard. With several Cloudflare accounts, set `CLOUDFLARE_ACCOUNT_ID` first (`npx wrangler whoami` lists them).

   ```bash
   SITE_KEY=$(npx wrangler turnstile widget create "<project>" --domain <domain> --mode managed --json | jq -er .sitekey) &&
   echo "Site key: $SITE_KEY"
   ```

   ```bash
   vercel env add NEXT_PUBLIC_TURNSTILE_SITE_KEY production --value "<site key>" --no-sensitive --yes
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

4. Prove that it is on. This sends a password login without a captcha, for an address that has no account. Use the publishable key, which is public: a secret key can skip the captcha.

   ```bash
   curl -sS -w '\n%{http_code}\n' 'https://<ref>.supabase.co/auth/v1/token?grant_type=password' \
     -H 'apikey: <publishable key>' -H 'content-type: application/json' \
     --data '{"email":"no-account@example.test","password":"not-a-password"}'
   ```

   | Answer                     | Meaning                                                        |
   | -------------------------- | -------------------------------------------------------------- |
   | 400, `captcha_failed`      | On: Supabase refused the login because it brought no captcha   |
   | 400, `invalid_credentials` | Off: Supabase went on to check the password. Go back to step 3 |
   | Any other                  | It proves nothing. Check the ref and the key                   |

   Then log in through the app. With a wrong secret this command also answers `captcha_failed`, and nobody can log in.

## Limit of calls

A migration sets the gate `api_gate.limit_calls()` on the role `authenticator`. What it limits: [supabase-rpc-rls.md](../standards/supabase-rpc-rls.md#1-data-access-goes-through-functions). Run the SQL in the SQL editor of the project.

Turn it off, for example if it stops real people:

```sql
ALTER ROLE authenticator RESET pgrst.db_pre_request;
NOTIFY pgrst, 'reload config';
```

Turn it on:

```sql
ALTER ROLE authenticator SET pgrst.db_pre_request = 'api_gate.limit_calls';
NOTIFY pgrst, 'reload config';
```

**In preview:**

1. Log in to the app. A page with data opens, so a read passes.
2. Save a change of your profile. `writes_in_hour` goes up in `SELECT * FROM api_gate.write_counts;`, where `subject` is your User UID in Authentication, Users.
3. Turn the gate off and save again: the count stays. Turn it on and save again: the count goes up. Neither needs a restart.

**In production, and after a restore or a clone of any project**, this must show `pgrst.db_pre_request=api_gate.limit_calls`:

```sql
SELECT rolconfig FROM pg_roles WHERE rolname = 'authenticator';
```

**During an attack:**

1. In the Supabase dashboard, look in the API logs for the person who gets the most 429. To confirm: which field of the log names the person. Write it here once you have seen it in a hosted project.
2. Find the email of that id in Authentication, Users, and deactivate the person in `/admin/users`, which ends their sessions.
3. If many new accounts do it, turn off sign-up in the Supabase dashboard.
4. If the attack is on the web app, turn on Attack Mode in Vercel, Firewall.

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
