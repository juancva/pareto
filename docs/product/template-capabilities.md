---
TITLE: Template Capabilities
AI_CONTEXT: Load when documenting what Blueprint provides, writing marketing copy, comparing to alternatives, or checking if a capability already exists before building. Comprehensive reference of all template capabilities with AI-verifiable counts.
DEPENDENCIES:
  - ./app-snapshot.md
  - ../../agent-os/standards/index.yml
  - ../../README.md
TECH: [domain]
verification:
  shadcn_components: "components/ui/*.tsx"
  standards: "agent-os/standards/index.yml"
  adrs: "docs/decisions/0*.md"
  test_files: "tests/**/*.test.{ts,tsx}"
  rpc_functions: "docs/architecture/technical-inventory/db-functions.md"
  routes: "docs/architecture/technical-inventory/routes.md"
  hooks: "docs/architecture/technical-inventory/hooks.md"
  feature_registry: "features/registry.json"
---

# Template Capabilities

Everything Blueprint gives you out of the box. This is the comprehensive reference, organized by value dimension. Updated every time a new capability ships (via `/ship-feature`).

AI tools: use the `verification` paths in frontmatter to programmatically verify counts. When updating this doc, glob/grep the verification paths to get current numbers.

---

## 1. Authentication & Account Management

Complete auth flows, not just a login form.

- **Email/password flows:** sign up, login, forgot password, update password
- **Session management** via `proxy.ts` (Next.js 16 pattern): refreshes JWT on every request with zero database calls using `getClaims()`
- **Four Supabase client variants:** browser (client components), server (Server Components/Route Handlers), proxy (proxy.ts only), service (for logging RPCs)
- **Route protection:** `PUBLIC_ROUTES` array in proxy.ts; everything else requires authentication
- **Account management page** (`/account`): profile editing, avatar upload with WebP compression, email change with OTP verification, password change with 4-rule strength validation, active sessions list with remote logout, account deactivation with typed confirmation
- **User-friendly error messages:** maps Supabase auth error codes to clear, actionable text (login form, signup form, password reset)
- **Auth guards:** `requireAuth()` (JWT check), `requireActiveUser()` (deactivation check), `requireRole()` (role-based access)
- **Logout page** (`/logout`) with shared `performLogout()` helper
- Files: `lib/auth/`, `lib/supabase/`, `components/auth/`, `components/account/`, `app/(auth)/`

## 2. Multi-Tenant Database Architecture

Multi-tenancy built in from day one.

- **7 core tables** with `organization_id` scoping: organizations, profiles, app_settings, system_logs, audit_logs, analytics_events, integration_logs
- **Two-tier role system:** app-level (`profiles.app_role`: admin/standard) for platform-wide permissions + org-level (`profiles.org_role`: owner/admin/member) for organization-scoped access
- **Automatic org creation on signup:** `auto_create_profile` trigger creates organization + profile + owner role in a single transaction
- **Smart org naming:** `is_name_custom` flag; org name auto-updates with `first_name` until user manually sets one
- **Organization-scoped RLS:** every SELECT policy filters by `get_my_organization_id()`; one org can never see another's data
- **Role management RPC:** `update_member_role()` with owner-only escalation prevention, self-revocation guard, and last-owner guard
- Files: `supabase/migrations/`, `docs/database/supabase-foundation.md`

## 3. Database Infrastructure

Production-grade database setup.

- **Extensions:** `pg_trgm` (fuzzy search), `pg_stat_statements` (query monitoring), `index_advisor` + `hypopg` (index recommendations, guarded for local dev)
- **Audit fields on all tables:** `created_at`, `created_by`, `updated_at`, `updated_by`, `deleted_at`, `deleted_by` (exception: append-only logging tables)
- **Trigger functions (4 shipped):** `set_updated_at()`, `set_audit_user()`, `auto_create_profile()`, `protect_profile_fields()`
- **12 RPC functions:** profile CRUD, org management, role update, app settings CRUD, 4 logging RPCs (all with `SET search_path` injection prevention)
- **3 RLS helper functions:** `get_my_organization_id()`, `is_admin()`, `is_org_admin()`
- **Primary key strategy:** UUID by default, bigint GENERATED ALWAYS AS IDENTITY only for internal append-only tables
- **Soft deletes by default:** `deleted_at` timestamp, filtered in queries and RLS
- **FORCE ROW LEVEL SECURITY** on every table (even table owner obeys policies)
- **Global settings store:** `app_settings` table with `value_type` CHECK constraint, `is_public` flag for anonymous access, CRUD via RPCs
- Files: `supabase/migrations/`, `docs/architecture/technical-inventory/db-functions.md`, `docs/architecture/technical-inventory/triggers.md`

