---
ID: PROD-003
TITLE: Product Roadmap
AI_CONTEXT: Load when planning features or understanding the phased build plan (Phase 1/2/3). Contains current state, feature priorities, coverage percentages, and links to ADRs for past architectural decisions.
DEPENDENCIES:
  - ./roadmap-ideas.md
  - ../decisions/0001-four-table-logging-system.md
  - ../decisions/0002-testing-in-phase-one.md
  - ../decisions/0003-multi-tenant-in-phase-one.md
  - ../decisions/0004-phase-one-scope-user-location-sms-impersonation.md
  - ../decisions/0005-posthog-first-sentry-phase-two.md
TECH: [domain]
---

# Product Roadmap

> **Ubicación canónica:** `docs/product/roadmap.md` — también accesible como `agent-os/product/roadmap.md` (symlink usado por `/shape-spec` y `/plan-product`).

Living roadmap for the Pareto boilerplate. Not a committed timeline — a prioritized plan built incrementally. For the full feature backlog with cross-app-type coverage matrix, see `roadmap-ideas.md`.

## Current State

Auth-only starter: email/password flows, session management (proxy.ts), route protection, shadcn/ui components, 3 Supabase client variants. No database layer, no tests, no custom hooks.

## Phase 0 — Development Infrastructure

Prerequisite for all phases. Sets up the local development environment and clean-commit workflow so that `main` always stays clean and forkeable.

| Feature | Why Phase 0 |
|---------|-------------|
| **Supabase Local (Docker)** | Local DB + Auth + Storage for free, unlimited `db reset`. No cloud dependency for development. |
| **3-level branch strategy** | `main` (ultra-clean, forked by new projects) ← `dev` (staging, functional features) ← `feature/*` (free development). Keeps boilerplate always forkeable. |
| **Migration squash workflow** | `supabase migration squash` before merging to `main`. Users who fork never see 50 error-fixing migrations — they get 1 clean file per domain. |
| **Package scripts + DX** | `pnpm supabase:start`, `pnpm supabase:reset`, etc. One-command local setup for new contributors. |

## Phase 1 — Foundation + Core Features

Everything needed to make the boilerplate usable as a real project base. Build infrastructure and high-impact features together.

### Infrastructure (build first)

| Feature | Why Phase 1 |
|---------|-------------|
| **Core tables + audit triggers** | `profiles`, `app_settings`, `roles`. Audit triggers: `created_at/by`, `updated_at/by`, `deleted_at/by` on every table. Data foundation for everything else. |
| **4-table logging system** | `system_logs` (errors/debug), `audit_logs` (who changed what), `analytics_events` (product metrics), `integration_logs` (webhooks/external APIs). PostHog as primary error tracking + system_logs as DB-level fallback. Sentry as Phase 2 complement for production deep debugging. |
| **Testing setup** | Vitest (unit + integration), Playwright (E2E), Vercel Agent Browser / TestSprite (AI-assisted E2E). Set up in Phase 1 so every feature is tested from the start. |
| **Multi-tenant architecture** | `tenant_id` column + RLS + JWT claims. Architectural decision that affects every table — retrofitting later is extremely painful. Zero cost if a project doesn't need it. |
| **Route protection (advanced)** | Kick deactivated users (Realtime), role-based guards, return URL after redirect, expired session handling. |
| **Observability layer** | `lib/observability/` with `reportError()`, `trackEvent()`, `isFeatureEnabled()` (PostHog feature flags), error boundaries. Centralized layer consumed by every feature — no direct PostHog imports outside this folder. Prerequisite for the build order (DB → API → hook → component → states → **observability** → tests). |

### Core Features

