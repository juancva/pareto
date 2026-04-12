---
status: accepted
date: 2026-03-28
decision-makers: Juan Camilo
---

# Minimal Base Template + Installable Feature Modules

## Context

Blueprint ships with features added during Phase 1 (OAuth, PostHog, avatar, account management, DataTable). As the boilerplate grows, each feature added to the base increases complexity for forks that don't need it. The question: what belongs in the base template vs what should be an installable module?

## Decision

Split Blueprint into a **minimal base** (what every app needs) + **feature modules** (installable per-fork).

### Base template (stays)

| Feature | Why |
|---------|-----|
| Email/password auth | Universal |
| Session management (proxy.ts) | Infrastructure |
| Route protection | Infrastructure |
| Core DB tables (orgs, profiles, roles, user_roles, app_settings) | Foundation |
| RLS + two-tier role system | Security |
| Audit triggers | Infrastructure |
| Server-side logging (4 tables + lib/logging) | Universal |
| Error boundary | Infrastructure |
| shadcn/ui + dark mode + Tailwind v4 | UI foundation |
| React Query provider + hooks | Data fetching foundation |
| Vitest setup | Testing foundation |
| Account management page (profile, email, password, sessions) | Universal |
| Avatar upload + storage | Included with account |
| DataTable (TanStack + shadcn) | 80%+ of app types need tables |

### Feature modules (install per-fork)

| Feature | Reason for extraction |
|---------|----------------------|
| Social OAuth (Google, GitHub, etc.) | Not all apps need social login. Install via Supabase UI `social-auth` block. |
| PostHog observability | Already opt-in via env vars (ADR-0022). Code stays in base but is inert without config. No extraction needed. |
| Future: Stripe payments, email (React Email + Resend), admin panel, multi-tenant switching, notifications, etc. | Each is a complete vertical that not every app needs. |

### Module format (future)

Inspired by shadcn/ui's registry pattern: a single command installs all files (components, routes, migrations, hooks) for a feature. Implementation details TBD; for now, feature docs in `docs/features/` serve as manual installation guides.

## Consequences

- New features default to module unless they pass the "does 80%+ of app types need this?" test
- OAuth code removed from base template (this ADR)
- PostHog stays in base (already opt-in by design, ADR-0022). No extraction needed.
- Feature registry system is a roadmap item