## 4. Storage

Avatar storage shipped; private bucket patterns documented.

- **`avatars` bucket:** public, 5MB limit, `image/*` MIME types, 4 RLS policies (SELECT/INSERT/UPDATE/DELETE with path-based ownership)
- **File path pattern:** `{user_id}/avatar.webp` (one file per user, upserted on upload)
- **Client utilities:** `uploadAvatar()`, `removeAvatar()`, `getAvatarPublicUrl()` in `lib/storage/avatars.ts`
- **Two-layer image optimization:** client-side WebP compression via `browser-image-compression` + server-side transforms via Supabase (Pro Plan+)
- **Storage standard:** bucket strategy (public/private), signed URLs for private files, resumable uploads (TUS) for large files, RLS patterns for `storage.objects` (see `agent-os/standards/supabase/storage-and-images.md`)
- Files: `supabase/migrations/20260316045508_avatar_storage.sql`, `lib/storage/avatars.ts`

## 5. Observability & Logging

DB-first logging (always-on baseline) + PostHog (opt-in complement).

- **4-table logging system:** `system_logs` (debug/error), `audit_logs` (compliance trail), `analytics_events` (product metrics), `integration_logs` (third-party API calls)
- **Server-side logging library** (`lib/logging/`): 7 functions (`logError`, `logWarn`, `logInfo`, `logDebug`, `logAudit`, `logAnalytics`, `logIntegration`)
- **Append-only audit tables:** once written, cannot be modified or deleted
- **PostHog observability layer** (`lib/observability/`): `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`. Activates only when env vars are set; app works fully without it (ADR-0022)
- **Environment gating:** observability OFF by default in localhost; toggle via `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true`. All events tagged with `environment` property
- **Error boundary** (`app/error.tsx`): catches unhandled React errors, reports via `reportError()`
- **DB-first philosophy (ADR-0020):** DB logging is the always-on baseline for all server-side operations. PostHog complements with session replay, funnels, and client-side tracking
- Files: `lib/logging/`, `lib/observability/`, `app/error.tsx`

## 6. Security Hardening

Production-grade security applied from the start.

- **FORCE ROW LEVEL SECURITY** on every table (even `postgres` role obeys policies)
- **INSERT/UPDATE policy parity:** every INSERT policy has a matching UPDATE policy to prevent privilege escalation
- **Role escalation prevention:** only owners can assign/revoke the owner role (ADR-0015, ADR-0016, superseded by ADR-0028)
- **Self-revocation guard:** admins/owners cannot revoke their own admin or owner role
- **Last-owner guard:** prevents orphaning an organization by removing its only owner
- **Service-role-only logging:** users cannot write to log tables directly; all logging goes through SECURITY DEFINER RPCs
- **OAuth redirect protection:** callback handler only redirects to allowed paths
- **Password validation (both sides):** same rules (8+ chars, uppercase, lowercase, digit) enforced in frontend forms and Supabase config
- **Input validation on all DB functions:** length limits, URL format checks, type validation, ILIKE wildcard escaping
- **`search_path` injection prevention:** all functions use `SET search_path = pg_temp, pg_catalog, public`
- **`protect_profile_fields()` trigger:** prevents users from modifying `email`, `app_role`, `org_role`, `organization_id`, `is_active` via direct PostgREST UPDATE
- Files: `supabase/migrations/`, `docs/database/supabase-foundation.md` (Sections 4-5)

## 7. UI & Design System

Consistent, theme-aware design system.

