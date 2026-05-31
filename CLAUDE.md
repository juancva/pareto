# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Purpose

**Quality bar: Staff-grade Pareto.** Staff Engineer floor + Pareto effort (80% of cases with 20% of effort, but that 20% excellent). Never enterprise, never junior. **Clarity Triad:** code clear enough that a junior dev or no-coder reads the interface without the implementation, and the AI codes correctly by analogy; 7 binary clarity proxies in `agent-os/standards/global/software-fundamentals.md` F3. Audit the whole codebase with `/clarity-census` (ADR-0114). **Foundations axis (review + build + plan):** every reviewer, builder, and plan task applies `review-foundations-axis` (code-shape core + realtime), judging code as Code-as-Context for the FUTURE (understand/maintain/build-on-top), NOT conformity to current code (pre-existing bad patterns are CaC-debt, never the target).

Template: Next.js (App Router) + Supabase + Expo Turborepo monorepo. Current state: Auth + Account + Storage + Email + Notifications + Admin + Legal CMS + Marketing + AI chat. Roadmap: `docs/product/roadmap-ideas.md`.

**Target apps:** SaaS, marketplaces, internal tools, admin dashboards, portals, community, booking, CRM/ERP, e-commerce, fintech.

## Backend Layer Selection

Hierarchy: **RPC > Edge Function > Route Handler > Server Action**. Full matrix, code patterns, ADR: `agent-os/standards/global/backend-layer-selection.md`. ADR: `docs/decisions/0062-backend-layer-selection.md`.

**NEVER:** put webhooks in `apps/web/app/api/` if mobile exists (Vercel rollback kills billing). NEVER put SQL-pure logic in Route Handlers or Server Actions (loses RLS enforcement). Server Actions require >=95% certainty of web-only for 2 years.

Rule (path-scoped): `.claude/rules/backend-layer-selection.md`.

**Entity hook SSoT:** every domain entity has ONE canonical hook in `packages/hooks/src/`; client code MUST go through it (DTO mapping, URL derivation, realtime, cache-bust all included). Standard: `agent-os/standards/global/entity-hook-ssot.md`. Rule: `.claude/rules/entity-hook-ssot.md`. ADR: `docs/decisions/0088-entity-hook-ssot.md`.

**Cross-platform parity:** features that touch both web and mobile follow web-first parity. DB/RPC + hooks + validators + types + utils live in `packages/`; UI implemented per surface (shadcn for web, reusables for mobile, tokens shared). Order: migration -> typegen -> validator -> hook -> web UI -> mobile UI. Standard: `agent-os/standards/global/cross-platform-development.md` (Web-First Parity Flow). Rule: `.claude/rules/cross-platform-parity.md`. ADR: `docs/decisions/0089-cross-platform-feature-parity.md`.

## Commands

```bash
pnpm dev:start    # Full startup: Docker + Supabase + kill port 3000 + web dev server
pnpm dev          # Start web dev server only (assumes Supabase already running)
pnpm dev:mobile   # Start Expo dev server (mobile, separate terminal)
pnpm dev:all      # Start web + mobile in parallel via Turbo
pnpm build        # Production build
pnpm lint         # ESLint

# Add shadcn/ui components (never copy-paste)
pnpm dlx shadcn@latest add <component-name>

# Testing
pnpm test:critical  # P0 tests only (auth) - deploy gate
pnpm test:pr        # All unit tests - PR gate
pnpm test:ci        # P0 + key P1 (auth, rpcs, logging) - CI
pnpm test:all       # Full suite including integration/E2E
```

**Post-fork:** `/setup-providers` (orchestrates Supabase remote + Vercel + Resend). See `docs/integrations/setup-providers.md`.

**First time developing locally?** Run `pnpm dev:start`. See `scripts/dev-start.sh`.

Package manager is **pnpm** (lockfile enforced).

### Monorepo + Mobile Commands

```bash
pnpm --filter @pareto/web dev           # Next.js
pnpm --filter @pareto/mobile start      # Expo dev client
pnpm supabase:gen:types                 # → packages/types/database.types.ts

# EAS
eas build --platform ios --profile preview
eas update --channel preview --message "msg"
```

Mobile env vars use `EXPO_PUBLIC_*` (not `NEXT_PUBLIC_*`). After changing `apps/web/.env.local`, run `pnpm sync-env:mobile` (ADR-0061).

