# Release checklist

Run it before a production deploy, and the smoke test right after. Before the first one, do [pre-fork-security-checklist.md](pre-fork-security-checklist.md) too.

## Before

**Environment**

- [ ] Every variable in `apps/web/.env.example` that you use is set in Vercel for production (`vercel env ls production`), with no local URL and no test key
- [ ] `LOCAL_EMAIL_CAPTURE` is not set in the Supabase secrets of production. If it is, no email goes out
- [ ] `ENV=production` is set in the Supabase secrets of production, and in no other project. Without it no email goes out
- [ ] The domain resolves to Vercel over HTTPS

**Database**

- [ ] CI is green on the commit you release
- [ ] Migrations are applied, and the seed was not run. For portable identity, use the [phased cutover](portable-identity.md#apply-in-order) with a pause to register the issuer and review parity. Other releases use `supabase db push --remote=<ref>`.
- [ ] New tables have row security, tested with a user from another organization
- [ ] Backups are on in the Supabase dashboard
- [ ] Every Edge Function is deployed, with no function name (`supabase functions deploy --remote=<ref>`), right after the migrations they need. Uploads use the storage functions, and the daily job calls `storage-remove-leftovers`
- [ ] Deploy the web app after the database and Edge Functions it calls
- [ ] If the project already has files, look for the ones the daily job would remove, before you create the Vault secrets of the next step. Database backups do not include Storage, so a removed file is gone. This only reads:

  ```sql
  SELECT o.bucket_id, o.name, o.created_at
  FROM storage.objects o
  WHERE (
    o.bucket_id IN ('files', 'temp')
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_files f
      WHERE f.bucket = o.bucket_id
        AND f.storage_path = o.name
        AND f.is_confirmed
        AND f.deleted_at IS NULL
    )
  ) OR (
    o.bucket_id = 'avatars'
    AND split_part(o.name, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND NOT EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id::text = split_part(o.name, '/', 1)
        AND position(o.name IN COALESCE(p.avatar_url, '')) > 0
    )
  )
  ORDER BY o.created_at;
  ```

  For each file in use of `files` or `temp`, confirm its `user_files` row and clear its `deleted_at`, or add a confirmed row. Its path must start with the id of its user; if it does not, move the file first. Move a file in use of `avatars` to another bucket. Run the query again until it lists no file in use

- [ ] The project has a publishable key and a secret key in Settings, API Keys: Edge Functions do not start without one of each. Once nothing uses the legacy `anon` and `service_role` keys, turn them off there
- [ ] The Vault holds `project_url` and `secret_key` (it starts with `sb_secret_`), created once per project with `select vault.create_secret('<value>', '<name>')`. Without them the daily job cannot remove leftover uploads from storage, and says so in `system_logs`. The answers of that call are in `net._http_response`

**Auth and email**

- [ ] The `app_role` hook and the send-email hook are enabled in the dashboard. Without the second, the email of a sign-up brings a link instead of the code and nobody can finish
- [ ] The email code has 10 digits and expires in 3600 seconds in the dashboard. Nobody receives it: the six digits of a sign-up are ours and last 10 minutes (ADR-0146)
- [ ] If you use Turnstile, run these three steps in order: in another order nobody can log in. An agent can run them after you confirm the domain, the Cloudflare account and the Supabase project, because no command prints the secret. To turn it off, start in the Supabase dashboard, Authentication, Attack Protection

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
     supabase config diff --workdir "$DIR" --remote=<ref>
     ```

- [ ] "Confirm email" and "Secure email change" are both on in the dashboard. Without either one, a stolen session can move the account to another address. Without the first, a stranger can register an invited address (ADR-0144)
- [ ] The "Email address changed" and "Password changed" notifications are on in the dashboard
- [ ] The sending domain is verified in Resend, with SPF, DKIM and DMARC
- [ ] The project has its first admin. Every sign-up is `standard` and only an admin can change a role, so the first one is made by hand, once. Sign up in the app with your own address, confirm it and log in; with sign-up closed, create the account in the Supabase dashboard instead. Then run this in the SQL editor of the production project, and log out and in again. It returns one row; with none, nothing changed. Name every later admin in `/admin/users`

  ```sql
  BEGIN;
  SELECT set_config('app.bypass_columns', 'app_role', true);
  WITH promoted AS (
    UPDATE public.profiles
    SET app_role = 'admin'
    WHERE email = '<your email>' AND app_role = 'standard' AND is_active
    RETURNING id
  )
  SELECT id, public.log_audit_event(
    NULL, 'user.role_changed', 'user', id::text,
    '{"app_role": "standard"}', '{"app_role": "admin"}'
  )
  FROM promoted;
  COMMIT;
  ```

**App**

- [ ] Both legal pages are published with real text. While one is not, sign-up asks nobody to accept the terms
- [ ] No page you want indexed has `robots: { index: false }`, and `/sitemap.xml` lists it
- [ ] The main journey works on a real phone

**Payments, if you added them**

- [ ] Live keys, restricted to what the app needs
- [ ] The webhook is registered in live mode, and one real purchase and refund reached the database

## Smoke test

In a private window, with a test account, never a real customer's:

1. Sign up with a new address. The email with the code arrives from your domain, and the code opens the account. If sign-up is closed, use the account created in the Supabase dashboard instead.
2. Log in as a standard user. You land on `/portal/o/<id>`, inside an organization.
3. Log in as an admin. You land on `/admin/dashboard`, and `/admin/users` lists users.
4. Reset the password from `/forgot-password`.
5. Complete the main journey of the product.
6. Look at `system_logs` for new errors.

7. Prove that a person hears about an error, before real users arrive:
   - `NEXT_PUBLIC_POSTHOG_KEY` is set in Vercel for production, with `NEXT_PUBLIC_POSTHOG_HOST` if the project is not in the US cloud, and the app was built after that.
   - In PostHog, Error tracking, Configuration, Alerting, create two notifications, for a new issue and for a reopened issue, sent to a channel that a named person reads.
   - Those notifications cannot go by email. Without Slack or Discord, save a trends insight that counts `$exception` by the hour, and in Monitor, Alerts, create an hourly alert for more than 0, sent to that person. For the decoy path alone, filter it by `source` equal to `security.decoy`. This alert does not depend on resolving the issue.
   - Browser: accept the analytics cookies, since nothing is sent without them. Block `*get_admin_users*` in the network tools of the browser and search in `/admin/users`.
   - Server: send a broken form to `/login`, first on a preview and then in production. Next.js fails while it reads the form, before any action runs, so the only thing it writes is one row in `system_logs`:

     ```bash
     curl -X POST -H 'content-type: multipart/form-data; boundary=x' --data 'broken' https://<domain>/login
     ```

   - Edge Functions: set `NEXT_PUBLIC_POSTHOG_KEY` in the function secrets too, with the host if you use it. Then send a request without a signature. The function refuses it, records it at most once a minute, and sends nothing:

     ```bash
     curl -X POST --data '{}' https://<ref>.supabase.co/functions/v1/send-email-hook
     ```

   - Decoy path: open `https://<domain>/api/internal`. It answers 404. Resolve the issue in PostHog, open the path again, and resolve it again. A visit alerts only while the issue is resolved.
   - The person confirms the five alerts: browser, server, Edge Function, and the two of the decoy path.

   PostHog receives the uncaught errors of the Next.js server and the ones logged with `alert: true`. From Edge Functions it receives what goes through `trackError`, at most ten a minute for each message, without the context. It does not receive the errors of a scheduled job inside the database, nor the server errors logged without `alert: true`: those are only in `system_logs`. A function that only calls `logger.error` leaves its line in the function logs.

Close the test profile and remove its Supabase login after the legacy rollback window closes. If a step fails, stop and follow the [identity rollback conditions](portable-identity.md#apply-in-order) before reverting the web build. Database migrations remain applied.

## First day

Watch `system_logs`, failed email deliveries in Resend, and 429 responses in the Vercel logs. There is no health endpoint or uptime check in the template: add the ones your product needs.