- **shadcn/ui component library** (New York style, legacy format): 27 primitives pre-installed (buttons, forms, dialogs, tables, cards, dropdowns, toasts, selects, and more). Verify: `components/ui/*.tsx`
- **Neutral palette by default:** achromatic grayscale HSL tokens, no brand colors baked in. Fork and replace values in `globals.css`
- **Semantic design tokens only:** `bg-background`, `text-foreground`, `border-border`. No hardcoded colors anywhere
- **Tailwind v4** with CSS-based configuration (no `tailwind.config.ts`; customization lives in `globals.css` via `@theme {}`)
- **System-aware dark mode** via `next-themes` with `defaultTheme="system"`
- **Blueprint-built components:**
  - `UserAvatar`: Radix Avatar with 5-level initials fallback cascade, no flash bug
  - `ErrorState`: reusable error display with icon, title, description, and retry action
  - `DataTable`: generic server-side-ready table with sub-components (`DataTablePagination`, `DataTableToolbar`, `DataTableSkeleton`), sorting, filtering, row selection, column visibility, and empty state (ADR-0023)
  - `AccountPageSkeleton`: loading skeleton for account settings page
  - Toast notifications via Sonner
- Files: `components/ui/`, `components/`, `app/globals.css`

## 8. Testing Foundation

Tests that run, not just a framework installed.

- **Vitest + React Testing Library** configured and passing
- **5 test files** covering: auth guards (JWT validation, deactivation checks), logging functions, RPC calls, avatar storage operations, utility functions. Verify: `tests/**/*.test.{ts,tsx}`
- **Test patterns** ready to extend: factory helpers, mocking strategy (mock external boundaries, not internal logic), colocated tests
- **Progressive testing strategy (ADR-0019):** P0 (unit, auth/payments) in Phase 1, P1 (integration) in Phase 2, P2 (E2E with Playwright) in Phase 3
- Files: `tests/unit/`, `vitest.config.ts`

## 9. Developer Experience

One command to start, many scripts to manage.

- **`pnpm dev:start`:** one command that checks Docker, starts Supabase, frees port 3000, and launches the dev server
- **18 pnpm scripts:** `dev`, `dev:start`, `build`, `start`, `lint`, `supabase:start`, `supabase:stop`, `supabase:status`, `supabase:reset`, `supabase:migration:new`, `supabase:migration:up`, `supabase:db:diff`, `supabase:db:push`, `supabase:db:lint`, `supabase:gen:types`, `test:unit`, `test:unit:watch`, `test:unit:coverage`
- **Test user seeding:** `admin@test.com` (admin/owner) and `member@test.com` (standard/member) auto-seeded on `supabase:reset`. Idempotent, data-preserving
- **Data-preserving restarts:** `pnpm dev:start` preserves existing local data (no implicit reset)
- **`.env.example` sync hook:** auto-syncs new env vars with `.env.local` via Claude Code hook
- **`proxy.ts` session pattern:** Next.js 16 pattern (replaces `middleware.ts`), refreshes session via `getClaims()` (JWT-only, no network call)
- **Type generation:** `pnpm supabase:gen:types` generates TypeScript types from local schema
- **squash-to-main workflow:** `scripts/squash-to-main.sh` automates migration squash + merge
- Files: `scripts/`, `package.json`, `proxy.ts`, `supabase/seed.sql`

## 10. Documentation System (DAC)

Documentation-as-Context designed for AI consumption.

- **`docs/index.yml`:** master manifest with priority, status, and tech classification for every doc file. AI tools check this first.
- **Technical inventory** (DRY Guard, 8 files): components, hooks, routes, utilities, db-functions, edge-functions, triggers, test-coverage-matrix. Check before creating new artifacts.
- **28 Architecture Decision Records:** immutable records of every architectural choice with context, alternatives, and consequences. Verify: `docs/decisions/0*.md`
- **Past/Present/Future system:** app-snapshot (present), ADRs (past), roadmap-ideas (future), CHANGELOG (timeline)
- **Feature docs** (`docs/features/`): per-feature documentation with auth flow, state transitions, domain rules
- **Domain rules and state transitions** (`docs/context/`): data dictionary stubs, domain rules, auth flow documentation
- **Operations SOPs** (`docs/operations-sop/`): local setup, deployment procedures
- **Design system docs** (`docs/design-system/`): 6 files covering ecosystem, tokens, upstream comparison, migration notes, brand setup, third-party registries
- Files: `docs/`, `docs/index.yml`

## 11. Coding Standards (agent-os)

Cross-project conventions that enforce consistency.

- **~130 standards** across 6 domains. Verify: `agent-os/standards/index.yml`
  - **database (~18):** audit fields, naming, migrations, soft deletes, primary keys, function security, triggers, pagination, validation
  - **frontend (~28):** accessibility, async UI states, forms, responsive design, SEO, state management, component patterns, dark mode, design-first workflow
  - **global (~35):** code quality, testing strategy, git workflow, error handling, logging, security, deployment, documentation structure
  - **integrations (~5):** observability environment, fintech, AI provider, Stripe, email
  - **react-query (~5):** mutation validation, optimistic updates, query key factory, request dedup, staletime tiers
  - **supabase (~20):** auth flow, RLS patterns, storage, Edge Functions, webhooks, type generation, session proxy
