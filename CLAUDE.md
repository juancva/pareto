# CLAUDE.md

## Project Purpose

Staff-grade quality bar: **Clarity Triad** + **Foundations axis** (judge code as Code-as-Context for the FUTURE, not conformity to current code; pre-existing bad patterns are CaC-debt): full definition + 7 binary proxies in the `standards` skill (`architecture-fundamentals`); clarity-census audit per ADR-0114.

Template: Next.js (App Router) + Supabase + Expo Turborepo monorepo. Current feature set + status (SoT): `docs/product/app-snapshot.md`. Roadmap: `docs/product/roadmap-ideas.md`.
**Target apps:** SaaS, marketplaces, internal tools, admin dashboards, portals, community, booking, CRM/ERP, e-commerce, fintech.

## Backend Layer Selection

Hierarchy **RPC > Edge Function > Route Handler > Server Action** (matrix + patterns: skill `project-standards` `backend-layers`, ADR-0062). **Entity hook SSoT** (one canonical hook per entity in `packages/hooks/src/`, ADR-0088) and **cross-platform parity** (web-first; DB/RPC/hooks/validators/types in `packages/`, UI per surface; order migration -> typegen -> validator -> hook -> web UI -> mobile UI, ADR-0089): detail in `project-standards` (`data-fetching`, `mobile`) + the matching `paths:` rules.

**NEVER (anchors):** webhooks in `apps/web/app/api/` if mobile exists; SQL-pure logic in Route Handlers/Server Actions; Server Actions without >=95% web-only-for-2-years certainty. Why + patterns: `backend-layers` reference, rule `backend-layer-selection.md`.

## Commands

Scripts: `package.json`. Test tiers and which one gates deploy, PR and CI: `project-standards` (`testing-tooling`).

**Start a fork:** `/start-here` (backend choice + create-project.sh -> dev:start -> verify -> setup-providers). **Post-fork:** `/setup-providers` (Supabase remote + Vercel + Resend). See `docs/integrations/setup-providers.md`.
Package manager: **pnpm** (lockfile enforced). First local run: `pnpm dev:start` (`scripts/dev-start.sh`).

## Development Workflow

### Branch Strategy

```
main (ultra-clean, forkable) ← squash ← dev (functional features) ← merge ← feat/*
```

- `feat/*` branches from `dev`, merges back to `dev`
- `dev` receives complete features after quality gates pass
- `main` = clean milestones via `git merge --squash dev`; never commit directly

**Quality gates `feat/*` -> `dev`:** (1) `npx tsc --noEmit && pnpm lint` 0 new errors; (2) remove AI slop; (3) review resolves critical/should-fix findings.

### Supabase Local + Squash

Local Supabase lifecycle (`pnpm supabase:*`, slot 0 ports, key injection) and the squash-to-main runbook: `docs/operations-sop/local-setup.md`, `scripts/squash-to-main.sh`, then `docs/operations-sop/post-squash-hardening.md`.

## Architecture

### Monorepo Structure

Layout, structure contract (ADR-0059), intentional patterns and the most-violated rules: `docs/architecture/monorepo/structure.md`; mechanism: `project-standards` (`monorepo-conventions`).

Route inventory (SoT): `docs/architecture/technical-inventory/routes.md`. Redirects: ADR-0047.

### Session (proxy.ts)

NEVER use a global Supabase client on the server; one client per request. Five-client reference + `PUBLIC_FILES` vs `PUBLIC_ROUTES`: `docs/features/auth/session/proxy-pattern.md`, rule `proxy-public-files.md`, skill `project-standards` (`supabase-rpc-rls`).

### Auth + Domain Terms

`CONTEXT.md` (root) = shared domain terms (User, Profile, App Role, Organization, Audit Log); read before generating. Detail in DAC `docs/context/`.
Auth-form (client) vs server-component `createClient()` patterns: `project-standards` (`frontend-ui`, `supabase-rpc-rls`). `components/ui/` is read-only (shadcn-managed).

## Design System

Search order shadcn/ui > Supabase UI > Vercel AI Elements > Magic UI > Custom; install via CLI only. **Marketing anchor:** the first above-the-fold `<Image>` in any marketing route MUST set `priority`. Pipeline + mechanism: skill `project-standards` (`frontend-ui`), `docs/design-system/README.md`, rule `design-system-enforcement.md`.

## Key Conventions

