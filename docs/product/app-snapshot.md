---
TITLE: App Snapshot — Current State
AI_CONTEXT: Load FIRST when orienting to this project. Provides a quick overview of what the app does right now — not aspirational, only what works today.
DEPENDENCIES:
  - ./roadmap-ideas.md
  - ../../agent-os/product/roadmap.md
TECH: [domain]
---

# App Snapshot

> Last updated: 2026-03-27 (Foundation cleanup: demo components removed, G1-G5 resolved, aria attributes added to all auth/account forms, Toaster mounted)

## What This App Does

Next.js 16 + Supabase starter template with auth, multi-org database foundation, observability, and server-side logging. Email/password + Google OAuth authentication with account management (profile, avatar, email change, password change, sessions, danger zone). Session management via `proxy.ts` (Next.js 16 pattern), route protection, and Supabase auth config. Ships with 9 core tables, organization-scoped RLS, a 14-function RPC layer (including org auto-create and org name management), a 7-function server-side logging library (`lib/logging/`), PostHog observability, avatar storage (Supabase Storage `avatars` bucket, WebP compression), and shadcn/ui + Tailwind v4 CSS foundation. New users get a personal organization auto-created on signup with smart naming (updates with first_name until manually locked). Logging follows a DB-first philosophy (ADR-0020): DB logging is the always-on baseline for all server-side operations; PostHog complements with session replay, funnels, and client-side tracking.

## Implemented Features

| Feature | Status | Docs |
|---------|--------|------|
| Email/password auth (sign up, login, forgot password, update-password) | Active | [`docs/features/auth/`](../features/auth/) |
| Logout page (`/logout`) with shared `performLogout()` helper | Active | [`docs/architecture/technical-inventory/routes.md`](../architecture/technical-inventory/routes.md) |
| Session management via `proxy.ts` | Active | [`docs/context/domain-rules/auth-flow.md`](../context/domain-rules/auth-flow.md) |
| Route protection (`/` + `(auth)` route group public, else requires auth) | Active | [`docs/context/domain-rules/auth-flow.md`](../context/domain-rules/auth-flow.md) |
| PostHog observability (`reportError`, `trackEvent`, `identifyUser`, `resetUser`) — opt-in, activates via env vars ([ADR-0022](../decisions/0022-posthog-optional-db-logging-default.md)) | Active | [`docs/infrastructure/posthog/`](../infrastructure/posthog/) |
| Error boundary (`app/error.tsx` → `reportError()`) | Active | — |
| shadcn/ui component library (New York style) | Active | — |
| Dark mode via `next-themes` | Active | — |
| DAC documentation structure (`docs/` + `index.yml`) | Active | [`docs/index.yml`](../index.yml) |
| agent-os standards (95+ cross-project conventions) | Active | [`agent-os/standards/`](../../agent-os/standards/) |
| Browser tools (Chrome DevTools MCP for debugging) | Active | `.mcp.json` |
| `.env.example` sync hook (auto-syncs with `.env.local`) | Active | `.claude/settings.json` |
| Supabase local development (CLI, migrations, seed, type generation) | Active | [`docs/operations-sop/local-setup.md`](../operations-sop/local-setup.md) |
| Blueprint master plan (51-task, 18-phase executable spec, Phase 0+1A complete) | Active | [`agent-os/specs/blueprint-master/plan.md`](../../agent-os/specs/blueprint-master/plan.md) |
| Core DB tables (organizations, profiles, roles, user_roles, app_settings) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| Organization-scoped RLS with two-tier role system | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| Audit triggers (set_updated_at, set_audit_user, auto_create_profile, protect_profile_fields) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| 14 RPC functions (profile, org name, settings, roles, logging) + 1 pending (deactivate_my_account, Phase 1D) | Active | [`docs/architecture/technical-inventory/db-functions.md`](../architecture/technical-inventory/db-functions.md) |
| Org auto-create on signup (auto_create_profile creates org + profile + owner role; is_name_custom flag for smart naming) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| System logging (system_logs table + log_event RPC) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| Server-side logging library (`lib/logging/`) — 7 functions, 4 log tables | Active | [`docs/architecture/technical-inventory/utilities.md`](../architecture/technical-inventory/utilities.md) |
| Three extended logging tables (audit_logs, analytics_events, integration_logs) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| DB-first logging philosophy (ADR-0020): DB logging always-on baseline, PostHog as complement; enforcement via rule + code-reviewer + builder self-check + CLAUDE.md Logging Strategy section | Active | [`docs/decisions/0020-db-first-logging-philosophy.md`](../decisions/0020-db-first-logging-philosophy.md) |
| Auth password requirements (min 8 chars, uppercase, lowercase, digit) — Supabase config + frontend validation | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| Tailwind v4 CSS-based config (removed `tailwind.config.ts`, moved to `globals.css` `@theme`) | Active | `app/globals.css` |
| React Query provider + profile/settings hooks | Active | [`docs/architecture/technical-inventory/hooks.md`](../architecture/technical-inventory/hooks.md) |
| Google OAuth (sign in with Google via `/callback`) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| Account management page (`/account`) — profile, avatar, email, password, sessions, danger zone | Active | [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md) |
| Avatar upload + storage (`avatars` bucket, WebP, 5 MB limit, 4 RLS policies) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| `getInitials()` utility — 5-level fallback for display initials | Active | [`docs/architecture/technical-inventory/utilities.md`](../architecture/technical-inventory/utilities.md) |
| `UserAvatar` component — Radix Avatar with initials fallback, no flash bug | Active | [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md) |
| Vitest unit test suite — 6 test files, 30+ tests covering auth guards, OAuth, logging, RPCs, storage, utils | Active | [`docs/architecture/technical-inventory/test-coverage-matrix.md`](../architecture/technical-inventory/test-coverage-matrix.md) |
| DataTable component (generic, server-side ready) with pagination, sorting, filtering, row selection, column visibility, skeleton, empty state ([ADR-0023](../decisions/0023-datatable-in-boilerplate.md)) | Active | [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md) |

