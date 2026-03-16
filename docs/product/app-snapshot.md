---
TITLE: App Snapshot — Current State
AI_CONTEXT: Load FIRST when orienting to this project. Provides a quick overview of what the app does right now — not aspirational, only what works today.
DEPENDENCIES:
  - ./roadmap-ideas.md
  - ../../agent-os/product/roadmap.md
TECH: [domain]
---

# App Snapshot

> Last updated: 2026-03-15 (round 6: FORCE RLS on system_logs, RETURNS TABLE narrowing, get_organization_members SECURITY DEFINER restored, moddatetime removed, trigger search_path hardened, TRIM on update_my_profile)

## What This App Does

Next.js 16 + Supabase starter template with auth, multi-org database foundation, and observability. Email/password authentication flows (sign up, login, forgot password, update password), session management via `proxy.ts` (Next.js 16 pattern), and route protection. Ships with 6 core tables (organizations, profiles, roles, user_roles, app_settings, system_logs), organization-scoped RLS with two-tier role system (app-level + org-level), audit triggers, a 9-function RPC layer, and PostHog observability. shadcn/ui is the UI foundation.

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
| agent-os standards (95+ cross-project conventions) | Active | [`agent-os/standards/`](../../agent-os/standards/) |
| Browser tools (Chrome DevTools MCP for debugging) | Active | `.mcp.json` |
| `.env.example` sync hook (auto-syncs with `.env.local`) | Active | `.claude/settings.json` |
| Supabase local development (CLI, migrations, seed, type generation) | Active | [`docs/operations-sop/local-setup.md`](../operations-sop/local-setup.md) |
| Blueprint master plan (51-task, 18-phase executable spec, Phase 0+1A complete) | Active | [`agent-os/specs/blueprint-master/plan.md`](../../agent-os/specs/blueprint-master/plan.md) |
| Core DB tables (organizations, profiles, roles, user_roles, app_settings) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| Organization-scoped RLS with two-tier role system | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| Audit triggers (set_updated_at, set_audit_user, auto_create_profile, protect_profile_fields) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| 9 RPC functions (profile, settings, roles, logging) | Active | [`docs/architecture/technical-inventory/db-functions.md`](../architecture/technical-inventory/db-functions.md) |
| System logging (system_logs table + log_event RPC) | Active | [`docs/database/supabase-foundation.md`](../database/supabase-foundation.md) |
| React Query provider + profile/settings hooks | Active | [`docs/architecture/technical-inventory/hooks.md`](../architecture/technical-inventory/hooks.md) |

## Active Integrations

| Service | Purpose | Config |
|---------|---------|--------|
| Supabase | Auth (email/password), DB (6 tables, 9 RPCs, org-scoped RLS) | `.env.local` — `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| PostHog | Error tracking, analytics events, session replay, feature flags | `.env.local` — `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` |

## Data Model

6 tables shipped in P0 (all with full audit fields and organization-scoped RLS):

| Table | Purpose |
|-------|---------|
| `organizations` | Top-level organizational unit. Name, slug, timezone. |
| `profiles` | Extends `auth.users` — email, first_name, last_name, avatar_url, timezone, role (app-level: admin/standard), organization_id, is_active, onboarding_completed_at, deactivated_at, deactivated_by. Auto-created on signup via trigger (also assigns default 'member' role). |
| `roles` | Global role definitions with slug: `owner`, `admin`, `member`. |
| `user_roles` | Junction table assigning org-level roles to users within an organization (user_id, role_id, organization_id). UNIQUE on all three columns — same role may be held in different organizations. |
| `app_settings` | Global key-value config store (key, value, value_type, description, is_public). `value_type` CHECK: string\|integer\|boolean\|json. `is_public` enables anonymous access via `get_public_app_settings()` RPC. |
| `system_logs` | Append-only structured debug/error log. No audit fields. App-admin-only read via RLS. |

**Two-tier role system:** App-level (`profiles.role`: admin/standard) for platform-wide access + org-level (`user_roles`: owner/admin/member) for organization-scoped permissions. See `docs/database/supabase-foundation.md` for details.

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
| Auth forms show raw SDK errors instead of user-friendly messages | should-fix | — | Phase 1C (Essential UX) |
| No form validation library (Zod + react-hook-form) | should-fix | — | Phase 1A |
| No test runner configured | should-fix | [PKO-15](https://linear.app/pko/issue/PKO-15) | Phase 1B (Vitest), Phase 3F (E2E) |
| No CI/CD pipeline | nice-to-have | — | Backlog |
| No email templates (React Email + Resend) | should-fix | [PKO-20](https://linear.app/pko/issue/PKO-20) | Phase 2A (Email + Notifications) |
| Wire `reportError()` to call `log_event()` as server-side fallback | nice-to-have | — | Phase 1B |
