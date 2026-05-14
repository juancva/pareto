# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Purpose

**Quality bar: Staff-grade Pareto.** Staff Engineer floor + Pareto effort (80% of cases with 20% of effort, but that 20% excellent). Never enterprise, never junior.

**Non-negotiable pillars** (forkable boilerplate, slop propagates): every change passes 4-pillar check at Staff level: (1) **Performance** (cache by default, TTFB/LCP, Suspense+loading.tsx, prefetch), (2) **Security** (server-side validation, RLS parity, never trust frontend, least privilege), (3) **Modularity** (SSoT, RPC-first, deps inward, margin-free components, no logic in UI), (4) **Scalability** (1M+ rows, GIN-friendly, pagination+DTO tiers, stateless). No weak solutions. Every plan phase declares `phase_metadata.smoke_checkpoint` + `review_tier`. Rationale: `memory/feedback-template-pillars.md`.

Pareto: personal Next.js + Supabase starter with the 20-30% of functionality that fits 70-80% of apps. Inspired by Bubble + Airdev Canvas.

**Current state:** Auth-only. Monorepo migration in progress (Turborepo + Expo).

**Target apps:** SaaS, marketplaces, internal tools, admin dashboards, portals, community, booking, CRM/ERP, e-commerce, fintech. Anything needing auth, payments, admin, multi-tenant, CRUD.

**Roadmap:** [`docs/product/roadmap-ideas.md`](docs/product/roadmap-ideas.md) (27+ features across 23 app types). Specs in `docs/features/`.

## Backend Layer Selection

Hierarchy: **RPC > Edge Function > Route Handler > Server Action**. Use the simplest layer that meets the requirements. Replaces the older "RPC-first" phrasing.

| Case | Layer |
|---|---|
| SQL-expressible CRUD/logic | RPC |
| Cross-platform business logic (web + mobile), not SQL-pure | Edge Function |
| Webhooks (Stripe, Resend, RevenueCat, Twilio) | Edge Function (rollback-safe) |
| AI streaming, tool calls, agents | Route Handler + Vercel AI SDK + Gateway |
| Heavy Node SDK (Puppeteer, Sharp) | Route Handler (Fluid Compute) |
| Web-only form, zero mobile plan | Server Action (passes 2-year test) |

Never put webhooks in `apps/web/app/api/` if mobile exists (Vercel rollback kills billing). Never put SQL-pure logic in Route Handlers or Server Actions (loses RLS as enforcement). Server Actions require ≥95% certainty of web-only for 2 years. Full matrix, code patterns, anti-patterns, cost table: `agent-os/standards/global/backend-layer-selection.md`. ADR: `docs/decisions/0062-backend-layer-selection.md`.

## Commands

```bash
pnpm dev:start    # Full startup: Docker + Supabase + kill port 3000 + web dev server
pnpm dev          # Start web dev server only (assumes Supabase already running)
pnpm dev:mobile   # Start Expo dev server (mobile, separate terminal)
pnpm dev:all      # Start web + mobile in parallel via Turbo
pnpm build        # Production build
pnpm start        # Start production server
pnpm lint         # ESLint

# Add shadcn/ui components (never copy-paste)
pnpm dlx shadcn@latest add <component-name>

# Testing
pnpm test:critical  # P0 tests only (auth) - deploy gate
pnpm test:pr        # All unit tests - PR gate
pnpm test:ci        # P0 + key P1 (auth, rpcs, logging) - CI
pnpm test:all       # Full suite including integration/E2E
```

**First time developing locally?** Run `pnpm dev:start`. It checks Docker, starts Supabase, frees port 3000, and launches the dev server. See `scripts/dev-start.sh`.

Package manager is **pnpm** (lockfile enforced). No test runner configured yet.

### Monorepo + Mobile Commands

```bash
# Turborepo
pnpm build                              # Build all
pnpm --filter @pareto/web dev           # Next.js
pnpm --filter @pareto/mobile start      # Expo dev client
pnpm --filter @pareto/mobile ios        # iOS sim
pnpm supabase:gen:types                 # → packages/types/database.types.ts

# EAS
eas build --platform ios --profile preview
eas update --channel preview --message "msg"
```

