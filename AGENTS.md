# Blueprint — Agent Instructions

Pareto boilerplate: Next.js + Supabase starter with auth, payments, admin, multi-tenant, and CRUD. New projects fork from this base.

## Stack

- Next.js 16 (App Router) + React 19
- Expo SDK 53 (React Native, monorepo migration in progress)
- Supabase (auth, DB, Edge Functions, Storage)
- Tailwind + shadcn/ui (OKLCH, radix-vega) for web
- NativeWind + react-native-reusables for mobile
- TypeScript strict
- PostHog (observability, opt-in)
- pnpm (lockfile enforced)

## Commands

```bash
pnpm dev:start    # Full startup: Docker + Supabase + kill port 3000 + dev server
pnpm dev          # Dev server only (assumes Supabase running)
pnpm build        # Production build
pnpm lint         # ESLint
pnpm test:ci      # P0 + key P1 (auth, RPCs, logging) — CI gate
```

## Architecture

### Route structure

- `(auth)` group: `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/callback`, `/confirm`
- `(app)` group (sidebar layout): `/portal/dashboard`, `/portal/account`, `/admin/users`, `/admin/audit-logs`, `/admin/settings`

### Session management

Uses `proxy.ts` at root (not `middleware.ts`). Refreshes Supabase session via `getClaims()` (JWT-only, no network call).

Critical rules for proxy.ts:

- Never put Supabase client in a global variable (Fluid compute)
- Never run code between `createServerClient()` and `supabase.auth.getClaims()`
- Always return `supabaseResponse` with its cookies intact

### Supabase client variants

- Browser: `lib/supabase/client.ts`
- Server: `lib/supabase/server.ts`
- Proxy: `lib/supabase/proxy.ts`
- Service role: `lib/supabase/service.ts`
- Mobile: `packages/db/client.native.ts` (expo-secure-store)

### Public routes

`/`, `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/confirm`, `/logout`. Everything else requires auth.

## Key Conventions

- Path aliases: always `@/` (never relative `../`)
- Semantic tokens only: `bg-background`, `text-foreground` (never `bg-white`, hardcoded colors)
- Named exports for all components (no `export default`)
- Dark mode via CSS variables + `next-themes`, `defaultTheme="system"`
- Web env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- Mobile env vars: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- Observability: PostHog via `lib/observability/` only. Functions: `reportError()`, `trackEvent()`, `identifyUser()`. Never import PostHog directly.

## Security Rules

- RLS INSERT/UPDATE parity on all tables (missing UPDATE = privilege escalation)
- Never trust frontend for business logic. Use Edge Functions or RPCs.
- Never commit secrets. `.env` is gitignored.
- Redirect validation: use `validateRedirectUrl()` from `lib/auth/redirect.ts`

## Query Performance

- Never `uuid::text ILIKE` in ORs (kills GIN indexes)
- Accent-insensitive search via `immutable_unaccent()` + functional GIN indexes
- Cursor pages skip COUNT. Unfiltered uses `pg_class.reltuples`.

## Logging

- `logError()` mandatory in all try/catch
- `logAudit()` recommended for mutations/admin
- PostHog is opt-in (`NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA; off in localhost)

## Component Patterns

- `components/ui/` is read-only (shadcn). Never modify directly.
- Shared components in `components/` (named exports, `cn()`)
- Auth forms: client components (`useState` + `createClient()`)
- Server components: `async` + `createClient()` from `server.ts`

## Branch Strategy

```
main (ultra-clean, forkable) ← squash ← dev (functional features) ← merge ← feat/*
```

- Never commit directly to `main`
- `dev` receives functional features only (after quality gates)
- `main` = what gets forked for new projects

## Source of truth for deep conventions

This file summarizes the most important rules. The full reference is `CLAUDE.md` (for Claude Code users). If something is missing here, check `CLAUDE.md` or `agent-os/standards/`.
