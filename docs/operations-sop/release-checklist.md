# Release checklist

## Before

- [ ] CI is green on the commit of `dev` that you release, and the pull request to `main` is open but not merged
- [ ] Every variable that you use is set in Vercel for production (`vercel env ls production`), and every new Edge Function secret too
- [ ] The main journey works on a real phone

## Deploy

Merging into `main` deploys the web app at once, so the database and the functions go first, from that commit of `dev`. The version that is online keeps using them until the new one is out: a migration or a function that breaks it is split into two releases.

1. Migrations: `pnpm -w run supabase db push --remote=<ref>`. It does not run the seed. Commit the `supabase/deployed-migrations.json` that it writes.
2. Edge Functions, all of them: `pnpm -w run supabase functions deploy --remote=<ref>`, with no function name.
3. Merge the pull request, and wait until Vercel finishes the production deploy.

### An app online that keeps its brand in App Settings

A project made before `supabase/functions/_shared/brand.ts` existed has its name, support email and postal address in `app_settings`. The version online reads them until the new one is out, so move them in two releases. A new project does nothing.

1. **First release.** Read the values of production with the query below and copy them into `brand.ts`. Put your logo in `apps/web/public/email-logo.png`. Leave the migration `move_brand_out_of_app_settings` out of this release. The emails that go out between the deploy of the functions and the one of the web app show their logo once the web app is out. Then check the page title and the logo and footer of a real email.
2. **Next release.** Add that migration with a new date. It deletes the three rows for good, so an agent runs the query again, compares it with `brand.ts`, names the project and waits for the owner's explicit yes before `db push`, once for each hosted project.

```sql
select key, value from public.app_settings
where key in ('app_name', 'support_email', 'postal_address');
```

Keep the `app-assets` bucket and its old logo: the emails already delivered show it from there.

## Smoke test

In a private window, with a test account:

1. Sign up with a new address. The email with the code arrives from your domain, and the code opens the account. Log out and sign up with it again: the same screen opens and no email arrives. If sign-up is closed, use an account created in the Supabase dashboard instead.
2. Log in as an admin: `/admin/users` lists users.
3. Reset the password from `/forgot-password`.
4. Complete the main journey of the product.
5. Prove again that the captcha is on, with step 4 of [Turnstile](first-deploy-checklist.md#turnstile): a change in the dashboard can turn it off, and rolling back the web app does not fix it.
6. Look at `system_logs` for new errors.

Delete the test account when you finish, as [Erasing the account](portable-identity.md#what-happens-to-an-account) says. If a step fails, roll back the web app in Vercel; the migrations stay applied, so fix the database with a new one.

## First day

Watch `system_logs`, failed deliveries in Resend and 429 responses. There is no health endpoint or uptime check: add the ones your product needs.
