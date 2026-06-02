# Pareto — AI Agent Conventions

Cross-tool conventions for AI coding agents (Codex, Cursor, Windsurf, Copilot, etc.).
Distilled from `CLAUDE.md`. Full details there.

## Quality Bar

**Staff-grade Pareto:** Staff Engineer-level quality applied with Pareto discipline. Cover 80% of cases with 20% of effort, but make that 20% excellent. Performant, secure, modular, scalable. Never enterprise (no ceremony), never junior (no slop). The floor is excellent, not the ceiling.

4 pillars every change must pass: (1) Performance, (2) Security, (3) Modularity, (4) Scalability.

**Clarity Triad:** code clear enough that a junior dev or no-coder reads the interface without the implementation, and the AI codes correctly by analogy; 7 binary clarity proxies in `agent-os/standards/global/software-fundamentals.md` F3.

## Stack

- Next.js 16 (App Router) + Expo SDK 55 (React Native) + Supabase + React 19
- Tailwind + shadcn/ui (web) | NativeWind + react-native-reusables (mobile)
- TypeScript strict | pnpm (lockfile enforced) | Turborepo monorepo (in progress)

## Commands

```bash
pnpm dev:start        # Full startup (Docker + Supabase + dev server)
pnpm dev              # Dev server only
pnpm build            # Production build
pnpm lint             # ESLint
pnpm test:critical    # P0 auth tests (deploy gate)
pnpm test:pr          # All unit tests (PR gate)
pnpm test:ci          # P0 + key P1 (CI)
```

## Branch Strategy

```
main (forkable) <-- squash -- dev (functional) <-- merge -- feat/*
```

- Never commit to `main` directly
- `feat/*` to `dev` requires: 0 new lint errors + review passing + QA manual (UI changes)
- `main` = what gets forked for new projects

## Architecture

**Route groups:** `(auth)` for `/login`, `/sign-up`, etc. `(app)` for `/portal/*` and `/admin/*`.

**Session:** `proxy.ts` (not `middleware.ts`). Uses `getClaims()` (JWT-only, no network). Never put Supabase client in a global variable. Always return `supabaseResponse` with cookies intact.

**Supabase clients (5 variants):**

- Browser: `lib/supabase/client.ts`
- Server: `lib/supabase/server.ts`
- Proxy: `lib/supabase/proxy.ts`
- Service (admin): `lib/supabase/service.ts`
- Mobile: `packages/db/client.native.ts` (expo-secure-store)

**List RPCs:** flat snake_case payload. Offset: `data, total, page, page_size, total_pages`. Cursor: `data, has_more, next_cursor`. No nested `pagination` object.

## Key Conventions

- Path aliases: always `@/` (never `../`)
- Semantic tokens only: `bg-background`, `text-foreground` (never hardcoded colors)
- Named exports for all components (no `export default`)
- Dark mode: CSS variables + `next-themes`. Use `dark:` variants.
- Env vars web: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in **`apps/web/.env.local`**
- Env vars mobile: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in **`apps/mobile/.env.local`**
- **`pnpm sync-env:mobile`:** copies web Supabase URL + publishable key into `apps/mobile/.env.local` (ADR-0061)
- Observability: `lib/observability/` only (`reportError`, `trackEvent`, `identifyUser`)
- Components: `components/ui/` is read-only (shadcn). Custom in `components/` with named exports.
- **llms.txt:** expose `/public/llms.txt` for AI crawler discovery (Claude, GPT, Perplexity). Standard: `agent-os/standards/frontend/ai-seo-aeo-basics.md`.

## Security Rules

- **RLS INSERT/UPDATE parity:** business logic in INSERT must also be in UPDATE (privilege escalation risk)
- **Least privilege:** RLS default restrictive; widen only with justification
- **Public routes:** only `PUBLIC_ROUTES` array in `proxy.ts`. Everything else requires auth.
- **Never trust frontend:** critical business logic in Edge Functions or RPC only
- **Never commit secrets:** `.env` gitignored, never hardcode keys
- **Redirect validation:** use `validateRedirectUrl()` from `lib/auth/redirect.ts`. Param: `return-url`.

## Query Performance

- Never `uuid::text ILIKE` in ORs (kills GIN indexes)
- Multi-table search COUNT: UNION split, not JOIN
- Accent-insensitive search: `immutable_unaccent()` + functional GIN indexes
- Cursor pages: skip COUNT (frontend caches). Unfiltered: `pg_class.reltuples`.

## Logging

DB-first. Always: `logError()` in every try/catch. Recommended: `logAudit()` for mutations, `logAnalytics()` for business events, `logIntegration()` for external APIs. All from `lib/logging/`.

## Design System

Search order: shadcn/ui > Supabase UI > Vercel AI Elements > Custom (last resort).
Install via CLI only. 8px spacing grid. `PageShell` for page wrappers. Gap over space-y.
A11y minimum: WCAG 2.1 AA. Touch targets: 44x44px min.
UI/UX standards: read `agent-os/standards/index.yml` (frontend) before new UI; edit-time checks in `design-system-enforcement`; spacing tree in `ui-ux-standards-gateway`.

## Commit Convention

One commit per plan task. Each task independently reversible. No grouping unless < 5 lines tightly coupled.

## Source of truth

Full conventions in `CLAUDE.md` (Claude Code). Check `CLAUDE.md` or `agent-os/standards/` for details not covered here.
