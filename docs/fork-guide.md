# Fork Guide: Creating a New Project from Pareto

How to create a new project using this pareto as a starting point.

## Start here (recommended): `/start-here`

From Claude Code, run `/start-here` in the Pareto template repo. It is the guided entry point: it
asks which backend you want, then orchestrates the steps below in the correct order so you do not
have to sequence them by hand.

- **Supabase (fully supported):** it runs `create-project.sh`, boots the fork with `pnpm dev:start`
  (env + correct port), verifies with `pnpm typecheck`, then points you to brand + `/setup-providers`
  - the pre-fork security checklist. End state: app on localhost with working login.
- **GCP / Convex / other:** it tells you that backend is not implemented yet, leaves a clean working
  base (no strip), and opens a `/handoff` planning thread to design it.

The rest of this guide is the manual reference: `/start-here` runs these steps for you, and they are
documented here for when you prefer to run them by hand or the skill is unavailable.

## Using a different backend (GCP / Convex / other)

Pareto is Supabase-first. Supabase is the only backend with a supported fork path today; GCP, Convex,
and anything else are **not implemented**. This is a deliberate v1 scope, not an oversight: the data
layer (auth, RLS, migrations, hooks, the typed client) is too coupled to abstract behind a cheap
runtime adapter, so the backend is chosen at scaffold time rather than swapped at runtime (ADR-0124).

What `/start-here` does if you pick a non-Supabase backend:

- Gives an honest "not implemented yet" message (no silent half-setup).
- Scaffolds the full working base anyway: monorepo, design system, UI, tooling, tests. The Supabase
  data layer is left **in place**, not stripped (stripping is a larger, separate effort, deferred).
- Records the choice in `.pareto/setup-state.json` (`.backend`) and opens a `/handoff` planning thread
  to design that backend.

Swapping the data layer to a different backend is a project you design in that handoff thread, not a
flag this template ships. First-class support for a specific non-Supabase backend would be a new ADR
that supersedes ADR-0124 (see its Revisit triggers). Until a real fork needs it, building the swap
ahead of time is speculative scaffolding the template deliberately avoids.

## Choosing a Fork Profile

Pareto ships two fork profiles. Pick one based on how much template history you want to inherit.

| Profile            | Command                                    | ADRs in `docs/decisions/`           | When to choose                                                          |
| ------------------ | ------------------------------------------ | ----------------------------------- | ----------------------------------------------------------------------- |
| **Full** (default) | `./scripts/create-project.sh <name>`       | ~94 (all Pareto-as-product history) | Long-term product, multi-team, want full decision context to learn from |
| **Light**          | `./scripts/create-project-light.sh <name>` | ~10 (foundational only)             | Proof-of-concept, side project, solo dev who wants a clean slate        |

Both profiles share the same code, standards, agents, rules, and migrations. The only difference is the ADR set:

- **Full** preserves every architectural decision (logging primitives, RLS, monorepo, plus phase scoping, UI placement, feature roadmap, etc.).
- **Light** keeps only architectural inviolables (~10 ADRs: logging, RLS, backend layer, monorepo contract, entity-hook SSoT, redirect security, etc.). The rest moves to `docs/archive/fork-light-adrs-archive/` with an INDEX.md you can re-promote from.

The foundational set is customizable: edit `scripts/fork-profiles/foundational-adrs.txt` (one ADR ID per line, comments allowed) before running `create-project-light.sh`.

> **Not sure?** Default to **Full**. The archived ADRs are easy to skim and prevent re-deriving decisions Pareto has already made. Choose **Light** only when the volume of ADRs is real friction (1-week prototype, throwaway POC). Standards, rules, and agents are NOT filtered in either profile (filtering them would break cross-references). See ADR-0103.

## Quick Start (automated)

```bash
cd ~/code/pareto
./scripts/create-project.sh <project-name>            # Full profile
./scripts/create-project-light.sh <project-name>      # Light profile
```

The full command handles everything: copy, cleanup, git init, and GitHub repo creation. The light command wraps the full command and adds the ADR archive step on top (one extra commit on the initial main branch).

**Flags (both scripts):**

- `--no-github`: skip GitHub repo creation (local only)

## Pre-requisites

| Tool                   | Check command           | Install                                 |
| ---------------------- | ----------------------- | --------------------------------------- |
| Docker Desktop         | `docker info`           | docker.com                              |
| Supabase CLI           | `supabase --version`    | `brew install supabase/tap/supabase`    |
| GitHub CLI             | `gh auth status`        | `brew install gh`                       |
| pnpm                   | `pnpm --version`        | `npm install -g pnpm`                   |
| jq (optional)          | `jq --version`          | `brew install jq`                       |
| stripe-cli (optional)  | `stripe --version`      | `brew install stripe/stripe-cli/stripe` |
| cloudflared (optional) | `cloudflared --version` | `brew install cloudflared`              |

