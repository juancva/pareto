# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Purpose

Pareto boilerplate — a personal Next.js + Supabase starter template with the 20-30% of functionality that applies to 70-80% of apps. Inspired by Bubble's built-in features and Airdev's Canvas framework. New projects fork from this base instead of starting from scratch.

**Current state:** Auth-only (email/password flows, session management, route protection).

**Target app types:** SaaS, marketplaces, internal tools, admin dashboards, client portals, community platforms, booking/scheduling apps, CRM/ERP tools, e-commerce, fintech apps — any app that needs auth, payments, admin, multi-tenant, and CRUD.

**Roadmap ideas:** See [`docs/product/roadmap-ideas.md`](docs/product/roadmap-ideas.md) for the full feature backlog — 27+ features prioritized by importance + cross-app-type coverage across 23 app types. Feature specs in `docs/features/`.

## Commands

```bash
pnpm dev:start    # Full startup: Docker + Supabase + kill port 3000 + dev server
pnpm dev          # Start dev server only (assumes Supabase already running)
pnpm build        # Production build
pnpm start        # Start production server
pnpm lint         # ESLint

# Add shadcn/ui components (never copy-paste)
pnpm dlx shadcn@latest add <component-name>
```

**First time developing locally?** Run `pnpm dev:start`. It checks Docker, starts Supabase, frees port 3000, and launches the dev server. See `scripts/dev-start.sh`.

Package manager is **pnpm** (lockfile enforced). No test runner configured yet.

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
- `dev` receives functional features (not WIP) — only after quality gates pass
- `feat/*` branches created from `dev`, merged back to `dev`
- `main` = what gets forked for new projects

**Quality gates before `feat/*` → `dev`:**

1. `npx tsc --noEmit && pnpm lint` — 0 errors nuevos introducidos por el PR. Warnings pre-existentes no bloquean. Si hay warnings pre-existentes, documentarlos en app-snapshot antes de mergear.
2. `/deslop` — remover slop de AI
3. `/full-review` — debe pasar (critical/should-fix resueltos)
4. QA manual si hay cambios UI (`/visual-qa` o `claude --chrome`)
5. Solo entonces: `git checkout dev && git merge feat/X`

### Supabase Local Development

```bash
pnpm supabase:start     # Start local Supabase (Docker)
pnpm supabase:reset     # Reset DB: apply migrations + seed from scratch
pnpm supabase:status    # Show local URLs and keys
pnpm supabase:stop      # Stop containers
```

- Local dev uses Docker containers (free, unlimited resets)
- Studio available at http://127.0.0.1:54323
- Inbucket (email testing) at http://127.0.0.1:54324
- Update `.env.local` with local URLs from `supabase status`

### Squash-to-Main Workflow

Before merging `dev` → `main`:

1. `supabase migration squash` (consolidate migrations)
2. `supabase db reset` (verify clean schema)
3. `git checkout main && git merge --squash dev`
4. Write meaningful commit message
5. `git checkout dev && git merge main` (sync)

See `scripts/squash-to-main.sh` for the automated version.

## Architecture

**Stack:** Next.js 16 (App Router) · Supabase (auth, DB) · React 19 · Tailwind + shadcn/ui (radix-vega, OKLCH) · TypeScript strict

### Route Structure

- `/` — Public landing page
- `(auth)` route group — Auth pages at clean URLs: `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/callback`, `/confirm`
- `(app)` route group — Authenticated pages with sidebar layout (SidebarProvider + AppSidebar + SiteHeader)
  - `/portal/dashboard` — Home page post-login (`DEFAULT_AUTHENTICATED_ROUTE`)
  - `/portal/account` — Account settings
  - `/portal` — Redirects to `/portal/dashboard` (backward compat shim)
  - `/account` — Redirects to `/portal/account` (backward compat shim)
  - `/admin/users`, `/admin/audit-log`, `/admin/settings` — Admin pages (role=admin)
  - `/admin` redirects to `/admin/users`
  - All authenticated routes nested under `/portal/*` for breadcrumb derivation (ADR-0047)

### Session Management (proxy.ts, NOT middleware.ts)

Next.js 16 uses `proxy.ts` at the root (exports `proxy` function) instead of `middleware.ts`. This runs on every request to refresh the Supabase session via `getClaims()` (JWT-only, no network call). Critical rules:

- Never put the Supabase client in a global variable (Fluid compute)
- Never run code between `createServerClient()` and `supabase.auth.getClaims()`
- Always return the `supabaseResponse` object with its cookies intact
- Public routes defined in `PUBLIC_ROUTES` array in `lib/supabase/proxy.ts`: `/`, `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/confirm`, `/logout`. Everything else requires authentication.

