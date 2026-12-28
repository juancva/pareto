# Fork guide

How to start a new project from this template, and what to change in it.

The shortest path is `/start-here` in Claude Code, run in the template repo. It asks for the name and runs the steps below in order. Use this guide to do it by hand, or to look up a step.

## Create the project

Needs Docker running, the Supabase CLI, pnpm and, unless you pass `--no-github`, an authenticated `gh`. `jq` is optional.

```bash
./scripts/create-project.sh <project-name>
```

Add `--no-github` to skip the GitHub repo.

The script copies the last commit of the template to `~/code/<project-name>`, so local secrets and uncommitted changes stay behind, without the paths listed in `.templateignore`, renames `CLAUDE.md.template` to `CLAUDE.md`, sets the project name, assigns ports that no other project under `~/code` uses, nor its worktrees in slots 1 to 9, commits on `main` and `dev`, and opens the GitHub issue "Before the first deploy" with one checkbox for each pending item. If the repo already existed or you passed `--no-github`, open it later with `bash scripts/open-first-deploy-issue.sh`, inside the project. Migrations are kept as they are (ADR-0147). The project receives `.claude/rules` and the setup skills, so `/setup-providers` runs inside it. Only `/start-here` and this script run from the template.

Do not rename the `@repo/*` package scope: it is neutral on purpose, and CI checks it (ADR-0137).

## First run

```bash
cd ~/code/<project-name>
pnpm install
pnpm dev:start
pnpm typecheck && pnpm lint && pnpm test
```

Use `pnpm dev:start`, not `pnpm dev`. The first one starts Supabase, writes `apps/web/.env.local` and uses the port assigned to the project. With plain `pnpm dev` the port does not match the auth redirect URLs, and login breaks. There is no root `tsconfig`, so `npx tsc --noEmit` at the root checks nothing; use `pnpm typecheck`.

Test users and local services: [operations-sop/local-setup.md](operations-sop/local-setup.md).

## Decide before you build

| Question                                      | Template default           | Cost of changing later                                                                                                                                         |
| --------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Can one user belong to several organizations? | Yes, with one role in each | High. It changes the schema and every policy (ADR-0143)                                                                                                        |
| Is signup open?                               | Yes                        | Low. Organization invitations need it open (see Production)                                                                                                    |
| Can users deactivate their own account?       | No, only an admin can      | Medium, see below                                                                                                                                              |
| How is English text capitalized?              | Sentence case everywhere   | Low, but pick one and write it in [standards/frontend-ui.md](standards/frontend-ui.md). A common alternative is Title Case for navigation and page titles only |
| Another backend than Supabase?                | Not supported              | High. Auth, row security, migrations and hooks depend on it                                                                                                    |

**Account deactivation.** Admins use `deactivate_user` and `reactivate_user`. Before you add a self-service version, decide:

- Whether other members still see a deactivated profile. Today they do not: a client reads only its own profile, and `get_organization_members`, which any current member can call, lists active members.
- What happens to the content they created. Today nothing changes.
- Whether you also need deletion. Deactivation keeps the personal data, so it does not cover a legal request to be forgotten, and no delete flow exists.

Deactivation ends the user's Supabase sessions. Postgres checks the current session, bound app actor and active profile on private reads and writes. Private layouts also call `requireActiveUser()` for navigation and feedback.

**Personal organization.** Decide who should get one on first visit. For external customers, check the specific account or record relationship before granting access. Restrict `open_my_organization` on the server if customers must not create organizations. Test direct calls as well as navigation.

**Replacing Auth.** Preserve the app UUID and follow the [portable identity rollout and verification](operations-sop/portable-identity.md).

## Make it yours

1. Fill the `<FILL_IN>` placeholders in `CLAUDE.md`.
2. Apply your brand with the table in [DESIGN.md](../DESIGN.md#rebrand).
3. Replace the marketing copy in `apps/web/components/marketing/`, or remove the `(marketing)` route group if the product starts at login.
4. Replace the legal texts, edited in `/admin/settings`. The seeded ones are placeholders.
5. Add your tables in new migrations. Never edit the existing ones.

`components/ui/` stays managed by the shadcn CLI, and decision records are not edited to say something else: write a new one.

## Connect the providers

`/setup-providers` wires a remote Supabase project, Vercel and Resend, one after the other. By hand:

**Vercel.** Import the repo and set the root directory to `apps/web`, the install command to `cd ../.. && pnpm install --frozen-lockfile` and leave the default build command. Copy the variables from `apps/web/.env.example`, with production values, and tick only the Production environment.

Previews get their own values, ticked for Preview only: the URL and keys of a second Supabase project that holds no real data, and no Resend key. Until that project exists leave them empty: the preview build fails, which is better than a preview that writes to production data. Once `[remotes.production]` below has the project ref, a preview build whose Supabase URL contains it stops with an error; a custom Supabase domain is not recognized.

**Email.** Follow [integrations/email-resend.md](integrations/email-resend.md). Until you verify a domain, Resend delivers only to the account owner and reports success for the rest.

**Role claim.** A database hook adds the `app_role` claim to the token (ADR-0129). The local config enables the hook; a remote project does not read that config. In the Supabase dashboard open Authentication, Hooks, "Customize Access Token (JWT) Claims" and select `public.custom_access_token_hook`. Register the exact token issuer explicitly for the target project as described in [the identity rollout](operations-sop/portable-identity.md#apply-in-order). The hook supplies the role hint used in navigation. Verify both that claim and the database identity with an active account:

```bash
bash .claude/skills/setup-providers/scripts/smoke.sh smoke_app_role_claim
```

Locally, a change to any hook applies only after `supabase stop && supabase start`; `supabase db reset` does not reload it.

## Production

Add this to `supabase/config.toml`. It replaces the relaxed local values.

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

- Keep `enable_confirmations` and `double_confirm_changes` on together: without the first, Supabase Auth ignores the second, and a stolen session can move the account to another address with one link. Invitations need the first one in every environment that sends real email (ADR-0144).
- A sign-up is finished with the emailed code (ADR-0145). The page accepts six digits, and only the send-email hook makes and sends them (ADR-0146): until it is on, nobody can finish a sign-up. `otp_length` is the code of Supabase Auth that nobody receives; keep it at 10, because its endpoint is public and does not count tries by code.
- Session limits: `8h` and `30m` for financial or health data, `12h` and `1h` for internal tools, `24h` and `8h` for consumer products.
- Closed sign-up: set `enable_signup = false` only in `[remotes.production.auth]`. In `[remotes.production.auth.email]` it also turns off password login for everyone. With sign-up closed, an invited person without an account cannot accept: create each account, the first admin included, in the Supabase dashboard. With it open, a stranger can register but sees no organization except their own.

Then go through [operations-sop/pre-fork-security-checklist.md](operations-sop/pre-fork-security-checklist.md) and [operations-sop/release-checklist.md](operations-sop/release-checklist.md).

## Take the live screens into a project with users

A project made before ADR-0151 that already has users needs two releases. Tabs that are open during the first one listen only to the old triggers, and would go silent without them.

1. Everything except `supabase/migrations/20261228053000_remove_the_old_realtime_layer.sql`. Until the second release three checks fail because the old layer is there: `scripts/verify-post-squash-hardening.sql`, and `change-notices` and `welcome-idempotency` in `apps/web/tests/integration/`.
2. That migration, once no tab from before the first release is open. Give it a date later than your last migration, or `supabase db push` refuses it.

## Keep template content out of forks

`.templateignore` lists what a fork does not receive. Add a line when you add something that only makes sense here.
