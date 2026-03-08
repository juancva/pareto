---
ID: PROD-ROADMAP-001
TITLE: Roadmap Ideas — Pareto Boilerplate Feature Backlog
AI_CONTEXT: Load when planning new features, prioritizing work, or understanding what the boilerplate aims to include. Not needed for day-to-day coding tasks.
DEPENDENCIES: []
---

# Roadmap Ideas

Feature backlog for the Pareto boilerplate. Prioritized by **importance** (foundational vs nice-to-have) and **cross-app-type coverage** (what % of target apps need it).

This is NOT a committed roadmap with deadlines — it's a living backlog of ideas to build incrementally.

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

| Feature | Coverage | Status | Details |
|---------|----------|--------|---------|
| **Auth (email/password, OAuth, MFA)** | ~100% | Partial | Email/password done. Missing: OAuth providers (Google, GitHub, etc.), magic link login, MFA/2FA setup, phone auth. Every app needs auth — it's the entry point for everything else. |
| **Core tables + audit triggers** | ~95% | Stub | `profiles` (extends auth.users), `app_settings` (global config), `roles` (permission system). Audit triggers: `created_at`, `created_by`, `updated_at`, `updated_by` auto-populated on every table. `deleted_at`/`deleted_by` for soft deletes. This is the data foundation — without it, nothing else works. |
| **Error logging (dual fallback)** | ~100% | Stub | Sentry (default + Supabase SDK integration) as primary. `system_logs` table as fallback when Sentry is unavailable. `logError()` utility in Edge Functions. Structured error context: entity IDs, relevant field values, thresholds. Without this, production debugging is blind. |
| **Route protection (advanced)** | ~100% | Partial | Basic redirect done in `proxy.ts`. Missing: kick deactivated users in real-time (Supabase Realtime subscription on `profiles.is_active`), role-based route guards, redirect logged-out users from protected pages with return URL, handle expired sessions gracefully. |
| **Multi-tenant architecture** | ~55% | Stub | Low coverage but P0 because it's **architectural** — affects DB schema (tenant_id FK on every table), RLS policies (tenant isolation), API design, and admin scoping. Retrofitting multi-tenancy into an existing app is one of the hardest refactors. If a project doesn't need it, the tenant_id column is just ignored — zero cost. Approach: `tenant_id` column + RLS + `app_metadata.tenant_id` in JWT claims. |

### P1 — High-Value (needed by most apps, high impact)

