# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Purpose

**Quality bar: Staff-grade Pareto** (Staff Engineer-level quality applied with Pareto effort: cover 80% of cases with 20% of effort, but make that 20% excellent. Never enterprise, never junior. The floor is excellent, not the ceiling.)

**Non-negotiable pillars (every change must pass):** Blueprint is a forkable boilerplate, so slop propagates. Build at senior + Product-Minded Staff Engineer level on 4 pillars at all times: (1) **Performance** (cache by default, measure TTFB/LCP, no extra round-trips, Suspense + loading.tsx, prefetch), (2) **Security** (server-side validation, RLS parity, never trust frontend, least privilege), (3) **Modularity** (SSoT, RPC-first, deps inward, margin-free composable components, no business logic in UI), (4) **Scalability** (query patterns that survive 1M+ rows, GIN-friendly, pagination + DTO tiers, stateless functions). When in doubt: correct over shippable, but make correct also fast. No weak solutions. Every plan phase declares how to verify these pillars at close (`phase_metadata.smoke_checkpoint` + `review_tier`); without it, `/audit-plan` rejects the plan. Full rationale: `memory/feedback-template-pillars.md`.

Pareto boilerplate: a personal Next.js + Supabase starter template with the 20-30% of functionality that applies to 70-80% of apps. Inspired by Bubble's built-in features and Airdev's Canvas framework. New projects fork from this base instead of starting from scratch.

**Current state:** Auth-only (email/password flows, session management, route protection). Monorepo migration in progress (Turborepo + Expo mobile app).

**Target app types:** SaaS, marketplaces, internal tools, admin dashboards, client portals, community platforms, booking/scheduling apps, CRM/ERP tools, e-commerce, fintech apps. Any app that needs auth, payments, admin, multi-tenant, and CRUD.

**Roadmap ideas:** See [`docs/product/roadmap-ideas.md`](docs/product/roadmap-ideas.md) for the full feature backlog (27+ features prioritized by importance + cross-app-type coverage across 23 app types). Feature specs in `docs/features/`.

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

### Monorepo Commands (after migration)

```bash
# Root (runs across all packages/apps via Turborepo)
pnpm build                          # Build all packages + apps
pnpm lint                           # Lint all

# App-specific
pnpm --filter @blueprint/web dev    # Start Next.js dev server
pnpm --filter @blueprint/mobile start  # Start Expo dev client

# Package-specific
pnpm --filter @blueprint/hooks build   # Build hooks package

# Supabase (stays at root)
pnpm supabase:gen:types             # Outputs to packages/types/database.types.ts
```

### Mobile Development (Expo)

```bash
# First time: install Expo CLI and EAS CLI
npm install -g eas-cli

# Development
pnpm --filter @blueprint/mobile start     # Expo dev client
pnpm --filter @blueprint/mobile ios       # iOS simulator
pnpm --filter @blueprint/mobile android   # Android emulator

# Builds (EAS)
eas build --platform ios --profile preview      # Internal iOS build
eas build --platform android --profile preview  # Internal Android build
eas update --channel preview --message "msg"    # OTA update
```

Env vars for mobile use `EXPO_PUBLIC_*` prefix (not `NEXT_PUBLIC_*`). Each app has its own `.env.local`. After changing `apps/web/.env.local`, run **`pnpm sync-env:mobile`** to rewrite `apps/mobile/.env.local` from the web file (ADR-0061). Physical devices need the host LAN IP (not `127.0.0.1`) to reach local Supabase; see `docs/database/supabase-foundation.md` §12.

**Mobile runtime:** No fixed default; choose by need. Expo Go for UI/layout iteration (zero setup). Dev Client when native modules are involved (RevenueCat, push, secure-store). Start with Go, switch when needed. Standard: `agent-os/standards/frontend/expo-dev-client-vs-go.md`.

**Mobile standards (key):** Auth pattern (3-part: getSession+onAuthStateChange+AppState): `frontend/mobile-auth-flow`. Design tokens sync (3-file contract: globals.css+tokens.ts+tailwind.config.ts): `frontend/design-tokens-sync`. Monorepo src/ layout: `frontend/expo-app-src-layout`. React Query on mobile (no windowFocus): `react-query/mobile-query-client`. Push notifications contract: `integrations/push-notifications-expo`. Offline/sync (NetInfo+MMKV): `frontend/mobile-offline-sync`. Observability wrapper: `frontend/mobile-observability`. Error boundaries: `frontend/expo-router-error-boundaries`. Testing strategy (Maestro+RNTL): `frontend/mobile-testing-strategy`. ADR-0060: `packages/ui` stub is intentional (web=shadcn/ui, mobile=react-native-reusables, SSoT=`packages/config/tailwind/tokens.ts`).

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