### Four Supabase Client Variants

| Client      | File                      | Used in                                                                   |
| ----------- | ------------------------- | ------------------------------------------------------------------------- |
| **Browser** | `lib/supabase/client.ts`  | Client components (`"use client"`) — auth forms, logout                   |
| **Server**  | `lib/supabase/server.ts`  | Server Components, Route Handlers — reads/sets cookies via `next/headers` |
| **Proxy**   | `lib/supabase/proxy.ts`   | `proxy.ts` only — integrates cookies with request/response cycle          |
| **Service** | `lib/supabase/service.ts` | Server-side logging RPCs — uses `SUPABASE_SERVICE_ROLE_KEY`, no cookies   |

Never create additional Supabase client utilities. Always create a new client per request (never global).

### Auth Flow

1. **Sign up** → `signUp()` → `/account` (email confirmation disabled; forks that enable it must redirect to `/sign-up-success` instead)
2. **Login** → `signInWithPassword()` → `/protected`
3. **Forgot password** → `resetPasswordForEmail()` → email link → `/update-password` → `updateUser({ password })`
4. **Logout** → `signOut()` → `/login`

Auth forms are client components calling Supabase SDK directly. The `AuthButton` is a server component using `getClaims()`.

### Component Patterns

- Auth forms: client components with `useState` for fields/error/loading, `createClient()` from `lib/supabase/client`
- Server components: `async` functions using `createClient()` from `lib/supabase/server`
- shadcn/ui components live in `components/ui/` — auto-generated, customize via props/`cn()` not by editing source
- Shared components in `components/` — named exports, `React.ComponentPropsWithoutRef<"element">`, `cn()` for className merging
- **Template extraction rule:** Extract at 2 occurrences for foundational UI patterns (error states, loading states, empty states). This is a boilerplate template; every fork inherits these patterns. The general "3+ extract, 2 flag" rule applies to app-specific code.

## Design System

**Search order:** shadcn/ui (radix-vega, OKLCH) > Supabase UI > Vercel AI Elements > AI SDK hooks > Magic UI > Custom (last resort, ask first). Install via CLI, never copy-paste. `components/ui/` read-only. For forks: `pnpm dlx shadcn@latest init --preset b1Z5tkzpI` (blue) or `bIkeymG` (neutral). COSS UI incompatible (Base UI, not Radix; ADR-0036).

**Rules:** Semantic tokens only. Design-first workflow enforced by `~/.claude/rules/design-first-workflow.md`. Sidebar for global nav, Tabs for section nav, sub-items for data lists only. Full reference: `~/.claude/docs/design-system-ecosystem.md`.

## Key Conventions

- **Path aliases:** Always `@/` (e.g., `@/lib/supabase/client`), never relative `../`
- **Semantic CSS tokens:** `bg-background`, `text-foreground`, `text-muted-foreground` — never `bg-white`, `text-black`, or hardcoded colors
- **Dark mode:** CSS variables + `next-themes` with `defaultTheme="system"`. Use `dark:` variants, never conditional render by theme.
- **Named exports** for all components (no `export default`)
- **Env vars:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`
- **Observability (opt-in):** PostHog activates only when env vars are set; the app works fully without it ([ADR-0022](docs/decisions/0022-posthog-optional-db-logging-default.md)). All calls go through `lib/observability/` (never import `posthog-js` or `posthog-node` directly). Functions: `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`.
- **Observability environment gating:** OFF by default in localhost (prevents false positives). Set `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for AI testing / QA sessions. All events tagged with `environment` property via `getEnvironment()`. Alert rules (email/Slack) only fire for preview + production — configure in dashboard. See `agent-os/standards/integrations/observability-environment.md`.
- **shadcn MCP (project-level):** Configured in `.mcp.json`. Use for real-time component search across registries. Complements `/find-ui-components` (which covers Supabase UI, Vercel AI Elements, and mockup generation that the MCP does not).
- **PostHog MCP (user-level):** Configured in `~/.claude.json`. ALWAYS delegate to `debugger` or `error-fixer` agent.
- **Sentry MCP (user-level):** Configured in `~/.claude.json`. ALWAYS delegate to `debugger` or `error-fixer` agent.

## Security Rules