## Active Integrations

| Service | Purpose | Config |
|---------|---------|--------|
| Supabase | Auth (email/password + Google OAuth), DB (9 tables, 13 RPCs, org-scoped RLS, 4 logging tables service_role-only), Storage (`avatars` bucket) | `.env.local` — `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_AUTH_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_GOOGLE_SECRET` |
| PostHog *(opt-in)* | Error tracking, analytics events, session replay, feature flags. Activates only when env vars are set; app works fully without it. | `.env.local` — `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` |
| agent-browser (Vercel) | Autonomous headless E2E testing, QA automation, debugging reproduction | CLI global v0.21.1. Skill: `~/.agents/skills/agent-browser/SKILL.md` |

## Design System

**Foundation:** shadcn/ui (style: `new-york` / legacy format) + Tailwind CSS v4. Neutral base color, HSL tokens, 28 components, Geist Sans font. No brand colors (ready for customization in each fork).

**Note:** shadcn/ui evolved significantly in Dec 2025 (CLI v4, 5 presets, OKLCH, shadcn/create). Our config uses the legacy format which still works but is no longer the current standard.

**Full documentation:** [`docs/design-system/`](../design-system/README.md) (ecosystem, tokens, upstream comparison, migration notes, fork brand setup, third-party registries).

## Data Model

9 tables shipped across P0/P1 (logging tables are append-only, no audit fields; org tables have full audit fields and org-scoped RLS):

| Table | Purpose |
|-------|---------|
| `organizations` | Top-level organizational unit. Name, slug, timezone, `is_name_custom` (false = auto-updates with owner's first_name; true = manually locked). |
| `profiles` | Extends `auth.users` — email, first_name, last_name, avatar_url, timezone, role (app-level: admin/standard), organization_id, is_active, onboarding_completed_at, deactivated_at, deactivated_by. Auto-created on signup via trigger (also assigns default 'member' role). |
| `roles` | Global role definitions with slug: `owner`, `admin`, `member`. |
| `user_roles` | Junction table assigning org-level roles to users within an organization (user_id, role_id, organization_id). UNIQUE on all three columns — same role may be held in different organizations. |
| `app_settings` | Global key-value config store (key, value, value_type, description, is_public). `value_type` CHECK: string\|integer\|boolean\|json. `is_public` enables anonymous access via `get_public_app_settings()` RPC. |
| `system_logs` | Append-only structured debug/error log. No audit fields. App-admin-only read via RLS. |
| `audit_logs` | Immutable compliance audit trail. Records user actions on entities with optional before/after JSON snapshots. Admin-only read, SECURITY DEFINER insert via `log_audit_event()`. |
| `analytics_events` | Server-side product analytics events. Supplements PostHog for DB-queryable analytics. Admin-only read, SECURITY DEFINER insert via `log_analytics_event()`. |
| `integration_logs` | Tracks inbound/outbound third-party API calls (Stripe webhooks, email sends, etc.). Admin-only read, SECURITY DEFINER insert via `log_integration_event()`. |

**Two-tier role system:** App-level (`profiles.role`: admin/standard) for platform-wide access + org-level (`user_roles`: owner/admin/member) for organization-scoped permissions. See `docs/database/supabase-foundation.md` for details.

Pending tables: `notifications`.

## Route Map

| Route | Access | Description |
|-------|--------|-------------|
| `/` | Public | Minimal landing page placeholder (no demo content; fork-ready) |
| `/login` | Public | Email/password login |
| `/sign-up` | Public | New account registration |
| `/forgot-password` | Public | Request password reset email |
| `/update-password` | Public | Set new password (from email link) |
| `/confirm` | Public | Email verification OTP handler |
| `/sign-up-success` | Public | Post-signup confirmation page |
| `/error` | Public | Auth error handler (at `app/(auth)/error/page.tsx`, distinct from root `app/error.tsx` error boundary) |
| `/logout` | Public | Signs out user and redirects to `/login` |
| `/protected` | Auth required | Minimal authenticated dashboard placeholder (no demo content; fork-ready) |
| `/account` | Auth required | Account management (profile, avatar, email, password, sessions, danger zone) |
| `/callback` | Public | OAuth callback — exchanges code for session, redirects to `next` param |

## App Health

### Known Bugs

No known bugs.

### Tech Debt

| Description | Severity | Linear | Planned |
|-------------|----------|--------|---------|
| Auth forms show raw SDK errors instead of user-friendly messages (account forms not yet mapped) | should-fix | — | Phase 1D |
| No form validation library (Zod + react-hook-form) | should-fix | — | Phase 1A |
| No E2E test framework | nice-to-have | [PKO-15](https://linear.app/pko/issue/PKO-15) | Phase 3F (Playwright) |
| No CI/CD pipeline | nice-to-have | — | Backlog |
| No email templates (React Email + Resend) | should-fix | [PKO-20](https://linear.app/pko/issue/PKO-20) | Phase 2A (Email + Notifications) |