### Supabase Local Development

`pnpm supabase:start` / `:reset` / `:status` / `:stop`. Blueprint uses default ports (slot 0). `dev-start.sh` auto-injects Supabase keys into `apps/web/.env.local` on startup.

**Port assignment system:** Each project forked via `create-project.sh` gets a unique port slot (slot N = offset +10*N). Blueprint stays at slot 0 (defaults). Slot map:

| Slot | Supabase API | DB | Studio | Next.js |
|------|-------------|-----|--------|---------|
| 0 (blueprint) | 54321 | 54322 | 54323 | 3000 |
| 1 | 54331 | 54332 | 54333 | 3001 |
| 2 | 54341 | 54342 | 54343 | 3002 |

This allows multiple projects to run Supabase and Next.js simultaneously. `DEV_PORT` env var overrides the Next.js port if needed.

### Squash-to-Main Workflow

`supabase migration squash` → `supabase db reset` → `git merge --squash dev` → sync dev. See `scripts/squash-to-main.sh`.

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

**First-impression test:** a Staff Engineer cloning this repo should see only canonical files at root and think "this is well-structured". No ghost build artifacts, no legacy files, no confusion. Structure IS quality in a forkable template.

1. Tests live with the code: `packages/{pkg}/__tests__/` or `apps/{app}/tests/unit/`. Never both.
2. `.env.example` lives in `apps/{app}/` (never root). Each app owns its own.
3. `.npmrc` at root owns `node-linker`. `pnpm-workspace.yaml` ONLY declares `packages:`.
4. Every tsconfig in packages/apps MUST extend `@blueprint/config/typescript/*`.
5. `turbo.json` test tasks MUST have explicit `inputs` per app (cache correctness).
6. Dual test runner (Jest mobile + Vitest web) is intentional and canonical.
7. No dir can exist as empty (delete it, don't leave as placeholder).
8. `proxy.ts` in apps/web is intentional (Next.js 16 convention, not middleware.ts).
9. `src/` wrapper in apps/mobile is intentional (NativeWind + Metro monorepo resolution).
10. `packages/ui` stub is intentional loud-fail (ADR-0060).
11. Root stays clean: only canonical monorepo files (`apps/`, `packages/`, `supabase/`, `scripts/`, `docs/`, config files). No ghost build outputs (`.next/` at root), no legacy single-app artifacts, no orphan config. `.templateignore` must cover all Blueprint-internal files that forkers should not receive.

### Route Structure

- `/`: Public landing. `(auth)` group: `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/callback`, `/confirm`
- `(app)` group (sidebar layout): `/portal/dashboard` (home, `DEFAULT_AUTHENTICATED_ROUTE`), `/portal/account`, `/admin/users`, `/admin/audit-logs`, `/admin/settings` (role=admin)
- Redirects: `/portal` → `/portal/dashboard`, `/account` → `/portal/account`, `/admin` → `/admin/users`. All auth routes under `/portal/*` (ADR-0047)

### Session Management (proxy.ts, NOT middleware.ts)

Next.js 16 uses `proxy.ts` at the root (exports `proxy` function) instead of `middleware.ts`. This runs on every request to refresh the Supabase session via `getClaims()` (JWT-only, no network call). Critical rules:

- Never put the Supabase client in a global variable (Fluid compute)
- Never run code between `createServerClient()` and `supabase.auth.getClaims()`
- Always return the `supabaseResponse` object with its cookies intact
- Public routes: `PUBLIC_ROUTES` (prefix-match) for pages/API routes, `PUBLIC_FILES` (exact-match) for Next.js file-convention outputs (`/robots.txt`, `/sitemap.xml`, `/manifest.json`). Both in `lib/supabase/proxy.ts`. Missing `PUBLIC_FILES` silently 307s SEO files to `/login`. Standard: `supabase/session-proxy-pattern`.

### Five Supabase Client Variants

Browser (`lib/supabase/client.ts`), Server (`server.ts`), Proxy (`proxy.ts`), Service (`service.ts`, service role key), **Mobile** (`packages/db/client.native.ts`, expo-secure-store). Web: always new client per request (never global). Mobile: singleton OK (no Fluid compute on mobile).

### List RPCs and response shape

Paginated lists that use `RETURNS json` must use a **flat snake_case** payload: `data` (array row payload) plus sibling fields. **Offset** (page numbers): `total`, `page`, `page_size`, `total_pages`. **Cursor** (feeds, append-only): `has_more`, `next_cursor` (optional `prev_cursor`). Do not nest a `pagination` object or use per-resource top-level keys like `users` / `pages` for new work. Edge Functions: `{ data, error }` with correct HTTP status. Canonical spec: `agent-os/standards/supabase/response-envelope.md`. When to use offset vs cursor in the UI: `agent-os/standards/frontend/pagination.md`.

### Auth Flow

Sign up → `signUp()` → `/account` (email confirmation disabled). Login → `signInWithPassword()` → `/protected`. Forgot → `resetPasswordForEmail()` → email → `/update-password`. Logout → `signOut()` → `/login`. Auth forms are client components; `AuthButton` is server component using `getClaims()`.

### Domain Glossary

**`CONTEXT.md` (root)** defines shared domain terminology (User, Profile, App Role, Organization, Audit Log, etc.). Read it before generating code to use canonical terms in variable names, function names, and comments. Format: `agent-os/standards/global/context-md-format.md`. Full detail lives in DAC (`docs/context/`).

### Component Patterns

Auth forms: client components (`useState` + `createClient()` from `lib/supabase/client`). Server components: `async` + `createClient()` from `server.ts`. `components/ui/` read-only (shadcn). Shared in `components/` (named exports, `cn()`). Template extraction: 2 occurrences for foundational UI patterns; 3+ for app-specific.

## Design System

**Search order:** shadcn/ui > Supabase UI > Vercel AI Elements > AI SDK hooks > Magic UI > Custom (last resort, ask first). Install via CLI, never copy-paste. `components/ui/` read-only. Current preset: `radix-vega` (OKLCH). **Target preset: `base-vega`** (Base UI migration planned, ADR-0076). For forks before migration: `pnpm dlx shadcn@latest init --preset b1Z5tkzpI` (blue/Radix) or `bIkeymG` (neutral/Radix). COSS UI: re-evaluate once Base UI migration completes. Primitive selection standard: `frontend/design-system-primitive`.

**Marketing blocks:** keep shadcnblocks registry file names for easy re-install; semantic aliases exported from `components/marketing/index.ts` (e.g., `Navbar` from `navbar2`). Import aliases, not numeric names.

**Rules:** Semantic tokens only. Design-first workflow enforced by `~/.claude/rules/design-first-workflow.md`. Sidebar for global nav, Tabs for section nav, sub-items for data lists only. Full reference: `~/.claude/docs/design-system-ecosystem.md`. **Spacing:** 8px grid, `PageShell` for page layout, gap over space-y for composition wrappers. Standards: `frontend/spacing-scale`, `frontend/content-area-layout` (tabs, forms, cards, overlays, density zones). **UI copy:** Sentence case for visible English (nav, `h1`, buttons); standard `frontend/ui-text-capitalization`, fork checklist `docs/product/fork-checklist-ui-copy.md`.

### UI/UX Pipeline

Pattern: `/ux-patterns` > Search: `/find-ui-components` > Build: `/design-first-ui` > Review: `/frontend-review` + `design-reviewer` > Visual: `/visual-qa` (single-pass) · `/visual-qa-loop` (fix+revalidate) > Metrics: `/web-qa`. Single-screen deep audit: `/visual-design-audit` (screenshot/URL to design scoring, UX audit, component research, auto-fix loop, verified clean). Whole-app audit: `/ui-ux-review-loop`. Enforcement: `design-system-enforcement` rule (20 checks on .tsx/.jsx/.css writes). Ecosystem map: `~/.claude/docs/design-system-ecosystem.md`.

**All UI/UX skills are platform-aware (2026-04-09):** every skill listed above detects web/mobile/both automatically before running. Mobile files (`apps/mobile/`, `.native.tsx`) route to native checklists (SSoT: `react-native-review-checklist.md`). `/visual-qa` and `/web-qa` redirect to `/mobile-testing` for pure Expo apps. Mobile platform: react-native-reusables (not shadcn), NativeWind className (not CSS), SafeAreaView, expo-router. For mobile-specific UI: `/building-native-ui` skill, `mobile-reviewer` agent. Mobile visual QA: `/mobile-visual-qa` (xcrun screenshot + Claude multimodal; iOS Simulator; dark mode toggle; optional `--loop` fix cycle).

**Self-validate visual changes (CRITICAL):** never tell the user a CSS/layout/UI fix is "done" / "listo" without first capturing a screenshot via `agent-browser` (headless, preferred) or `/visual-qa`, then Reading the PNG multimodally. If validation shows the fix did not work, iterate up to 2 more attempts before bouncing to the user. Skipping = wasted user roundtrips. **Marketing/landing pages use sticky-footer wrapper by default** (`<div className="flex min-h-svh flex-col">` + `<main className="flex-1">`) so the footer stays at the viewport bottom on short pages. **Marketing layout rhythm:** Navbar/Footer `py-*` ratio 1:1 to 1:3 max. Shadcnblocks footers ship `py-20` assuming `py-20` navbar; with compact `py-4` navbars = 1:5 dead space. Footer root `py-*` should equal navbar `py-*` when the footer has an inner divider row (the row's `py-8` already provides breathing). Standard: `frontend/marketing-layout-rhythm`. Enforced by design-system-enforcement Check 29. **Tailwind v4 container gotcha:** the default `container` utility no longer auto-centers; `app/globals.css` must declare `@utility container { margin-inline: auto; width: 100%; max-width: ... per breakpoint }` or navbar/hero will glue to the left edge. Standard: `frontend/tailwind-v4-container`.

## Key Conventions

- **Path aliases:** Always `@/` (e.g., `@/lib/supabase/client`), never relative `../`
- **Semantic CSS tokens:** `bg-background`, `text-foreground`, `text-muted-foreground` (never `bg-white`, `text-black`, or hardcoded colors)
- **Dark mode:** CSS variables + `next-themes` with `defaultTheme="system"`. Use `dark:` variants, never conditional render by theme.
- **Named exports** for all components (no `export default`)
- **Env vars (web):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`
- **Env vars (mobile):** `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_POSTHOG_HOST`
- **Realtime by default (MANDATORY):** Every UI displaying mutable data must use Supabase Realtime. Skipping requires a valid reason + explicit human authorization logged as `// realtime: skipped — {reason} — authorized by {name} on {date}`. Rule: `~/.claude/rules/realtime-by-default.md`. Standard: `agent-os/standards/supabase/realtime-by-default.md`.
- **Observability (opt-in):** PostHog via `lib/observability/` only (never import directly). Functions: `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`. OFF in localhost; set `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA. ADR-0022. Standard: `integrations/observability-environment`.
- **shadcn MCP (project-level):** Configured in `.mcp.json`. Use for real-time component search across registries. Complements `/find-ui-components` (which covers Supabase UI, Vercel AI Elements, and mockup generation that the MCP does not).
- **PostHog MCP (user-level):** Configured in `~/.claude.json`. ALWAYS delegate to `debugger` or `error-fixer` agent.
- **Sentry MCP (user-level):** Configured in `~/.claude.json`. ALWAYS delegate to `debugger` or `error-fixer` agent.
- **Worktrees:** `.worktreeinclude` at repo root copies `.env.local` into native Claude Code worktrees (`--worktree`, `isolation: worktree`). `/start-wave` worktrees use manual copy (native features don't apply to `git worktree add` via Bash). Safety rules: `agent-os/standards/global/worktree-safety.md`.

## Security Rules

- **RLS INSERT/UPDATE parity:** Business logic en INSERT policy DEBE estar también en UPDATE policy. Sin esto = privilege escalation (usuario crea record con valores restringidos, luego UPDATE para bypassear)
- **Principle of least privilege:** RLS default restrictivo; ampliar solo con justificación explícita
- **Public routes only:** `PUBLIC_ROUTES` (prefix-match) + `PUBLIC_FILES` (exact-match for `/robots.txt`, `/sitemap.xml`, etc.) in `lib/supabase/proxy.ts`. Todo lo demás requiere auth. Standard: `supabase/session-proxy-pattern`.
- **Never trust frontend:** Toda lógica crítica de negocio en Edge Functions o RPC, nunca client-side
- **Never commit secrets:** `.env` gitignored; nunca hardcodear keys (ni como placeholders)
- **Redirect validation:** All redirects from user input must use `validateRedirectUrl()` from `lib/auth/redirect.ts` (URL-parser allowlist, not string checks). Canonical param: `return-url` (kebab-case). Standard: `agent-os/standards/global/redirect-security.md`. ADRs: 0041, 0043.

## Query Performance (tested on 1M rows)

Never `uuid::text ILIKE` in ORs (kills all GIN indexes). Multi-table ILIKE search COUNT uses UNION split (audit_logs GIN + profiles GIN independently). Cursor pages skip COUNT (frontend caches). Unfiltered uses `pg_class.reltuples`. Accent-insensitive search via `immutable_unaccent()` wrapper + functional GIN indexes (default for all search RPCs). Standards: `database/count-strategies`, `database/query-anti-patterns`, `database/accent-insensitive-search`. ADR-0056. Full benchmarks: `docs/database/supabase-foundation.md` Section 8.

## Logging Strategy

DB-first (ADR-0022): `lib/logging/` always-on, PostHog (`lib/observability/`) opt-in. `logError()` mandatory (all try/catch), `logAudit()` recommended (mutations/admin), `logAnalytics()` recommended (business events), `logIntegration()` recommended (external APIs). Standards: `database/event-logging`, `supabase/audit-log-rpc`, `global/logging-observability`. Enforcement: `~/.claude/rules/logging-enforcement.md`.

## Imported Knowledge Validation

Supabase patterns imported from medprosshare (production marketplace). Verify with official docs before using. Affected standards: `supabase/rls-silent-failures`, `supabase/realtime-cleanup`, `database/audit-fields`, `database/migration-safety`. Memory: `memory/supabase-production-gotchas.md`.

## Standards & Documentation

- **agent-os standards** (`agent-os/standards/index.yml`): 90+ conventions across database, frontend, global, supabase, react-query, and integrations domains. Consult before writing or reviewing code.
- **DAC docs** (`docs/index.yml`): Documentation-as-Context with technical inventory (DRY guard), domain rules, feature docs, and SOPs. Check `docs/index.yml` first, then drill into relevant files.
- **Technical inventory** (`docs/architecture/technical-inventory/`): Components, routes, and utilities registries. Check before creating new ones to avoid duplication.

### DAC Sync Rules

- Check `docs/index.yml` (Master Map) antes de buscar en `/docs`
- Check `docs/architecture/technical-inventory/` antes de crear componentes, hooks, o funciones (DRY Guard)
- Post-feature sync: 1–2 docs pequeñas → `/update-docs` en main thread; 3+ archivos o cambios arquitectónicos → delegar a `doc-manager` agent
- Business rule o threshold mencionado verbalmente → sugerir `/capture-knowledge`

### Standards injection en sub-agentes

`/agent-os:inject-standards` runs in main thread only. For sub-agents: include explicit list in prompt (`"Aplica: database/audit-fields, supabase/rpc-first"`). Sub-agents read from `agent-os/standards/{domain}/{standard}.md`. Without explicit list, `builder` sweeps `index.yml` itself.

## Lifecycle Documentation

**Present:** `docs/product/app-snapshot.md`. **Past:** `docs/decisions/` (ADRs, immutable). **Future:** `docs/product/roadmap-ideas.md`. **Timeline:** `CHANGELOG.md`.

After code changes: `/update-docs`. Feature complete: `/ship-feature` (also updates `template-capabilities.md`). Decision made: `/record-decision`. Ad-hoc capability: `/capture-capability` (project-level skill, adds a single capability with tier detection and count verification). Never re-debate recorded ADRs.

**`MEMORY.md` (repo root):** Short reminders for AI, including that `/thread-end` and `/session-end` only point to `/update-docs` for doc depth; `/update-docs` Phase 5.7 must still cover `docs/product/template-capabilities.md` and root `README.md` fork narrative, not inventory counts alone.

## Planning Pipeline

Full pipeline and decision tree in global CLAUDE.md. Docs: `~/.claude/docs/planning-pipeline.md`, `~/.claude/docs/ai-build-loop.md`.

## PM Tool

- **Tool:** Linear
- **Project:** Blueprint Boilerplate
- **URL:** https://linear.app/pko/project/blueprint-boilerplate-c6b533dd3cc7
- **Workspace:** PKO (personal workspace)
- **Team:** PKO (issues prefixed `PKO-`)
- **MCP to use:** `linear-personal`: ALWAYS use this MCP for Blueprint and all PKO projects. NEVER use `linear-iquilez` here.
- **Sync:** `/sync-project-status`: bidirectional sync (auto-detecta Linear)
- **Tracking file:** `agent-os/specs/blueprint-master/plan-status.yml`

## Commit Convention

**One commit per plan task** (per file, not per feature).

- Task = unit from `/shape-spec` plan (e.g., "Task 3: Add RLS policies")
- Run `/senior-commit` after each task before starting the next
- Exception: trivial tasks < 5 lines may be grouped if tightly coupled
- Why: each task is independently reversible, git log maps to work units
