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
| **Development infrastructure** | ~100% | `shipped` | — | Supabase Local (Docker), 3-level branch strategy (main/dev/feature/*), migration squash workflow, pnpm scripts. Prerequisite for all DB features. Extensions: moddatetime, pg_trgm, pg_stat_statements, index_advisor+hypopg (guarded — skipped on local Docker via `DO $$ BEGIN ... EXCEPTION WHEN OTHERS` pattern). |
| **Auth (email/password)** | ~100% | `shipped` | — | Email/password auth shipped in base template. Social OAuth (Google, GitHub), magic link login, MFA/2FA, and phone auth are planned as installable feature modules (ADR-0027). Every app needs auth; social providers are fork-specific. |
| **Core tables + audit triggers** | ~95% | `shipped` | — | Tables: `tenants`, `profiles` (extends auth.users), `roles` (admin/member/viewer), `user_roles`, `app_settings` (global + per-tenant). RLS helpers: `get_my_tenant_id()` (STABLE SECURITY DEFINER), `is_admin()`. Trigger functions: `set_updated_at`, `set_audit_user`, `auto_create_profile` (SECURITY DEFINER — explicit `created_by` because `auth.uid()` unavailable during signup). Audit fields on all tables. Multi-tenant RLS with tenant isolation. See `docs/database/supabase-foundation.md`. |
| **Error logging (dual fallback)** | ~100% | `shipped` | — | PostHog active (client + server via `lib/observability/`). `system_logs` table shipped: `bigint` identity PK, `level` CHECK (`error`/`warn`/`info`/`debug`), `source`, `message`, `context jsonb`, `created_at`. `log_event()` SECURITY DEFINER — bypasses RLS, granted to `authenticated`/`anon`/`service_role`. RLS: admin-only SELECT. Indexes on `created_at` and `level`. Retention: 90 days (purge via scheduled job, P1). Sentry as Phase 2 complement. See [ADR-0005](../decisions/0005-posthog-first-sentry-phase-two.md) and `docs/database/supabase-foundation.md`. **Logging enforcement:** `~/.claude/rules/logging-enforcement.md` + CLAUDE.md `## Logging Strategy` section ensure all future features include appropriate logging calls. |
| **Route protection (advanced)** | ~100% | `shipped:partial` | — | Basic redirect done in `proxy.ts`. Missing: kick deactivated users in real-time (Supabase Realtime on `profiles.is_active`), role-based route guards, return URL after redirect, expired session handling. |
| **Multi-tenant architecture** | ~55% | `committed` | — | Low coverage but P0 because it's **architectural** — affects DB schema (tenant_id FK on every table), RLS policies, API design, and admin scoping. Retrofitting is extremely painful. See [ADR-0003](../decisions/0003-multi-tenant-in-phase-one.md). |
| **Developer setup wizard** | ~100% | `committed` | [PKO-137](https://linear.app/pko/issue/PKO-137) | Phase 1E. Guided setup flow for developers forking the template. Step-by-step: (1) Supabase project creation or connect existing, get URL + keys, (2) Auth providers (Google OAuth credentials), (3) Stripe API keys + webhook secret, (4) Email provider (Resend API key, domain verification), (5) Supabase foundation verification (extensions, tables, RLS). Could be a `/setup` page (only visible when `.env` has placeholder values) or a CLI script. Validates each integration works before marking complete. Prevents the "Failed to fetch" class of errors for novice users. P0 because without correct setup, no feature works. Scope TBD via `/product-discovery`. Must include: "What's in this boilerplate" explainer (value prop vs plain Supabase starter: TanStack Query, PostHog observability, multi-tenant RLS, audit logging, proxy.ts session management, shadcn/ui design system, 3-level branch strategy, etc.) so forking developers understand what they get out of the box. Also: guided walkthrough of dev commands (`pnpm dev:start`, what it does and why, Docker/Supabase lifecycle), local dev workflow (branch strategy, migration squash, seed data), and common first-time pitfalls. Optional at the end: PostHog project key (nice-to-have, not required to run the app). Pre-req: reframe docs and standards to distinguish "boilerplate defaults" (DB logging, local tracking) from "opt-in integrations" (PostHog, Linear). See [ADR-0022](../decisions/0022-posthog-optional-db-logging-default.md). Files to reframe: `docs/infrastructure/posthog/README.md`, `docs/database/supabase-foundation.md`, `docs/architecture/patterns/observability-architecture.md`, `docs/product/app-snapshot.md`, CLAUDE.md Logging Strategy section, and 6+ agent-os standards that say "PostHog is primary." |

### P1 — High-Value (needed by most apps, high impact)

| Feature | Coverage | Status | Ticket | Details |
|---------|----------|--------|--------|---------|
| **Event logging (audit trails)** | ~90% | `shipped:partial` | [PKO-93](https://linear.app/pko/issue/PKO-93) | **Infrastructure shipped (Phase 1B):** 4 tables (`system_logs`, `audit_logs`, `analytics_events`, `integration_logs`), 4 RPCs, `lib/logging/` (7 functions), unit tests. **Application wiring pending (Phase 1D, task 1D-2):** logAudit() on profile/password/email/session/org changes, logAnalytics() on auth events, logError() in auth callback. **Remaining P1 items:** system_log purge job (pg_cron, 90-day), logIntegration() for avatar storage operations. See `agent-os/standards/database/event-logging.md`. |
| **Admin portal** | ~85% | `committed` | [PKO-94](https://linear.app/pko/issue/PKO-94) | `/admin` route: user management, app settings, feature flags, email template preview, system health. Role-gated: `admin` only. **Logging:** `logAudit()` on all admin actions (user deactivation, role changes, settings updates, impersonation). `logAnalytics()` on admin.page_viewed, admin.setting_changed. |
| **Account page** | ~90% | `shipped:partial` | [PKO-95](https://linear.app/pko/issue/PKO-95) | `/account` route shipped: profile (avatar upload/remove, name), email change with OTP confirmation, password change with strength indicator, active sessions (revoke others), danger zone (deactivation UI). Missing: `deactivate_my_account()` RPC (Phase 1D), 2FA setup. |
| **Email templates (transactional)** | ~85% | `committed` | [PKO-96](https://linear.app/pko/issue/PKO-96) | React Email templates: welcome, password reset, email change verification, admin invite, payment receipt. Resend as primary provider. **Logging:** `logIntegration()` on every Resend API call (direction: outbound, status_code, duration_ms). |
| **Notifications (in-app + push)** | ~85% | `committed` | [PKO-97](https://linear.app/pko/issue/PKO-97) | `notifications` table, bell icon + dropdown, Supabase Realtime delivery. Optional web push (OneSignal). **Logging:** `logAnalytics()` on notification.sent/read/dismissed events. `logIntegration()` on push provider API calls. |
| **Search (full-text + filters)** | ~80% | `committed` | [PKO-98](https://linear.app/pko/issue/PKO-98) | Postgres FTS (`tsvector`/`tsquery`). RPC `search_records()`. Upgrade path to Supabase Vector or Algolia. |
| **File uploads** | ~70% | `committed` | [PKO-99](https://linear.app/pko/issue/PKO-99) | Multi-file uploader + Supabase Storage. Drag-and-drop, auto-clean orphaned files, bucket strategy: `avatars` (public), `documents` (private), `temp` (auto-cleaned). |

### P2 — Valuable (needed by many apps, significant value)

| Feature | Coverage | Status | Ticket | Details |
|---------|----------|--------|--------|---------|
| **Auth-aware header + mobile nav** | ~100% | `backlog` | [PKO-71](https://linear.app/pko/issue/PKO-71) | Shared responsive header: logo, theme switcher, auth state (Login/SignUp or avatar dropdown). Mobile Sheet drawer. Replaces duplicated inline navs. Plan: `docs/features/header/plan.md`. Gotchas from medprosshare (Radix Avatar bug, initials fallback, key prop). Evaluate shadcn `navigation-menu` before implementing. |
| **Auth UI (popup/modal)** | ~80% | `backlog` | [PKO-100](https://linear.app/pko/issue/PKO-100) | Login/signup as dialog component (not full-page redirect). Trigger from any button. Tabs: login / sign up. Redirect back to current page after auth. |
| **Onboarding flow/wizard** | ~75% | `backlog` | [PKO-101](https://linear.app/pko/issue/PKO-101) | Multi-step onboarding after first login. Reusable `<StepWizard>` component. Stores progress in `profiles.onboarding_completed_at`. Resume if abandoned. **Brand Setup step:** primary color picker (updates CSS tokens in globals.css), font selection (Geist Sans default, options for Inter/System/custom), app name, logo upload, live palette preview. Consider running `shadcn init` or equivalent during fork setup to regenerate tokens cleanly from the chosen palette. Tokens to expose: `--primary`, `--primary-foreground`, `--accent`, `--accent-foreground`, `--radius`, font-family. |
| **Data export (CSV, PDF)** | ~70% | `backlog` | [PKO-102](https://linear.app/pko/issue/PKO-102) | Export any data table. Edge Function for large datasets. Required for GDPR, compliance, admin reporting. |
| **Stripe integration** | ~65% | `committed` | [PKO-103](https://linear.app/pko/issue/PKO-103) | Based on Vercel's Stripe Subscription Starter. Checkout, subscriptions, webhooks (signature verification, idempotency), Connect for marketplaces. Amounts in cents (never float). **Logging:** `logIntegration()` on all Stripe API calls (outbound) and webhook receives (inbound). `logAudit()` on payment state changes (subscription.created, charge.succeeded, refund). `logAnalytics()` on checkout.completed, subscription.changed. |
| **Invitation system** | ~60% | `backlog` | [PKO-104](https://linear.app/pko/issue/PKO-104) | Invite by email with magic link. `invitations` table. Auto-assign role/team on accept. Resend/revoke. |
| **Image optimization** | ~60% | `backlog` | [PKO-105](https://linear.app/pko/issue/PKO-105) | Supabase Image Transformations. `getOptimizedUrl(path, opts)` helper. WebP/AVIF, srcset, CDN edge caching. Moved from P1 to P2 per [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |
| **Background jobs/queues** | ~55% | `backlog` | [PKO-106](https://linear.app/pko/issue/PKO-106) | Supabase Edge Functions + `pg_cron` + Supabase Queues (pgmq). `job_runs` table for status/retries. **Logging:** `logError()` on job failures. `logIntegration()` if jobs call external APIs. Include system_log purge job (90-day retention for system_logs table). |
| **Webhooks (outgoing)** | ~50% | `backlog` | [PKO-107](https://linear.app/pko/issue/PKO-107) | Let users receive events. `webhook_endpoints` + `webhook_deliveries` tables. HMAC, retry with backoff. **Logging:** `logIntegration()` on every webhook delivery attempt (direction: outbound, status_code, duration_ms). |
| **Impersonation (run-as)** | ~40% | `backlog` | [PKO-108](https://linear.app/pko/issue/PKO-108) | Admin "login as" any user. `impersonating_user_id` JWT claim. RLS support, audit trail, visual banner. Moved from P1 to P2 per [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). **Logging:** `logAudit()` MANDATORY on every impersonation start/end (compliance-critical). |
| **OAuth Apple** | ~50% | `backlog` | [PKO-109](https://linear.app/pko/issue/PKO-109) | Required by Apple App Store policy if app offers any social login on iOS. Google (P1-11) + Apple covers 80%+ of social auth. |
| **CSV import** | ~55% | `idea` | [PKO-110](https://linear.app/pko/issue/PKO-110) | Inverse of data export. `papaparse` + upload form. CRM, admin tools, bulk user import, migration scenarios. |
| **Cookie consent banner** | ~80% | `idea` | [PKO-111](https://linear.app/pko/issue/PKO-111) | EU/GDPR compliance. `<CookieBanner>` + localStorage state + conditional PostHog init. Add when project targets EU market. |
| **Dynamic navigation from DB** | ~40% | `idea` | [PKO-112](https://linear.app/pko/issue/PKO-112) | `nav_items` table with label, href, role_required, order. Admin-configurable menus. CMS, portals, marketplaces. |
| **Rich text editor** | ~60% | `idea` | [PKO-113](https://linear.app/pko/issue/PKO-113) | Tiptap (`@tiptap/react`). CMS, community, support tickets, email body editing. Reusable `<RichTextEditor>` wrapper. |
| **Legal pages (Privacy Policy + ToS)** | ~95% | `committed` | [PKO-114](https://linear.app/pko/issue/PKO-114) | Admin-editable legal content stored in `app_settings` (keys: `privacy_policy_content`, `terms_of_service_content`). No new table — reuses existing key-value store. Public RSC pages at `/legal/privacy` and `/legal/terms`. Server-side DOMPurify sanitization (allowlist: h1-h3, p, br, strong, em, u, a, ul, ol, li). Admin editor in admin portal. Linked from cookie consent banner and sign-up form. Phase 2C task 2C-4. |

### P3 — Niche (specific app types, build on demand)

| Feature | Coverage | Status | Ticket | Details |
|---------|----------|--------|--------|---------|
| **Localization/i18n** | ~40% | `idea` | [PKO-115](https://linear.app/pko/issue/PKO-115) | `next-intl`. Default: English + Spanish. URL strategy: `/en/dashboard`, `/es/dashboard`. RTL support for Arabic/Hebrew. |
| **Chat** | ~35% | `idea` | [PKO-116](https://linear.app/pko/issue/PKO-116) | Supabase Realtime. `conversations`, `messages`, `conversation_participants`. 1:1 + group, typing indicators, read receipts. Use Supabase UI Chat block as base. |
| **AI features** | ~35% | `idea` | [PKO-117](https://linear.app/pko/issue/PKO-117) | Vercel AI SDK + AI Elements + OpenRouter. Streaming, conversation history, system prompts from admin. Rate limiting, token counting, cost tracking. **Logging:** `logIntegration()` on every LLM API call (model, tokens, cost, duration_ms). `logAnalytics()` on ai.chat_started, ai.completion_used. |
| **API keys management** | ~35% | `idea` | [PKO-118](https://linear.app/pko/issue/PKO-118) | `api_keys` table (hashed). Generate, revoke, rotate, scope-based permissions, rate limiting, usage tracking. Show key once on creation. **Logging:** `logAudit()` on key create/revoke/rotate (security-critical). `logAnalytics()` on api_key.used for usage metrics. |
| **SMS** | ~25% | `backlog` | [PKO-119](https://linear.app/pko/issue/PKO-119) | Twilio. 2FA backup channel, order notifications, appointment reminders. Optional add-on — documented as installation guide. See [ADR-0008](../decisions/0008-re-scope-phase-one-pareto-filter.md). |
| **UI component library** | ~100% | `building` | — |
 Ongoing. Data tables (shipped: `components/data-table/`, ADR-0023), stat cards, activity feeds, timelines, empty states, loading skeletons, confirmation dialogs, multi-step forms. Grows with each feature. |
| **Marketing blocks library** | ~70% | `idea` | [PKO-120](https://linear.app/pko/issue/PKO-120) | Hero sections, feature blocks, pricing tables, FAQ, CTA, testimonials, gallery, team. Use Tailwind UI / Preline as base, not custom. Any SaaS needs a landing page. |
| **Dashboard widgets** | ~65% | `idea` | [PKO-121](https://linear.app/pko/issue/PKO-121) | Chart cards, metric cards, progress bars. Tremor or Recharts wrappers. Admin dashboards, analytics pages, KPI displays. |
| **Comments/threads** | ~35% | `idea` | [PKO-122](https://linear.app/pko/issue/PKO-122) | `comments` table with self-referencing `parent_id`. Nested replies, likes. Community, marketplace, project management. Supabase Realtime for live updates. |
| **Reviews with ratings** | ~25% | `idea` | [PKO-123](https://linear.app/pko/issue/PKO-123) | `reviews` table with numeric rating + text. Star rating component (`@smastrom/react-rating`). Marketplace, e-commerce. |
| **Calendar/scheduling** | ~30% | `idea` | [PKO-124](https://linear.app/pko/issue/PKO-124) | Monthly/weekly views. FullCalendar or `react-day-picker` extended. Cal.com embed for booking. Timezone handling. Booking apps, scheduling, event management. |
| **Form builder** | ~25% | `idea` | [PKO-125](https://linear.app/pko/issue/PKO-125) | Dynamic forms from JSON config. Drag-and-drop field ordering. Export responses as CSV. Internal tools, surveys. Complex — evaluate Typeform/Tally embeds first. |
| **Drag and drop patterns** | ~40% | `idea` | [PKO-126](https://linear.app/pko/issue/PKO-126) | `@dnd-kit/core` + `@dnd-kit/sortable`. Kanban boards, list reordering, admin sorting. Reusable `<SortableList>` wrapper. |
| **Address autocomplete** | ~25% | `idea` | [PKO-127](https://linear.app/pko/issue/PKO-127) | Google Places (`use-places-autocomplete`) or Mapbox. Geolocation via browser API. PostGIS for server-side spatial queries. Real estate, logistics, e-commerce. |
| **GitHub OAuth** | ~20% | `idea` | [PKO-128](https://linear.app/pko/issue/PKO-128) | Dev tools, open source platforms. Extends P1-11 OAuth pattern. |

### Meta — Blueprint Infrastructure

| Feature | Coverage | Status | Ticket | Details |
|---------|----------|--------|--------|---------|
| **Feature Registry (installable modules)** | ~100% | `idea` | — | shadcn/ui-style CLI for installing complete features into a fork. One command installs components + routes + migrations + hooks for a feature (e.g., `npx blueprint add social-auth`). Inspired by Canvas (Airdev), shadcn/ui registries, and Supabase UI blocks. First candidates: Social OAuth, Stripe payments, email templates, notifications. See ADR-0027. |
| **CI/CD (GitHub Actions)** | ~100% | `backlog` | — | Workflow: lint + tsc + vitest on PR, deploy preview on push to dev. Industry standard tier (60-80% of boilerplates). Every fork inherits the pipeline. Include: Dependabot for dependency updates, branch protection rules for main. Detected as gap by `/template-readiness` audit (2026-03-28). |
| **DX quality gates (pre-commit)** | ~100% | `backlog` | — | Husky + lint-staged: run ESLint + Prettier on staged files before commit. Prevents bad code from entering the repo. Pair with CI/CD for full quality pipeline. Detected as gap by `/template-readiness` audit (2026-03-28). |
| **Template explainer page** | ~100% | `idea` | — | Public `/about-template` page (or section in Developer setup wizard PKO-137) showing what Blueprint includes: feature list, architecture diagram, tech stack, design system tokens, available scripts, branch strategy. Helps forkers understand what they get before diving into code. Inspired by MakerKit's "What's included" page and Supastarter's feature overview. Could be a static RSC page or part of the onboarding wizard. |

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
- **Airdev Canvas framework (v6.1)**: 200+ components, 9-tab admin portal, multi-step auth, 77 design system styles, 28 popup templates, email system (SendGrid/Postmark), Stripe integration, dynamic header/footer management. Full gap analysis done 2026-03-14 — see master plan "Rejected Features" section.
- **Vercel Stripe Subscription Starter**: Stripe tables, webhook handling, checkout flow, subscription management
- **Supabase examples**: Auth patterns, RLS policies, Edge Functions, Realtime subscriptions, Storage buckets
- **Supabase UI** (supabase.com/ui): Platform blocks via shadcn registry — auth forms, dropzone, avatar stack, realtime chat, infinite query hook. Check before building custom.
- **Vercel AI Elements** (elements.ai-sdk.dev): 29 AI-ready components — conversation, message, prompt input, reasoning, tool use, code blocks. For P3-03.