- **Web conventions** (`@/` aliases, semantic tokens, dark mode via CSS vars, named exports): skill `project-standards` (`frontend-ui`) + rule `design-system-enforcement.md`.
- **Realtime (MANDATORY):** every mutable-data UI uses Supabase Realtime. Skip needs comment `// realtime: skipped: {reason}: authorized by {name} on {date}`. Skill: `project-standards` (`supabase-rpc-rls`).
- **Observability (opt-in):** PostHog via `lib/observability/` only (`reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`). OFF localhost; `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA. ADR-0022.
- **MCPs:** PostHog + Sentry MCPs available for debugging; shadcn MCP in `.mcp.json`.
- **llms.txt:** `apps/web/public/llms.txt` (served at `/llms.txt`) for AI crawlers (skill `project-standards`, `frontend-ui`).

## Security Rules (CRITICAL, inviolable)

Generic inviolable rules (RLS INSERT/UPDATE parity, least privilege, never trust frontend, never commit secrets) live in global AGENTS.md + the `standards` skill (`security-principles`). Project-specific:

- **Public routes:** `PUBLIC_ROUTES` (prefix) + `PUBLIC_FILES` (exact) in `lib/supabase/proxy.ts`. Everything else needs auth.
- **Redirect validation:** `validateRedirectUrl()` from `lib/auth/redirect.ts`; canonical param `return-url`. Skill `project-standards` (`supabase-rpc-rls`). ADRs 0041, 0043.

## Logging Strategy

**Anchor:** `logError()` mandatory in every try/catch. The other helpers, DB-first strategy (ADR-0022), sanitizer and DDL: skill `project-standards` (`observability-logging`, `database`), rules `logging-enforcement.md` + `log-sanitization.md`.

## Standards & Documentation

- **Standards (HOW):** two auto-invoked skills. `standards` (universal principles) and `project-standards` (this stack's mechanism). Each skill's `SKILL.md` routes to the right reference file (do not re-list them here); both auto-load, no manual injection.
- **DAC docs** (`docs/index.yml`): technical inventory (DRY guard), domain rules, features, SOPs. Check master map first.
- **Technical inventory** (`docs/architecture/technical-inventory/`): check before creating components/hooks/functions.

**ADRs:** full index with per-ADR load-context in `docs/index.yml`; bodies in `docs/decisions/`. Load on demand.

DAC sync cadence + verbal-knowledge capture: rule `dac.md` (always-on). Sub-agents do not inherit skills; pass the relevant `standards`/`project-standards` reference content explicitly in the sub-agent prompt.

## Pattern SSoT (code-as-context)

Highest-traffic patterns; consult the owning skill BEFORE writing equivalents.

- **Build a data module by analogy (START HERE):** before a list/table, cursor feed, search, form/CRUD, or detail view, open `docs/architecture/patterns/canonical-module-patterns.md` (best existing module per category). Examples not mandates; if no exemplar, suggest or ask.
- **Response envelopes (MANDATORY anchor):** RPC flat snake_case (offset or cursor shape), Edge `{data, error}` + HTTP status; never a bespoke shape. Exact keys: `project-standards` (`supabase-rpc-rls` § 3).
- **DRY / DB functions:** check `docs/architecture/technical-inventory/db-functions.md` (RPC registry) before creating new logic.
- **Search, pagination, 3-tier data fetching (ADR-0113), cache tiers:** skill `project-standards` (`data-fetching`, `frontend-ui`, `database`, `supabase-rpc-rls`).

## Lifecycle Documentation

Present: `docs/product/app-snapshot.md`. Past: `docs/decisions/` (ADRs, immutable). Future: `docs/product/roadmap-ideas.md`. Timeline: `CHANGELOG.md`.
After code: sync docs (`docs/product/app-snapshot.md`, technical inventory, `CHANGELOG.md`; cadence in rule `dac.md`). Decision: record an ADR. Never re-debate recorded ADRs.

## PM Tool

Forks: replace this line with your PM tool (Linear, ClickUp, Jira, GitHub Issues): ticket prefix (e.g. `FOO-NNN`) + workspace URL + MCP/CLI integration. Sync your PM tool with docs as part of the workflow. (The agent-os specs/planning workflow was retired with ADR-0133; a replacement is on the roadmap.)

## Commit Convention

**One commit per plan task** (file, not feature; task = unit from the implementation plan). Make a senior-grade commit after each. Exception: trivial <5 lines may group if tightly coupled.
