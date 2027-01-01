# From a new project to its first deploy

## Decide before you build

| Question                                   | Default                    | Cost of changing later                                          |
| ------------------------------------------ | -------------------------- | --------------------------------------------------------------- |
| Can one user belong to several workspaces? | Yes, with one role in each | High. It changes the schema and every policy                    |
| Is sign-up open?                           | Yes                        | Low, but both kinds of invitation need it open (see Production) |

- Deactivating an account keeps its personal data, so it does not answer a legal request to be forgotten: [what erasing one leaves](operations-sop/portable-identity.md#what-happens-to-an-account).

- **The word.** If every customer is a company, change Workspace to Organization only in the texts that people read, never in the code.
- **Billing.** When you charge, add `billing_accounts` with the Stripe customer, and point each workspace to the one that pays. The payer may not be a member, so avoid the profile.

If your customers must not create workspaces, restrict `open_my_workspace` in the database, not only in the navigation.

## Make it yours

1. If you copied the repo by hand, give `package.json` a name of its own: under `pareto` the production build does not look for what is left of the template. Write the purpose of the app in `CLAUDE.md`, and fill the `<FILL_IN>` in `.github/SECURITY.md`.
2. Apply your brand with the table in [DESIGN.md](../DESIGN.md#rebrand).
3. Replace the landing page. If the product starts at login, make the home page redirect to `/login` and remove it from the sitemap.

## Security setup

Once the project is on GitHub, the owner runs `bash scripts/setup-security.sh` in a terminal. Before you require checks on `main`, see Web CI run once: a billing problem would block every merge.

- If you chose Gitleaks for Web CI, run Web CI once by hand: only that run reads the full history. Rotate what it finds.

## Connect the providers

Run `pnpm dev:start` once before any hosted Supabase command: without the hook secret that it creates, the CLI refuses `supabase/config.toml`.

The project needs a GitHub repo, because Vercel imports it: `scripts/create-project.sh` prints the command when it makes none. The owner logs in once to `vercel` and to `npx wrangler`.

**Choose the address first**, because the captcha, the emails and the auth settings hold it. Put the app, the sender of the emails and the support email on one domain of yours.

In this order, because each step needs values of the one before. Do it twice: one Supabase project for Production and a second one, without real data, for Preview.

### Supabase

1. Create the project, and fill its ref in `.claude/rules/supabase-project.md`.
2. Decide the final address of Supabase Auth: `https://<ref>.supabase.co`, or a custom domain, which is a paid add-on. Turn the custom domain on now: the first login [registers the address](operations-sop/portable-identity.md#the-issuer-of-a-new-project), and after a later change every login is refused.
3. Check that `pnpm -w run supabase migration list --remote=<ref>` shows nothing applied, then `pnpm -w run supabase db push --remote=<ref>`, and commit the change that it writes in `supabase/deployed-migrations.json`.
4. In the dashboard open Authentication, Hooks, "Customize Access Token (JWT) Claims" and enable `public.custom_access_token_hook`. Until it is on, people log in and every request they make is refused. `config.toml` enables hooks only for local.
5. In Settings, API Keys, create a publishable key and a secret key named `default` if there are none.

### Vercel

**Keep it private until the end.** A new Vercel project protects its previews and leaves the production address public, and the import publishes `main` at once. So before the import open the settings of the team, Deployment Protection, and make Vercel Authentication for All Deployments the [default of new projects](https://vercel.com/docs/deployment-protection#how-team-default-settings-apply-to-new-projects). Only people with access to the Vercel project can open the app until you [open it](#open-it-to-people). After the import check it in the settings of the project, and give the team its old default back if other projects need it.

**Before the import**, merge a pull request from `dev` to `main` with the first two of these, and have the third at hand, or the first production build fails and names what is missing:

1. Your name, support email, logo, favicon, share image and email logo: [Make it yours](#make-it-yours).
2. The block of [Production](#production), with the ref of the production project.
3. The site key of the captcha: create the widget with [step 1 of Turnstile](operations-sop/first-deploy-checklist.md#turnstile), and leave the other steps for later.

Import the repo with the root directory `apps/web`, the install command `cd ../.. && pnpm install --frozen-lockfile` and the default build command. On the import screen add the required variables of `apps/web/.env.example`, each environment with the values of its own Supabase project, and check that those of Production are not also set for Preview. To use your domain, add it in the settings of the project.

Until the Preview project exists leave its variables empty: a failed build is better than a preview that writes to production data. The build recognizes the production database by its ref, not by a custom Supabase domain.

**Addresses.** In the Supabase dashboard of each project open Authentication, URL Configuration. Set the Site URL to the `NEXT_PUBLIC_SITE_URL` of that environment and add `<that address>/**` to the redirect URLs, or a sign-in link or button cannot return to the page it started from.

The supported Preview address is the one of the `dev` branch. To support another, add it to the redirect URLs and to `ALLOWED_ORIGINS` of the Preview project.

**Sign-in with Apple or GitHub.** Follow the Supabase guide of the provider for each environment, then add its name to `NEXT_PUBLIC_AUTH_PROVIDERS`. The Apple secret expires: generate a new one [every 6 months](operations-sop/secret-rotation.md), or sign-in with Apple stops.

### Email and Edge Functions

Follow [email-resend.md](operations-sop/email-resend.md).

### Test users in the Preview

Optional. **Whoever can open that Preview can become its App Admin**: accept it only while its Supabase project holds no real data.

1. Declare the [production project](#production) in `supabase/config.toml` and keep Deployment Protection on in Vercel, or the command below stops.
2. Create the users, and again when `test-users.ts` gets a new one. An agent cannot run it for you.

   ```bash
   pnpm test-users:create <ref of the Preview project> https://<address of the dev branch>
   ```

3. Turn it on, and deploy `dev` again:

   ```bash
   vercel env add TEST_USER_SIGN_IN preview dev --value true --no-sensitive --yes
   ```

Deleting that variable closes only the button: open sessions, new App Admins and earlier deployments stay. Before real data arrives, delete those deployments and use a new Supabase project.

## Production

Add this to `supabase/config.toml` [before the import in Vercel](#vercel). It changes nothing in the hosted project by itself. Run `pnpm -w run supabase config diff --remote=<ref>`, which only reads. Then, in the dashboard, make the hosted project match `[remotes.production]`, and leave its send-email hook as it is. Never run `config push` with this file: it replaces that hook with the local one, and no auth email goes out.

```toml
[remotes.production]
project_id = "<FILL_IN_PROD_REF>"

[remotes.production.auth]
site_url = "https://<FILL_IN_PROD_DOMAIN>"
additional_redirect_urls = ["https://<FILL_IN_PROD_DOMAIN>/**"]

[remotes.production.auth.email]
enable_confirmations = true
secure_password_change = true
require_current_password = true
double_confirm_changes = true
max_frequency = "60s"
otp_length = 10
otp_expiry = 3600

[remotes.production.auth.sms]
enable_confirmations = true

[remotes.production.auth.sessions]
timebox = "8h"
inactivity_timeout = "30m"

[remotes.production.auth.hook.password_verification_attempt]
enabled = false
```

- Keep `enable_confirmations` and `double_confirm_changes` on together: without the first, Supabase Auth ignores the second, and a stolen session can move the account to another address with one link. Every environment that sends real invitations needs the first one: without it a stranger can register an invited address and accept the invitation.
- Keep the `enable_confirmations` of email and of SMS on, although nobody signs up by phone: with either one off, Supabase Auth names a taken email, and sign-up says who has an account.
- Keep `otp_length` at 10. Nobody receives that code, because sign-up uses our own of six digits, but its endpoint is public and does not count tries by code.
- Session limits need the Supabase Pro plan; on the free plan leave them out. Suggested: `8h` and `30m` for financial or health data, `12h` and `1h` for internal tools, `24h` and `8h` for consumer products.
- Closed sign-up: set `enable_signup = false` only in `[remotes.production.auth]`. In `[remotes.production.auth.email]` it also turns off password login for everyone. With sign-up closed, a person without an account cannot accept an invitation, to a workspace or to the app: create each account, the first admin included, in the Supabase dashboard. With it open, a stranger can register but sees no workspace except their own.

### Password Pause

The hook that pauses a password after repeated wrong tries is on in local. A hosted project needs the Team or Enterprise plan of Supabase for it, so it stays off until you turn it on.

Nobody has proved these steps on a hosted project yet.

**Turn it off.** Read this first: while the hook is on, a missing function or a lost permission stops every login with a password. In the dashboard open Authentication, Hooks, "Password Verification Attempt", and disable it. It works at once and needs no deploy.

**Turn it on.**

1. Check that the Vault holds both names, or the pause works but nobody gets its email: `select name from vault.secrets where name in ('project_url', 'secret_key')`.
2. Deploy the migrations and all the Edge Functions, because `send-security-notice` sends that email. Check in the SQL editor that this answers `true`:

   ```sql
   select has_function_privilege('supabase_auth_admin', 'public.password_verification_attempt_hook(jsonb)', 'execute');
   ```

3. In the dashboard open Authentication, Hooks, "Password Verification Attempt", choose Postgres and enable `public.password_verification_attempt_hook`.
4. In `[remotes.production.auth.hook.password_verification_attempt]` set `enabled = true`, or the next comparison shows a false difference.

**Prove it**, with a test account of your own:

1. Log in with one wrong password and then with the right one. The first is refused and the second gets in. If the right one is refused or the page shows another error, turn the hook off.
2. Log out and try 10 wrong passwords, then the right one. It must be refused with the same text as the wrong ones.
3. The email "Your password is paused for 1 hour" arrives at that account. If it does not, read `select status_code, error_msg, content from net._http_response order by id desc limit 3`.

### What is not in the migrations

Once you are the [first admin](operations-sop/first-deploy-checklist.md#first-admin), write both legal pages in `/admin/settings` of the hosted project. They start empty, and until they are published sign-up asks nobody to accept the terms.

### Open it to people

1. Go through [first-deploy-checklist.md](operations-sop/first-deploy-checklist.md), all but the alerts.
2. In Vercel set Deployment Protection back to Standard Protection. From here anyone can open the production address.
3. Test the [alerts](operations-sop/first-deploy-checklist.md#alerts), which need the open address, and run the [smoke test](operations-sop/release-checklist.md#smoke-test).