- **RLS INSERT/UPDATE parity:** Business logic en INSERT policy DEBE estar también en UPDATE policy — sin esto = privilege escalation (usuario crea record con valores restringidos, luego UPDATE para bypassear)
- **Principle of least privilege:** RLS default restrictivo; ampliar solo con justificación explícita
- **Public routes only:** Explicit `PUBLIC_ROUTES` array in `proxy.ts` (`/`, `/login`, `/sign-up`, `/logout`, etc.) — todo lo demás requiere auth
- **Never trust frontend:** Toda lógica crítica de negocio en Edge Functions o RPC, nunca client-side
- **Never commit secrets:** `.env` gitignored; nunca hardcodear keys (ni como placeholders)
- **Redirect validation:** All redirects from user input must use `validateRedirectUrl()` from `lib/auth/redirect.ts` (URL-parser allowlist, not string checks). Canonical param: `return-url` (kebab-case). Standard: `agent-os/standards/global/redirect-security.md`. ADRs: 0041, 0043.

## Logging Strategy

DB-first (ADR-0022): `lib/logging/` is always-on baseline, PostHog (`lib/observability/`) is opt-in complement.

| Log type           | Level       | When                                             |
| ------------------ | ----------- | ------------------------------------------------ |
| `logError()`       | mandatory   | All try/catch in server code                     |
| `logAudit()`       | recommended | User mutations, admin actions, state transitions |
| `logAnalytics()`   | recommended | Key business events (signup, purchase)           |
| `logIntegration()` | recommended | All external API calls                           |

Coordination: DB functions always; add PostHog equivalents (`reportError`, `trackEvent`) when configured. Client-side: `trackEvent()` only. Standards: `database/event-logging`, `supabase/audit-log-rpc`, `global/logging-observability`. Enforcement: `~/.claude/rules/logging-enforcement.md`.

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

`/agent-os:inject-standards` inyecta standards en el main thread — **no en sub-agentes** (que empiezan con contexto limpio).

**Patrón correcto al despachar un sub-agente (ej. builder):**

1. Corre `/agent-os:inject-standards` en el main thread para identificar los standards relevantes
2. Incluye en el prompt del sub-agente la lista identificada: `"Aplica: database/audit-fields, supabase/rpc-first, frontend/async-ui-states"`
3. El sub-agente leerá esos archivos desde `agent-os/standards/{domain}/{standard}.md` con Read tool
4. Si no pasas lista explícita, el `builder` hace su propio sweep de `agent-os/standards/index.yml`

## Lifecycle Documentation

**Present:** `docs/product/app-snapshot.md`. **Past:** `docs/decisions/` (ADRs, immutable). **Future:** `docs/product/roadmap-ideas.md`. **Timeline:** `CHANGELOG.md`.

After code changes: `/update-docs`. Feature complete: `/ship-feature` (also updates `template-capabilities.md`). Decision made: `/record-decision`. Never re-debate recorded ADRs.

## Planning Pipeline

Pipeline completo de idea → ejecución autónoma. Documentación detallada: `~/.claude/docs/planning-pipeline.md`.

```
/plan-product → /product-discovery → /intake-spec → /shape-spec → /audit-plan → /refine-phase → /execute-plan → agents
```

**Post-review path:** `/full-review` findings (3+) → `/review-to-plan` → `/execute-plan` → agents

**Decision tree:**

- No product defined → `/plan-product` first
- Idea but no user stories → `/product-discovery` (skill) or `product-discoverer` (agent for complex products)
- Raw docs from client (PRD, stories, scope) → `/intake-spec` → `/shape-spec`
- Clear spec or feature idea → `/shape-spec` directly
- Plan 3+ steps or 10+ tasks → `/audit-plan` + `/refine-phase` + `/execute-plan`
- Simple feature (< 3 steps) → `builder` directly

**AI Build Loop:** `/ai-build-loop` (visual reference). Detailed doc: `~/.claude/docs/ai-build-loop.md`.

## PM Tool

- **Tool:** Linear
- **Project:** Blueprint Boilerplate
- **URL:** https://linear.app/pko/project/blueprint-boilerplate-c6b533dd3cc7
- **Workspace:** PKO (personal workspace)
- **Team:** PKO (issues prefixed `PKO-`)
- **MCP to use:** `linear-personal` — ALWAYS use this MCP for Blueprint and all PKO projects. NEVER use `linear-iquilez` here.
- **Sync:** `/sync-project-status` — bidirectional sync (auto-detecta Linear)
- **Tracking file:** `agent-os/specs/blueprint-master/plan-status.yml`

## Commit Convention

**One commit per plan task** — not per file, not per feature.

- Task = unit from `/shape-spec` plan (e.g., "Task 3: Add RLS policies")
- Run `/senior-commit` after each task before starting the next
- Exception: trivial tasks < 5 lines may be grouped if tightly coupled
- Why: each task is independently reversible, git log maps to work units
