# From a new project to its first deploy

## First run

Set the project up with [local-setup.md](operations-sop/local-setup.md), then check that it is healthy: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:functions`. There is no root `tsconfig`, so `npx tsc --noEmit` at the root checks nothing.

## Decide before you build

| Question                                      | Default                    | Cost of changing later                                                                                                              |
| --------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Can one user belong to several organizations? | Yes, with one role in each | High. It changes the schema and every policy                                                                                        |
| Is sign-up open?                              | Yes                        | Low. Both kinds of invitation need it open (see Production)                                                                         |
| Can users deactivate their own account?       | No, only an admin can      | Medium, see below                                                                                                                   |
| How is English text capitalized?              | Sentence case everywhere   | Low, but pick one and write it in [DESIGN.md](../DESIGN.md). A common alternative is Title Case for navigation and page titles only |
| Another backend than Supabase?                | Not supported              | High. Auth, row security, migrations and hooks depend on it                                                                         |

**Account deactivation.** Admins use `deactivate_user` and `reactivate_user`. Before you add a self-service version, decide:

- Whether other members still see a deactivated profile. Today only the owners and admins of the organization do, and they can remove it.
- What happens to the content they created. Today nothing changes.
- Whether you also need deletion. Deactivation keeps the personal data, so it does not cover a legal request to be forgotten. No screen deletes an account: [what erasing one leaves](operations-sop/portable-identity.md#what-happens-to-an-account).

**Personal organization.** Whoever has never been a member of an organization gets one on their first visit; an invited person who accepted does not. If your customers must not create organizations, restrict `open_my_organization` in the database, not only in the navigation.

**Another login provider.** User ids do not depend on Supabase Auth: [portable-identity.md](operations-sop/portable-identity.md).

## Make it yours

1. If you copied the repo by hand, give `package.json` a name of its own: under `pareto` the production build does not look for what is left of the template. Fill the `<FILL_IN>` in `CLAUDE.md` and in `.github/SECURITY.md`.
2. Apply your brand with the table in [DESIGN.md](../DESIGN.md#rebrand). Until you change the support email, the login page tells a blocked person to write to `support@example.test`.
3. Replace the landing page: the copy, images and links in `apps/web/app/(marketing)/page.tsx` and `apps/web/components/marketing/`. If the product starts at login, follow [Start at login](#start-at-login) instead.
4. Rewrite the first paragraph of [GLOSSARY.md](../GLOSSARY.md), and add your terms.
5. Add your tables in new migrations. Never edit, join or delete one that already ran in a hosted project.

Keep the `@repo/*` package names: they carry no brand.

### Start at login

Keep the `(marketing)` folder and its layout: the legal pages use the same frame, and the logo links to `/`.

1. Replace `apps/web/app/(marketing)/page.tsx` with:

   ```tsx
   import { redirect } from "next/navigation";

   export default function Home() {
     redirect("/login");
   }
   ```

2. Delete `hero.tsx`, `feature-showcase.tsx` and `cta-section.tsx` in `apps/web/components/marketing/`, and the folder `apps/web/public/marketing/`.
3. Delete the entry of the home page, the one with `url: baseUrl`, in `apps/web/app/sitemap.ts`, and its `"/"` in the sitemap test of `apps/web/tests/unit/legal/legal-pages.test.tsx`.

## Security setup

Once the project is on GitHub, the owner runs `bash scripts/setup-security.sh`. It asks before each change and is safe to repeat, for example after a change of plan or owner. Before you require checks on `main`, see Web CI run once: a billing problem would block every merge.

- **Scan locally**, with Docker running: `bash scripts/security-scans.sh gitleaks` reads the staged files, and `semgrep` in its place reads the whole folder. `git config --local security.gitleaks false` turns off the check before each commit.
- **If you chose Gitleaks for Web CI**, run Web CI once by hand: only that run reads the full history. It finds a secret after the push, so rotate what it finds.

## Connect the providers

Run every hosted command as `pnpm -w run supabase <command>`, never as a bare `supabase`: [the reason](../.claude/rules/supabase-project.md#commands). Run `pnpm dev:start` once before: it creates the hook secret without which the CLI refuses `supabase/config.toml`. On a Mac the first command opens a dialog of the system that asks for access to your Supabase login.

The project needs a GitHub repo, because Vercel imports it. If it has none, run the command that `scripts/create-project.sh` printed at the end: `gh repo create <project> --private --source=. && git push -u origin main && git push -u origin dev`. Log in once to `vercel` and to `npx wrangler`, for the commands of the captcha.

**Choose the address first**, because the captcha, the emails and the auth settings hold it. Use a domain of yours, and put the app, the sender of the emails and the support email on it. Without one you can still deploy at an address of `vercel.app`, but nobody else can receive an email.

In this order, because each step needs values of the one before. Do it twice: a project with real data for Production, and a second Supabase project without real data for Preview. An agent names the project and waits for a yes before each command that writes to it.

### Supabase

1. Create the project, and fill its row in `.claude/rules/supabase-project.md`: ref, URL and publishable key.
2. Decide the final address of Supabase Auth: `https://<ref>.supabase.co`, or a custom domain, which is a paid add-on. Turn the custom domain on now: the first login [registers the address](operations-sop/portable-identity.md#the-issuer-of-a-new-project), and after a later change every login is refused.
3. Check that `pnpm -w run supabase migration list --remote=<ref>` shows nothing applied, then `pnpm -w run supabase db push --remote=<ref>`.
4. In the dashboard open Authentication, Hooks, "Customize Access Token (JWT) Claims" and enable `public.custom_access_token_hook`. Until it is on, people log in and every request they make is refused. `config.toml` enables hooks only for local.
5. In Settings, API Keys, create a publishable key and a secret key named `default` if there are none. Do not use the legacy `anon` and `service_role` keys.

Keys of a hosted project never go in `apps/web/.env.local`: `pnpm dev:start` writes the local ones over them on every run.

### Vercel

**Keep it private until the end.** A new Vercel project protects its previews and leaves the production address public, and the import publishes `main` at once. So before the import open the settings of the team, Deployment Protection, and make Vercel Authentication for All Deployments the [default of new projects](https://vercel.com/docs/deployment-protection#how-team-default-settings-apply-to-new-projects). Only people with access to the Vercel project can open the app until you [open it](#open-it-to-people). After the import check it in the settings of the project, and give the team its old default back if other projects need it.

**Before the import**, merge a pull request from `dev` to `main` with the first two of these, and have the third at hand, or the first production build fails and names what is missing:

1. Your name, support email, logo, favicon, share image and email logo: [Make it yours](#make-it-yours).
2. The block of [Production](#production), with the ref of the production project.
3. The site key of the captcha: create the widget with [step 1 of Turnstile](operations-sop/first-deploy-checklist.md#turnstile), and leave the other steps for later.

Import the repo, set the root directory to `apps/web` and the install command to `cd ../.. && pnpm install --frozen-lockfile`, and keep the default build command. To use your domain, add it in the settings of the project. From then on Vercel deploys `main` to production on every merge, so the database goes first: [release-checklist.md](operations-sop/release-checklist.md#deploy). Add these variables on the import screen, because the import fails without them. If the address of the app changes later, correct it and redeploy. Each environment has the values of its own Supabase project, so check in the settings that those of Production are not also set for Preview:

| Variable                               | Value                                             |
| -------------------------------------- | ------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `https://<ref>.supabase.co`, or the custom domain |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable key, `sb_publishable_...`         |
| `SUPABASE_SERVICE_ROLE_KEY`            | The secret key, `sb_secret_...`                   |
| `NEXT_PUBLIC_SITE_URL`                 | The address of the app in that environment        |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`       | The site key of the captcha, only in Production   |

The optional ones are in `apps/web/.env.example`. Until the Preview project exists leave its variables empty: the preview build fails, which is better than a preview that writes to production data. A preview build whose Supabase URL contains the ref of `[remotes.production]` stops with an error; a custom Supabase domain is not recognized.

**Addresses.** In the Supabase dashboard of each project open Authentication, URL Configuration. Set the Site URL to the `NEXT_PUBLIC_SITE_URL` of that environment and add `<that address>/**` to the redirect URLs, or a sign-in link or button cannot return to the page it started from.

The supported Preview address is the one of the `dev` branch, which does not change: open that one, not the address of a single deploy. To support another, add it to the redirect URLs and to `ALLOWED_ORIGINS` of the Preview project.

**Sign-in with Apple or GitHub.** Register an app at the provider with the callback address `https://<ref>.supabase.co/auth/v1/callback`. In the dashboard, Authentication, Sign In / Providers, turn the provider on with the client id and the secret. GitHub gives you the secret. For Apple you generate it from a signing key, the `.p8` file, with the tool in the [Supabase guide](https://supabase.com/docs/guides/auth/social-login/auth-apple). Generate a new one [every 6 months](operations-sop/secret-rotation.md), or sign-in with Apple stops. Then add its name to `NEXT_PUBLIC_AUTH_PROVIDERS`. Each environment has its own.

### Email and Edge Functions

Follow [email-resend.md](operations-sop/email-resend.md). It deploys the Edge Functions and sets their secrets, among them `ALLOWED_ORIGINS`: the address of the app in Vercel, without which sign-up, uploads and invitations fail. Until you verify a domain, Resend delivers only to the account owner and reports success for the rest.

### Test users in the Preview

Optional. The Dev Toolbar of a local copy also works in the Preview of `dev`: whoever opens it changes from one test user to another without a password.

**Whoever can open that Preview can become its App Admin.** Accept it only while its Supabase project holds no real data, and turn it off before that changes.

1. Finish the steps above for the Preview project, and declare the [production project](#production) in `supabase/config.toml`: without it the command of step 3 stops, because it cannot tell one from the other.
2. In the settings of the Vercel project, Deployment Protection, check that Vercel Authentication covers the previews.
3. Create the users from a terminal. The command checks both things, names the project and waits for you to type `yes`. An agent cannot answer for you:

   ```bash
   pnpm test-users:create <ref of the Preview project> https://<address of the dev branch>
   ```

   Each user gets a long random password that the database makes and nobody sees. The command never uses `supabase/seed.sql`, whose password is public. Run it again when the list, `apps/web/lib/dev-toolbar/test-users.ts`, gets a new user: it creates only the accounts that are missing.

4. Turn it on for that branch, and deploy `dev` again. It works only at the `NEXT_PUBLIC_SITE_URL` of Preview:

   ```bash
   vercel env add TEST_USER_SIGN_IN preview dev --value true --no-sensitive --yes
   ```

To turn it off, delete `TEST_USER_SIGN_IN` in Vercel and deploy `dev` again. Any value but `true` leaves it off, and a production build stops when the variable exists.

That closes only the button. The access that someone already took stays: open sessions, changed passwords, accounts that someone made App Admin, and earlier deployments. Before the project holds real data, use a new Supabase project for it, or delete the test users and review every App Admin. In both cases, delete the earlier previews in Vercel.

The command never changes an account that exists. When someone used one and it left its case, as Sofia Turner does when she answers her invitation or opens her dashboard, the command names it, creates nobody and ends with an error. Her invitation lasts ten years, on purpose, unlike the seven days of a real one.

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
- A sign-up is finished with the emailed code of six digits, which only the send-email hook makes and sends: until it is on, nobody can finish a sign-up. `otp_length` is the code of Supabase Auth that nobody receives; keep it at 10, because its endpoint is public and does not count tries by code.
- Session limits need the Supabase Pro plan; on the free plan leave them out. `8h` and `30m` for financial or health data, `12h` and `1h` for internal tools, `24h` and `8h` for consumer products.
- Closed sign-up: set `enable_signup = false` only in `[remotes.production.auth]`. In `[remotes.production.auth.email]` it also turns off password login for everyone. With sign-up closed, a person without an account cannot accept an invitation, to an organization or to the app: create each account, the first admin included, in the Supabase dashboard. With it open, a stranger can register but sees no organization except their own.

### Password Pause

After 10 wrong passwords the password of an account stops working for one hour, and again after each further 10. Supabase Auth asks the database on each login, through its Password Verification Attempt hook. Local has it on. A hosted project needs the Team or Enterprise plan of Supabase for that hook, so it stays off until you turn it on. Without it, the captcha and the limits by IP address are the only brakes on someone who guesses passwords.

The first pause sends the owner one email, "Password paused", and each pause leaves a row in the Audit Log. When either fails, the pause stays. `system_logs` says so and an alert goes out, with one exception: a request that never reaches the function, because of a 404 or a timeout, shows only in `net._http_response`, which keeps each answer for 6 hours. So prove the call after you rotate the secret key, with step 3 of [secret rotation](operations-sop/secret-rotation.md#steps).

These steps were not yet proved on a hosted project, because none on the Team plan was available.

**Turn it off.** Read this first: while the hook is on, a missing function or a lost permission stops every login with a password. In the dashboard open Authentication, Hooks, "Password Verification Attempt", and disable it. It works at once and needs no deploy.

**Turn it on.**

1. Check that the Vault holds `project_url` and `secret_key`, row 8 of the [first deploy checklist](operations-sop/first-deploy-checklist.md). This must return both names: `select name from vault.secrets where name in ('project_url', 'secret_key')`. Without them the pause works, but its owner gets no email and nobody is alerted when a part of the pause fails.
2. Deploy the migrations and all the Edge Functions, because `send-security-notice` sends that email. Check in the SQL editor that this answers `true`:

   ```sql
   select has_function_privilege('supabase_auth_admin', 'public.password_verification_attempt_hook(jsonb)', 'execute');
   ```

3. In the dashboard open Authentication, Hooks, "Password Verification Attempt", choose Postgres and enable `public.password_verification_attempt_hook`.
4. In `[remotes.production.auth.hook.password_verification_attempt]` set `enabled = true`, or the next comparison shows a false difference.

**Prove it**, with a test account of your own:

1. Log in with one wrong password and then with the right one. The first is refused and the second gets in. If the right one is refused or the page shows another error, turn the hook off.
2. Log out and try 10 wrong passwords, then the right one. It must be refused with the same text as the wrong ones.
3. The email "Your password is paused for 1 hour" arrives at that account. If it does not, read what the function answered: `select status_code, error_msg, content from net._http_response order by id desc limit 3`. A 401 means that `secret_key` in the Vault is not a secret key of this project, and a 404 that the function is not deployed.
4. In `/admin/audit-logs`, a search for the address of that account shows one "Password paused" row, with 60 minutes.
5. Reset the password with the button of the email. You get in at once.
6. This must return no rows: `select * from system_logs where source in ('auth.password_pause', 'send-security-notice') and created_at > now() - interval '1 hour'`. Make the interval cover your proof and nothing older. The message of a row says what failed: the count, the Audit Log row, the email or its request, or the end of the pause by the new password.

### What is not in the migrations

Once you are the [first admin](operations-sop/first-deploy-checklist.md#first-admin), write both legal pages in `/admin/settings` of the hosted project. They start empty, and until they are published sign-up asks nobody to accept the terms.

### Open it to people

1. Go through [first-deploy-checklist.md](operations-sop/first-deploy-checklist.md), all but the alerts. `bash scripts/open-first-deploy-issue.sh` opens a GitHub issue with one checkbox for each row, if the project does not have it yet.
2. In Vercel set Deployment Protection back to Standard Protection. From here anyone can open the production address.
3. Test the [alerts](operations-sop/first-deploy-checklist.md#alerts), which send requests with no Vercel session, and run the [smoke test](operations-sop/release-checklist.md#smoke-test). Then share the address.