| Feature | Why Phase 1 |
|---------|-------------|
| **Admin portal** | User management, app settings, feature flags, email template preview, system health. Role-gated (`admin`). ~85% coverage. |
| **Account page** | Profile details, email change, password change, 2FA setup, session management, account deletion (soft). ~90% coverage. |
| **Email templates** | React Email + Resend. Pre-built templates: welcome, password reset, email verification, admin invite, payment receipt. Manageable from admin. ~85% coverage. |
| **Stripe integration** | Based on Vercel's Stripe Subscription Starter. Tables: `customers`, `products`, `prices`, `subscriptions`. Checkout, subscription management, webhooks (signature verification, idempotency), Connect for marketplaces. ~65% coverage but critical for monetization. |
| **File uploads** | Multi-file uploader + Supabase Storage. Auto-clean orphaned files (cron deletes unassociated uploads after X time). Prevent-delete-after-associate flow. Bucket strategy: `avatars` (public), `documents` (private), `temp` (auto-cleaned). ~70% coverage. |
| **Event logging (audit trails)** | `analytics_events` + `audit_logs` tables populated. Who did what, when, to what entity. Essential for compliance, debugging, analytics. ~90% coverage. |
| **OAuth (Google)** | Social login via Supabase Auth. Google as minimum, GitHub optional. ~75% coverage — users expect social login in 2026. Per [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |

## Phase 2 — High-Value Additions

Features needed by many apps. Build after Phase 1 is solid.

| Feature | Coverage | Details |
|---------|----------|---------|
| **Notifications (in-app + push)** | ~85% | `notifications` table, bell icon + dropdown, mark as read, Supabase Realtime for instant delivery. Optional web push (OneSignal). |
| **Search (full-text + filters)** | ~80% | Postgres FTS (`tsvector`/`tsquery`), RPC function, debounced search input, filter chips, result highlighting. Upgrade path to Supabase Vector or Algolia. |
| **Auth UI popup/modal** | ~80% | Login/signup as dialog (not full-page redirect). Trigger from any button. Tabs: login/signup. Social auth. Redirect back to current page. |
| **Onboarding flow/wizard** | ~75% | Multi-step after first login: profile, preferences, team setup, plan selection. `<StepWizard>` component. Resume if abandoned. |
| **Data export (CSV, PDF)** | ~70% | Export any table to CSV/PDF. Edge Function for large datasets. Required for compliance (fintech, healthcare, legal) and GDPR. |
| **Invitation system** | ~60% | Invite by email with magic link. `invitations` table. Auto-assign role/team on accept. Resend/revoke. Referral codes as variant. |
| **Background jobs/queues** | ~55% | Supabase Edge Functions + `pg_cron` for scheduled jobs. Supabase Queues (pgmq) for async processing. `job_runs` table for tracking. |
| **Webhooks (outgoing)** | ~50% | Let users receive events. `webhook_endpoints` + `webhook_deliveries` tables. HMAC signature, retry with backoff, delivery logs. |
| **Impersonation (run-as)** | ~40% | Admin "login as" any user. JWT claim, RLS support, audit trail, visual banner. Moved from P1 per [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |
| **Image optimization** | ~60% | Supabase Image Transformations. `getOptimizedUrl()` helper. WebP/AVIF, srcset, CDN edge caching. Moved from P1 per [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |
| **Auth enhancements (remaining)** | ~100% | Magic link login, phone auth (requires SMS). Google OAuth moved to P1. |

## Phase 3 — Niche Features

Specific to certain app types. Build on demand or when Phase 2 is complete.

| Feature | Coverage | Details |
|---------|----------|---------|
| **i18n** | ~40% | `next-intl`. Default: English + Spanish. URL strategy: `/en/dashboard`, `/es/dashboard`. Admin-manageable translations (stretch). |
| **Chat** | ~35% | Supabase Realtime. `conversations`, `messages`, `conversation_participants`. 1:1 + group, typing indicators, read receipts, file attachments. |
| **AI features** | ~35% | Vercel AI SDK + AI Elements + OpenRouter. Streaming, conversation history, system prompts from admin. Rate limiting, token counting, cost tracking. |
| **API keys management** | ~35% | `api_keys` table (hashed). Generate, revoke, rotate, scope-based permissions, rate limiting, usage tracking. |
| **SMS (Twilio)** | ~25% | Optional add-on. 2FA backup channel, notifications. Documented as installation guide in `docs/features/sms/`. Per [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |
| **User location (Google Maps)** | ~30% | Optional add-on. Autocomplete, maps, distance. Documented as installation guide in `docs/features/search/`. Per [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |
| **UI component library** | ~100% | Ongoing. Data tables, stat cards, activity feeds, timelines, empty states, loading skeletons, confirmation dialogs, multi-step forms. |

## Past Decisions

Architectural decisions have been extracted to individual ADRs in `docs/decisions/`:

| ADR | Decision |
|-----|----------|
| [0001](../decisions/0001-four-table-logging-system.md) | Four-table logging system (system_logs, audit_logs, analytics_events, integration_logs) |
| [0002](../decisions/0002-testing-in-phase-one.md) | Testing setup in Phase 1 |
| [0003](../decisions/0003-multi-tenant-in-phase-one.md) | Multi-tenant architecture in Phase 1 |
| [0004](../decisions/0004-phase-one-scope-user-location-sms-impersonation.md) | User location + SMS + Impersonation in Phase 1 |
| [0005](../decisions/0005-posthog-first-sentry-phase-two.md) | PostHog first, Sentry in Phase 2 |
| [0008](../decisions/0008-re-scope-phase-one-pareto-filter.md) | Re-scope Phase 1: remove SMS, User Location, Impersonation, Image Opt; add OAuth (supersedes 0004) |

Use `/record-decision` to capture new architectural decisions as ADRs.
