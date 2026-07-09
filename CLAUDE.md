# CLAUDE.md

## Project Purpose

Staff-grade Pareto quality bar (defined in global CLAUDE.md). **Clarity Triad** + **Foundations axis** (judge code as Code-as-Context for the FUTURE, not conformity to current code; pre-existing bad patterns are CaC-debt): full definition + 7 binary proxies in the `standards` skill (`architecture-fundamentals`); clarity-census audit per ADR-0114.

Template: Next.js (App Router) + Supabase + Expo Turborepo monorepo. Current state: Auth + Account + Storage + Email + Admin + Legal CMS + Marketing + AI chat. Roadmap: `docs/product/roadmap-ideas.md`.
**Target apps:** SaaS, marketplaces, internal tools, admin dashboards, portals, community, booking, CRM/ERP, e-commerce, fintech.

## Backend Layer Selection

Hierarchy **RPC > Edge Function > Route Handler > Server Action** (matrix + patterns: skill `project-standards` `backend-layers`, ADR-0062). **Entity hook SSoT** (one canonical hook per entity in `packages/hooks/src/`, ADR-0088) and **cross-platform parity** (web-first; DB/RPC/hooks/validators/types in `packages/`, UI per surface; order migration -> typegen -> validator -> hook -> web UI -> mobile UI, ADR-0089): detail in `project-standards` (`data-fetching`, `mobile`) + the matching `paths:` rules.

**NEVER (anchors):** webhooks in `apps/web/app/api/` if mobile exists (Vercel rollback kills billing); SQL-pure logic in Route Handlers/Server Actions (loses RLS). Server Actions need >=95% web-only-for-2-years certainty.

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
Mobile standards in the `project-standards` skill (`mobile`: auth, tokens, layout, React Query, push, offline, observability, errors, testing). ADR-0060: `packages/ui` stub intentional (web=shadcn, mobile=reusables, SSoT=`packages/config/tailwind/tokens.ts`).

## Development Workflow

### Planning

Default grilling skill = `grill-with-docs` (stress-test the plan against the DAC domain model + update `docs/`/ADRs inline), NOT `grill-me`. This repo is DAC-backed, so always prefer the docs-aware variant.

### Branch Strategy

```
main (ultra-clean, forkable) ← squash ← dev (functional features) ← merge ← feat/*
```

- `feat/*` branches from `dev`, merges back to `dev`
- `dev` receives complete features after quality gates pass
- `main` = clean milestones via `git merge --squash dev`; never commit directly

**Quality gates `feat/*` -> `dev`:** (1) `npx tsc --noEmit && pnpm lint` 0 new errors; (2) remove AI slop; (3) review resolves critical/should-fix findings.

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

Search order shadcn/ui > Supabase UI > Vercel AI Elements > Magic UI > Custom; install via CLI only. Pipeline + full mechanism: skill `project-standards` (`frontend-ui`), `docs/design-system/README.md`, rule `design-system-enforcement.md`.
**Marketing (anchor):** first above-the-fold `<Image>` in any marketing route MUST set `priority`.

## Key Conventions