| Feature | Coverage | Status | Details |
|---------|----------|--------|---------|
| **Event logging (audit trails)** | ~90% | Stub | `system_events` table: who did what, when, to what entity. Covers: user actions (login, signup, password change), admin actions (role change, user deactivation), data mutations (record created/updated/deleted), system events (cron ran, webhook received). Essential for compliance (fintech, healthcare, legal), debugging, and analytics. Separate from error logging — events are expected behavior, errors are not. |
| **Admin portal** | ~85% | Stub | `/admin` route with: user management (list, search, deactivate, impersonate, change role), app settings management (feature flags, global config from `app_settings` table), email template preview/management, system health (error rates, active users). Role-gated: only `admin` role can access. |
| **Account page** | ~90% | Stub | `/account` route with: profile details (name, avatar, contact info), email change flow (verify new email), password change, 2FA setup/disable, connected OAuth providers, Stripe payment method management (when Stripe is enabled), session management (view/revoke active sessions), account deletion (soft delete). |
| **Email templates (transactional)** | ~85% | Stub | Pre-built React Email templates for: welcome/signup confirmation, password reset, email change verification, account deactivation notice, admin invitation, payment receipt, subscription status change. Manageable from admin portal (content, not code). Provider: Resend (primary) or Supabase built-in. Variables system for dynamic content. |
| **Notifications (in-app + push)** | ~85% | Stub | `notifications` table with: type, title, body, read_at, action_url, recipient_id. In-app notification center (bell icon + dropdown/panel). Mark as read, mark all as read, delete. Supabase Realtime for instant delivery. Push notifications via web push API or service like OneSignal as optional layer. Every app with users eventually needs notifications — it's how you re-engage. |
| **Search (full-text + filters)** | ~80% | Stub | Postgres full-text search via `tsvector`/`tsquery` as baseline (free, no external service). RPC function `search_records(query, filters, pagination)`. Frontend: search input with debounce, filter sidebar/chips, result highlighting. For apps that outgrow Postgres FTS, upgrade path to Supabase Vector or external service (Algolia, Typesense). Needed by: marketplaces, job boards, e-commerce, CMS, knowledge bases. |
| **File uploads** | ~70% | Stub | Multi-file uploader component using Supabase Storage. Features: drag-and-drop, progress indicator, file type validation, size limits, auto-clean orphaned files (cron job deletes unassociated uploads after 24h), prevent-delete-after-associate (once a file is linked to a record, it can't be deleted without unlinking first). Bucket strategy: `avatars` (public), `documents` (private), `temp` (auto-cleaned). |

### P2 — Valuable (needed by many apps, significant value)

| Feature | Coverage | Status | Details |
|---------|----------|--------|---------|
| **Auth UI (popup/modal)** | ~80% | Stub | Reusable login/signup as dialog/sheet component (not full-page redirect). Trigger from any button. Tabs: login / sign up. Social auth buttons. Redirect back to current page after auth. Used in: "Save to favorites" (requires login), gated content, checkout flow. High coverage but it's a UX improvement over the existing full-page auth, not a blocker. |
| **Onboarding flow/wizard** | ~75% | Stub | Multi-step onboarding after first login: profile completion, preferences, team/org setup, plan selection. Reusable `<StepWizard>` component with progress indicator, back/next, step validation, skip option. Stores progress in `profiles.onboarding_completed_at`. Resume where left off if abandoned. SaaS, marketplaces, fintech — any app where first-time setup is critical for activation. |
| **Data export (CSV, PDF)** | ~70% | Stub | Export any data table to CSV or PDF. Edge Function for server-side generation (large datasets). Frontend: export button on data tables, format selector, async download for large exports. PDF via a library like `@react-pdf/renderer` or server-side with Puppeteer. Required for compliance (fintech, healthcare, legal), admin reporting, and user data portability (GDPR). |
| **Stripe integration** | ~65% | Stub | Based on Vercel's Stripe Subscription Starter. Tables: `customers`, `products`, `prices`, `subscriptions`. Flows: checkout session, subscription management, payment method CRUD, webhook handling (signature verification, idempotency, event logging). Stripe Connect for marketplace payouts. All amounts in cents (integer, never float). Idempotency keys on every financial operation. |
| **Invitation system** | ~60% | Stub | Invite users by email (team members, collaborators, clients). Tables: `invitations` (email, role, token, expires_at, accepted_at, invited_by). Flow: admin sends invite -> email with magic link -> recipient signs up -> auto-assigned role/team. Resend/revoke invitations. Referral codes as variant. Needed by: SaaS (team invites), marketplaces (vendor onboarding), client portals, any multi-user app. |
| **Image optimization** | ~60% | Stub | Supabase Image Transformations (Pro plan). Helper utility: `getOptimizedUrl(path, { width, height, resize, format })`. Auto-generate srcset for responsive images. WebP/AVIF conversion. Thumbnail generation for listings/grids. CDN edge caching. Prevents the "12 cards x 5MB = 60MB page load" problem. |
| **Background jobs/queues** | ~55% | Stub | For tasks that shouldn't block the request: sending emails, processing uploads, generating reports, syncing external APIs. Options: Supabase Edge Functions + `pg_cron` for scheduled jobs, or Supabase Queues (pgmq-based) for async processing. `job_runs` table for tracking status, retries, and failures. Needed whenever an operation takes >2s or needs retry logic. |
| **Webhooks (outgoing)** | ~50% | Stub | Let users/integrations receive events from the app. Tables: `webhook_endpoints` (url, events, secret, is_active), `webhook_deliveries` (payload, status, attempts, response). Features: signature verification (HMAC), retry with exponential backoff, delivery logs, event filtering. Needed by: SaaS with integrations, marketplaces, any API-first product. |
| **Impersonation (run-as)** | ~40% | Stub | Admin can "login as" any user to see their experience. Implementation: admin JWT with `impersonating_user_id` claim, RLS policies respect impersonation, audit trail logs all impersonation sessions, visual banner shows "You are viewing as [user]", exit button returns to admin. Critical for SaaS support teams debugging user-reported issues. |

### P3 — Niche (specific app types, build on demand)

| Feature | Coverage | Status | Details |
|---------|----------|--------|---------|
| **Localization/i18n** | ~40% | Stub | Multi-language support using `next-intl` or similar. Default: English + Spanish. Translation files in JSON. Admin-manageable translations (stretch goal). URL strategy: `/en/dashboard`, `/es/dashboard`. RTL support for Arabic/Hebrew if needed. Important for: apps targeting international markets, Latin America, EU compliance. |
| **Chat** | ~35% | Stub | Supabase Realtime-based chat. Tables: `conversations`, `messages`, `conversation_participants`. Features: 1:1 and group, typing indicators, read receipts, file attachments (via file uploads feature). Use Supabase UI Chat block as base. Needed by: marketplaces (buyer-seller), community platforms, support tools. |
| **AI features** | ~35% | Stub | Pre-built AI chat interface using Vercel AI SDK + AI Elements. Provider-agnostic (OpenAI, Anthropic, etc.). Features: streaming responses, conversation history, system prompts configurable from admin. Edge Function for AI proxy (rate limiting, token counting, cost tracking). Growing rapidly but not yet universal across app types. |
| **API keys management** | ~35% | Stub | For developer-facing products or API-first SaaS. Tables: `api_keys` (key_hash, prefix, name, scopes, last_used_at, expires_at, created_by). Features: generate, revoke, rotate, scope-based permissions, rate limiting per key, usage tracking. Show key only once on creation. Needed by: SaaS with APIs, developer tools, integration platforms. |
| **SMS** | ~25% | Stub | Provider: Twilio or similar. Use cases: 2FA backup channel, order notifications, appointment reminders. Edge Function for sending. Template system shared with email templates. Low priority because most notification needs are covered by email + in-app push. |
| **UI component library** | ~100% | Stub | Ongoing effort that grows with each feature. Pre-built components beyond shadcn/ui basics: data tables with sorting/filtering/pagination, stat cards, activity feeds, timeline views, empty states, loading skeletons for common layouts, confirmation dialogs, multi-step forms/wizards. Each component follows project patterns (named exports, `cn()`, semantic tokens, dark mode). |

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
