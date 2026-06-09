# CLAUDE.md

## Project Purpose

Staff-grade Pareto quality bar (defined in global CLAUDE.md). **Clarity Triad:** code clear enough that a junior or no-coder reads the interface without the implementation, and AI codes correctly by analogy; 7 binary proxies in `agent-os/standards/global/software-fundamentals.md` F3, audit via `/clarity-census` (ADR-0114). **Foundations axis:** every reviewer, builder, and plan task applies `review-foundations-axis` (code-shape + realtime), judging code as Code-as-Context for the FUTURE (understand/maintain/build-on), NOT conformity to current code (pre-existing bad patterns are CaC-debt).

Template: Next.js (App Router) + Supabase + Expo Turborepo monorepo. Current state: Auth + Account + Storage + Email + Notifications + Admin + Legal CMS + Marketing + AI chat. Roadmap: `docs/product/roadmap-ideas.md`.
**Target apps:** SaaS, marketplaces, internal tools, admin dashboards, portals, community, booking, CRM/ERP, e-commerce, fintech.

## Backend Layer Selection

Hierarchy **RPC > Edge Function > Route Handler > Server Action**: matrix + code patterns in `agent-os/standards/global/backend-layer-selection.md` (ADR-0062). Path rule: `.claude/rules/backend-layer-selection.md`.

**NEVER:** webhooks in `apps/web/app/api/` if mobile exists (Vercel rollback kills billing); SQL-pure logic in Route Handlers/Server Actions (loses RLS). Server Actions need >=95% web-only-for-2-years certainty.

**Entity hook SSoT:** every domain entity has ONE canonical hook in `packages/hooks/src/`; client code MUST go through it (DTO, URL derivation, realtime, cache-bust). Standard: `global/entity-hook-ssot`. Rule: `.claude/rules/entity-hook-ssot.md`. ADR-0088.

**Cross-platform parity:** web-first. DB/RPC + hooks + validators + types + utils in `packages/`; UI per surface (shadcn web, reusables mobile, tokens shared). Order: migration -> typegen -> validator -> hook -> web UI -> mobile UI. Standard: `global/cross-platform-development`. Rule: `.claude/rules/cross-platform-parity.md`. ADR-0089.

## Commands

```bash
pnpm dev:start    # Full startup: Docker + Supabase + kill port 3000 + web dev server
pnpm dev          # Web dev server only (assumes Supabase already running)
pnpm dev:mobile   # Expo dev server (mobile, separate terminal)
pnpm dev:all      # Web + mobile in parallel via Turbo
pnpm build        # Production build
pnpm lint         # ESLint

pnpm dlx shadcn@latest add <component-name>   # Add shadcn/ui component (never copy-paste)

# Testing
pnpm test:critical  # P0 only (auth) - deploy gate
pnpm test:pr        # All unit tests - PR gate
pnpm test:ci        # P0 + key P1 (auth, rpcs, logging) - CI
pnpm test:all       # Full suite incl. integration/E2E
```

**Start a fork:** `/start-here` (backend choice + create-project.sh -> dev:start -> verify -> setup-providers). **Post-fork:** `/setup-providers` (Supabase remote + Vercel + Resend). See `docs/integrations/setup-providers.md`.
Package manager: **pnpm** (lockfile enforced). First local run: `pnpm dev:start` (`scripts/dev-start.sh`).

### Monorepo + Mobile Commands

```bash
pnpm --filter @repo/web dev           # Next.js
pnpm --filter @repo/mobile start      # Expo dev client
pnpm supabase:gen:types               # → packages/types/database.types.ts

eas build --platform ios --profile preview
eas update --channel preview --message "msg"
```

Mobile env vars use `EXPO_PUBLIC_*`. After changing `apps/web/.env.local`, run `pnpm sync-env:mobile` (ADR-0061).
Mobile standards in `agent-os/standards/` (auth, tokens, layout, React Query, push, offline, observability, errors, testing). ADR-0060: `packages/ui` stub intentional (web=shadcn, mobile=reusables, SSoT=`packages/config/tailwind/tokens.ts`).

## Development Workflow

### Branch Strategy

```
main (ultra-clean, forkable) ← squash ← dev (functional features) ← merge ← feat/*
```

- `feat/*` branches from `dev`, merges back to `dev`
- `dev` receives complete features after quality gates pass
- `main` = clean milestones via `git merge --squash dev`; never commit directly

**Quality gates `feat/*` -> `dev`:** (1) `npx tsc --noEmit && pnpm lint` 0 new errors; (2) `/deslop`; (3) `/full-review` critical/should-fix resolved.

### Supabase Local + Squash

`pnpm supabase:start` / `:reset` / `:status` / `:stop`. Slot 0 (ports 54321/54322/54323/3000). `dev-start.sh` auto-injects keys into `apps/web/.env.local`.

Squash-to-main: `supabase migration squash` then `supabase db reset` then `git merge --squash dev`. See `scripts/squash-to-main.sh`.

## Architecture