- **Web conventions:** `@/` aliases (never `../`); semantic tokens only (never hardcoded colors); dark mode via CSS vars + `next-themes` `dark:` variants (never conditional render); named exports. Detail: skill `project-standards` (`frontend-ui`).
- **Env vars web:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`. Mobile: same with `EXPO_PUBLIC_*`.
- **Realtime (MANDATORY):** every mutable-data UI uses Supabase Realtime. Skip needs comment `// realtime: skipped: {reason}: authorized by {name} on {date}`. Skill: `project-standards` (`supabase-rpc-rls`).
- **Observability (opt-in):** PostHog via `lib/observability/` only (`reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`). OFF localhost; `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA. ADR-0022.
- **MCPs:** shadcn (`.mcp.json`) for component search. PostHog + Sentry MCPs available for debugging.
- **llms.txt:** expose `/public/llms.txt` for AI crawlers (skill `project-standards`, `frontend-ui`).

## Security Rules (CRITICAL, inviolable)

Generic inviolable rules (RLS INSERT/UPDATE parity, least privilege, never trust frontend, never commit secrets) live in global CLAUDE.md + the `standards` skill (`security-principles`). Project-specific:

- **Public routes:** `PUBLIC_ROUTES` (prefix) + `PUBLIC_FILES` (exact) in `lib/supabase/proxy.ts`. Everything else needs auth.
- **Redirect validation:** `validateRedirectUrl()` from `lib/auth/redirect.ts`; canonical param `return-url`. Skill `project-standards` (`supabase-rpc-rls`). ADRs 0041, 0043.

## Logging Strategy

**Anchor:** `logError()` mandatory in every try/catch. DB-first (`lib/logging/` always-on, PostHog opt-in, ADR-0022); `logAudit()`/`logAnalytics()`/`logIntegration()` recommended. Mechanism + DDL: skill `project-standards` (`observability-logging`, `database`).

## Standards & Documentation

- **Standards (HOW):** two auto-invoked skills. `standards` (universal: architecture, code quality, security, fintech, testing, data/privacy, process) and `project-standards` (this stack: database, supabase-rpc-rls, backend-layers, frontend-ui, data-fetching, mobile, observability-logging, testing-tooling, integrations, monorepo-conventions). Each skill's `SKILL.md` routes to the right reference file; the skill auto-loads, no manual injection.
- **DAC docs** (`docs/index.yml`): technical inventory (DRY guard), domain rules, features, SOPs. Check master map first.
- **Technical inventory** (`docs/architecture/technical-inventory/`): check before creating components/hooks/functions.

**ADRs:** full index with per-ADR load-context in `docs/index.yml`; bodies in `docs/decisions/`. Load on demand.

DAC sync: small (1-2 docs) update in the main thread; large (3+ files / architectural) batch deliberately. Capture verbal business rules/thresholds into `docs/`. Sub-agents do not inherit skills; pass the relevant `standards`/`project-standards` reference content explicitly in the sub-agent prompt.

## Pattern SSoT (code-as-context)

Highest-traffic patterns; consult the owning skill BEFORE writing equivalents.

- **Build a data module by analogy (START HERE):** before a list/table, cursor feed, search, form/CRUD, or detail view, open `docs/architecture/patterns/canonical-module-patterns.md` (best existing module per category). Examples not mandates; if no exemplar, suggest or ask.
- **Response envelopes (MANDATORY anchor):** RPC flat snake_case `{data, total, page, page_size, total_pages}` (offset) or `{data, has_more, next_cursor}` (cursor); Edge `{data, error}` + HTTP status.
- **DRY / DB functions:** check `docs/architecture/technical-inventory/db-functions.md` (RPC registry) before creating new logic.
- **Search, pagination, 3-tier data fetching (ADR-0113), cache tiers:** skill `project-standards` (`data-fetching`, `frontend-ui`, `database`, `supabase-rpc-rls`).

## Lifecycle Documentation

Present: `docs/product/app-snapshot.md`. Past: `docs/decisions/` (ADRs, immutable). Future: `docs/product/roadmap-ideas.md`. Timeline: `CHANGELOG.md`.
After code: sync docs. Feature complete: ship-feature docs sync. Decision: record an ADR. Never re-debate recorded ADRs.

## PM Tool

Forks: replace this line with your PM tool (Linear, ClickUp, Jira, GitHub Issues): ticket prefix (e.g. `FOO-NNN`) + workspace URL + MCP/CLI integration. Sync your PM tool with docs as part of the workflow. (The agent-os specs/planning workflow was retired with ADR-0133; a replacement is on the roadmap.)

## Commit Convention

**One commit per plan task** (file, not feature; task = unit from the implementation plan). Make a senior-grade commit after each. Exception: trivial <5 lines may group if tightly coupled.
