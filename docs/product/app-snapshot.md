---
TITLE: App Snapshot — Current State
AI_CONTEXT: Load FIRST when orienting to this project. Provides a quick overview of what the app does right now — not aspirational, only what works today.
DEPENDENCIES:
  - ./roadmap-ideas.md
  - ../../agent-os/product/roadmap.md
TECH: [domain]
---

# App Snapshot

> Last updated: 2026-03-28 (Auth UI/UX improvements: react-hook-form + Zod, password components, consent system, legal pages)

## What This App Does

Next.js 16 + Supabase starter template with auth, multi-org database foundation, observability, and server-side logging. Email/password authentication with account management (profile, avatar, email change, password change, sessions, danger zone). All auth forms use react-hook-form + Zod v4 with shared password components (PasswordInput, PasswordStrengthMeter, PasswordRequirementsChecklist) and Suspense skeletons. Session management via `proxy.ts` (Next.js 16 pattern), route protection, and Supabase auth config. Ships with 8 core tables (including append-only `user_consents` for GDPR), organization-scoped RLS, a 14-function RPC layer, a 7-function server-side logging library (`lib/logging/`), PostHog observability, avatar storage (Supabase Storage `avatars` bucket, WebP compression), and shadcn/ui + Tailwind v4 CSS foundation. Legal placeholder pages (`/legal/terms`, `/legal/privacy`) ready for fork customization. Feature-flagged T&C consent checkbox on sign-up (disabled by default, enable via `CONSENT_CONFIG`). New users get a personal organization auto-created on signup with smart naming (updates with first_name until manually locked). Logging follows a DB-first philosophy (ADR-0020): DB logging is the always-on baseline for all server-side operations; PostHog complements with session replay, funnels, and client-side tracking.

## Implemented Features

