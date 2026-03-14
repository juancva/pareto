---
TITLE: Roadmap Ideas — Pareto Boilerplate Feature Backlog
AI_CONTEXT: Load when planning new features, prioritizing work, or understanding what the boilerplate aims to include. Not needed for day-to-day coding tasks.
DEPENDENCIES: []
TECH: [domain]
---

# Roadmap Ideas

Feature backlog for the Pareto boilerplate. Prioritized by **importance** (foundational vs nice-to-have) and **cross-app-type coverage** (what % of target apps need it).

This is NOT a committed roadmap with deadlines — it's a living backlog of ideas to build incrementally.

> **Committed build plan (phases):** See `roadmap.md` (mismo folder).
> **Past architectural decisions:** See `docs/decisions/`.

### Lifecycle Status Values

`idea` → `backlog` → `committed` → `specced` → `building` → `shipped:partial` → `shipped` → `deprecated` → `removed`

- **Ticket** column is optional — accepts any PM tool URL (Linear `LIN-123`, ClickUp, GitHub `#123`, or leave blank for standalone).

## Target App Types

These are the types of apps this boilerplate should serve well out of the box:

| App Type | Examples | Key needs |
|----------|----------|-----------|
| **SaaS** | Project management, CRM, analytics platforms | Auth, multi-tenant, subscriptions, admin, roles |
| **Marketplace** | Freelancer platforms, rental, services | Auth, payments (Connect), chat, file uploads, search |
| **Internal tool** | Company dashboards, ops tools, approval workflows | Auth, roles, admin, audit trails, data tables |
| **Admin dashboard** | Back-office, moderation panels, support tools | Auth, roles, impersonation, event logs, data tables |
| **Client portal** | Customer-facing dashboards, document sharing | Auth, file uploads, notifications, account page |
| **Community platform** | Forums, social networks, membership sites | Auth, chat, profiles, notifications, file uploads |
| **Booking/scheduling** | Appointment systems, reservation platforms | Auth, payments, email/SMS notifications, calendar |
| **CRM/ERP** | Sales pipelines, inventory, HR tools | Auth, roles, audit trails, data tables, email, export |
| **E-commerce** | Online stores, subscription boxes, digital goods | Auth, Stripe, file uploads, image optimization, email |
| **Fintech** | Lending, investing, payment platforms | Auth, MFA, Stripe, audit trails, error logging, compliance |
| **Education/LMS** | Course platforms, tutoring, assessment | Auth, roles, file uploads, email, progress tracking |
| **Healthcare/wellness** | Patient portals, telehealth, fitness apps | Auth, MFA, roles, audit trails, file uploads, compliance |
| **Real estate** | Property listings, agent portals, rental management | Auth, search, image optimization, file uploads, maps |
| **Job board/recruitment** | Job listings, applicant tracking, recruiter tools | Auth, search, file uploads, email, notifications |
| **Event management** | Ticketing, conference platforms, meetup tools | Auth, payments, email, calendar, QR/check-in |
| **Logistics/delivery** | Fleet tracking, courier platforms, warehouse ops | Auth, roles, real-time tracking, notifications, SMS |
| **Content/CMS** | Blogs, knowledge bases, documentation sites | Auth, roles, file uploads, search, SEO |
| **Newsletter/media** | Newsletters, podcast platforms, content subscriptions | Auth, Stripe (subscriptions), email, search |
| **Nonprofit/donations** | Fundraising, donor management, volunteer platforms | Auth, payments, email, export, event logging |
| **Property management** | Tenant portals, maintenance requests, lease tracking | Auth, multi-tenant, file uploads, notifications, payments |
| **Travel/hospitality** | Hotel booking, tour platforms, travel planning | Auth, payments, search, image optimization, email |
| **Legal tech** | Case management, contract tools, billing platforms | Auth, roles, audit trails, file uploads, export, compliance |
| **Food/restaurant** | Ordering, delivery, restaurant management | Auth, payments, notifications, real-time updates |

## Feature Backlog

Coverage = approximate % of target app types that need this feature.

### P0 — Foundation (build first, everything depends on these)

