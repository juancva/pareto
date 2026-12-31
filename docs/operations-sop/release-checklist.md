# Release checklist

Run it in every production deploy. Before the first one, do [first-deploy-checklist.md](first-deploy-checklist.md) too.

## Before

- [ ] CI is green on the commit of `dev` that you release, and the pull request to `main` is open but not merged
- [ ] Every variable in `apps/web/.env.example` that you use is set in Vercel for production (`vercel env ls production`), with no local URL and no test key. A new Edge Function secret is set too
- [ ] No page you want indexed has `robots: { index: false }`, and `/sitemap.xml` lists it
- [ ] The main journey works on a real phone

## Deploy

Merging into `main` deploys the web app at once, so the database and the functions go first, from that commit of `dev`. The version that is online keeps using them until the new one is out: a migration or a function that breaks it is split into two releases.

1. Migrations: `pnpm -w run supabase db push --remote=<ref>`. It does not run the seed.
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

In a private window, with a test account, never a real customer's:

1. Sign up with a new address. The email with the code arrives from your domain, and the code opens the account. Log out and sign up with it again: the code screen opens the same way and no email arrives. If sign-up is closed, use an account created in the Supabase dashboard instead.
2. Log in as a standard user. You land on `/portal/o/<id>`, inside an organization.
3. Log in as an admin. You land on `/admin/dashboard`, and `/admin/users` lists users.
4. Reset the password from `/forgot-password`.
5. Complete the main journey of the product.
6. Prove again that the captcha is on, because a change in the dashboard can turn it off: the command and its answers are in step 4 of [Turnstile](first-deploy-checklist.md#turnstile). If it is off, repeat step 3 there; rolling back the web app does not fix it.
7. Look at `system_logs` for new errors.

Delete the test account when you finish: first its row in `profiles`, then its login in the Supabase dashboard, because the login alone leaves the person in the data. If a step fails, roll back the web app in Vercel; the migrations stay applied, so fix the database with a new one.

## First day

Watch `system_logs`, failed email deliveries in Resend, and 429 responses in the Vercel logs and in the API logs of Supabase. There is no health endpoint or uptime check: add the ones your product needs.
