---
TITLE: App Snapshot — Current State
AI_CONTEXT: Load FIRST when orienting to this project. Provides a quick overview of what the app does right now — not aspirational, only what works today.
DEPENDENCIES:
  - ./roadmap-ideas.md
  - ../../agent-os/product/roadmap.md
TECH: [domain]
---

# App Snapshot

> Last updated: 2026-03-15

## What This App Does

Next.js 16 + Supabase starter template with auth, multi-tenant database foundation, and observability. Email/password authentication flows (sign up, login, forgot password, update password), session management via `proxy.ts` (Next.js 16 pattern), and route protection. Ships with 6 core tables (tenants, profiles, roles, user_roles, app_settings, system_logs), multi-tenant RLS with tenant isolation, audit triggers, an 8-function RPC layer, and PostHog observability. shadcn/ui is the UI foundation.

## Implemented Features

| Feature | Status | Docs |
|---------|--------|------|
| Email/password auth (sign up, login, forgot password, update-password) | Active | [`docs/features/auth/`](../features/auth/) |
| Session management via `proxy.ts` | Active | [`docs/context/domain-rules/auth-flow.md`](../context/domain-rules/auth-flow.md) |
| Route protection (`/` + `/auth/*` public, else requires auth) | Active | [`docs/context/domain-rules/auth-flow.md`](../context/domain-rules/auth-flow.md) |
| PostHog observability (`reportError`, `trackEvent`, `identifyUser`, `resetUser`) | Active | [`docs/infrastructure/posthog/`](../infrastructure/posthog/) |
| Error boundary (`app/error.tsx` → `reportError()`) | Active | — |
| shadcn/ui component library (New York style) | Active | — |
| Dark mode via `next-themes` | Active | — |
| DAC documentation structure (`docs/` + `index.yml`) | Active | [`docs/index.yml`](../index.yml) |
| agent-os standards (90+ cross-project conventions) | Active | [`agent-os/standards/`](../../agent-os/standards/) |
| Browser tools (Chrome DevTools MCP for debugging) | Active | `.mcp.json` |
| `.env.example` sync hook (auto-syncs with `.env.local`) | Active | `.claude/settings.json` |
| Supabase local development (CLI, migrations, seed, type generation) | Active | [`docs/operations-sop/local-setup.md`](../operations-sop/local-setup.md) |
| Blueprint master plan (43-task, 10-phase executable spec, Phase 0 complete) | Active | [`agent-os/specs/blueprint-master/plan.md`](../../agent-os/specs/blueprint-master/plan.md) |
| Core DB tables (tenants, profiles, roles, user_roles, app_settings) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| Multi-tenant RLS with tenant isolation | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| Audit triggers (set_updated_at, set_audit_user, auto_create_profile, protect_profile_fields) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| 8 RPC functions (profile, settings, roles, logging) | Active | [`docs/architecture/technical-inventory/db-functions.md`](../architecture/technical-inventory/db-functions.md) |
| System logging (system_logs table + log_event RPC) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| React Query provider + profile/settings hooks | Active | [`docs/architecture/technical-inventory/hooks.md`](../architecture/technical-inventory/hooks.md) |

## Active Integrations

| Service | Purpose | Config |
|---------|---------|--------|
| Supabase | Auth (email/password), DB (6 tables, 8 RPCs, multi-tenant RLS) | `.env.local` — `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| PostHog | Error tracking, analytics events, session replay, feature flags | `.env.local` — `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` |

## Data Model

6 tables shipped in P0 (all with full audit fields and multi-tenant RLS):

| Table | Purpose |
|-------|---------|
| `tenants` | Top-level organizational unit. Slug-based identity. |
| `profiles` | Extends `auth.users` — display_name, avatar_url, is_active, tenant_id, onboarding_completed_at. Auto-created on signup via trigger. |
| `roles` | Predefined role definitions per tenant: `admin`, `member`, `viewer`. |
| `user_roles` | Junction table assigning roles to users within a tenant. |
| `app_settings` | Key-value config store. `tenant_id IS NULL` = global; otherwise tenant-scoped. |
| `system_logs` | Append-only structured debug/error log. No audit fields. Admin-only read via RLS. |

Pending P1 tables: `system_events` (immutable analytics events, 1yr retention), `audit_log` (compliance change log with old/new data, 3yr retention), `notifications`.

## Route Map

| Route | Access | Description |
|-------|--------|-------------|
| `/` | Public | Landing page |
| `/auth/login` | Public | Email/password login |
| `/auth/sign-up` | Public | New account registration |
| `/auth/forgot-password` | Public | Request password reset email |
| `/auth/update-password` | Public | Set new password (from email link) |
| `/auth/confirm` | Public | Email verification OTP handler |
| `/auth/sign-up-success` | Public | Post-signup confirmation page |
| `/auth/error` | Public | Auth error handler |
| `/protected/*` | Auth required | Redirects to `/auth/login` if no session |

## App Health

### Known Bugs

No known bugs.

### Tech Debt

| Description | Severity | Linear | Planned |
|-------------|----------|--------|---------|
| Auth forms show raw SDK errors instead of user-friendly messages | should-fix | — | Phase 1C |
| No form validation library (Zod + react-hook-form) | should-fix | — | Phase 1A |
| No test runner configured (Vitest + Playwright) | should-fix | [PKO-15](https://linear.app/pko/issue/PKO-15) | Phase 1B |
| No CI/CD pipeline | nice-to-have | — | Backlog |
| No email templates (React Email + Resend) | should-fix | [PKO-20](https://linear.app/pko/issue/PKO-20) | Phase 1C |
| Wire `reportError()` to call `log_event()` as server-side fallback | nice-to-have | — | Phase 1B |
