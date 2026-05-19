# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), [Semantic Versioning](https://semver.org/).

> **Forking this template?** Development history is archived at
> `docs/archive/dev-history/changelog-dev-history.md`.
> Your project changelog starts below from your fork date.

## [Unreleased]

### Added
- Integration test: real multi-user RLS smoke at `apps/web/tests/integration/rls/multi-user-rls.integration.test.ts`. Creates two users via `auth.signUp` against local Supabase and asserts cross-user isolation on `profiles`, `notifications`, `audit_logs`, `legal_pages` (5 cases). Gated by `SUPABASE_INTEGRATION=1` so default `pnpm test` skips. Runbook: `docs/qa/2026-05-19-rls-real-smoke.md`. Closes BUG-004 (no end-to-end RLS coverage).
- `apps/web` script `test:integration` (scoped to `tests/integration/`). `test`, `test:unit`, `test:unit:watch`, `test:unit:coverage` now scoped to `tests/unit/` so default runs do not pull in integration suites.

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
