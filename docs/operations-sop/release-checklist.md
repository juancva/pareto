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

## Smoke test

In a private window, with a test account, never a real customer's:

1. Sign up with a new address. The email with the code arrives from your domain, and the code opens the account. Log out and sign up with it again: the code screen opens the same way and no email arrives. If sign-up is closed, use an account created in the Supabase dashboard instead.
2. Log in as a standard user. You land on `/portal/o/<id>`, inside an organization.
3. Log in as an admin. You land on `/admin/dashboard`, and `/admin/users` lists users.
4. Reset the password from `/forgot-password`.
5. Complete the main journey of the product.
6. Look at `system_logs` for new errors.

Delete the test account when you finish: first its row in `profiles`, then its login in the Supabase dashboard, because the login alone leaves the person in the data. If a step fails, roll back the web app in Vercel; the migrations stay applied, so fix the database with a new one.

## First day

Watch `system_logs`, failed email deliveries in Resend, and 429 responses in the Vercel logs. There is no health endpoint or uptime check: add the ones your product needs.
