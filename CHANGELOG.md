# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), [Semantic Versioning](https://semver.org/).

> **Forking this template?** Development history is archived at
> `docs/archive/dev-history/changelog-dev-history.md`.
> Your project changelog starts below from your fork date.

## [Unreleased]

### Removed
- `integration_logs` table, `log_integration_event()` RPC, `logIntegration()` wrapper, `IntegrationLogPayload` type, and associated tests. The logging path had zero callers in apps/, packages/, or supabase/functions/ despite being prescribed by ADR-0001/0020. Spec preserved in author project memory for on-demand reinstallation. ADR-0094.
- `stripe_webhook_events` table and `supabase/functions/_examples/stripe-webhook/` scaffold. Template is auth-only per CLAUDE.md; Stripe lives in `roadmap-ideas.md` for future. Pattern docs preserved in `integrations/stripe-integration.md`. ADR-0094.
- `logAIUsage()` function, `AIUsagePayload` type, and its single callsite in `/api/ai/chat/route.ts`. The `log_ai_usage_event` RPC was never migrated to the database, causing silent failures on every AI prompt. ADR-0094.

### Changed
- `AUDIT_ACTIONS` enum in `apps/web/lib/audit/types.ts` is now the single source of truth for auth event names. Removed the duplicate Zod schema in `lib/auth/server-actions.ts`; the schema is now built from `AUTH_EVENT_ACTIONS` (subset of the enum). `AUDIT_ACTIONS.LOGOUT` added, `ENTITY_TYPES.AUTH` added.
- `/api/auth/logout` uses `AUDIT_ACTIONS.LOGOUT` and `ENTITY_TYPES.AUTH` (previously hardcoded strings).

### Security
- Closed 2 P0 grant holes in `create_notification` and `log_analytics_event` (anon/authenticated had GRANT ALL with no role gate; any visitor could inject phishing notifications or poison analytics). Added `assert_internal_role(p_allow_direct => true)` gate + REVOKE from PUBLIC/anon/authenticated + explicit GRANT TO service_role. Migration: `20260518195330`.
- Restored 2 missing SELECT policies on `realtime.messages` for private broadcasts: `"Admin realtime topics"` (4 admin channels, `is_admin()` gate) and `"Profile topic owner only"` (per-user profile channel, `auth.uid()` gate). Migration: `20260518195330`.

### Fixed
- Test path for `notification-flag-consistency` updated to point to squashed baseline migration (`20260518185121`).

## [1.0.0] - YYYY-MM-DD

Replace YYYY-MM-DD with your fork date and update entries to reflect your project.

### Added
- Auth-only template: Next.js 16 + Supabase + Expo monorepo
- Auth flows: login, signup, OAuth (Google), password reset, magic link
- Admin portal: user management, audit logs, settings, legal pages editor
- Realtime notifications (bell icon, mark-read, preferences)
- Push notifications: iOS + Android via Expo Notifications
- Legal pages: Terms, Privacy, Cookie Policy, DPA with publish workflow
- Row-level security on all tables
- DB-first logging: system_logs + audit_logs tables
- PostHog observability (opt-in, disabled by default)
- Cross-platform: shared hooks, validators, types in packages/
