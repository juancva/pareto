# Product Roadmap

Living roadmap for the Pareto boilerplate. Not a committed timeline — a prioritized plan built incrementally. For the full feature backlog with cross-app-type coverage matrix, see `docs/product/roadmap-ideas.md`.

## Current State

Auth-only starter: email/password flows, session management (proxy.ts), route protection, shadcn/ui components, 3 Supabase client variants. No database layer, no tests, no custom hooks.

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
| **Image optimization** | Supabase Image Transformations. Helper: `getOptimizedUrl(path, { width, height, resize, format })`. Responsive srcset, WebP/AVIF conversion, thumbnail generation, CDN edge caching. Prevents "12 cards x 5MB = 60MB page" problem. ~60% coverage. |
| **SMS** | Twilio. 2FA backup channel, order notifications, appointment reminders. Template system shared with email. ~25% coverage but needed for 2FA. |
| **Impersonation (run-as)** | Admin "login as" any user. JWT claim, RLS support, audit trail, visual banner, exit button. Critical for support/debugging. ~40% coverage. |
| **User location** | Google Maps API. Searchbox with autocomplete, maps with pins, distance calculation. Needed by marketplaces, real estate, logistics, booking apps. |
| **Event logging (audit trails)** | `analytics_events` + `audit_logs` tables populated. Who did what, when, to what entity. Essential for compliance, debugging, analytics. ~90% coverage. |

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
| **Auth enhancements** | ~100% | OAuth providers (Google, GitHub), magic link login, phone auth. Expand existing auth foundation. |

## Phase 3 — Niche Features

Specific to certain app types. Build on demand or when Phase 2 is complete.

| Feature | Coverage | Details |
|---------|----------|---------|
| **i18n** | ~40% | `next-intl`. Default: English + Spanish. URL strategy: `/en/dashboard`, `/es/dashboard`. Admin-manageable translations (stretch). |
| **Chat** | ~35% | Supabase Realtime. `conversations`, `messages`, `conversation_participants`. 1:1 + group, typing indicators, read receipts, file attachments. |
| **AI features** | ~35% | Vercel AI SDK + AI Elements + OpenRouter. Streaming, conversation history, system prompts from admin. Rate limiting, token counting, cost tracking. |
| **API keys management** | ~35% | `api_keys` table (hashed). Generate, revoke, rotate, scope-based permissions, rate limiting, usage tracking. |
| **UI component library** | ~100% | Ongoing. Data tables, stat cards, activity feeds, timelines, empty states, loading skeletons, confirmation dialogs, multi-step forms. |

## Decision Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-03-06 | 4-table logging (system_logs, audit_logs, analytics_events, integration_logs) | Clear separation: debug vs trazabilidad vs metrics vs external integrations |
| 2026-03-06 | Testing in Phase 1 | Every feature tested from the start — not retrofitted later |
| 2026-03-06 | Multi-tenant in Phase 1 | Architectural — retrofitting later is extremely painful |
| 2026-03-06 | User location + SMS + Impersonation in Phase 1 | User decision based on target app types |
| 2026-03-07 | PostHog first, Sentry in production (Phase 2) | PostHog: 100K errors free, MCP server for AI-assisted debugging, analytics+errors+replay+flags in 1 SDK. Sentry: deep debugging complement when app has real users. Centralized `lib/observability/` — no direct PostHog imports outside that folder. |
