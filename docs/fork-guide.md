# From a new project to its first deploy

## First run

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test
pnpm dev:start    # keeps running: open another terminal for more commands
```

Use `pnpm dev:start`, not `pnpm dev`. The first one starts Supabase, writes `apps/web/.env.local` and uses the port assigned to the project. With plain `pnpm dev` the port does not match the auth redirect URLs, and login breaks. There is no root `tsconfig`, so `npx tsc --noEmit` at the root checks nothing.

What to install, test users and local services: [local-setup.md](operations-sop/local-setup.md).

## Security setup

Run `bash scripts/setup-security.sh` with the owner after connecting GitHub, including after a transfer or plan change. The creator offers it interactively. Review inherited controls and current plan entitlements first. Decline any change you cannot verify. A failed rules lookup can mean missing access.

- Local only or private Free: run tests locally. With Docker running, use `bash scripts/security-scans.sh gitleaks` for staged files and `bash scripts/security-scans.sh semgrep` for the directory. The optional pre-commit check applies to this clone after installation. Disable it with `git config --local pareto.gitleaks false`. Local hooks can be skipped.
- On GitHub, prefer available native controls. For missing coverage, the optional Web CI checks run in the static job. Semgrep Community downloads registry rules. Gitleaks examines incoming commits after push. Run Web CI manually once for the full history. Review alerts and rotate exposed credentials.
- Verify Actions billing and a real run before requiring checks on main. Check the PR results against effective rules, including inherited rules. Keep one runner provider until comparable runs show a benefit in wait time and cost. A paid plan, an external app or a provider change needs the owner's separate approval.

## Decide before you build

| Question                                      | Default                    | Cost of changing later                                                                                                              |
| --------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Can one user belong to several organizations? | Yes, with one role in each | High. It changes the schema and every policy                                                                                        |
| Is sign-up open?                              | Yes                        | Low. Organization invitations need it open (see Production)                                                                         |
| Can users deactivate their own account?       | No, only an admin can      | Medium, see below                                                                                                                   |
| How is English text capitalized?              | Sentence case everywhere   | Low, but pick one and write it in [DESIGN.md](../DESIGN.md). A common alternative is Title Case for navigation and page titles only |
| Another backend than Supabase?                | Not supported              | High. Auth, row security, migrations and hooks depend on it                                                                         |

**Account deactivation.** Admins use `deactivate_user` and `reactivate_user`. Before you add a self-service version, decide:

- Whether other members still see a deactivated profile. Today they do not: `get_organization_members` lists active members.
- What happens to the content they created. Today nothing changes.
- Whether you also need deletion. Deactivation keeps the personal data, so it does not cover a legal request to be forgotten, and no delete flow exists.

**Personal organization.** Whoever has never been a member of an organization gets one on their first visit; an invited person who accepted does not. If your customers must not create organizations, restrict `open_my_organization` in the database, not only in the navigation.

**Another login provider.** User ids do not depend on Supabase Auth: [portable-identity.md](operations-sop/portable-identity.md).

## Make it yours

1. Fill the `<FILL_IN>` in `CLAUDE.md` and in `.github/SECURITY.md`.
2. Apply your brand with the table in [DESIGN.md](../DESIGN.md#rebrand).
3. Replace the marketing copy in `apps/web/app/(marketing)/page.tsx` and `apps/web/components/marketing/`. If the product starts at login, follow [Start at login](#start-at-login) instead.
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

## Connect the providers

Hosted commands need the Supabase CLI 3: with `supabase --version` below 3, `--remote` does not exist and a bare `db push` writes to the linked project.

In this order, because each step needs values of the one before. Do it twice: a project with real data for Production, and a second Supabase project without real data for Preview. An agent names the project and waits for a yes before each command that writes to it.

### Supabase

1. Create the project, and write its ref in `.claude/rules/supabase-project.md`.
2. Check that `supabase migration list --remote=<ref>` shows nothing applied, then `supabase db push --remote=<ref>`.
3. In the dashboard open Authentication, Hooks, "Customize Access Token (JWT) Claims" and enable `public.custom_access_token_hook`. The first login registers the project in the database through it: until it is on, people log in and every request they make is refused. `config.toml` enables hooks only for local.
4. In Settings, API Keys, create a publishable key and a secret key named `default` if there are none. Do not use the legacy `anon` and `service_role` keys.

Keys of a hosted project never go in `apps/web/.env.local`: `pnpm dev:start` writes the local ones over them on every run.

### Vercel

Import the repo, set the root directory to `apps/web` and the install command to `cd ../.. && pnpm install --frozen-lockfile`, and keep the default build command. From then on Vercel deploys `main` to production on every merge, so the database goes first: [release-checklist.md](operations-sop/release-checklist.md#deploy). Then add these variables, each environment with the values of its own Supabase project:

| Variable                               | Value                                      |
| -------------------------------------- | ------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | `https://<ref>.supabase.co`                |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable key, `sb_publishable_...`  |
| `SUPABASE_SERVICE_ROLE_KEY`            | The secret key, `sb_secret_...`            |
| `NEXT_PUBLIC_SITE_URL`                 | The address of the app in that environment |