- **Declarative format:** rule first, BAD/GOOD examples, Rules section with cross-references
- Files: `agent-os/standards/`, `agent-os/standards/index.yml`

## 12. AI Developer Ecosystem

Comprehensive AI tooling for development, review, and operations.

- **25+ specialized agents** (`~/.claude/agents/`): builder, ui-builder, debugger, error-fixer, migrator, security-reviewer, code-reviewer, architecture-reviewer, and more. Registry: `~/.claude/agents/index.yml`
- **100+ skills** (`~/.claude/skills/`): planning pipeline, QA tools, code review, documentation sync, browser automation, PM integration, and more
- **Auto-triggered rules** (`~/.claude/rules/` + `.claude/rules/`): design-first workflow, protect pre-built code, logging enforcement, technical inventory sync, session health check
- **Hooks:** `.env.example` sync, pre-commit validation
- **Planning pipeline:** `/plan-product` to `/product-discovery` to `/intake-spec` to `/shape-spec` to `/audit-plan` to `/execute-plan`
- **QA tools:** `/generate-qa-tests` (E2E scripts), `/visual-qa` (5 viewports), `/web-qa` (Lighthouse), `/smoke-test` (critical paths), `/dogfood` (exploratory)
- **Browser automation:** agent-browser (headless E2E), claude --chrome (real session), Chrome DevTools MCP (debugging)
- **PM integration:** Linear (PKO workspace), bidirectional sync via `/sync-project-status`, retroactive ticket tracking
- Files: `~/.claude/agents/`, `~/.claude/skills/`, `~/.claude/rules/`, `.claude/rules/`

## 13. Feature Registry & Code Patterns

Modular feature system and established patterns.

- **Feature Registry** (`features/registry.json`): schema for installable feature modules with dependencies, file manifests, and install guides (ADR-0027)
- **Available feature modules:** social-auth (Google OAuth) — not in base template, install per fork. Registry designed for future features (email templates, Stripe, admin panel). See `features/README.md` and ADR-0027.
- **RPC-first pattern:** no `supabase.from()` from frontend; always through RPC functions or Edge Functions
- **Response shaping:** max 3 DTO tiers (Ref, Summary, Detail)
- **Form patterns:** client-side + server-side validation, shared Zod schema (planned), error display strategy
- **Error handling:** user-friendly messages for auth, loading/error/empty states for every async operation
- **Auth guards:** composable guards for JWT check, active user, role-based access
- **Feature flags:** client (`PostHogFeatureFlag`) + server (`isFeatureEnabled()`) via PostHog (opt-in)
- **6 React Query hooks:** `useProfile`, `useUpdateProfile`, `useUpdateOrganizationName`, `useAppSettings`, `usePublicAppSettings`, `useUpsertAppSetting` with proper cache invalidation, `CACHE_TIERS` stale-time presets (`lib/query-config.ts`), and query key factories (`lib/query-keys/`)
- **Path aliases:** always `@/` (never relative `../`)
- **Named exports:** all components use named exports (no `export default`)
- Files: `features/`, `lib/hooks/`, `lib/auth/`

## 14. Configuration & Infrastructure

Ready-to-use project configuration.

- **Supabase `config.toml`:** auth config (email confirmation disabled, 8-char password minimum, uppercase+lowercase+digit requirement), rate limits, storage buckets
- **Environment variables:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, PostHog (opt-in), observability toggle
- **`.env.example`:** template with all required and optional vars, auto-synced via hook
- **`next.config.ts`:** TypeScript strict config, App Router
- **TypeScript:** strict mode with `noUncheckedIndexedAccess`
- **ESLint:** configured with React Compiler lint rules (warn mode, ADR-0024)
- **`.mcp.json`:** shadcn MCP server for real-time component search across registries
- **`supabase/seed.sql`:** idempotent seed data with test users
- **Package manager:** pnpm with lockfile enforced
- Files: `supabase/config.toml`, `.env.example`, `next.config.ts`, `tsconfig.json`, `.eslintrc.json`, `.mcp.json`, `package.json`
