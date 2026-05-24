# Fork Guide: Creating a New Project from Pareto

How to create a new project using this pareto as a starting point.

## Choosing a Fork Profile

Pareto ships two fork profiles. Pick one based on how much template history you want to inherit.

| Profile | Command | ADRs in `docs/decisions/` | When to choose |
|---------|---------|---------------------------|----------------|
| **Full** (default) | `./scripts/create-project.sh <name>` | ~94 (all Pareto-as-product history) | Long-term product, multi-team, want full decision context to learn from |
| **Light** | `./scripts/create-project-light.sh <name>` | ~11 (foundational only) | Proof-of-concept, side project, solo dev who wants a clean slate |

Both profiles share the same code, standards, agents, rules, and migrations. The only difference is the ADR set:

- **Full** preserves every architectural decision (logging primitives, RLS, monorepo, plus phase scoping, UI placement, feature roadmap, etc.).
- **Light** keeps only architectural inviolables (~11 ADRs: logging, RLS, backend layer, monorepo contract, entity-hook SSoT, redirect security, cross-platform parity, etc.). The rest moves to `docs/archive/fork-light-adrs-archive/` with an INDEX.md you can re-promote from.

The foundational set is customizable: edit `scripts/fork-profiles/foundational-adrs.txt` (one ADR ID per line, comments allowed) before running `create-project-light.sh`.

> **Not sure?** Default to **Full**. The archived ADRs are easy to skim and prevent re-deriving decisions Pareto has already made. Choose **Light** only when the volume of ADRs is real friction (1-week prototype, throwaway POC). Standards, rules, and agents are NOT filtered in either profile (filtering them would break cross-references). See ADR-0103.

## Quick Start (automated)

```bash
cd ~/code/pareto
./scripts/create-project.sh <project-name>            # Full profile
./scripts/create-project-light.sh <project-name>      # Light profile
```

The full command handles everything: copy, cleanup, migration squash, git init, and GitHub repo creation. The light command wraps the full command and adds the ADR archive step on top (one extra commit on the initial main branch).

**Flags (both scripts):**

- `--no-github`: skip GitHub repo creation (local only)
- `--no-squash`: keep all migrations as-is (don't squash to 3)

## Pre-requisites

| Tool           | Check command        | Install                              |
| -------------- | -------------------- | ------------------------------------ |
| Docker Desktop | `docker info`        | docker.com                           |
| Supabase CLI   | `supabase --version` | `brew install supabase/tap/supabase` |
| GitHub CLI     | `gh auth status`     | `brew install gh`                    |
| pnpm           | `pnpm --version`     | `npm install -g pnpm`                |
| jq (optional)  | `jq --version`       | `brew install jq`                    |
| stripe-cli (optional) | `stripe --version` | `brew install stripe/stripe-cli/stripe` |
| cloudflared (optional) | `cloudflared --version` | `brew install cloudflared` |

## What the Script Does

1. **Copies pareto** using rsync with exclusions from `.templateignore`
2. **Cleans pareto-specific files** (dogfood-output, MEMORY.md)
3. **Updates project identity** (package.json name, supabase config.toml project_id)
4. **Squashes migrations** (57 iterative files into 3 clean domain-organized files)
5. **Initializes git** with a clean commit on main
6. **Creates GitHub repo** (private) and pushes main + dev branches

## After the Script: Customize

### Must customize (Phase B)

| File                             | What to change                                            |
| -------------------------------- | --------------------------------------------------------- |
| `CLAUDE.md`                                  | Fill in `<FILL_IN>` placeholders (project purpose, routes, PM tool). Auto-generated from template by the script. |
| `package.json`                               | Description (name already set by script)                               |
| `supabase/config.toml`                       | Verify project_id (already set by script)                              |

### Do NOT modify

| Path                    | Why                                              |
| ----------------------- | ------------------------------------------------ |
| `components/ui/`        | shadcn/ui primitives (read-only by convention)   |
| `docs/decisions/`       | Architecture Decision Records (~94 in Full, ~11 in Light; rest under `docs/archive/fork-light-adrs-archive/`) |

### Typical customization phases

| Phase | What                                               | Session |
| ----- | -------------------------------------------------- | ------- |
| B     | Project identity (CLAUDE.md placeholders)           | 1       |
| C     | Email provider (Resend SMTP for auth emails)       | 1       |
| D     | Domain schema (your project's tables + RLS + seed) | 1-2     |
| E     | Hosting (Supabase remote + Vercel + domain + DNS)  | 1       |

#### Phase C: Email provider setup

Pareto ships with Resend SMTP pre-configured in `supabase/config.toml`. Auth emails (signup confirmation, password reset, magic link) go through this SMTP by default.

**If keeping Resend (recommended):**

1. Run `/resend-setup` — asks for your domain and Resend API key, adds `mail.<domain>` via the Resend API, configures DNS records automatically (Vercel CLI) or shows a table for manual entry, and verifies the domain.
2. Add to `.env.local`:
   ```
   RESEND_API_KEY=re_xxxxxxxxxxxx
   ```
3. Update `supabase/config.toml` `[auth.email.smtp]`: set `admin_email` and `sender_name` for your project.
4. Update `CLAUDE.md` and `agent-os/product/tech-stack.md` to reflect your domain.

**If switching providers (Postmark, SendGrid, etc.):**

1. Replace `[auth.email.smtp]` in `supabase/config.toml` with your provider's SMTP credentials.
2. Add the provider's API key or SMTP password to `.env.local`.
3. Update `CLAUDE.md` `## PM Tool` and `tech-stack.md` to name your provider.
4. In Supabase Dashboard (prod): Settings > Authentication > SMTP Settings — configure same values.

Full SOP: `docs/operations-sop/email-resend-setup.md`.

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
supabase start
cp apps/web/.env.example apps/web/.env.local
# Required vars (dev server fails fast if missing):
#   NEXT_PUBLIC_SUPABASE_URL              - from `pnpm supabase:status`
#   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY  - from `pnpm supabase:status`
#   NEXT_PUBLIC_SITE_URL                  - http://localhost:3000 in dev,
#                                           prod URL in production (drives canonical
#                                           URLs in JSON-LD, OG tags, sitemap, and
#                                           auth email redirects)
#   SUPABASE_SERVICE_ROLE_KEY             - from `pnpm supabase:status` (server-only)
pnpm supabase:reset      # applies squashed migrations + seed
npx tsc --noEmit         # TypeScript compiles
pnpm lint                # ESLint clean
pnpm vitest run          # tests pass
pnpm dev                 # app runs on localhost:3000
```

Optional mobile: run `pnpm sync-env:mobile` to populate `apps/mobile/.env.local` from the web env (no manual copy needed). Going to production: uncomment the `[remotes.production]` block in `supabase/config.toml` per its inline checklist (gates dev-only auth defaults).

**Mobile production builds (EXPO_TOKEN):** To publish real builds to the App Store and Google Play, add an `EXPO_TOKEN` secret to your GitHub repo (Settings > Secrets and variables > Actions > New repository secret). Without it, the Mobile Production Build workflow passes with a warning but publishes nothing. The token is a personal access token from your [Expo account dashboard](https://expo.dev/settings/access-tokens).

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

# 4. Squash migrations (optional, see script source for details)
# Or use --no-squash to keep all 57 migrations

# 5. Init git
git init -b main
git add .
git commit -m "chore: initial setup from pareto"

# 6. GitHub (optional)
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