| Feature | Coverage | Status | Ticket | Details |
|---------|----------|--------|--------|---------|
| **Development infrastructure** | ~100% | `building` | — | Supabase Local (Docker), 3-level branch strategy (main/dev/feature/*), migration squash workflow, pnpm scripts. Prerequisite for all DB features. |
| **Auth (email/password, OAuth, MFA)** | ~100% | `shipped:partial` | — | Email/password done. Missing: OAuth providers (Google, GitHub, etc.), magic link login, MFA/2FA setup, phone auth. Every app needs auth — it's the entry point for everything else. |
| **Core tables + audit triggers** | ~95% | `committed` | — | `profiles` (extends auth.users), `app_settings` (global config), `roles` (permission system). Audit triggers: `created_at`, `created_by`, `updated_at`, `updated_by` auto-populated on every table. `deleted_at`/`deleted_by` for soft deletes. This is the data foundation — without it, nothing else works. |
| **Error logging (dual fallback)** | ~100% | `shipped:partial` | — | PostHog active. `system_logs` table + `logError()` pending Phase 1 DB layer. Sentry as Phase 2 complement. See [ADR-0005](../decisions/0005-posthog-first-sentry-phase-two.md). |
| **Route protection (advanced)** | ~100% | `shipped:partial` | — | Basic redirect done in `proxy.ts`. Missing: kick deactivated users in real-time (Supabase Realtime on `profiles.is_active`), role-based route guards, return URL after redirect, expired session handling. |
| **Multi-tenant architecture** | ~55% | `committed` | — | Low coverage but P0 because it's **architectural** — affects DB schema (tenant_id FK on every table), RLS policies, API design, and admin scoping. Retrofitting is extremely painful. See [ADR-0003](../decisions/0003-multi-tenant-in-phase-one.md). |

### P1 — High-Value (needed by most apps, high impact)

| Feature | Coverage | Status | Ticket | Details |
|---------|----------|--------|--------|---------|
| **Event logging (audit trails)** | ~90% | `committed` | — | `system_events` table: who did what, when, to what entity. User actions, admin actions, data mutations, system events. Essential for compliance (fintech, healthcare, legal). |
| **Admin portal** | ~85% | `committed` | — | `/admin` route: user management, app settings, feature flags, email template preview, system health. Role-gated: `admin` only. |
| **Account page** | ~90% | `committed` | — | `/account` route: profile, email change, password change, 2FA setup, session management, account deletion (soft delete). |
| **Email templates (transactional)** | ~85% | `committed` | — | React Email templates: welcome, password reset, email change verification, admin invite, payment receipt. Resend as primary provider. |
| **Notifications (in-app + push)** | ~85% | `committed` | — | `notifications` table, bell icon + dropdown, Supabase Realtime delivery. Optional web push (OneSignal). |
| **Search (full-text + filters)** | ~80% | `committed` | — | Postgres FTS (`tsvector`/`tsquery`). RPC `search_records()`. Upgrade path to Supabase Vector or Algolia. |
| **File uploads** | ~70% | `committed` | — | Multi-file uploader + Supabase Storage. Drag-and-drop, auto-clean orphaned files, bucket strategy: `avatars` (public), `documents` (private), `temp` (auto-cleaned). |

### P2 — Valuable (needed by many apps, significant value)

| Feature | Coverage | Status | Ticket | Details |
|---------|----------|--------|--------|---------|
| **Auth UI (popup/modal)** | ~80% | `backlog` | — | Login/signup as dialog component (not full-page redirect). Trigger from any button. Tabs: login / sign up. Redirect back to current page after auth. |
| **Onboarding flow/wizard** | ~75% | `backlog` | — | Multi-step onboarding after first login. Reusable `<StepWizard>` component. Stores progress in `profiles.onboarding_completed_at`. Resume if abandoned. |
| **Data export (CSV, PDF)** | ~70% | `backlog` | — | Export any data table. Edge Function for large datasets. Required for GDPR, compliance, admin reporting. |
| **Stripe integration** | ~65% | `committed` | — | Based on Vercel's Stripe Subscription Starter. Checkout, subscriptions, webhooks (signature verification, idempotency), Connect for marketplaces. Amounts in cents (never float). |
| **Invitation system** | ~60% | `backlog` | — | Invite by email with magic link. `invitations` table. Auto-assign role/team on accept. Resend/revoke. |
| **Image optimization** | ~60% | `backlog` | — | Supabase Image Transformations. `getOptimizedUrl(path, opts)` helper. WebP/AVIF, srcset, CDN edge caching. Moved from P1 to P2 per [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |
| **Background jobs/queues** | ~55% | `backlog` | — | Supabase Edge Functions + `pg_cron` + Supabase Queues (pgmq). `job_runs` table for status/retries. |
| **Webhooks (outgoing)** | ~50% | `backlog` | — | Let users receive events. `webhook_endpoints` + `webhook_deliveries` tables. HMAC, retry with backoff. |
| **Impersonation (run-as)** | ~40% | `backlog` | — | Admin "login as" any user. `impersonating_user_id` JWT claim. RLS support, audit trail, visual banner. Moved from P1 to P2 per [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |

### P3 — Niche (specific app types, build on demand)

| Feature | Coverage | Status | Ticket | Details |
|---------|----------|--------|--------|---------|
| **Localization/i18n** | ~40% | `idea` | — | `next-intl`. Default: English + Spanish. URL strategy: `/en/dashboard`, `/es/dashboard`. RTL support for Arabic/Hebrew. |
| **Chat** | ~35% | `idea` | — | Supabase Realtime. `conversations`, `messages`, `conversation_participants`. 1:1 + group, typing indicators, read receipts. Use Supabase UI Chat block as base. |
| **AI features** | ~35% | `idea` | — | Vercel AI SDK + AI Elements + OpenRouter. Streaming, conversation history, system prompts from admin. Rate limiting, token counting, cost tracking. |
| **API keys management** | ~35% | `idea` | — | `api_keys` table (hashed). Generate, revoke, rotate, scope-based permissions, rate limiting, usage tracking. Show key once on creation. |
| **SMS** | ~25% | `backlog` | — | Twilio. 2FA backup channel, order notifications, appointment reminders. Optional add-on — documented as installation guide. See [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |
| **UI component library** | ~100% | `building` | — | Ongoing. Data tables, stat cards, activity feeds, timelines, empty states, loading skeletons, confirmation dialogs, multi-step forms. Grows with each feature. |

## Cross-Reference: Features by App Type

Which features each app type typically needs (core = almost always, common = often, rare = sometimes):

| Feature | SaaS | Marketplace | Internal Tool | Admin Dash | Client Portal | Community | Booking | CRM/ERP | E-commerce | Fintech | Education | Healthcare | Real Estate | Job Board | Event Mgmt | Logistics | CMS | Newsletter | Nonprofit | Legal Tech | Food/Restaurant |
|---------|------|-------------|---------------|------------|---------------|-----------|---------|---------|------------|---------|-----------|------------|-------------|-----------|------------|-----------|-----|------------|-----------|------------|-----------------|
| Auth | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core |
| Core tables | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core |
| Error logging | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core |
| Route protection | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core | core |
| Multi-tenant | core | common | common | rare | common | rare | common | common | rare | common | common | common | common | rare | common | common | rare | rare | rare | common | common |
| Event logging | core | core | core | core | common | common | common | core | core | core | common | core | common | common | common | core | rare | rare | common | core | common |
| Admin portal | core | core | core | core | common | core | common | core | core | core | core | core | common | core | core | core | core | core | core | core | core |
| Account page | core | core | common | common | core | core | core | core | core | core | core | core | common | core | common | common | common | core | common | common | common |
| Email templates | core | core | common | common | core | core | core | core | core | core | core | core | core | core | core | common | common | core | core | core | core |
| Notifications | core | core | common | common | core | core | core | core | core | core | core | core | common | core | core | core | rare | common | common | common | core |
| Search | common | core | common | common | common | core | common | core | core | rare | core | common | core | core | core | common | core | common | common | core | core |
| File uploads | common | core | common | rare | core | core | rare | common | core | common | core | core | core | core | common | common | core | rare | common | core | rare |
| Auth UI popup | core | core | common | common | core | core | core | common | core | core | core | core | core | core | core | common | common | core | common | common | core |
| Onboarding | core | core | common | rare | common | common | common | core | common | core | core | common | common | common | common | common | rare | common | common | common | common |
| Data export | common | common | core | core | common | rare | common | core | common | core | common | core | common | common | common | core | rare | common | core | core | common |
| Stripe | core | core | rare | rare | rare | common | core | rare | core | core | common | common | common | rare | core | rare | rare | core | core | common | core |
| Invitation system | core | common | core | common | common | common | rare | core | rare | common | common | common | common | common | common | common | rare | rare | common | common | rare |
| Image optimization | common | core | rare | rare | common | core | rare | rare | core | rare | common | common | core | common | common | rare | core | rare | common | rare | core |
| Background jobs | core | core | common | common | common | common | common | core | core | core | common | common | common | core | common | core | common | core | common | core | common |
| Webhooks (outgoing) | core | common | common | rare | rare | rare | common | common | common | core | rare | common | rare | common | common | common | rare | common | rare | rare | common |
| Impersonation | core | common | common | core | rare | rare | rare | common | common | common | common | common | rare | common | rare | common | rare | rare | rare | common | rare |
| i18n | common | common | rare | rare | common | common | common | common | common | common | common | common | common | common | common | common | common | common | common | common | common |
| Chat | common | core | rare | rare | common | core | common | rare | common | rare | common | common | common | common | rare | common | rare | rare | rare | common | common |
| AI features | common | common | common | common | rare | common | rare | common | common | common | common | common | common | common | rare | common | common | common | rare | common | rare |
| API keys | core | common | common | rare | rare | rare | rare | common | common | core | rare | common | rare | common | rare | common | common | common | rare | rare | rare |
| SMS | common | common | rare | rare | rare | rare | core | rare | common | core | rare | common | common | common | core | core | rare | rare | rare | rare | core |

## Inspiration Sources

- **Bubble built-in features**: Auth, data types, workflows, API connector, plugins, file manager, responsive engine, SEO, privacy rules, version control, collaboration, logs
- **Airdev Canvas framework**: Pre-built pages (admin, account, auth), reusable components, data structure templates, workflow templates, design system, multi-language support
- **Vercel Stripe Subscription Starter**: Stripe tables, webhook handling, checkout flow, subscription management
- **Supabase examples**: Auth patterns, RLS policies, Edge Functions, Realtime subscriptions, Storage buckets
