---
TITLE: App Snapshot — Current State
AI_CONTEXT: Load FIRST when orienting to this project. Provides a quick overview of what the app does right now — not aspirational, only what works today.
DEPENDENCIES:
  - ./roadmap-ideas.md
  - ../../agent-os/product/roadmap.md
TECH: [domain]
---

# App Snapshot

> Last updated: 2026-03-14 (Phase 0 — Supabase local dev)

## What This App Does

Auth-only Next.js + Supabase starter template. Email/password authentication flows (sign up, login, forgot password, update password), session management via `proxy.ts` (Next.js 16 pattern), and route protection. The boilerplate ships with PostHog observability and shadcn/ui components as the UI foundation. No custom database tables yet — only Supabase auth schema.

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

## Active Integrations

| Service | Purpose | Config |
|---------|---------|--------|
| Supabase | Auth (email/password), DB (schema only — no custom tables yet) | `.env.local` — `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| PostHog | Error tracking, analytics events, session replay, feature flags | `.env.local` — `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` |

## Data Model

No custom database tables yet. Only Supabase's built-in `auth.users` schema.

Core tables planned in Phase 1: `profiles`, `app_settings`, `roles`, `system_logs`, `audit_logs`, `analytics_events`, `integration_logs`.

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

## Known Limitations / Tech Debt

- No database tables beyond auth schema
- Auth forms show raw SDK errors (not user-friendly messages) — see CLAUDE.md "User-friendly error messages" rule
- No form validation library (Zod + react-hook-form pending)
- No test runner configured yet (Vitest + Playwright planned Phase 1)
- No CI/CD pipeline
- No email templates (React Email + Resend planned Phase 1)
- `lib/observability/` PostHog setup complete; `system_logs` DB fallback pending Phase 1 DB layer