Mobile env vars use `EXPO_PUBLIC_*` (not `NEXT_PUBLIC_*`). After changing `apps/web/.env.local`, run `pnpm sync-env:mobile` (ADR-0061). Physical devices need host LAN IP. Runtime: Expo Go for UI iteration; Dev Client for native modules (RevenueCat, push, secure-store). Standard: `frontend/expo-dev-client-vs-go`.

**Mobile standards:** auth `frontend/mobile-auth-flow` (getSession+onAuthStateChange+AppState), tokens `frontend/design-tokens-sync` (3-file: globals.css+tokens.ts+tailwind.config.ts), layout `frontend/expo-app-src-layout`, React Query `react-query/mobile-query-client` (no windowFocus), push `integrations/push-notifications-expo`, offline `frontend/mobile-offline-sync`, observability `frontend/mobile-observability`, errors `frontend/expo-router-error-boundaries`, testing `frontend/mobile-testing-strategy`. ADR-0060: `packages/ui` stub intentional (web=shadcn, mobile=reusables, SSoT=`packages/config/tailwind/tokens.ts`).

## Development Workflow

### Branch Strategy (3 levels)

```
main (ultra-clean, forkable)  ←── squash ──  dev (functional features)  ←── merge ──  feat/*
```

| Branch   | What enters                   | How                                                    | When                              |
| -------- | ----------------------------- | ------------------------------------------------------ | --------------------------------- |
| `feat/*` | Free development              | Direct commits                                         | Always                            |
| `dev`    | Complete, functional features | `git merge feat/x`                                     | After quality gates pass          |
| `main`   | Clean milestones              | `git merge --squash dev` + `supabase migration squash` | When a group of features is ready |

**Rules:**

- Never commit directly to `main`
- `dev` receives functional features (not WIP), only after quality gates pass
- `feat/*` branches created from `dev`, merged back to `dev`
- `main` = what gets forked for new projects

**Quality gates before `feat/*` → `dev`:**

1. `npx tsc --noEmit && pnpm lint`: 0 errors nuevos introducidos por el PR. Warnings pre-existentes no bloquean. Si hay warnings pre-existentes, documentarlos en app-snapshot antes de mergear.
2. `/deslop`: remover slop de AI
3. `/full-review`: debe pasar (critical/should-fix resueltos)
4. QA manual si hay cambios UI (`/visual-qa` o `claude --chrome`)
5. Solo entonces: `git checkout dev && git merge feat/X`

### Supabase Local + Squash

`pnpm supabase:start` / `:reset` / `:status` / `:stop`. Pareto uses slot 0 (54321/54322/54323/3000). Other forks get slot N (offset +10*N) via `create-project.sh`. `dev-start.sh` auto-injects keys into `apps/web/.env.local`. `DEV_PORT` overrides Next.js port.

Squash-to-main: `supabase migration squash` → `supabase db reset` → `git merge --squash dev` → sync dev. See `scripts/squash-to-main.sh`.

## Architecture

**Stack:** Next.js 16 (App Router) · Expo SDK 55 (React Native) · Supabase (auth, DB) · React 19 · Tailwind + shadcn/ui (web) · NativeWind + react-native-reusables (mobile) · TypeScript strict

### Monorepo Structure (audited)

```
apps/web/           -- Next.js 16 (App Router, proxy.ts session)
apps/mobile/        -- Expo SDK 55 (src/ wrapper, NativeWind, expo-router)
packages/config/    -- TS configs (base, react, nextjs), design tokens (SSoT)
packages/types/     -- database.types.ts, auth types, DTO types
packages/validators/ -- Zod v4 schemas
packages/utils/     -- cn(), initials, format helpers (own vitest runner)
packages/db/        -- Supabase client (.web.ts/.native.ts platform resolution)
packages/hooks/     -- TanStack Query hooks (universal, own vitest runner)
packages/ui/        -- Loud-fail stub (ADR-0060: web=shadcn/ui, mobile=reusables)
supabase/           -- Migrations, seed, edge functions (shared, at root)
```

