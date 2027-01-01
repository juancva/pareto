# Release checklist

## Before

- [ ] CI is green on the commit that you release, and the pull request from `staging` to `main` is open but not merged
- [ ] Every variable that you use is set in Vercel for production (`vercel env ls production`), and every new Edge Function secret too
- [ ] The main journey works in Staging, on a real phone

## Deploy

Merging into `main` deploys the web app at once, so the database and the functions go first, from that commit. The version that is online keeps using them until the new one is out: a migration or a function that breaks it is split into two releases.

Do steps 1 and 2 in Dev and in Staging too, before the push to each branch.

1. Migrations: `pnpm -w run supabase db push --remote=<ref>`. It does not run the seed. Never deploy SQL through the dashboard or `execute_sql`: it leaves no history, so no check can see it. Commit the change that it writes in `supabase/deployed-migrations.json`.
2. Edge Functions, all of them: `pnpm -w run supabase functions deploy --remote=<ref>`, with no function name.
3. Merge the pull request, and wait until Vercel finishes the production deploy.

## Smoke test

In a private window, with a test account:

1. Sign up with a new address. The email with the code arrives from your domain, and the code opens the account. Log out and sign up with it again: the same screen opens and no email arrives. If sign-up is closed, use an account created in the Supabase dashboard instead.
2. Log in as an admin: `/admin/users` lists users.
3. Reset the password from `/forgot-password`.
4. Complete the main journey of the product.
5. Prove again that the captcha is on, with step 4 of [Turnstile](first-deploy-checklist.md#turnstile): a change in the dashboard can turn it off, and rolling back the web app does not fix it.
6. Look at PostHog for new errors.

Delete the test account when you finish, as [Erasing the account](portable-identity.md#what-happens-to-an-account) says. If a step fails, roll back the web app in Vercel; the migrations stay applied, so fix the database with a new one.

## First day

Watch PostHog, failed deliveries in Resend and 429 responses. Resolve an issue once it is fixed, or nobody hears when it returns. There is no health endpoint or uptime check: add the ones your product needs.