**Mobile standards:** see `agent-os/standards/` (auth, tokens, layout, React Query, push, offline, observability, errors, testing). ADR-0060: `packages/ui` stub intentional (web=shadcn, mobile=reusables, SSoT=`packages/config/tailwind/tokens.ts`).

## Development Workflow

### Branch Strategy

```
main (ultra-clean, forkable) ← squash ← dev (functional features) ← merge ← feat/*
```

- `feat/*` branches from `dev`, merged back to `dev`
- `dev` receives complete functional features after quality gates pass
- `main` = clean milestones via `git merge --squash dev`; never commit directly

**Quality gates before `feat/*` -> `dev`:**

1. `npx tsc --noEmit && pnpm lint`: 0 new errors introduced by PR
2. `/deslop`: remove AI slop
3. `/full-review`: critical/should-fix resolved

### Supabase Local + Squash

`pnpm supabase:start` / `:reset` / `:status` / `:stop`. Pareto uses slot 0 (ports 54321/54322/54323/3000). `dev-start.sh` auto-injects keys into `apps/web/.env.local`.

Squash-to-main: `supabase migration squash` then `supabase db reset` then `git merge --squash dev`. See `scripts/squash-to-main.sh`.

## Architecture

**Stack:** Next.js 16 (App Router) · Expo SDK 55 (React Native) · Supabase (auth, DB) · React 19 · Tailwind + shadcn/ui (web) · NativeWind + react-native-reusables (mobile) · TypeScript strict

### Monorepo Structure

Layout, structure contract (ADR-0059), and intentional patterns: `docs/architecture/monorepo/structure.md`. Top 5 most-violated contract rules: (1) tests live with code, (2) `.env.example` in `apps/{app}/` not root, (3) every tsconfig extends `@pareto/config/typescript/*`, (4) no empty dirs, (5) root clean (no ghost `.next/`).

### Route Structure

- `/`: Public landing. `(auth)` group: `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/callback`, `/confirm`
- `(app)` group (sidebar layout): `/portal/dashboard`, `/portal/account`, `/admin/users`, `/admin/audit-logs`, `/admin/settings`
- Redirects: `/portal` -> `/portal/dashboard`, `/account` -> `/portal/account`, `/admin` -> `/admin/users`. ADR-0047.

### Session (proxy.ts)

NEVER use global Supabase client. Create new client per request on server. See `docs/features/auth/session/proxy-pattern.md` for five-client reference and PUBLIC_FILES vs PUBLIC_ROUTES rules. Rule: `.claude/rules/proxy-public-files.md`.

### Auth + Domain Terms

`CONTEXT.md` (root) = shared domain terms (User, Profile, App Role, Organization, Audit Log). Read before generating. Full detail in DAC `docs/context/`.

Auth forms: client (`useState` + browser `createClient()`). Server components: `async` + server `createClient()`. `components/ui/` read-only.

## Design System

Search order: shadcn/ui > Supabase UI > Vercel AI Elements > Magic UI > Custom. Install via CLI only. Pipeline: `/ux-patterns` > `/find-ui-components` > `/frontend-review` > `/visual-qa`. Full design system docs: `docs/design-system/README.md`.

**Marketing performance:** first above-the-fold `<Image>` in any marketing route MUST set `priority`. Standard: `~/.claude/agent-os/standards/frontend/nextjs-image-priority.md`.

## Key Conventions