ADRs: 0050 (RN adoption), 0051 (monorepo), 0052 (universal code sharing), 0059 (structure lock contract). Inventories: `docs/architecture/monorepo/`.

### Structure Contract (ADR-0059, amended 2026-04-09)

First-impression test: Staff Engineer cloning sees canonical files only. Structure IS quality in a forkable template.

1. Tests live with code: `packages/{pkg}/__tests__/` or `apps/{app}/tests/unit/`, never both.
2. `.env.example` in `apps/{app}/`, never root.
3. `.npmrc` owns `node-linker`. `pnpm-workspace.yaml` ONLY declares `packages:`.
4. Every tsconfig MUST extend `@pareto/config/typescript/*`.
5. `turbo.json` test tasks need explicit `inputs` per app (cache correctness).
6. Dual test runner (Jest mobile + Vitest web) is canonical.
7. No empty dirs (delete, don't placeholder).
8. `proxy.ts` in apps/web is intentional (Next.js 16, not middleware.ts).
9. `src/` wrapper in apps/mobile is intentional (NativeWind + Metro monorepo).
10. `packages/ui` is intentional loud-fail stub (ADR-0060).
11. Root clean: only `apps/`, `packages/`, `supabase/`, `scripts/`, `docs/`, config. No ghost `.next/`, no legacy artifacts. `.templateignore` covers all Pareto-internal files.

### Route Structure

- `/`: Public landing. `(auth)` group: `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/callback`, `/confirm`
- `(app)` group (sidebar layout): `/portal/dashboard` (home, `DEFAULT_AUTHENTICATED_ROUTE`), `/portal/account`, `/admin/users`, `/admin/audit-logs`, `/admin/settings` (role=admin)
- Redirects: `/portal` → `/portal/dashboard`, `/account` → `/portal/account`, `/admin` → `/admin/users`. All auth routes under `/portal/*` (ADR-0047)

### Session (proxy.ts, NOT middleware.ts)

Next.js 16 `proxy.ts` at root refreshes Supabase session via `getClaims()` (JWT-only). Rules: never global Supabase client (Fluid compute), no code between `createServerClient()` and `getClaims()`, always return `supabaseResponse` with cookies. `PUBLIC_ROUTES` (prefix) + `PUBLIC_FILES` (exact for `/robots.txt`, `/sitemap.xml`, `/manifest.json`) in `lib/supabase/proxy.ts`. Missing `PUBLIC_FILES` silently 307s SEO files to `/login`. Standard: `supabase/session-proxy-pattern`.

### Five Supabase Client Variants

Browser (`lib/supabase/client.ts`), Server (`server.ts`), Proxy (`proxy.ts`), Service (`service.ts`), Mobile (`packages/db/client.native.ts`, expo-secure-store). Web: new client per request. Mobile: singleton OK.

### Response shape

Paginated lists `RETURNS json` use **flat snake_case**: `data` (array) + siblings. Offset: `total`, `page`, `page_size`, `total_pages`. Cursor: `has_more`, `next_cursor`. Never nest `pagination` or use per-resource keys (`users`/`pages`). Edge Functions: `{ data, error }` with HTTP status. Standards: `supabase/response-envelope`, `frontend/pagination`.

### Auth + Glossary + Components

Sign up → `signUp()` → `/account`. Login → `signInWithPassword()` → `/protected`. Forgot → email → `/update-password`. Auth forms client; `AuthButton` server (`getClaims()`).

`CONTEXT.md` (root) = shared domain terms (User, Profile, App Role, Organization, Audit Log). Read before generating. Format: `global/context-md-format`. Full detail in DAC `docs/context/`.

Auth forms: client (`useState` + browser `createClient()`). Server components: `async` + server `createClient()`. `components/ui/` read-only. Shared in `components/` (named exports, `cn()`). Template extraction: 2× foundational, 3× app-specific.

## Design System

**Search order:** shadcn/ui > Supabase UI > Vercel AI Elements > AI SDK hooks > Magic UI > Custom (ask first). Install via CLI, never copy-paste. `components/ui/` read-only. Preset: `radix-vega` (OKLCH); target `base-vega` (ADR-0076). Pre-migration forks: preset `b1Z5tkzpI` (blue/Radix) or `bIkeymG` (neutral). Standard: `frontend/design-system-primitive`.

**Marketing blocks:** keep shadcnblocks file names; semantic aliases via `components/marketing/index.ts` (e.g., `Navbar` from `navbar2`). Import aliases.

**Rules:** semantic tokens only. Design-first enforced by `~/.claude/rules/design-first-workflow.md`. Sidebar = global nav, Tabs = section, sub-items = data lists. Spacing: 8px grid, `PageShell`, gap over space-y. Standards: `frontend/spacing-scale`, `frontend/content-area-layout`. UI copy: sentence case for visible English (`frontend/ui-text-capitalization`).

### UI/UX Pipeline

`/ux-patterns` > `/find-ui-components` > `/design-first-ui` > `/frontend-review` + design-reviewer > `/visual-qa` (single) · `/visual-qa-loop` (fix+revalidate) > `/web-qa`. Single screen: `/visual-design-audit`. Whole-app: `/ui-ux-review-loop`. Enforcement: `design-system-enforcement` (20 checks on .tsx/.jsx/.css). Map: `~/.claude/docs/design-system-ecosystem.md`.

All UI/UX skills are platform-aware: `apps/mobile/` and `.native.tsx` route to native checklist (`react-native-review-checklist`). Mobile uses react-native-reusables + NativeWind + SafeAreaView + expo-router. Mobile visual QA: `/mobile-visual-qa` (xcrun + multimodal).

**Self-validate visual changes (CRITICAL):** never claim a CSS/UI fix done without capturing screenshot (agent-browser headless or `/visual-qa`) and Reading the PNG. Iterate up to 2× before bouncing. **Marketing pages: sticky-footer wrapper** (`<div className="flex min-h-svh flex-col">` + `<main className="flex-1">`). **Layout rhythm:** navbar/footer `py-*` ratio 1:1 to 1:3 max. Standard: `frontend/marketing-layout-rhythm`. **Tailwind v4 container gotcha:** declare `@utility container { margin-inline: auto; width: 100%; max-width: ... }` in globals.css or hero glues to the left. Standard: `frontend/tailwind-v4-container`.

## Key Conventions

- **Path aliases:** always `@/`, never `../`
- **Semantic tokens only** (`bg-background`, `text-foreground`, `text-muted-foreground`); never hardcoded colors
- **Dark mode:** CSS vars + `next-themes` (`defaultTheme="system"`). Use `dark:` variants, never conditional render
- **Named exports** for all components
- **Env vars web:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`
- **Env vars mobile:** same with `EXPO_PUBLIC_*` prefix
- **Realtime by default (MANDATORY):** every UI with mutable data uses Supabase Realtime. Skip requires authorization comment `// realtime: skipped: {reason}: authorized by {name} on {date}`. Rule: `~/.claude/rules/realtime-by-default.md`. Standard: `supabase/realtime-by-default`.
- **Observability (opt-in):** PostHog via `lib/observability/` only. Functions: `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`. OFF localhost; `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA. ADR-0022.
- **MCPs:** shadcn (`.mcp.json`) for component search. PostHog + Sentry (user-level): ALWAYS delegate to `debugger`/`error-fixer`.
- **Worktrees:** `.worktreeinclude` copies `.env.local` into native Claude Code worktrees. `/start-wave` worktrees use manual copy. Safety: `global/worktree-safety`.

## Security Rules (CRITICAL, inviolable)

- **RLS INSERT/UPDATE parity:** business logic on INSERT policy MUST also be on UPDATE. Sin esto = privilege escalation.
- **Least privilege:** RLS restrictive by default; expand only with explicit justification.
- **Public routes:** `PUBLIC_ROUTES` (prefix) + `PUBLIC_FILES` (exact) in `lib/supabase/proxy.ts`. Everything else needs auth.
- **Never trust frontend:** business logic in Edge Functions or RPC, never client-side.
- **Never commit secrets:** `.env` gitignored; never hardcode keys (even as placeholders).
- **Redirect validation:** use `validateRedirectUrl()` from `lib/auth/redirect.ts` (URL-parser allowlist). Canonical param: `return-url`. Standard: `global/redirect-security`. ADRs 0041, 0043.

## Query Performance (tested on 1M rows)

Never `uuid::text ILIKE` in ORs (kills all GIN indexes). Multi-table ILIKE search COUNT uses UNION split (audit_logs GIN + profiles GIN independently). Cursor pages skip COUNT (frontend caches). Unfiltered uses `pg_class.reltuples`. Accent-insensitive search via `immutable_unaccent()` wrapper + functional GIN indexes (default for all search RPCs). Standards: `database/count-strategies`, `database/query-anti-patterns`, `database/accent-insensitive-search`. ADR-0056. Full benchmarks: `docs/database/supabase-foundation.md` Section 8.

## Logging Strategy

DB-first (ADR-0022): `lib/logging/` always-on, PostHog (`lib/observability/`) opt-in. `logError()` mandatory (all try/catch), `logAudit()` recommended (mutations/admin), `logAnalytics()` recommended (business events), `logIntegration()` recommended (external APIs). Standards: `database/event-logging`, `supabase/audit-log-rpc`, `global/logging-observability`. Enforcement: `~/.claude/rules/logging-enforcement.md`.

## Imported Knowledge Validation

Supabase patterns imported from medprosshare (production marketplace). Verify with official docs before using. Affected standards: `supabase/rls-silent-failures`, `supabase/realtime-cleanup`, `database/audit-fields`, `database/migration-safety`. Memory: `memory/supabase-production-gotchas.md`.

## Standards & Documentation

- **agent-os standards** (`agent-os/standards/index.yml`): 90+ conventions. Consult before writing/reviewing.
- **DAC docs** (`docs/index.yml`): technical inventory (DRY guard), domain rules, features, SOPs. Check master map first.
- **Technical inventory** (`docs/architecture/technical-inventory/`): check before creating components/hooks/functions.

DAC sync: small (1-2 docs) → `/update-docs` main thread; large (3+ files or architectural) → `doc-manager` agent. Verbal business rule/threshold → `/capture-knowledge`.

Standards injection: `/agent-os:inject-standards` runs main thread only. Sub-agents need explicit list in prompt (`"Aplica: database/audit-fields, supabase/rpc-first"`). Without list, `builder` sweeps index.yml.

## Lifecycle Documentation

Present: `docs/product/app-snapshot.md`. Past: `docs/decisions/` (ADRs, immutable). Future: `docs/product/roadmap-ideas.md`. Timeline: `CHANGELOG.md`.

After code: `/update-docs`. Feature complete: `/ship-feature` (also updates `template-capabilities.md`). Decision: `/record-decision`. Ad-hoc capability: `/capture-capability`. Never re-debate recorded ADRs. `/update-docs` Phase 5.7 must cover `template-capabilities.md` + root `README.md` fork narrative.

## Planning Pipeline

Full pipeline and decision tree in global CLAUDE.md. Docs: `~/.claude/docs/planning-pipeline.md`, `~/.claude/docs/ai-build-loop.md`.

## PM Tool

Linear, project Pareto Boilerplate, workspace PKO (issues `PKO-`). URL: https://linear.app/pko/project/pareto-boilerplate-c6b533dd3cc7. MCP: `linear-personal` ALWAYS, never `linear-iquilez`. Sync: `/sync-project-status`. Tracking: `agent-os/specs/pareto-master/plan-status.yml`.

## Commit Convention

**One commit per plan task** (file, not feature). Task = unit from `/shape-spec` plan. Run `/senior-commit` after each. Exception: trivial <5 lines may group if tightly coupled. Why: each task independently reversible.