**Stack:** Next.js 16 (App Router) · Expo SDK 55 (React Native) · Supabase (auth, DB) · React 19 · Tailwind + shadcn/ui (web) · NativeWind + react-native-reusables (mobile) · TypeScript strict

### Monorepo Structure

Layout, structure contract (ADR-0059), intentional patterns: `docs/architecture/monorepo/structure.md`. Top 5 most-violated rules: (1) tests live with code, (2) `.env.example` in `apps/{app}/` not root, (3) every tsconfig extends `@repo/config/typescript/*`, (4) no empty dirs, (5) root clean (no ghost `.next/`).

### Route Structure

- `/`: public landing. `(auth)` group: `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/callback`, `/confirm`
- `(app)` group (sidebar layout): `/portal/dashboard`, `/portal/account`, `/admin/users`, `/admin/audit-logs`, `/admin/settings`
- Redirects: `/portal` -> `/portal/dashboard`, `/account` -> `/portal/account`, `/admin` -> `/admin/users`. ADR-0047.

### Session (proxy.ts)

NEVER use a global Supabase client. Create a new client per request on server. Five-client reference + PUBLIC_FILES vs PUBLIC_ROUTES rules: `docs/features/auth/session/proxy-pattern.md`. Rule: `.claude/rules/proxy-public-files.md`.

### Auth + Domain Terms

`CONTEXT.md` (root) = shared domain terms (User, Profile, App Role, Organization, Audit Log); read before generating. Detail in DAC `docs/context/`.
Auth forms: client (`useState` + browser `createClient()`). Server components: `async` + server `createClient()`. `components/ui/` read-only.

## Design System

Search order: shadcn/ui > Supabase UI > Vercel AI Elements > Magic UI > Custom. Install via CLI only. Pipeline: `/ux-patterns` > `/find-ui-components` > `/frontend-review` > `/visual-qa`. Full docs: `docs/design-system/README.md`.
**Marketing:** first above-the-fold `<Image>` in any marketing route MUST set `priority` (standard `frontend/nextjs-image-priority`).

## Key Conventions