The optional ones are in `apps/web/.env.example`. Until the Preview project exists leave its variables empty: the preview build fails, which is better than a preview that writes to production data. Once `[remotes.production]` below has the project ref, a preview build whose Supabase URL contains it stops with an error; a custom Supabase domain is not recognized.

**Addresses.** In the Supabase dashboard of each project open Authentication, URL Configuration. Set the Site URL to the `NEXT_PUBLIC_SITE_URL` of that environment and add `<that address>/**` to the redirect URLs, or a sign-in link or button cannot return to the page it started from.

The supported Preview address is the one of the `dev` branch, which does not change: open that one, not the address of a single deploy. To support another, add it to the redirect URLs and to `ALLOWED_ORIGINS` of the Preview project.

**Sign-in with Apple or GitHub.** Register an app at the provider with the callback address `https://<ref>.supabase.co/auth/v1/callback`. In the dashboard, Authentication, Sign In / Providers, turn the provider on with the client id and the secret it gave you. Then add its name to `NEXT_PUBLIC_AUTH_PROVIDERS`. Each environment has its own.

### Email and Edge Functions

Follow [email-resend.md](operations-sop/email-resend.md). It deploys the Edge Functions and sets their secrets, among them `ALLOWED_ORIGINS`: the address of the app in Vercel, without which sign-up, uploads and invitations fail. Until you verify a domain, Resend delivers only to the account owner and reports success for the rest.

## Production

Add this to `supabase/config.toml`. It changes nothing in the hosted project by itself: after `supabase config diff --remote=<ref>`, which only reads, settle each difference in the dashboard.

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

[remotes.production.auth.sessions]
timebox = "8h"
inactivity_timeout = "30m"
```

- Keep `enable_confirmations` and `double_confirm_changes` on together: without the first, Supabase Auth ignores the second, and a stolen session can move the account to another address with one link. Every environment that sends real invitations needs the first one: without it a stranger can register an invited address and accept the invitation.
- A sign-up is finished with the emailed code of six digits, which only the send-email hook makes and sends: until it is on, nobody can finish a sign-up. `otp_length` is the code of Supabase Auth that nobody receives; keep it at 10, because its endpoint is public and does not count tries by code.
- Session limits: `8h` and `30m` for financial or health data, `12h` and `1h` for internal tools, `24h` and `8h` for consumer products.
- Closed sign-up: set `enable_signup = false` only in `[remotes.production.auth]`. In `[remotes.production.auth.email]` it also turns off password login for everyone. With sign-up closed, an invited person without an account cannot accept: create each account, the first admin included, in the Supabase dashboard. With it open, a stranger can register but sees no organization except their own.

### What is not in the migrations

Once you are the [first admin](operations-sop/first-deploy-checklist.md#first-admin), write in `/admin/settings` of the hosted project the app name, which starts as "Pareto", and both legal pages, which start empty. In the Supabase dashboard upload your logo to the `app-assets` bucket as `branding/email-logo.png`: without it the emails show a broken image.

The support email and the postal address have no screen. Write them in the SQL editor of the hosted project. Until you do, the login page tells a blocked person to write to `support@example.test`, and the emails name no contact or address.

```sql
insert into public.app_settings (key, value, is_public)
values
  ('support_email', '"help@your-domain.com"', true),
  ('postal_address', '"123 Main St, City, Country"', true)
on conflict (key) do update set value = excluded.value, is_public = true;
```

Then go through [first-deploy-checklist.md](operations-sop/first-deploy-checklist.md) and [release-checklist.md](operations-sop/release-checklist.md). `bash scripts/open-first-deploy-issue.sh` opens a GitHub issue with one checkbox for each row, if the project does not have it yet.
