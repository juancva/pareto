# Fork Guide

The complete reference for forking Pareto: detailed capabilities, setup, monorepo structure, deploy, and the AI ecosystem.

For positioning and quick start, see [README.md](README.md).

## Table of contents

- [The problem Pareto solves](#the-problem-pareto-solves)
- [What you get (detailed)](#what-you-get-detailed)
  - [Authentication & account management](#authentication--account-management)
  - [Multi-tenant architecture](#multi-tenant-architecture)
  - [Security (production-grade)](#security-production-grade)
  - [Observability & logging](#observability--logging)
  - [UI & design system](#ui--design-system)
  - [Marketing landing page](#marketing-landing-page)
  - [Testing foundation](#testing-foundation)
  - [Mobile auth parity](#mobile-auth-parity)
  - [Database functions (RPCs)](#database-functions-rpcs)
  - [Backend layer strategy](#backend-layer-strategy)
  - [Documentation system (DAC)](#documentation-system-dac)
- [Tech stack](#tech-stack)
- [Detailed setup](#detailed-setup)
- [Monorepo structure](#monorepo-structure)
- [Shared packages](#shared-packages)
- [Workspace scope (`@repo/*`)](#workspace-scope-repo)
- [Current state & roadmap](#current-state--roadmap)
- [Deploy to Vercel](#deploy-to-vercel)
- [Claude Code (local config)](#claude-code-local-config)

## The problem Pareto solves

Every new project starts the same way: set up authentication, create user profiles, add role-based access, configure error tracking, build an account page, write database triggers, set up a design system. By the time all of that works, you have spent weeks on infrastructure instead of your actual product.

Most starter templates give you a login form and call it a day. Pareto gives you the full foundation.

## What you get (detailed)

### Authentication & account management

Complete auth flows, not just a login form.

- **Email/password + Google OAuth** (ready to add more providers)
- **Session management** via `proxy.ts` that refreshes JWT tokens on every request with zero database calls
- **Full account page:** avatar upload with automatic WebP compression, email change with OTP verification, password change with 4-rule strength validation, active sessions list with remote logout, account deactivation with typed confirmation
- **Three levels of route protection:** basic session check, active user verification, role-based access control
- **User-friendly error messages** that map technical error codes to clear, actionable text (no more "Error: invalid_grant" shown to users)

### Multi-tenant architecture

Multi-tenancy is an architectural decision. Adding it later means rewriting your database, your queries, and your security policies. Pareto ships with it from day one.

- **14 database tables** (organizations, profiles, app_settings, 4 logging tables, email_logs, notifications, user_consents, legal_pages, push_tokens, user_activity, user_files) with `organization_id` scoping and RLS built in
- **Two-tier role system:** app-level roles (admin, standard) for platform-wide permissions, plus org-level roles (owner, admin, member) for team-specific access
- **Automatic org creation on signup:** a database trigger creates the organization, profile, and owner role in a single transaction. Zero friction for the user.
- **Smart org naming:** the organization name updates automatically with the user's name until they manually set one. Small detail, big UX win.
- **Row-Level Security (RLS)** policies enforce tenant isolation at the database level. One organization can never see another's data.

### Security (production-grade)

These are the kind of fixes that only surface after security reviews, production incidents, or careful auditing. Pareto ships with them already applied.

- **FORCE ROW LEVEL SECURITY** on every table. Even if someone accidentally disables RLS, the database still blocks unauthorized access.
- **INSERT/UPDATE policy parity.** Without this, a user could create a record with restricted values, then update it to bypass the restriction. Every INSERT policy has a matching UPDATE policy.
- **Role escalation prevention.** Only organization owners can assign the owner role. Admins cannot promote themselves.
- **Service-role-only logging.** Users cannot write to system log tables directly. All logging goes through server-side functions with access controls.
- **OAuth redirect protection.** The callback handler only redirects to a whitelist of allowed paths, preventing open redirect attacks.
- **Password validation on both sides.** The same rules (8+ characters, uppercase, lowercase, digit) are enforced in the frontend forms and the database config.
- **Input validation on all database functions.** Length limits, URL format checks, type validation. Defense in depth, not just one layer.
- **93 Architecture Decision Records** documenting every security, architecture, and design choice with context and reasoning.
- **CI security scanning out of the box.** A dedicated `.github/workflows/security.yml` runs CodeQL static analysis (security-extended queries) and `pnpm audit --prod --audit-level=high` on every PR, every push to `dev`/`main`, and on a daily 06:00 UTC schedule. The audit job blocks merges on high or critical CVEs in production deps. Uses `pull_request` not `pull_request_target` to keep secrets safe from fork PRs.
- **Dependabot auto-updates.** `.github/dependabot.yml` opens weekly PRs against `dev` for npm + GitHub Actions versions. Capped at 5 npm + 3 actions PRs and grouped minor+patch to avoid avalanche. Forks get patch coverage automatically.
- **Vulnerability disclosure policy.** `.github/SECURITY.md` gives external reporters a private channel (GitHub Security Advisory + email fallback) with concrete SLAs: 72-hour acknowledgment, 7-day initial assessment, 30 days for critical fixes, 90 days for high.

### Observability & logging

Production apps need more than `console.log`. Pareto ships with a logging system designed for debugging, compliance, and analytics.

- **Centralized observability API:** `reportError()`, `trackEvent()`, `identifyUser()`. Your app code calls these functions. The underlying provider (currently PostHog) can be swapped without changing a single line of application code.
- **Four-table logging system:** system logs (errors, warnings), audit trail (who changed what, when), analytics events (product metrics), integration logs (third-party API calls). Each table is purpose-built for its use case.
- **Append-only audit tables.** Once a log entry is written, it cannot be modified or deleted. Compliance-grade immutability.
- **Environment gating.** Observability is OFF by default in localhost to prevent noise during development. Toggle it on for testing, and it automatically tags events with the environment (development, preview, production).
- **Error boundary** that catches unhandled React errors and reports them automatically.
- **Server-side logging library** with 7 functions (logError, logWarn, logInfo, logDebug, logAudit, logAnalytics, logIntegration). Structured, typed, never just a string dump.

### UI & design system

A consistent, theme-aware design system out of the box.

- **43 shadcn/ui components** pre-installed (radix-vega preset, OKLCH): buttons, forms, dialogs, tables, cards, dropdowns, toasts, Accordion, NavigationMenu, FileUpload, and more. The upstream Supabase starter ships 7; Pareto is a superset.
- **Stone palette by default.** All CSS tokens are standard shadcn/ui defaults (neutral grayscale). No brand colors baked in. Fork it and replace the OKLCH values in `globals.css` to match your brand; every semantic token updates automatically.
- **Semantic design tokens only.** No hardcoded colors anywhere. `bg-background`, `text-foreground`, `border-border`. Dark mode works automatically because every color is a CSS variable.
- **Tailwind v4** with CSS-based configuration (no `tailwind.config.ts`; all theme customization lives in `globals.css` via `@theme inline {}`)
- **DB-persisted theme preference** (light/dark/system) stored in `profiles.theme_preference`. Synced to next-themes on login via `ThemeSync`. The account Appearance tab changes it instantly with a toast confirmation.
- **Avatar component** with a 5-level initials fallback cascade (first+last, first two letters, email initial, generic fallback). No flash or loading glitches.
- **Toast notifications** via Sonner
- **Brand settings in admin portal:** app name, primary color (react-colorful picker), font family selector, border radius slider, logo upload. Changes preview live via CSS custom properties; persists to the organization's JSONB column via SECURITY DEFINER RPC.

### Marketing landing page

Ships with a real landing page, not a blank placeholder.

- **Shadcnblocks Navbar2:** responsive navigation with desktop dropdown menus (shadcn NavigationMenu) and a mobile slide-out Sheet. Customizable logo, links, and CTA.
- **Shadcnblocks Hero10:** headline, subheading, dual CTA buttons, and a hero image slot. Ready to replace with your value proposition.
- **Shadcnblocks Footer7:** multi-column link groups, social icons (react-icons), and copyright line.
- **Single-page landing (HeroMain + FeatureShowcase + CtaSection):** focused above-the-fold for forks. Add `/features`, `/pricing`, etc. when your product needs them; remove this if you go login-first.
- **`lib/marketing/site-config.ts` SSoT:** single file drives nav links, footer sections, social icons, legal links, support channels, and the proxy allowlist. Fork it to customize copy without touching component internals.
- **`(marketing)` route group:** clean separation from the authenticated app shell. Public routes under `/` use their own layout with no sidebar, no auth overhead.

### Testing foundation

Tests that actually run, not just a testing framework installed.

- **Vitest + React Testing Library** configured and passing
- **528+ tests across 40+ files:** auth (guards, password, redirects, server actions, callback/confirm, logout), admin (RPCs, hooks, pagination), consent, email, error mapping, hooks (profile, settings, overflow), logging, notifications, observability, RPCs, storage, utilities, data-table
- **Test patterns** ready to extend as you add features

### Mobile auth parity

The same auth flows work on web and on iOS/Android. No separate mobile auth system to maintain.

- **Email/password auth on mobile:** login, sign-up, forgot password, and update-password screens. Zod validation from `@repo/validators` (shared with web). `friendlyAuthError()` maps Supabase error codes to user-readable messages.
- **OAuth PKCE (Apple + GitHub) on mobile:** `supabase-js` owns the PKCE verifier. `openAuthSessionAsync` + `exchangeCodeForSession` complete the flow without manual crypto. Never logs token, code, or verifier.
- **Profile management on mobile:** same `get_my_profile` / `update_my_profile` RPCs and `useProfile` / `useUpdateProfile` hooks as the web app. Avatar upload via `expo-image-picker` to the shared `avatars` Supabase Storage bucket.
- **Deep-link routing:** `pareto://update-password` and `pareto://auth/callback` handle email deep-links and OAuth callbacks.

### Database functions (RPCs)

A ready-to-use API layer between your app and the database (31+ RPCs).

- **Profile:** get current user profile, update name/avatar with automatic org sync
- **Organization:** rename organization, list members with pagination
- **Roles:** assign roles, revoke roles, check admin status (app-level and org-level)
- **Settings:** get app settings, get public settings, create or update settings
- **Logging:** write system events, audit events, analytics events, integration events (service-role only)
- **File uploads:** create unconfirmed file tracking row, confirm file to an entity (idempotent), soft-delete with Storage cleanup path returned to caller

### Backend layer strategy

A clear decision matrix for where business logic lives, so forks do not drift into coupling mobile to the web deploy.

- **Hierarchy:** RPC > Edge Function > Route Handler > Server Action (use simplest that fits)
- **Webhooks** (Stripe, Resend, RevenueCat) live in Edge Functions, surviving Vercel rollbacks
- **AI streaming** uses Route Handlers with Vercel AI SDK + AI Gateway (multi-provider fallback)
- **Server Actions** only when the flow passes the 2-year web-only test
- **Edge Function CORS:** set `ALLOWED_ORIGINS` per Supabase project before going live: `supabase secrets set ALLOWED_ORIGINS=https://app.example.com,https://example.com --project-ref <ref>`. Local dev is permissive; prod requires an explicit allow-list (see `apps/web/.env.example`).
- Full matrix, anti-patterns, and cost analysis: `.claude/skills/project-standards/reference/backend-layers.md` (ADR-0062)

### Documentation system (DAC)

Pareto includes a structured documentation system (DAC) designed to keep AI tools and developers aligned as the project grows.

- **`docs/index.yml`** serves as a master manifest. AI tools and developers check it first to find any document.
- **Technical inventory** registers every component, hook, endpoint, and database function. Check it before creating something new to avoid duplication.
- **200 coding standards** across 6 domains (database, frontend, global, react-query, supabase, integrations) in `.claude/skills/project-standards/reference/`. These are enforced during code review.
- **Feature docs, domain rules, and operations SOPs** for onboarding and maintenance.
- **Monorepo structure contract** ([ADR-0063](docs/decisions/0063-monorepo-structure-audit-cleanup.md)): 10 codified rules for test placement, config hygiene, tsconfig chain, and workspace layout. Enforced by review.

> For the complete inventory of every capability, pattern, and tool included, see [Template Capabilities](docs/product/template-capabilities.md).

## Tech stack

| Layer           | Web                                                     | Mobile                                      |
| --------------- | ------------------------------------------------------- | ------------------------------------------- |
| Framework       | Next.js 16 (App Router)                                 | Expo SDK 55 (Expo Router)                   |
| Database & auth | Supabase (PostgreSQL, Auth, Storage, Realtime)          | Same (shared)                               |
| UI              | React 19 + Tailwind v4 + shadcn/ui (radix-vega, OKLCH)  | React Native + NativeWind + RN Reusables    |
| Data fetching   | TanStack React Query v5                                 | Same (shared via `@repo/hooks`)           |
| Forms           | react-hook-form + Zod                                   | Zod (shared via `@repo/validators`)       |
| Observability   | PostHog (client + server)                               | PostHog React Native                        |
| Testing         | Vitest + React Testing Library                          | Vitest (shared packages)                    |
| Language        | TypeScript (strict mode)                                | Same                                        |
| Build system    | Turborepo + pnpm workspaces                             | Same                                        |

## Detailed setup

> **Recommended:** run `/start-here` from Claude Code in the template repo instead of the manual
> steps below. It asks your backend, then orchestrates create-project, first boot, verify, and
> provider wiring in the right order. See [`docs/fork-guide.md`](docs/fork-guide.md). The steps
> below are the manual reference (what `/start-here` runs for you).

1. **Fork this repository** (or clone it)

2. **Install dependencies**

   ```bash
   pnpm install
   ```

3. **Start Supabase locally** (requires Docker)

   ```bash
   pnpm supabase:start    # Start local containers
   pnpm supabase:reset    # Apply migrations + seed data
   ```

4. **Set up environment variables**

   Next.js reads env files from `apps/web/`, not the repo root. Expo reads from `apps/mobile/`.

   ```bash
   cp apps/web/.env.example apps/web/.env.local
   pnpm supabase:status   # Copy API URL, anon key, and service_role into apps/web/.env.local

   pnpm sync-env:mobile
   # Writes apps/mobile/.env.local from apps/web/.env.local (same URL + publishable key, EXPO_PUBLIC_* names).
   # Or copy apps/mobile/.env.example to apps/mobile/.env.local and paste manually.
   ```

   Physical phones cannot reach the host at 127.0.0.1; use your machine LAN IP in both env files for device testing, or a hosted Supabase project. Simulators on the same computer can use 127.0.0.1.

   `pnpm dev:start` copies `apps/web/.env.example` to `apps/web/.env.local` if missing. `apps/web/.env.example` is the full variable catalog (web + mobile + optional integrations).

5. **Start the web dev server**

   ```bash
   pnpm dev:start         # injects Supabase env + uses the fork's assigned port, then Next.js
   ```

   Use `dev:start`, not plain `pnpm dev`: `dev` ignores the assigned port and skips env
   injection, which breaks auth redirects on a non-default port.

6. **Start the mobile dev server** (optional; requires `apps/mobile/.env.local` from step 4)

   ```bash
   pnpm dev:mobile        # Expo dev server
   ```

   Scan the QR code with Expo Go (iOS/Android) or press `i` for iOS Simulator / `a` for Android Emulator.

**All platforms at once:** `pnpm dev:all` starts both web and mobile dev servers.

Local Supabase Studio: [http://127.0.0.1:54323](http://127.0.0.1:54323). Inbucket (email testing): [http://127.0.0.1:54324](http://127.0.0.1:54324).

**Email delivery mode (Mailpit vs Resend).** Auth and welcome emails route to Mailpit (local capture, the test-safe default) or to Resend (real inboxes). Switch with:

```bash
pnpm email:status     # show the current mode
pnpm email:resend     # send real mail via Resend (needs RESEND_API_KEY in apps/web/.env.local)
pnpm email:mailpit    # capture in Mailpit (required before pnpm test:e2e)
```

`pnpm test:e2e` fails fast if you are not in Mailpit mode (its email-link specs poll Mailpit), so you cannot forget to switch back.

## Monorepo structure

```
pareto/
  apps/
    web/                 Next.js 16 (App Router, SSR, proxy.ts session)
      app/               Route groups: (auth), (app), (marketing)
      components/        UI components (shadcn/ui + custom)
      lib/               Auth, logging, observability, supabase clients
    mobile/              Expo SDK 55 (Expo Router, NativeWind)
      src/app/           Route groups: (auth), (app)
      src/components/    Mobile UI (react-native-reusables)
      src/lib/           Auth context, env config
  packages/
    config/              Tailwind tokens, TypeScript base configs
    db/                  Supabase clients (platform-split: .web.ts / .native.ts)
    hooks/               TanStack Query hooks (universal)
    types/               Database types, auth types, DTOs
    utils/               cn(), formatters (universal)
    validators/          Zod schemas (universal)
  supabase/              Migrations, edge functions, seed (shared infra)
  docs/                  DAC documentation system (index.yml master manifest)
  .claude/skills/project-standards/reference/    200 coding standards across 6 domains
```

## Shared packages

| Package              | Purpose                                       | Consumed by                |
| -------------------- | --------------------------------------------- | -------------------------- |
| `@repo/config`     | Tailwind design tokens, TypeScript configs    | web, mobile                |
| `@repo/db`         | Supabase clients with platform resolution     | web, mobile                |
| `@repo/hooks`      | TanStack Query hooks (useProfile, etc.)       | web, mobile                |
| `@repo/types`      | Database types, auth types, DTOs              | web, mobile, all packages  |
| `@repo/utils`      | `cn()`, formatters, helpers                   | web, mobile                |
| `@repo/validators` | Zod validation schemas                        | web, mobile                |

Platform resolution: `@repo/db` exports `.web.ts` (SSR cookies via `@supabase/ssr`) for Next.js and `.native.ts` (expo-secure-store) for Expo. Metro and Next.js resolve the correct file automatically.

## Workspace scope (`@repo/*`)

The internal workspace scope is **`@repo/*`** by design — it is brand-neutral so forks do not need to rename it.

**Do NOT rename `@repo/` when forking.** This scope is an internal monorepo convention (invisible to end users). Renaming it adds churn and failure surface on every fork. The fork script does not rename it.

If you see `@repo/hooks`, `@repo/db`, `@repo/web`, etc. in imports: that is intentional. It is the scope of _this template's_ shared packages, and it carries to your product repo as-is.

> If you strongly prefer a product-branded scope: do the rename manually after the fork is stable, as one committed find-replace. The CI check in `.github/workflows/web-ci.yml` (`Scope regression check` step) will then need to be updated or removed.

## Current state & roadmap

Pareto's auth foundation is complete and production-hardened. Here is what is coming next:

- **Email & notifications** (planned): React Email templates + Resend, in-app notification bell with Realtime delivery
- **Search & file uploads** (planned): Full-text search (PostgreSQL), multi-file uploader with Supabase Storage
- **Admin portal** (shipped): User management, audit logs, app settings (4 tabs). Email template preview pending.
- **Payments** (planned): Stripe integration (checkout, subscriptions, webhooks with signature verification)
- **Advanced features** (planned): Chat (Realtime), AI features (Vercel AI SDK + OpenRouter), onboarding wizard, data export

See [roadmap-ideas.md](docs/product/roadmap-ideas.md) for the full feature backlog with priorities.

## Deploy to Vercel

This repo is a **pnpm + Turborepo monorepo**, not the single-app Vercel template. Import your own GitHub fork in the [Vercel dashboard](https://vercel.com/new), then:

| Setting             | Value                                          |
| ------------------- | ---------------------------------------------- |
| **Root directory**  | `apps/web`                                     |
| **Install command** | `cd ../.. && pnpm install --frozen-lockfile`   |
| **Build command**   | `next build` (default for that root)           |

Copy environment variables from local **`apps/web/.env.local`** into the Vercel project (or use the [Supabase Vercel integration](https://vercel.com/integrations/supabase) for URL and keys). Full checklist: [`docs/operations-sop/deployment.md`](docs/operations-sop/deployment.md).

## Claude Code (local config)

`.claude/settings.local.json` is for machine-specific Claude Code settings (for example permission allow lists). It is gitignored so it does not ship with forks or team clones; recreate or copy it on each machine as needed.

The shared Claude Code configuration that DOES ship with forks:

- `AGENTS.md` (project conventions, behavior rules)
- `.claude/rules/` (auto-loaded behavioral rules: `dac.md`, `documentation.md`, `security.md`, `backend-layer-selection.md`, and more)
- `.claude/skills/` (project-level skills: `capture-capability`, `resend-setup`)
- `.mcp.json` (MCP servers: shadcn for component search, posthog for analytics)
- `.claude/skills/project-standards/reference/` (200 coding standards consumed by review skills)
- `docs/decisions/` (93 ADRs that lock in past decisions)

When you fork, your AI assistant gets all of the above automatically.