- **Path aliases:** always `@/`, never `../`
- **Semantic tokens only** (`bg-background`, `text-foreground`, `text-muted-foreground`); never hardcoded colors
- **Dark mode:** CSS vars + `next-themes` (`defaultTheme="system"`). Use `dark:` variants, never conditional render
- **Named exports** for all components
- **Env vars web:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`
- **Env vars mobile:** same with `EXPO_PUBLIC_*` prefix
- **Realtime by default (MANDATORY):** every UI with mutable data uses Supabase Realtime. Skip requires authorization comment `// realtime: skipped: {reason}: authorized by {name} on {date}`. Rule: `~/.claude/rules/realtime-by-default.md`. Standard: `supabase/realtime-by-default`.
- **Observability (opt-in):** PostHog via `lib/observability/` only. Functions: `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`. OFF localhost; `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA. ADR-0022.
- **MCPs:** shadcn (`.mcp.json`) for component search. PostHog + Sentry: delegate to `debugger`/`error-fixer`.
- **Worktrees:** `.worktreeinclude` copies `.env.local` into native Claude Code worktrees. Safety: `global/worktree-safety`.
- **llms.txt:** expose `/public/llms.txt` for AI crawler discovery (Claude, GPT, Perplexity). Standard: `agent-os/standards/frontend/ai-seo-aeo-basics.md`.

## Security Rules (CRITICAL, inviolable)

- **RLS INSERT/UPDATE parity:** business logic on INSERT policy MUST also be on UPDATE. Missing = privilege escalation.
- **Least privilege:** RLS restrictive by default; expand only with explicit justification.
- **Public routes:** `PUBLIC_ROUTES` (prefix) + `PUBLIC_FILES` (exact) in `lib/supabase/proxy.ts`. Everything else needs auth.
- **Never trust frontend:** business logic in Edge Functions or RPC, never client-side. [Known footgun pattern: docs in `MEMORY.md > footgun-pedagogy`]
- **Never commit secrets:** `.env` gitignored; never hardcode keys.
- **Redirect validation:** use `validateRedirectUrl()` from `lib/auth/redirect.ts`. Canonical param: `return-url`. Standard: `global/redirect-security`. ADRs 0041, 0043.

## Logging Strategy

DB-first (ADR-0022): `lib/logging/` always-on, PostHog (`lib/observability/`) opt-in. `logError()` mandatory (all try/catch), `logAudit()` recommended (mutations/admin), `logAnalytics()` recommended (business events), `logIntegration()` recommended (external APIs). Standards: `database/event-logging`, `supabase/audit-log-rpc`, `global/logging-observability`. Enforcement: `~/.claude/rules/logging-enforcement.md`.

## Standards & Documentation

- **agent-os standards** (`agent-os/standards/index.yml`): 187 conventions. Full discovery via index; load-bearing ones tabulated below.
- **DAC docs** (`docs/index.yml`): technical inventory (DRY guard), domain rules, features, SOPs. Check master map first.
- **Technical inventory** (`docs/architecture/technical-inventory/`): check before creating components/hooks/functions.

### Critical Standards by Role (selective load; SSoT in `index.yml`)

| Role | Standards (path under `agent-os/standards/`) |
|------|----------------------------------------------|
| **Foundation** | global/review-foundations-axis, global/software-fundamentals, global/dev-principles, global/staff-grade-pareto, global/worktree-safety |
| **Backend** | global/backend-layer-selection, global/entity-hook-ssot, global/cross-platform-development, supabase/response-envelope, supabase/rpc-first, supabase/rls-pragmatic, supabase/session-proxy-pattern |
| **Queries** | database/search-progressive-upgrade, database/accent-insensitive-search, database/cursor-pagination, database/migration-safety |
| **Frontend** | frontend/design-first-workflow, frontend/modal-sheet-drawer-patterns, frontend/form-patterns, frontend/spacing-scale, frontend/pagination, frontend/accessibility-baseline, frontend/admin-ui-patterns |
| **Mobile** | frontend/mobile-auth-flow, frontend/expo-router-patterns, frontend/react-native-review-checklist |
| **Quality** | global/testing-strategy, global/ai-loop-safety-patterns, global/feature-development-workflow |

### ADRs Hot by Domain (load on demand; full index in `docs/index.yml`)

| Domain | ADRs |
|--------|------|
| **Foundation & Logging** | 0001 (logging tables), 0011 (RLS pragmatic), 0020 (logging strategy), 0022 (PostHog observability) |
| **Architecture & Monorepo** | 0059 (monorepo structure), 0060 (packages/ui stub), 0061 (sync-env mobile), 0062 (backend layer), 0088 (entity-hook SSoT), 0089 (cross-platform parity) |
| **Auth & Security** | 0034 (column allowlist), 0041 (redirect security), 0043 (return-url canonical), 0072 (RLS silent failures) |
| **UI & Design** | 0026 (UI-first), 0049 (pagination patterns), 0053 (overlay patterns), 0065 (route group index convention), 0070 (marketing navbar sticky), 0076 (Base UI intent), 0084 (mobile drawer Sheet) |
| **Recent foundation** | 0080 (two-adapters drift), 0090 (error mapper allowlist), 0091 (fork-time index filter), 0095 (DB dump strategy), 0113 (canonical data-fetching) |

DAC sync: small (1-2 docs) -> `/update-docs` main thread; large (3+ files or architectural) -> `doc-manager` agent. Verbal business rule/threshold -> `/capture-knowledge`.

Standards injection: `/agent-os:inject-standards` runs main thread only. Sub-agents need explicit list in prompt.

## Pattern SSoT (code-as-context)

Highest-traffic patterns; consult BEFORE writing equivalents. AI tends to re-derive them otherwise.

- **Build a new data module by analogy (START HERE):** before building a list/table, cursor feed, search, form/CRUD, or detail view, open `docs/architecture/patterns/canonical-module-patterns.md`: the curated reference library naming the BEST existing module per category (Admin Users = offset table, Admin Audit Logs = cursor feed, etc.). Examples not mandates: build by analogy, and if a case has no exemplar (e.g. dashboard) suggest or ask. Suggestion layer above the rigid foundations-axis.
- **Search (RPC + UI):** debounce + minLength=3 + `placeholderData: (prev) => prev` on the backing hook (prevents SearchInput focus loss). Standard: `agent-os/standards/database/search-progressive-upgrade.md`.
- **Accent-insensitive search:** `immutable_unaccent()` wrapper + functional GIN indexes; default for any RPC over user-entered text. Standard: `agent-os/standards/database/accent-insensitive-search.md`.
- **Pagination:** offset (`DataTablePagination`, bounded "Page X of Y") vs cursor (`CursorPagination`, append-only, keyset on `created_at DESC, id DESC`). Standards: `agent-os/standards/frontend/pagination.md` + `agent-os/standards/database/cursor-pagination.md`. Decision: `docs/architecture/patterns/admin-table-pagination.md`.
- **Response envelopes (MANDATORY):** RPC flat snake_case: `{data, total, page, page_size, total_pages}` (offset) or `{data, has_more, next_cursor}` (cursor). Edge Functions: `{data, error}` + HTTP status. SSoT: `agent-os/standards/supabase/response-envelope.md`.
- **Data fetching (canonical):** every entity has ONE server-safe `queryOptions` factory in `packages/hooks/src/queries/<entity>.ts` (NO `"use client"`) shared by the RSC prefetch AND the thin browser hook; param defaults live inside the factory so server+client queryKeys match. 3-tier choice (RSC-only / Hybrid prefetch+hydration / Client-only). Hybrid pages read the SAME nuqs params via a shared `search-params.ts` SSoT or the prefetch is wasted (skeleton flash). Prefer HydrationBoundary over `initialData`. Standard: `agent-os/standards/global/data-fetching-strategy.md`. ADR-0113. SSoT for WHO: `global/entity-hook-ssot`.
- **DRY / DB functions:** check `docs/architecture/technical-inventory/db-functions.md` (RPC registry) and `docs/architecture/technical-inventory/` (full inventory) before creating new logic.
- **Performance defaults:** cache tiers via `packages/hooks/src/query-config.ts` (`CACHE_TIERS`: STATIC/SLOW/NORMAL/FAST/REALTIME). React Query: `retry: 1`, `placeholderData` for perceived speed.

## Lifecycle Documentation

Present: `docs/product/app-snapshot.md`. Past: `docs/decisions/` (ADRs, immutable). Future: `docs/product/roadmap-ideas.md`. Timeline: `CHANGELOG.md`.

After code: `/update-docs`. Feature complete: `/ship-feature`. Decision: `/record-decision`. Never re-debate recorded ADRs.

## Planning Pipeline

Full pipeline and decision tree in global CLAUDE.md. Docs: `~/.claude/docs/planning-pipeline.md`, `~/.claude/docs/ai-build-loop.md`.

## PM Tool

Forks: replace this line with your PM tool (Linear, ClickUp, Jira, GitHub Issues). Reference pattern: a short ticket prefix (e.g., `FOO-NNN`) + workspace URL + the MCP/CLI integration name. Sync skill: `/sync-project-status`. Local tracking SSoT: `agent-os/specs/<spec-name>/plan-status.yml`.

## Commit Convention

**One commit per plan task** (file, not feature). Task = unit from `/shape-spec` plan. Run `/senior-commit` after each. Exception: trivial <5 lines may group if tightly coupled. Why: each task independently reversible.