| Feature                                                                                                                                                                                                   | Status | Docs                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Email/password auth (sign up, login, forgot password, update-password)                                                                                                                                    | Active | [`docs/features/auth/`](../features/auth/)                                                                                     |
| Logout page (`/logout`) with shared `performLogout()` helper                                                                                                                                              | Active | [`docs/architecture/technical-inventory/routes.md`](../architecture/technical-inventory/routes.md)                             |
| Session management via `proxy.ts`                                                                                                                                                                         | Active | [`docs/context/domain-rules/auth-flow.md`](../context/domain-rules/auth-flow.md)                                               |
| Route protection (`/` + `(auth)` route group public, else requires auth)                                                                                                                                  | Active | [`docs/context/domain-rules/auth-flow.md`](../context/domain-rules/auth-flow.md)                                               |
| PostHog observability (`reportError`, `trackEvent`, `identifyUser`, `resetUser`) — opt-in, activates via env vars ([ADR-0022](../decisions/0022-posthog-optional-db-logging-default.md))                  | Active | [`docs/infrastructure/posthog/`](../infrastructure/posthog/)                                                                   |
| Error boundaries (`app/error.tsx`, `app/account/error.tsx`) with `ErrorState` + `useReportBoundaryError`                                                                                                  | Active | [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md)                     |
| t3-env validation (Zod build-time env var checking)                                                                                                                                                       | Active | `lib/env.ts`                                                                                                                   |
| SEO baseline (`robots.ts`, `sitemap.ts`, per-page metadata)                                                                                                                                               | Active | —                                                                                                                              |
| Pre-commit hooks (Husky + lint-staged: eslint + prettier)                                                                                                                                                 | Active | `.husky/`                                                                                                                      |
| shadcn/ui component library (New York style)                                                                                                                                                              | Active | —                                                                                                                              |
| Dark mode via `next-themes`                                                                                                                                                                               | Active | —                                                                                                                              |
| DAC documentation structure (`docs/` + `index.yml`)                                                                                                                                                       | Active | [`docs/index.yml`](../index.yml)                                                                                               |
| agent-os standards (95+ cross-project conventions)                                                                                                                                                        | Active | [`agent-os/standards/`](../../agent-os/standards/)                                                                             |
| Browser tools (Chrome DevTools MCP for debugging)                                                                                                                                                         | Active | `.mcp.json`                                                                                                                    |
| `.env.example` sync hook (auto-syncs with `.env.local`)                                                                                                                                                   | Active | `.claude/settings.json`                                                                                                        |
| Supabase local development (CLI, migrations, seed with 3 test users, type generation, data-preserving restarts)                                                                                           | Active | [`docs/operations-sop/local-setup.md`](../operations-sop/local-setup.md)                                                       |
| Blueprint master plan (51-task, 18-phase executable spec, Phase 0+1A complete)                                                                                                                            | Active | [`agent-os/specs/blueprint-master/plan.md`](../../agent-os/specs/blueprint-master/plan.md)                                     |
| Core DB tables (organizations, profiles, app_settings)                                                                                                                                                    | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md)                                                   |
| Organization-scoped RLS with two-tier role system                                                                                                                                                         | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md)                                                   |
| Audit triggers (set_updated_at, set_audit_user, auto_create_profile, protect_profile_fields)                                                                                                              | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md)                                                   |
| 14 RPC functions (profile, org name, settings, member role, logging, consent) + 1 pending (deactivate_my_account, Phase 1D)                                                                               | Active | [`docs/architecture/technical-inventory/db-functions.md`](../architecture/technical-inventory/db-functions.md)                 |
| Org auto-create on signup (auto_create_profile creates org + profile with org_role = 'owner' directly; is_name_custom flag for smart naming)                                                              | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md)                                                   |
| System logging (system_logs table + log_event RPC)                                                                                                                                                        | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md)                                                   |
| Server-side logging library (`lib/logging/`) — 7 functions, 4 log tables                                                                                                                                  | Active | [`docs/architecture/technical-inventory/utilities.md`](../architecture/technical-inventory/utilities.md)                       |
| Three extended logging tables (audit_logs, analytics_events, integration_logs)                                                                                                                            | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md)                                                   |
| DB-first logging philosophy (ADR-0020): DB logging always-on baseline, PostHog as complement; enforcement via rule + code-reviewer + builder self-check + CLAUDE.md Logging Strategy section              | Active | [`docs/decisions/0020-db-first-logging-philosophy.md`](../decisions/0020-db-first-logging-philosophy.md)                       |
| Auth password requirements (min 8 chars, uppercase, lowercase, digit) — Supabase config + frontend validation                                                                                             | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md)                                                   |
| Tailwind v4 CSS-based config (removed `tailwind.config.ts`, moved to `globals.css` `@theme`)                                                                                                              | Active | `app/globals.css`                                                                                                              |
| React Query provider + profile/settings hooks                                                                                                                                                             | Active | [`docs/architecture/technical-inventory/hooks.md`](../architecture/technical-inventory/hooks.md)                               |
| Account management page (`/account`) — profile, avatar, email, password, sessions, danger zone                                                                                                            | Active | [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md)                     |
| Avatar upload + storage (`avatars` bucket, WebP, 5 MB limit, 4 RLS policies)                                                                                                                              | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md)                                                   |
| `getInitials()` utility — 5-level fallback for display initials                                                                                                                                           | Active | [`docs/architecture/technical-inventory/utilities.md`](../architecture/technical-inventory/utilities.md)                       |
| `UserAvatar` component — Radix Avatar with initials fallback, no flash bug                                                                                                                                | Active | [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md)                     |
| Vitest unit test suite — 5 test files, 25+ tests covering auth guards, logging, RPCs, storage, utils                                                                                                      | Active | [`docs/architecture/technical-inventory/test-coverage-matrix.md`](../architecture/technical-inventory/test-coverage-matrix.md) |
| DataTable component (generic, server-side ready) with pagination, sorting, filtering, row selection, column visibility, skeleton, empty state ([ADR-0023](../decisions/0023-datatable-in-boilerplate.md)) | Active | [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md)                     |
| Auth forms migrated to react-hook-form + Zod v4 (login, sign-up, forgot-password, update-password, account password)                                                                                      | Active | [`docs/architecture/technical-inventory/utilities.md`](../architecture/technical-inventory/utilities.md)                       |
| Password UI components: PasswordInput (eye toggle), PasswordStrengthMeter (4-segment bar), PasswordRequirementsChecklist (animated) — all consume PASSWORD_RULES as SSoT                                  | Active | [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md)                     |
| Auth form Suspense skeletons (`AuthFormSkeleton`) on all 4 auth page.tsx files                                                                                                                            | Active | [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md)                     |
| GDPR consent system: `user_consents` table (append-only) + `record_consent` + `check_user_consent` RPCs + feature-flagged T&C checkbox on sign-up                                                         | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md)                                                   |
| Legal placeholder pages (`/legal/terms`, `/legal/privacy`) with `<main>` landmark layout                                                                                                                  | Active | [`docs/architecture/technical-inventory/routes.md`](../architecture/technical-inventory/routes.md)                             |
| `returnUrl` support on login (whitelist-validated, prevents open redirect)                                                                                                                                | Active | [`docs/architecture/technical-inventory/routes.md`](../architecture/technical-inventory/routes.md)                             |

## Active Integrations

