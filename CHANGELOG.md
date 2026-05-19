# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), [Semantic Versioning](https://semver.org/).

> **Forking this template?** Development history is archived at
> `docs/archive/dev-history/changelog-dev-history.md`.
> Your project changelog starts below from your fork date.

## [Unreleased]

### Security

- Hardened `protect_profile_fields` trigger function: `search_path` from `'pg_temp', 'pg_catalog', 'public'` to `''` plus fully qualified `pg_catalog.*` refs (`current_setting`, `string_to_array`). Eliminates the `pg_temp`/`public` shadowing surface per `agent-os/standards/supabase/security-definer-trigger-bypass`. CREATE OR REPLACE preserved the BEFORE UPDATE trigger on `public.profiles` and its GRANTs; bypass GUC contract (`app.bypass_columns`) and service_role unconditional bypass verified intact via in-DB smoke tests. Resolves [PKO-279](https://linear.app/pko/issue/PKO-279).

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