- **Path aliases:** always `@/`, never `../`
- **Semantic tokens only** (`bg-background`, `text-foreground`, `text-muted-foreground`); never hardcoded colors
- **Dark mode:** CSS vars + `next-themes` (`defaultTheme="system"`); use `dark:` variants, never conditional render
- **Named exports** for all components
- **Env vars web:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`. Mobile: same with `EXPO_PUBLIC_*`.
- **Realtime (MANDATORY):** every mutable-data UI uses Supabase Realtime. Skip needs comment `// realtime: skipped: {reason}: authorized by {name} on {date}`. Standard: `supabase/realtime-by-default`.
- **Observability (opt-in):** PostHog via `lib/observability/` only (`reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`). OFF localhost; `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA. ADR-0022.
- **MCPs:** shadcn (`.mcp.json`) for component search. PostHog + Sentry: delegate to `debugger`/`error-fixer`.
- **Worktrees:** `.worktreeinclude` copies `.env.local` into native worktrees.
- **llms.txt:** expose `/public/llms.txt` for AI crawlers (standard `frontend/ai-seo-aeo-basics`).

## Security Rules (CRITICAL, inviolable)

Generic inviolable rules (RLS INSERT/UPDATE parity, least privilege, never trust frontend, never commit secrets) live in global CLAUDE.md + `agent-os/standards/`. Project-specific:

- **Public routes:** `PUBLIC_ROUTES` (prefix) + `PUBLIC_FILES` (exact) in `lib/supabase/proxy.ts`. Everything else needs auth.
- **Redirect validation:** `validateRedirectUrl()` from `lib/auth/redirect.ts`; canonical param `return-url`. Standard `global/redirect-security`. ADRs 0041, 0043.

## Logging Strategy

DB-first (ADR-0022): `lib/logging/` always-on, PostHog (`lib/observability/`) opt-in. `logError()` mandatory (all try/catch); `logAudit()` (mutations/admin), `logAnalytics()` (business events), `logIntegration()` (external APIs) recommended. Standards: `database/event-logging`, `supabase/audit-log-rpc`, `global/logging-observability`.

## Standards & Documentation

- **agent-os standards** (`agent-os/standards/index.yml`): 206 conventions; full discovery via index.
- **DAC docs** (`docs/index.yml`): technical inventory (DRY guard), domain rules, features, SOPs. Check master map first.
- **Technical inventory** (`docs/architecture/technical-inventory/`): check before creating components/hooks/functions.

### Critical Standards by Role (selective load; SSoT in `index.yml`)

| Role | Standards (under `agent-os/standards/`) |
|------|----------------------------------------------|
| **Foundation** | global/review-foundations-axis, software-fundamentals, dev-principles, outhouse-principle, staff-grade-pareto, worktree-safety |
| **Backend** | global/backend-layer-selection, entity-hook-ssot, cross-platform-development, supabase/response-envelope, rpc-first, rls-pragmatic, session-proxy-pattern |
| **Queries** | database/search-progressive-upgrade, accent-insensitive-search, cursor-pagination, migration-safety |
| **Frontend** | frontend/design-first-workflow, modal-sheet-drawer-patterns, form-patterns, spacing-scale, pagination, accessibility-baseline, admin-ui-patterns |
| **Mobile** | frontend/mobile-auth-flow, expo-router-patterns, react-native-review-checklist |
| **Quality** | global/testing-strategy, ai-loop-safety-patterns, feature-development-workflow |

### ADRs Hot by Domain (load on demand; full index in `docs/index.yml`)

| Domain | ADRs |
|--------|------|
| **Foundation & Logging** | 0001 (logging tables), 0011 (RLS pragmatic), 0020 (logging strategy), 0022 (PostHog observability) |
| **Architecture & Monorepo** | 0059 (monorepo structure), 0060 (packages/ui stub), 0061 (sync-env mobile), 0062 (backend layer), 0088 (entity-hook SSoT), 0089 (cross-platform parity) |
| **Auth & Security** | 0034 (column allowlist), 0041 (redirect security), 0043 (return-url canonical), 0072 (RLS silent failures) |
| **UI & Design** | 0026 (UI-first), 0049 (pagination), 0053 (overlays), 0065 (route group index), 0070 (marketing navbar sticky), 0076 (Base UI intent), 0084 (mobile drawer Sheet) |
| **Recent foundation** | 0080 (two-adapters drift), 0090 (error mapper allowlist), 0091 (fork-time index filter), 0095 (DB dump strategy), 0113 (canonical data-fetching) |

DAC sync: small (1-2 docs) -> `/update-docs` main thread; large (3+ files / architectural) -> `doc-manager` agent. Verbal business rule/threshold -> `/capture-knowledge`. Standards injection (`/agent-os:inject-standards`) runs main thread only; sub-agents need an explicit list in the prompt.

## Pattern SSoT (code-as-context)

Highest-traffic patterns; consult BEFORE writing equivalents.

- **Build a data module by analogy (START HERE):** before a list/table, cursor feed, search, form/CRUD, or detail view, open `docs/architecture/patterns/canonical-module-patterns.md` (best existing module per category: Admin Users = offset table, Admin Audit Logs = cursor feed). Examples not mandates; if no exemplar (e.g. dashboard), suggest or ask.
- **Search (RPC + UI):** debounce + minLength=3 + `placeholderData: (prev) => prev` on the backing hook (prevents SearchInput focus loss). Standard `database/search-progressive-upgrade`.
- **Accent-insensitive search:** `immutable_unaccent()` wrapper + functional GIN indexes; default for any RPC over user text. Standard `database/accent-insensitive-search`.
- **Pagination:** offset (`DataTablePagination`, bounded "Page X of Y") vs cursor (`CursorPagination`, append-only, keyset on `created_at DESC, id DESC`). Standards `frontend/pagination` + `database/cursor-pagination`. Decision: `docs/architecture/patterns/admin-table-pagination.md`.
- **Response envelopes (MANDATORY):** RPC flat snake_case `{data, total, page, page_size, total_pages}` (offset) or `{data, has_more, next_cursor}` (cursor). Edge: `{data, error}` + HTTP status. SSoT `supabase/response-envelope`.
- **Data fetching (canonical):** ONE server-safe `queryOptions` factory per entity in `packages/hooks/src/queries/<entity>.ts` (NO `"use client"`) shared by RSC prefetch + thin browser hook; param defaults inside the factory so server+client queryKeys match. 3-tier (RSC-only / Hybrid prefetch+hydration / Client-only). Hybrid pages read the SAME nuqs params via a shared `search-params.ts` SSoT. Prefer HydrationBoundary over `initialData`. Standard `global/data-fetching-strategy`. ADR-0113.
- **DRY / DB functions:** check `docs/architecture/technical-inventory/db-functions.md` (RPC registry) before creating new logic.
- **Performance defaults:** cache tiers via `packages/hooks/src/query-config.ts` (`CACHE_TIERS`). React Query `retry: 1` + `placeholderData` for perceived speed.

## Lifecycle Documentation

Present: `docs/product/app-snapshot.md`. Past: `docs/decisions/` (ADRs, immutable). Future: `docs/product/roadmap-ideas.md`. Timeline: `CHANGELOG.md`.
After code: `/update-docs`. Feature complete: `/ship-feature`. Decision: `/record-decision`. Never re-debate recorded ADRs.

## PM Tool

Forks: replace this line with your PM tool (Linear, ClickUp, Jira, GitHub Issues): ticket prefix (e.g. `FOO-NNN`) + workspace URL + MCP/CLI integration. Sync skill `/sync-project-status`. Local tracking SSoT: `agent-os/specs/<spec-name>/plan-status.yml`.

## Commit Convention

**One commit per plan task** (file, not feature; task = unit from `/shape-spec` plan). Run `/senior-commit` after each. Exception: trivial <5 lines may group if tightly coupled.