| Service                | Purpose                                                                                                                            | Config                                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Supabase               | Auth (email/password), DB (7 tables, 12 RPCs, org-scoped RLS, 4 logging tables service_role-only), Storage (`avatars` bucket)      | `.env.local` — `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| PostHog _(opt-in)_     | Error tracking, analytics events, session replay, feature flags. Activates only when env vars are set; app works fully without it. | `.env.local` — `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`                                           |
| agent-browser (Vercel) | Autonomous headless E2E testing, QA automation, debugging reproduction                                                             | CLI global v0.21.1. Skill: `~/.agents/skills/agent-browser/SKILL.md`                                           |

## Design System

**Foundation:** shadcn/ui (style: `new-york` / legacy format) + Tailwind CSS v4. Neutral base color, HSL tokens, 28 components, Geist Sans font. No brand colors (ready for customization in each fork).

**Note:** shadcn/ui evolved significantly in Dec 2025 (CLI v4, 5 presets, OKLCH, shadcn/create). Our config uses the legacy format which still works but is no longer the current standard.

**Full documentation:** [`docs/design-system/`](../design-system/README.md) (ecosystem, tokens, upstream comparison, migration notes, fork brand setup, third-party registries).

## Data Model

8 tables shipped across P0/P1 (logging tables are append-only, no audit fields; org tables have full audit fields and org-scoped RLS):

| Table              | Purpose                                                                                                                                                                                                                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `organizations`    | Top-level organizational unit. Name, slug, timezone, `is_name_custom` (false = auto-updates with owner's first_name; true = manually locked).                                                                                                                                                                    |
| `profiles`         | Extends `auth.users` — email, first_name, last_name, avatar_url, timezone, app_role (platform-level: admin/standard), org_role (org-level: owner/admin/member), organization_id, is_active, onboarding_completed_at, deactivated_at, deactivated_by. Auto-created on signup via trigger with org_role = 'owner'. |
| `app_settings`     | Global key-value config store (key, value, value_type, description, is_public). `value_type` CHECK: string\|integer\|boolean\|json. `is_public` enables anonymous access via `get_public_app_settings()` RPC.                                                                                                    |
| `system_logs`      | Append-only structured debug/error log. No audit fields. App-admin-only read via RLS.                                                                                                                                                                                                                            |
| `audit_logs`       | Immutable compliance audit trail. Records user actions on entities with optional before/after JSON snapshots. Admin-only read, SECURITY DEFINER insert via `log_audit_event()`.                                                                                                                                  |
| `analytics_events` | Server-side product analytics events. Supplements PostHog for DB-queryable analytics. Admin-only read, SECURITY DEFINER insert via `log_analytics_event()`.                                                                                                                                                      |
| `integration_logs` | Tracks inbound/outbound third-party API calls (Stripe webhooks, email sends, etc.). Admin-only read, SECURITY DEFINER insert via `log_integration_event()`.                                                                                                                                                      |
| `user_consents`    | Append-only GDPR consent audit log. Records user acceptance per consent type and version with IP + user-agent. No UPDATE/DELETE. `record_consent()` RPC is the only write path.                                                                                                                                  |

**Two-tier role system:** App-level (`profiles.app_role`: admin/standard) for platform-wide access + org-level (`profiles.org_role`: owner/admin/member) for organization-scoped permissions. Both stored directly on `profiles` — no junction table. See `docs/database/supabase-foundation.md` for details.

Pending tables: `notifications`.

## Route Map

| Route              | Access        | Description                                                                                            |
| ------------------ | ------------- | ------------------------------------------------------------------------------------------------------ |
| `/`                | Public        | Minimal landing page placeholder (no demo content; fork-ready)                                         |
| `/login`           | Public        | Email/password login                                                                                   |
| `/sign-up`         | Public        | New account registration                                                                               |
| `/forgot-password` | Public        | Request password reset email                                                                           |
| `/update-password` | Public        | Set new password (from email link)                                                                     |
| `/confirm`         | Public        | Email verification OTP handler                                                                         |
| `/sign-up-success` | Public        | Post-signup confirmation page                                                                          |
| `/error`           | Public        | Auth error handler (at `app/(auth)/error/page.tsx`, distinct from root `app/error.tsx` error boundary) |
| `/logout`          | Public        | Signs out user and redirects to `/login`                                                               |
| `/protected`       | Auth required | Minimal authenticated dashboard placeholder (no demo content; fork-ready)                              |
| `/account`         | Auth required | Account management (profile, avatar, email, password, sessions, danger zone)                           |
| `/legal/terms`     | Public        | Placeholder Terms of Service (customize before launch)                                                 |
| `/legal/privacy`   | Public        | Placeholder Privacy Policy (customize before launch)                                                   |

## App Health

### Known Bugs

No known bugs.

### Tech Debt

| Description                                                                                                   | Severity     | Linear                                        | Planned                          |
| ------------------------------------------------------------------------------------------------------------- | ------------ | --------------------------------------------- | -------------------------------- |
| Account forms (EmailChangeForm, PasswordForm, ProfileForm) still show raw SDK errors — auth forms now use Zod | should-fix   | —                                             | Phase 1D                         |
| No E2E test framework                                                                                         | nice-to-have | [PKO-15](https://linear.app/pko/issue/PKO-15) | Phase 3F (Playwright)            |
| No CI/CD pipeline                                                                                             | nice-to-have | —                                             | Backlog                          |
| No email templates (React Email + Resend)                                                                     | should-fix   | [PKO-20](https://linear.app/pko/issue/PKO-20) | Phase 2A (Email + Notifications) |