## What the Script Does

1. **Copies pareto** using rsync with exclusions from `.templateignore`
2. **Cleans pareto-specific files** (dogfood-output, MEMORY.md)
3. **Updates project identity** (package.json name, supabase config.toml project_id)
4. **Keeps the migrations** as they are (ADR-0138)
5. **Initializes git** with a clean commit on main
6. **Creates GitHub repo** (private) and pushes main + dev branches

## Product architecture decisions (decide before you build)

Some choices have no universal default: they depend on the product you are building.
Decide them consciously at fork time, before Phase D (domain schema), because they are
far cheaper to set now than to retrofit later. The template ships a sensible default for
each; opt in only when your product needs the alternative.

| Decision                                                                                       | Template default                                                           | Opt in if...                                                                                | Blueprint                                      |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| **Multi-org per user** (one user belongs to many organizations, with a different role in each) | Single-org per user (`org_role` on `profiles`; one org created per signup) | Your product is a collaboration tool, marketplace, agency, or anything with an org switcher | `docs/specs/multi-org-readiness.md` (ADR-0118) |

How to opt in: read the blueprint's re-evaluation note first, then hand it to
`/shape-spec` (or your era's planning skill) in high-effort mode. It re-plans the
refactor against the live code. The default needs no action.

> Roles themselves are already industry-aligned and need no change: app-level
> `admin | standard`, org-level `owner | admin | member`. They are enums (closed value
> sets), not booleans, on purpose. The full rationale and evidence is in
> `docs/context/domain-rules/roles-permissions.md`.

## After the Script: Customize

### Must customize (Phase B)

| File                   | What to change                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `CLAUDE.md`            | Fill in `<FILL_IN>` placeholders (project purpose, routes, PM tool). Auto-generated from template by the script. |
| `package.json`         | Description (name already set by script)                                                                         |
| `supabase/config.toml` | Verify project_id (already set by script)                                                                        |

### Branding assets (logo, favicon, email logo)

Pareto apps are **single-brand**: the brand lives in fixed assets, not a runtime setting. There are
exactly three brand assets, each in a known place. Replace these three files and your brand is set
across app, browser tab, and emails (ADR-0130).

| Asset                               | File to change                                        | Format             | Notes                                                                                                                                                                                                                                                                  |
| ----------------------------------- | ----------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App logo (sidebar, auth, marketing) | `apps/web/components/pareto-logo.tsx`                 | SVG (inline)       | One component, shared by all four web surfaces — edit the SVG and every surface updates. Stays fixed in code (not DB-driven).                                                                                                                                          |
| Favicon (browser tab)               | `apps/web/app/icon.*` / `apps/web/app/favicon.ico`    | square PNG/ICO     | Static file; Next.js serves it cached.                                                                                                                                                                                                                                 |
| Email logo                          | `supabase/storage/app-assets/branding/email-logo.png` | **horizontal PNG** | Email clients do not render SVG, so this is a PNG. Served from Supabase Storage; `getBrand` derives the public URL from `SUPABASE_URL`. After replacing it, run `supabase db reset` (local) so the bucket re-seeds; on remote it uploads on the next `db push`/deploy. |

The email logo is intentionally NOT in `app_settings` (a fixed logo is a constant, not a setting).
If you ever go white-label (per-tenant logos), re-introduce a setting then — see ADR-0130.

### Do NOT modify

| Path              | Why                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| `components/ui/`  | shadcn/ui primitives (read-only by convention)                                                                |
| `docs/decisions/` | Architecture Decision Records (~94 in Full, ~11 in Light; rest under `docs/archive/fork-light-adrs-archive/`) |

### Typical customization phases

| Phase | What                                                                       | Session |
| ----- | -------------------------------------------------------------------------- | ------- |
| B     | Project identity (CLAUDE.md placeholders)                                  | 1       |
| C+E   | Provider wiring (Supabase remote + Vercel + Resend) via `/setup-providers` | 1       |
| D     | Domain schema (your project's tables + RLS + seed)                         | 1-2     |

#### Phase C+E: Provider wiring

Run `/setup-providers` from Claude Code. The skill orchestrates Supabase remote, Vercel, and Resend in one pass: idempotency scan, sequential dispatch, resumable state at `.pareto/setup-state.json`. Auth emails (signup confirmation, password reset, magic link) ride on the Resend SMTP block in `supabase/config.toml` once Resend is wired.

Flags worth knowing:

- `--dry-run` lists what would change without writing.
- `--resume` skips providers already at `status: ready`.
- `--only=supabase|vercel|resend` re-runs a single provider after key rotation.

If you prefer a different email provider (Postmark, SendGrid, etc.), skip Resend in the orchestrator and edit `[auth.email.smtp]` in `supabase/config.toml` manually with the new SMTP credentials.

Full reference: `docs/integrations/setup-providers.md`. v1 scope decision: `docs/decisions/0107-setup-providers-v1-scope.md`.

#### Email setup (brand, transport, optional webhook)

`/setup-providers` activates email end-to-end during the Resend step. What it does (ADR-0111):

1. **Brand prompts.** It asks for your app name, support email, and sending domain, then writes them into `app_settings` (the seeded defaults are `"Pareto"` / `"support@example.com"`). Both the welcome email and the auth email templates read brand from there, so no brand string is hardcoded. To change brand later: `/setup-providers --only=brand`.

2. **Local vs remote split (ADR-0109).** Local development never sends real mail: Mailpit (`http://127.0.0.1:54324`) captures every email so signup/recovery flows work offline. Real sending happens only on staging/prod via Resend. You do not configure SMTP in `supabase/config.toml`; the committed file stays Mailpit-only.

3. **Auth email templates are baked.** GoTrue cannot inject brand at render time, so the skill bakes your brand into `supabase/templates/*.html` (gitignored outputs; the `.html.tmpl` sources are tracked). After any brand change, re-bake with `/setup-providers --only=templates` (or `bash .claude/skills/setup-providers/scripts/build-auth-templates.sh`), then locally run `supabase stop && supabase start` so GoTrue picks up the new templates (`supabase db reset` alone does not reload GoTrue config).

4. **Transport wiring uses native integrations (default).** The skill guides you to connect Resend to Supabase (Auth SMTP) and Resend to Vercel (the `RESEND_API_KEY` for the welcome seam, marked **Production-only** so Preview deploys never send real mail). A scriptable Management-API alternative exists if you prefer it; only that path needs `SUPABASE_ACCESS_TOKEN`.

5. **Delivery webhook (optional, Track C).** The skill offers to register a Resend webhook (`resend webhooks create`) that records delivery/bounce/open events. Email works fully without it; enable it only if you want delivery observability. It doubles as the template's reference secure-webhook pattern (Svix verify + dedup + response-first) for you to copy for Stripe/RevenueCat/Twilio.

**Verify it:** local, `bash .claude/skills/setup-providers/scripts/smoke.sh smoke_email local` signs up a throwaway address and asserts your brand lands in Mailpit. Staging (sends real mail, opt-in): `RESEND_API_KEY=... RESEND_FROM_EMAIL=... bash .claude/skills/setup-providers/scripts/smoke.sh smoke_email staging`.

#### Phase D+: Webhook Dev Tools

If your project will receive webhooks (payments, notifications, email events, RevenueCat), install dev tools for local testing:

- **Stripe:** `stripe-cli` handles HMAC automatically. Use instead of a tunnel.
- **Everything else:** `cloudflared tunnel --url http://localhost:PORT` generates a public HTTPS URL.

Run `/local-tunnel` for guided per-service setup. Full setup: `docs/operations-sop/machine-setup.md` section 6.

## Post-Setup Verification

After running the script, verify everything works:

```bash
cd ~/code/<project-name>
pnpm install
pnpm dev:start           # creates local secrets, applies migrations + seed, starts Next.js

# Verify it compiles and passes checks
pnpm typecheck           # TypeScript across the monorepo (NOT `npx tsc --noEmit`:
                         # there is no root tsconfig, so that prints help and checks nothing)
pnpm lint                # ESLint clean
pnpm vitest run          # tests pass

# Canonical first run. dev:start creates apps/web/.env.local, injects Supabase
# keys from `supabase status`, frees + uses the fork's assigned port, and boots Next.js.
pnpm dev:start
```

> Use `pnpm dev:start`, not plain `pnpm dev`. Plain `pnpm dev` runs `next dev`, which
> ignores the fork's assigned port (defaults to 3000) and does NOT inject env. On a
> mismatched port your `NEXT_PUBLIC_SITE_URL` and the Supabase auth redirect URLs no
> longer line up, so login redirects break. `dev:start` honors the assigned port.

Required vars (the dev server fails fast if missing): `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
`dev:start` fills the Supabase ones automatically; set `NEXT_PUBLIC_SITE_URL` (localhost in
dev, prod URL in production: it drives canonical URLs in JSON-LD, OG tags, sitemap, and auth
email redirects).

Going to production: add the block below to `supabase/config.toml` (it replaces the relaxed local auth defaults), and walk `~/.agents/skills/standards/reference/security-principles.md` (ALLOWED_ORIGINS, prod auth overrides, verified sending domain) before the first non-local deploy.

1. Set `project_id` to the production project ref and replace `<FILL_IN_PROD_DOMAIN>`.
2. Tighten the session limits for sensitive data: fintech or healthcare `8h` / `30m`, internal admin tools `12h` / `1h`, consumer SaaS `24h` / `8h`.
3. Invite-only app: also set `enable_signup = false` under `[remotes.production.auth]` and `[remotes.production.auth.email]`.
4. Run `supabase db push --project-ref <prod-ref>`, then check in the dashboard that "Confirm email" is ON and that the rate limits are the production values.

```toml
[remotes.production]
project_id = "<FILL_IN_PROD_REF>"

[remotes.production.auth]
site_url = "https://<FILL_IN_PROD_DOMAIN>"
additional_redirect_urls = ["https://<FILL_IN_PROD_DOMAIN>/**"]

[remotes.production.auth.email]
enable_confirmations = true
secure_password_change = true
max_frequency = "60s"

[remotes.production.auth.sessions]
timebox = "8h"
inactivity_timeout = "30m"
```

### `app_role` JWT claim (auth hook): manual enable on remote

The template injects `app_role` into every JWT via a Custom Access Token Hook
(`public.custom_access_token_hook`, ADR-0129). The proxy edge-gate and the instant role-aware
login redirect read this claim. The migration ships the function + grants, but **enabling the
hook is a separate, per-environment step**:

- **Local:** `supabase/config.toml` enables it (`[auth.hook.custom_access_token]`). Nothing to do.
- **Remote (staging/prod):** `config.toml` does NOT apply. Enable it manually in
  Dashboard > Authentication > Hooks > "Customize Access Token (JWT) Claims" and point it at
  `public.custom_access_token_hook`. **Skipping this locks admins out of `/admin`:** the proxy
  edge-gate is fail-safe (absent claim = non-admin, ADR-0129), so without the claim it bounces
  every user — including real admins — to the portal. Standard users and login redirects keep
  working (redirect degrades to a DB round-trip), which makes the breakage easy to miss until
  an admin complains. That is why the smoke below fails loudly.

Local gotchas (both produce a login that works but a JWT with NO `app_role`):

1. **Hook env loads only on `supabase start`.** GoTrue reads
   `GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_*` at boot. A `supabase db reset` or a
   `docker restart supabase_auth_<project>` does NOT reload it. After enabling or changing the
   hook in `config.toml`, run `supabase stop && supabase start` (a fresh `pnpm dev:start` also
   boots clean).
2. **Orphan `supabase db reset` races the schema.** A `db reset` you abandoned (timeout) can keep
   running in the background and recreate the DB underneath later commands, making the hook
   function appear and disappear. Before re-running anything: `pkill -f "supabase db reset"` and
   confirm `ps aux | grep "db reset"` is empty.

**Verify it (fails loudly when the claim is missing):**

```bash
bash .claude/skills/setup-providers/scripts/smoke.sh smoke_app_role_claim
```

**Check in browser:**

- Landing page loads at localhost:3000
- Login page at /login
- Supabase Studio at localhost:54323 shows all tables

## Manual Fork (if script fails)

If the script doesn't work for your setup, here are the manual steps:

```bash
# 1. Copy with exclusions
rsync -a --exclude-from=.templateignore ~/code/pareto/ ~/code/<project-name>/

# 2. Clean pareto content
cd ~/code/<project-name>
rm -rf dogfood-output
: > MEMORY.md

# 3. Update identity
# Edit package.json name, supabase/config.toml project_id

# 4. Init git
git init -b main
git add .
git commit -m "chore: initial setup from pareto"

# 5. GitHub (optional)
gh repo create <project-name> --private --source=. --push
git checkout -b dev
git push -u origin dev
```

## .templateignore

The `.templateignore` file in the pareto root lists paths excluded during fork. Edit it when you add new pareto-specific content that shouldn't leak into forks.

Current exclusions:

- `.git`, `node_modules`, `.next`, `.turbo` (build/cache)
- `.env.local` (secrets)
- `.claude/settings.local.json`, `.claude/agent-memory`, `.claude/worktrees` (machine-specific)
- `dogfood-output`, `MEMORY.md`, `AGENTS.md` (pareto-specific content)
