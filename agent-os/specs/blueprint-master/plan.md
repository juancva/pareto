---
TITLE: Blueprint Master Plan
AI_CONTEXT: Plan ejecutable con todas las fases del boilerplate Blueprint (Phases 0-8C). UI-first workflow (ADR-0026): backend first, then email, human QA, UI phases with design-first gates, then remaining features. Testing progresivo (Vitest Tier 1, E2E Tier 5, AI Testing Tier 6).
TECH: [nextjs, supabase, typescript]
---

# Blueprint Master Plan — Phases 0-8C

## Dependency Graph

```
Phase 0 (Dev Infra) ── BLOCKS ──> Phase 1A (Schema Foundation)
                                       |
                                       +──> Phase 1B (Vitest + Logging + Route Guards)
                                       |        |
                                       |        +──> Phase 1C (Essential UX)
                                       |        |        |
                                       |        |        +──> Phase 1D (Backend: Admin RPCs + Audit)
                                       |        |                 |
                                       |        |                 +──> Phase 2 (Email + Notifications)
                                       |        |                 |        |
                                       |        |                 |        +──> Phase 3 (Human QA: 0-1D + Email)
                                       |        |                 |                 |
                                       |        |                 |                 +──> Phase 3.5 (shadcn/ui Create/Presets Migration)
                                       |        |                 |                 |
                                       |        |                 |                 +──> Phase 4A (Account/Header UI)
                                       |        |                 |                 |
                                       |        |                 |                 +──> Phase 4B (Admin UI)
                                       |        |                 |                          |
                                       |        |                 +──> Phase 5A (Content Management)
                                       |        |                 +──> Phase 5B (UX Polish)
                                       |        |                 +──> Phase 5C (Data I/O)
                                       |        |                          |
                                       |        |                          +──> Phase 6A (Platform Infra)
                                       |        |                          +──> Phase 6B (Auth Extensions)
                                       |        |                          +──> Phase 6C (Communication)
                                       |        |                          +──> Phase 6D (UI Library)
                                       |        |                          +──> Phase 6E (Integrations)
                                       |        |                          +──> Phase 6F (E2E Testing)
                                       |        |                                    |
                                       |        |                                    +──> Phase 7A (Stripe)
                                       |        |                                    +──> Phase 7B (AI)
                                       |        |                                    +──> Phase 8C (AI Testing)
```

## Reorder Rationale (v3, 2026-03-28)

v3 restructure driven by UI-first decision (ADR-0026): backend RPCs built first, email foundational for real QA, human QA before any UI work, then design-first UI phases with mockup approval gates.

1. **Tier 1 (1B-1D):** Backend foundation: Vitest, logging, route guards, account UX, admin RPCs, audit helpers. No admin UI in 1D (backend only).
2. **Phase 2:** Email + Notifications: foundational for QA (password reset emails, welcome emails needed for real testing).
3. **Phase 3:** Human QA of everything built in 0-1D + email. First time testing as a real user.
4. **Tier 4 (4A-4B):** UI phases with design-first workflow: 4A reviews/improves existing account/header UI post-QA, 4B builds new admin UI from scratch with mockup approval.
5. **Tier 5 (5A-5C):** Features 70%+ apps need: files, search, data I/O, UX polish.
6. **Tier 6 (6A-6F):** Mature platform: invitations, background jobs, auth extensions, UI library, integrations, E2E testing.
7. **Tier 7-8 (7A-8C):** Stripe, AI features, AI-assisted testing.

Key changes from v2: 1D split (UI removed, backend only), Email moved before QA, QA + UI phases (3, 4A, 4B) inserted, former 2A-4C renumbered as 5A-8C.

---

## Phase 0 — Dev Infrastructure

> Status: completed | Branch: feat/infra-setup

```yaml
task_id: "0-1"
title: "Supabase Local Dev Setup"
agent: builder
layer: infrastructure
action: create
files:
  create:
    - supabase/config.toml
    - .env.local.example
depends_on: []
boundary_tier: always
context_refs:
  - CLAUDE.md (Supabase Local Development section)
verification: "supabase start sin errores; Studio en localhost:54323; Inbucket en localhost:54324"
standards:
  - global/code-quality
  - global/naming-conventions
```

```yaml
task_id: "0-2"
title: "Branch Strategy Setup"
agent: builder
layer: infrastructure
action: create
files:
  create:
    - docs/architecture/branch-strategy.md
depends_on: ["0-1"]
boundary_tier: always
context_refs:
  - CLAUDE.md (Branch Strategy section)
verification: "main, dev branches exist; feat/* branching from dev documented"
standards:
  - global/code-quality
```

```yaml
task_id: "0-3"
title: "Scripts + DX"
agent: builder
layer: infrastructure
action: modify
files:
  modify:
    - package.json
  create:
    - scripts/squash-to-main.sh
depends_on: ["0-1"]
boundary_tier: always
context_refs:
  - CLAUDE.md (Commands section)
verification: "pnpm supabase:start, pnpm supabase:reset, pnpm supabase:status, pnpm supabase:stop all work"
standards:
  - global/code-quality
  - global/naming-conventions
```

```yaml
task_id: "0-4"
title: "ADR + Merge"
agent: builder
layer: infrastructure
action: create
files:
  create:
    - docs/decisions/ADR-0001.md
    - docs/decisions/ADR-0002.md
    - docs/decisions/ADR-0003.md
depends_on: ["0-2", "0-3"]
boundary_tier: always
context_refs:
  - CLAUDE.md (Lifecycle Documentation section)
verification: "ADRs recorded; feat/infra-setup quality gates passed; ready to merge to dev"
standards:
  - global/code-quality
```

---

## Phase 1A — Schema Foundation

> Status: completed | Branch: feat/schema-foundation | Merge to: dev

```yaml
task_id: "1A-1"
title: "Multi-tenant + Core Tables Migration"
agent: migrator
layer: database
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_core_tables.sql
depends_on: ["0-4"]
boundary_tier: always
verification: "supabase db reset succeeds; 5 tables visible in Studio with correct columns and indexes"
standards:
  - database/audit-fields
  - database/naming-conventions
  - database/migration-safety
  - global/security-first
tdd: false
```

```yaml
task_id: "1A-2"
title: "Audit Trigger Functions"
agent: migrator
layer: database
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_audit_triggers.sql
depends_on: ["1A-1"]
boundary_tier: always
verification: "INSERT/UPDATE on profiles auto-populates audit fields; profile row auto-created after auth.users INSERT"
standards:
  - database/audit-fields
  - database/naming-conventions
  - database/migration-safety
tdd: false
```

```yaml
task_id: "1A-3"
title: "RLS Policies for Core Tables"
agent: supabase-specialist
layer: database
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_core_rls.sql
depends_on: ["1A-2"]
boundary_tier: always
verification: "Tenant A user cannot see tenant B data; admin can manage roles; INSERT/UPDATE parity verified"
standards:
  - supabase/rls-insert-update-parity
  - supabase/rls-silent-failures
  - database/audit-fields
  - global/security-first
tdd: false
```

```yaml
task_id: "1A-4"
title: "Seed Data"
agent: migrator
layer: database
action: modify
files:
  modify:
    - supabase/seed.sql
depends_on: ["1A-3"]
boundary_tier: always
verification: "supabase db reset produces usable dev environment; default tenant, roles, settings visible in Studio"
standards:
  - database/naming-conventions
tdd: false
```

```yaml
task_id: "1A-5"
title: "RPC Functions for Core Tables"
agent: supabase-specialist
layer: database
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_core_rpcs.sql
depends_on: ["1A-3"]
boundary_tier: always
verification: "get_my_profile(), update_my_profile(), get_app_settings(), upsert_app_setting(), get_tenant_members(), assign_role(), revoke_role() callable from Supabase client; RLS still applies"
standards:
  - supabase/rpc-first
  - database/audit-fields
  - database/naming-conventions
  - global/security-first
tdd: false
```

```yaml
task_id: "1A-6"
title: "TypeScript Types + React Query Hooks"
agent: builder
layer: full-stack
action: create
files:
  create:
    - lib/hooks/use-profile.ts
    - lib/hooks/use-app-settings.ts
  modify:
    - types/database.types.ts
    - package.json
depends_on: ["1A-5"]
boundary_tier: always
verification: "Hooks callable from components; types match schema; @tanstack/react-query installed and QueryClientProvider configured"
standards:
  - react-query/query-patterns
  - frontend/async-ui-states
  - global/naming-conventions
  - global/code-quality
tdd: false
```

---

## Phase 1B — Vitest + Logging + Route Guards

> Branch: feat/testing-logging | Merge to: dev

```yaml
task_id: "1B-1"
title: "Vitest Setup + Test Utilities"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - vitest.config.ts
    - vitest.setup.ts
    - tests/unit/.gitkeep
    - tests/utils/supabase-test-client.ts
  modify:
    - package.json
depends_on: ["1A-6"]
boundary_tier: always
verification: "pnpm test:unit runs (0 tests OK)"
standards:
  - global/code-quality
  - global/naming-conventions
tdd: false
```

> **📚 Production note (React Query test setup):** Always create test `QueryClient` with `retry: false, gcTime: 0`. Without `retry: false`, failed queries retry 3× by default and tests hang for several seconds. Without `gcTime: 0`, stale cache from previous tests leaks into the next. Reference: `agent-os/standards/react-query/query-patterns.md`.

```yaml
task_id: "1B-2"
title: "Four-Table Logging System"
agent: migrator
layer: database
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_logging_tables.sql
    - lib/logging/index.ts
    - lib/logging/types.ts
depends_on: ["1A-2"]
boundary_tier: always
verification: "logError(), logInfo(), logAudit(), logAnalytics(), logIntegration() work from server code; all 4 tables with correct indexes in Studio"
standards:
  - database/audit-fields
  - database/naming-conventions
  - database/migration-safety
  - global/code-quality
tdd: false
```

```yaml
task_id: "1B-3"
title: "Route Protection Advanced"
agent: nextjs-specialist
layer: backend
action: create
files:
  create:
    - lib/auth/guards.ts
    - lib/auth/types.ts
  modify:
    - proxy.ts
    - lib/supabase/proxy.ts
depends_on: ["1A-5"]
boundary_tier: always
context_refs:
  - CLAUDE.md (Session Management section)
verification: "Deactivated user redirected to /auth/login?reason=deactivated; requireRole('admin') works; returnUrl preserved through login"
standards:
  - global/security-first
  - global/code-quality
  - global/naming-conventions
tdd: false
```

> **📚 Production note (signOut + expired token):** `supabase.auth.signOut()` in auth-js v2 can silently skip internal `_removeSession()` when the refresh token is expired or the network fails. The session may remain in browser cookies. In Next.js (cookie-based session via `proxy.ts`): the logout Server Action or Route Handler must explicitly delete the `sb-*` cookie via `response.cookies.delete()` before redirecting — don't rely solely on `signOut()` to clean up server-side state. Test case: call logout with an expired token and verify the user cannot reach protected routes afterward.

```yaml
task_id: "1B-4"
title: "Unit Tests for Core RPCs + Logging + Routes"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/rpcs/core-rpcs.test.ts
    - tests/unit/logging/logging.test.ts
    - tests/unit/auth/route-guards.test.ts
depends_on: ["1B-1", "1B-2", "1B-3"]
boundary_tier: always
verification: "All tests pass: pnpm test:unit"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 1C — Essential User Experience

> Branch: feat/essential-ux | Merge to: dev

```yaml
task_id: "1C-1"
title: "Account Page"
agent: builder
layer: frontend
action: create
files:
  create:
    - app/account/page.tsx
    - app/account/layout.tsx
    - components/account/profile-form.tsx
    - components/account/password-form.tsx
    - components/account/email-change-form.tsx
    - components/account/sessions-list.tsx
    - components/account/danger-zone.tsx
depends_on: ["1A-6", "1B-3"]
boundary_tier: always
verification: "User can update profile, change password, view sessions, soft-delete account; audit actions recorded"
standards:
  - frontend/async-ui-states
  - frontend/component-composition
  - react-query/query-patterns
  - global/error-messages
  - global/code-quality
tdd: false
```

> **📚 Production notes (from medprosshare account management):**
>
> - **`getInitials()` fallback cascade:** Implement as `firstName + lastName` → `firstName[0..1]` → `lastName[0..1]` → `email[0]` → `"U"`. All inputs must be `.trim()`'d first — a name with leading spaces would produce a space as the initial.
> - **`sessionStorage` user-scoping:** Any state persisted to `sessionStorage` (saved form values, preferences, filter state) must include `_userId` in the stored object. On read, verify `stored._userId === currentUserId` and discard if different — `sessionStorage` survives logout within the same tab, so User A's data can leak to User B.
> - **Schema evolution in persisted data:** When the shape of a stored object evolves (new fields added), use shallow merge on read: `{ ...defaults, ...storedValue }`. Without this, new fields are `undefined` for users who already have data stored from a previous schema version.

```yaml
task_id: "1C-2"
title: "OAuth Google"
agent: supabase-specialist
layer: full-stack
action: create
files:
  create:
    - components/auth/oauth-button.tsx
    - app/auth/callback/route.ts
  modify:
    - components/auth/login-form.tsx
    - components/auth/sign-up-form.tsx
    - supabase/config.toml
depends_on: ["1A-2"]
boundary_tier: always
verification: "Google login creates profile; callback redirects correctly; OAuthButton reusable for other providers"
standards:
  - supabase/rpc-first
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "1C-4"
title: "Avatar Storage Setup"
agent: supabase-specialist
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_avatar_storage.sql
    - lib/storage/avatars.ts
  modify:
    - components/account/profile-form.tsx
depends_on: ["1C-1"]
boundary_tier: always
context_refs:
  - "medprosshare src/components/settings/profile-form.tsx — avatar upload/remove pattern (adapt to Next.js Server Components + Supabase Storage)"
  - "Path convention: avatars/{user_id}/{timestamp}.{ext}"
  - "RLS: owner-only write, public read"
  - "profiles.avatar_url column already exists"
  - "GOTCHA: Radix Avatar AvatarFallback timing bug when avatarUrl is null — bypass Radix entirely and render plain <div> with initials instead; use Radix only when URL exists"
  - "GOTCHA: Storage upload — always upsert: false to prevent accidental overwrite of different user's file"
  - "GOTCHA: getPublicUrl() returns { data: { publicUrl } } — publicUrl is never null if bucket is public; don't null-check data itself"
  - "GOTCHA: On avatar removal, set avatar_url: null in profiles only — do NOT delete the file from Storage (preserve history)"
  - "GOTCHA: After supabase.auth.updateUser() or RPC call, update local React state directly from the response — faster and more reliable than re-fetching profile"
  - "Create components/ui/user-avatar.tsx — domain component wrapping Radix Avatar with automatic fallback to initials div"
  - "Create lib/utils/initials.ts with getInitials(firstName, lastName, email) — fallback chain: first+last → first[0:2] → last[0:2] → email[0] → 'U'"
  - "GOTCHA (image compression): Compress to WebP before upload — maxWidthOrHeight: 1200, maxSizeMB: 1, quality: 0.85, useWebWorker: true (browser-image-compression). SVGs skip compression (vector format)."
  - "GOTCHA (File objects in form state): File objects from the browser's File API are not serializable and can be lost across re-renders when passed through react-hook-form or similar. Pattern: store the File in a module-level Map (file store) keyed by a UUID string; persist only the UUID in the form. Retrieve the File from the store at submit time."
  - "GOTCHA (Supabase Image Transforms): URL transforms (/render/image/) are a Pro-tier Supabase feature. They are NOT available in local dev (supabase start) — requests to the render endpoint return 404. Gate behind an env var (e.g. NEXT_PUBLIC_SUPABASE_IMAGE_TRANSFORMS=true) and always fall back to the plain public URL when transforms are unavailable."
verification: "Avatar upload/remove works; file appears in Supabase Storage; avatar_url updated in profiles; initials shown when no avatar; old avatar preserved in Storage on replace"
standards:
  - supabase/rpc-first
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "1C-3"
title: "Unit Tests for Phase 1C"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/account/profile-form.test.ts
    - tests/unit/auth/oauth.test.ts
    - tests/unit/storage/avatars.test.ts
depends_on: ["1B-1", "1C-1", "1C-2", "1C-4"]
boundary_tier: always
verification: "pnpm test:unit pass"
standards:
  - global/code-quality
tdd: true
```

### Context Notes for 1C-1 (Account Page)

**medprosshare reference patterns (adapt, don't copy UI):**

- `src/components/settings/profile-form.tsx` — avatar upload/remove, first/last name, Zod validation
- `src/components/settings/security-form.tsx` — password change (re-verify current), email change (2-step confirmation)
- `src/pages/portal/PortalAccount.tsx` — tab layout (Profile + Security)

**Improvements over medprosshare:**

- Use RPC for profile updates (`update_my_profile()` already exists) instead of direct table access
- Avatar URL in `profiles.avatar_url` column (already exists), not `auth.users.user_metadata`
- Add Zod validation via `react-hook-form` + shared schema
- Check `deactivated_at` — show "account suspended" state if deactivated
- Use Next.js Server Components where possible, Client Components for forms

**Avatar component pattern (from medprosshare — adapt for Next.js 16):**

- Create `components/ui/user-avatar.tsx` — domain component (not a shadcn/ui primitive, lives in `components/ui/` as a project-level shared component)
- Props: `avatarUrl: string | null`, `firstName?: string | null`, `lastName?: string | null`, `email?: string | null`, `size?: "sm" | "md" | "lg"`, `className?: string`
- When `avatarUrl` is null/undefined: render a plain `<div>` with initials and bg color — bypass Radix `<Avatar>` entirely (Radix `AvatarFallback` has a timing issue when no image URL is provided)
- When `avatarUrl` exists: render Radix `<Avatar>` + `<AvatarImage>` with `<AvatarFallback>` as safety net only
- Create `lib/utils/initials.ts` exporting `getInitials(firstName, lastName, email)` — used by `UserAvatar` and any other component needing initials

### Context Notes for 1B-3 (Route Protection)

- Check `deactivated_at` in `proxy.ts` — redirect deactivated users to `/auth/deactivated` page
- Reference: medprosshare `AuthContext.tsx` checks both `deactivated_at` and `deleted_at`
- Deactivated user can still see their own profile (for the suspended page), but not access app features

---

## Phase 1D — Backend: Admin RPCs + Audit

> Branch: feat/admin-audit | Merge to: dev
> Scope: Backend only. No UI in this phase (admin UI moved to Phase 4B, ADR-0026).

```yaml
task_id: "1D-2"
title: "Audit Trail TypeScript Helpers"
agent: builder
layer: backend
action: create
files:
  create:
    - lib/audit/types.ts
    - lib/audit/index.ts
  reuse:
    - lib/supabase/server.ts
    - lib/observability/index.ts
    - supabase/migrations/20260316032201_three_logging_tables.sql
depends_on: ["1B-2"]
boundary_tier: always
context_refs:
  - "log_audit_event() RPC already exists in migration 20260316032201. This task creates TS wrappers only, NO migration."
verification: "npx tsc --noEmit passes. logAuditEvent exported from lib/audit/index.ts. Fire-and-forget (never throws)."
standards:
  - global/code-quality
  - global/naming-conventions
  - database/audit-fields
tdd: false
```

```yaml
task_id: "1D-1a"
title: "Deactivation & Admin RPCs"
agent: builder
layer: backend
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_admin_rpcs.sql
  reuse:
    - supabase/migrations/20260315031949_core_tables.sql
    - supabase/migrations/20260316011550_core_rls.sql
depends_on: ["1B-3", "1B-2"]
boundary_tier: always
context_refs:
  - "CRITICAL: Profiles UPDATE trigger blocks is_active/deactivated_at changes. ALL RPCs touching these columns MUST be SECURITY DEFINER."
  - "is_admin() helper exists in core_rls.sql. Use it, don't re-implement."
  - "danger-zone.tsx calls supabase.rpc('deactivate_my_account') with 0 args."
verification: "supabase db reset exits 0. 4 RPCs callable (deactivate_my_account, deactivate_user, reactivate_user, get_admin_users). Non-admin deactivate_user raises exception."
standards:
  - supabase/rpc-first
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "1D-3"
title: "Unit Tests for Phase 1D"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/audit/audit-helpers.test.ts
    - tests/unit/admin/admin-rpcs.test.ts
depends_on: ["1D-2", "1D-1a"]
boundary_tier: always
context_refs:
  - "No E2E (Playwright not installed). Unit tests only."
verification: "pnpm test:unit passes. pnpm lint passes."
standards:
  - global/code-quality
tdd: true
```

---

## Phase 2 — Email + Notifications

> Branch: feat/email-notifications | Merge to: dev
> Why before QA: Password reset, welcome emails, and notification flows need email infrastructure to test properly.

```yaml
task_id: "2-1"
title: "Email Templates + Resend"
agent: email-specialist
layer: backend
action: create
files:
  create:
    - lib/email/index.ts
    - lib/email/templates/welcome.tsx
    - lib/email/templates/password-reset.tsx
    - lib/email/templates/email-change.tsx
    - lib/email/templates/admin-invite.tsx
    - lib/email/templates/payment-receipt.tsx
    - supabase/functions/send-email/index.ts
  modify:
    - package.json
depends_on: ["1A-6"]
boundary_tier: always
verification: "Test email sent via Edge Function; all 5 templates render without errors; dev preview at /dev/email-preview"
standards:
  - global/code-quality
  - global/security-first
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "2-2"
title: "Notifications (in-app + Realtime)"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_notifications.sql
    - lib/notifications/index.ts
    - lib/hooks/use-notifications.ts
    - components/notifications/notification-bell.tsx
    - components/notifications/notification-list.tsx
depends_on: ["1B-2"]
boundary_tier: always
verification: "Bell shows unread count; Realtime updates on new notification; mark-as-read works"
standards:
  - supabase/rpc-first
  - supabase/realtime-cleanup
  - react-query/query-patterns
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "2-4"
title: "Realtime App Settings"
agent: supabase-specialist
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_app_settings_broadcast.sql
    - lib/hooks/use-realtime-app-settings.ts
  modify:
    - lib/hooks/use-app-settings.ts
    - lib/query-keys/app-settings.ts
depends_on: ["1A-6"]
boundary_tier: always
context_refs:
  - "medprosshare src/hooks/useRealtimeAppSettings.ts — broadcast channel pattern for cache invalidation"
  - "medprosshare supabase/migrations/20260207053254_add_app_settings_broadcast_trigger.sql — DB trigger that sends broadcast event on UPDATE"
  - "Pattern: DB trigger → Supabase Realtime broadcast → frontend hook invalidates React Query cache"
  - "Use Supabase channel.on('broadcast', ...) not postgres_changes (broadcast is lighter for settings)"
verification: "Change app_setting in Studio → UI updates without refresh; no stale cache; channel cleanup on unmount"
standards:
  - supabase/realtime-cleanup
  - react-query/query-patterns
  - global/code-quality
tdd: false
```

```yaml
task_id: "2-3"
title: "Tests for Phase 2A"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/email/send-email.test.ts
    - tests/unit/notifications/notifications.test.ts
    - tests/e2e/notifications/notification-bell.spec.ts
depends_on: ["2-1", "2-2"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 3 — Human QA (Phases 0-1D + Email)

> Branch: N/A (QA session, no code changes expected) | Merge to: dev (if fixes needed)
> Prerequisite: Phase 2 complete. First time testing the app as a real user.

```yaml
task_id: "3-1"
title: "Human QA Session"
agent: manual
layer: qa
action: test
depends_on: ["1D-3", "2-3"]
boundary_tier: always
context_refs:
  - "QA checklist in ~/.claude/plans/wondrous-chasing-clover.md (Phase 3 section)"
  - "Use claude --chrome or manual browser. Set NEXT_PUBLIC_OBSERVABILITY_ENABLED=true during QA."
verification: "All auth flows tested (login, signup, forgot password, OAuth, logout). Account page sections tested (profile, password, email, sessions, danger zone). Email flows tested (welcome, password reset). Dark mode verified. Mobile 375px verified. All findings documented."
standards:
  - global/code-quality
```

```yaml
task_id: "3-2"
title: "Fix QA Findings"
agent: builder
layer: full-stack
action: modify
depends_on: ["3-1"]
boundary_tier: always
context_refs:
  - "Fix bugs and UX issues discovered in 3-1. Separate commits per area (auth, account, email)."
verification: "All critical/should-fix findings from 3-1 resolved. Re-test affected flows."
standards:
  - global/code-quality
  - frontend/async-ui-states
```

```yaml
task_id: "3-3"
title: "Client Testing Instructions"
agent: manual
layer: documentation
action: create
files:
  create:
    - docs/testing/client-testing-instructions-v1.md
depends_on: ["3-2"]
boundary_tier: always
context_refs:
  - "Use /client-testing-instructions skill to generate from QA findings."
verification: "Testing instructions document exists with checklist format."
```

---

## Phase 3.5 — Modernize shadcn/ui Design System (Legacy to Create/Presets)

> Branch: feat/shadcn-create-migration | From: dev
> Scope: Migrate shadcn/ui from legacy "new-york" HSL format to create/presets OKLCH format.
> Why now: 27 components = minimal migration cost. Phase 4A installs should use the new format.
> Default preset: b1Z5tkzpI (blue accent). Alternative: bIkeymG (neutral gray/black).

### Phase 3.5A: Deep Research (read-only)

```yaml
task_id: "3.5A-1"
title: "Research shadcn/ui March 2026 state-of-the-art and decode presets"
agent: researcher
layer: research
action: investigate
depends_on: []
verification: "Documented findings covering: both presets decoded, all 5 presets compared, font options, OKLCH migration path, init --preset on existing projects, March 2026 changelog, Tailwind v4 + OKLCH gotchas. Decision matrix with recommended values."
notes:
  - "Decode BOTH presets (b1Z5tkzpI and bIkeymG): exact config each encodes (style, base color, theme, fonts, icon library, radius)"
  - "Compare all 5 presets: Vega vs Nova vs Maia vs Lyra vs Mira. Document component code differences."
  - "Font options: what fonts in registry? Heading vs body? Best practice for boilerplate."
  - "OKLCH migration: what changes in globals.css? Breaking changes? Custom tokens need manual conversion?"
  - "init --preset on existing project: handles existing components? Overwrites or merges globals.css?"
  - "Verify preset codes are permanent (not session-based). If ephemeral, extract raw config as fallback."
  - "March 2026 changelog: new components, blocks, features since CLI v4?"
  - "Present decision matrix to user. GATE: user must confirm preset before 3.5B."
```

### Phase 3.5B: Migration Execution

```yaml
task_id: "3.5B-1"
title: "Backup custom CSS tokens and verify current build"
agent: builder
layer: infrastructure
action: verify
depends_on: ["3.5A-1"]
files:
  read:
    - app/globals.css
    - app/layout.tsx
    - components.json
verification: "Custom tokens documented (success, warning in both HSL values). pnpm build succeeds pre-migration."
notes:
  - "Save custom token values (HSL) for re-addition in OKLCH"
  - "Run pnpm build to establish baseline"
```

```yaml
task_id: "3.5B-2"
title: "Run shadcn init with user-confirmed preset"
agent: builder
layer: infrastructure
action: modify
depends_on: ["3.5B-1"]
files:
  modify:
    - components.json
    - app/globals.css
    - app/layout.tsx
    - components/ui/*.tsx
    - package.json
    - pnpm-lock.yaml
verification: "components.json shows new style format. globals.css uses OKLCH. All 27 components rewritten."
notes:
  - "Before running init: git stash or commit current state (rollback checkpoint)"
  - "Command: pnpm dlx shadcn@latest init --preset [USER_CHOSEN_PRESET] --template next --force"
  - "If init --preset doesn't support existing projects, fallback: (1) backup components.json + globals.css, (2) delete components.json, (3) run shadcn init --preset X, (4) re-add all 27 components with --overwrite"
  - "After init, may need: pnpm dlx shadcn@latest add [all-27-names] --overwrite"
```

```yaml
task_id: "3.5B-3"
title: "Restore custom semantic tokens in OKLCH format"
agent: builder
layer: frontend
action: modify
depends_on: ["3.5B-2"]
files:
  modify:
    - app/globals.css
verification: "Custom tokens (success, warning, success-foreground, warning-foreground) present in both :root and .dark, converted to OKLCH. @theme {} block updated from hsl() to oklch() wrappers."
notes:
  - "Convert HSL values to OKLCH equivalents"
  - "Preserve both light and dark theme variants"
  - "Also update @theme {} block: change all hsl(var(--X)) to oklch(var(--X)) to match new format"
  - "Restore any chart color overrides if they existed"
  - "PARALLEL with 3.5B-4"
```

```yaml
task_id: "3.5B-4"
title: "Clean up duplicate Radix packages"
agent: builder
layer: infrastructure
action: modify
depends_on: ["3.5B-2"]
files:
  modify:
    - package.json
    - pnpm-lock.yaml
verification: "No duplicate @radix-ui/* packages alongside radix-ui monorepo. pnpm install clean."
notes:
  - "Check if individual @radix-ui/* packages still needed or if radix-ui monorepo covers them"
  - "Run: pnpm dlx shadcn@latest migrate radix (migrates to unified package if needed)"
  - "PARALLEL with 3.5B-3"
```

```yaml
task_id: "3.5B-5"
title: "Full verification: build, render, dark mode, auth pages"
agent: builder
layer: frontend
action: verify
depends_on: ["3.5B-3", "3.5B-4"]
verification: "pnpm build succeeds. npx tsc --noEmit clean. All auth pages render. Dark mode works. Custom tokens render correctly. components/ui/button.tsx uses new spacing/structure."
```

### Phase 3.5C: Documentation and Knowledge Update

```yaml
task_id: "3.5C-1"
title: "Update all documentation, memory, and record ADR"
agent: doc-manager
layer: documentation
action: modify
depends_on: ["3.5B-5"]
files:
  modify:
    - CLAUDE.md
    - docs/design-system/shadcn-ecosystem.md
    - docs/product/app-snapshot.md
    - docs/product/template-capabilities.md
    - memory/shadcn-ui-evolution.md
    - memory/MEMORY.md
  create:
    - docs/decisions/0037-shadcn-create-preset-migration.md
verification: "All docs reflect new design system state. No stale references to new-york style or HSL. ADR documents chosen preset, OKLCH migration, font decisions. Memory updated."
```

---

## Phase 4A — Account/Header UI (Design-First Review)

> Branch: feat/account-header-ui | Merge to: dev
> Scope: Improve existing account, profile, auth, and header UI based on Phase 3 QA findings.
> Design-first: Run /find-ui-components + mockup approval before implementation (ADR-0026).

```yaml
task_id: "4A-1"
title: "Design Research: Account + Header Components"
agent: ui-component-researcher
layer: frontend
action: research
depends_on: ["3-2"]
boundary_tier: always
context_refs:
  - "Review existing components in components/account/, components/auth/, components/auth-button.tsx"
  - "Check shadcn/ui, Supabase UI for better alternatives to current implementations"
  - "Standard: agent-os/standards/frontend/design-first-workflow.md"
verification: "Component research report with recommendations for each area (header/nav, account layout, auth forms)."
notes:
  - "VERIFIED (2026-03-29): sidebar-07 block confirmed available via `pnpm dlx shadcn@latest add sidebar-07`. Installs 7 reference files + sidebar primitive + breadcrumb + collapsible + use-mobile hook."
  - "VERIFIED (2026-03-29): current-user-avatar from Supabase UI does NOT exist in registry (URL 404). Fallback: use shadcn/ui Avatar (already installed) + manual Supabase session wiring."
  - "VERIFIED (2026-03-29): Account Settings page needs 0 new installs (Tabs + Card + Separator already installed)."
  - "VERIFIED (2026-03-29): All 27 shadcn/ui primitives confirmed installed. Additional ones available: select, switch, table, textarea, popover, sonner, pagination, alert-dialog, alert, calendar, checkbox, command."
  - "sidebar-07 is a reference block with hardcoded demo data. Extract patterns into custom app shell during implementation. Do NOT ship demo page directly."
standards:
  - frontend/design-first-workflow
  - frontend/platform-first-ui
```

```yaml
task_id: "4A-2"
title: "Mockup + Approval: Account/Header Redesign"
agent: ui-builder
layer: frontend
action: design
depends_on: ["4A-1"]
boundary_tier: always
context_refs:
  - "Present box-drawing mockups for: header/nav, account page layout, auth form improvements"
  - "GATE: Wait for human approval before implementation"
verification: "Human approved mockups for all areas."
standards:
  - frontend/design-first-workflow
```

```yaml
task_id: "4A-3"
title: "Implement Account/Header UI Improvements"
agent: ui-builder
layer: frontend
action: modify
files:
  modify:
    - components/auth-button.tsx
    - app/account/page.tsx
    - components/account/profile-form.tsx
    - components/account/password-form.tsx
    - components/account/email-change-form.tsx
    - components/account/sessions-list.tsx
    - components/account/danger-zone.tsx
    - app/protected/layout.tsx
depends_on: ["4A-2"]
boundary_tier: always
verification: "UI matches approved mockups. Semantic tokens only. A11y passes. Dark mode correct."
notes:
  - "Install order matters: sidebar primitive MUST precede sidebar-07 block (dependency). breadcrumb is independent."
  - "Supabase UI current-user-avatar unavailable. Build auth-aware avatar wrapper using shadcn/ui Avatar + getClaims() session data."
  - "Verify Avatar fallback behavior with email-only accounts (no display_name, no avatar_url) during implementation."
standards:
  - frontend/design-first-workflow
  - frontend/platform-first-ui
  - frontend/tailwind-design-tokens
  - frontend/accessibility-baseline
  - frontend/responsive-design
```

```yaml
task_id: "4A-4"
title: "Role-Based Redirect Post-Login"
agent: builder
layer: full-stack
action: create
files:
  create:
    - lib/auth/get-authenticated-route.ts
  modify:
    - components/login-form.tsx
    - lib/supabase/proxy.ts
depends_on: ["4A-3"]
boundary_tier: always
verification: "Standard user redirects to /account after login; admin redirects to /admin-portal; utility function getAuthenticatedUserRoute(role) tested"
notes:
  - "Reference: medprosshare auth-routing.ts"
  - "Consumes user role from JWT claims (getClaims)"
  - "Default route configurable per fork"
standards:
  - global/security-first
  - global/code-quality
  - supabase/auth-flow
tdd: true
```

---

## Phase 4B — Admin UI (Design-First, New)

> Branch: feat/admin-ui | Merge to: dev
> Scope: Build admin portal UI from scratch. Wired to RPCs from Phase 1D.
> Design-first: Full workflow required (ADR-0026). No code before mockup approval.

```yaml
task_id: "4B-1"
title: "Design Research: Admin Portal Components"
agent: ui-component-researcher
layer: frontend
action: research
depends_on: ["1D-1a", "3-2"]
boundary_tier: always
context_refs:
  - "RPCs available: get_admin_users(), deactivate_user(), reactivate_user()"
  - "Pages needed: admin layout, user management, settings, audit logs"
  - "Check shadcn/ui data-table, Supabase UI blocks"
verification: "Component research report for admin portal (data tables, forms, log viewers)."
standards:
  - frontend/design-first-workflow
  - frontend/platform-first-ui
```

```yaml
task_id: "4B-2"
title: "Mockup + Approval: Admin Portal"
agent: ui-builder
layer: frontend
action: design
depends_on: ["7B-1"]
boundary_tier: always
context_refs:
  - "Present box-drawing mockups for: admin layout, user table, settings form, log viewer"
  - "GATE: Wait for human approval before implementation"
verification: "Human approved mockups for all admin pages."
standards:
  - frontend/design-first-workflow
```

```yaml
task_id: "4B-3"
title: "Implement Admin Portal UI"
agent: ui-builder
layer: full-stack
action: create
files:
  create:
    - app/admin/layout.tsx
    - app/admin/page.tsx
    - app/admin/users/page.tsx
    - app/admin/settings/page.tsx
    - app/admin/logs/page.tsx
    - components/admin/user-table.tsx
    - components/admin/settings-form.tsx
    - components/admin/log-viewer.tsx
    - lib/hooks/use-admin-users.ts
    - lib/hooks/use-admin-audit-logs.ts
    - lib/query-keys/admin.ts
depends_on: ["4B-2"]
boundary_tier: always
context_refs:
  - "Wire to RPCs from 1D-1a: get_admin_users, deactivate_user, reactivate_user"
  - "Admin role guard: requireRole('admin') or is_admin() check"
verification: "Admin sees portal; non-admin gets 403; CRUD users, view logs. UI matches approved mockups."
standards:
  - supabase/rpc-first
  - frontend/async-ui-states
  - frontend/design-first-workflow
  - react-query/query-patterns
  - global/security-first
  - global/code-quality
```

```yaml
task_id: "4B-4"
title: "Tests for Admin UI"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/admin/admin-hooks.test.ts
depends_on: ["4B-3"]
boundary_tier: always
verification: "pnpm test:unit passes."
standards:
  - global/code-quality
tdd: true
```

---

## Phase 5A — Content Management

> Branch: feat/content-management | Merge to: dev

```yaml
task_id: "5A-1"
title: "File Uploads (Supabase Storage)"
agent: builder
layer: full-stack
action: create
files:
  create:
    - lib/storage/index.ts
    - lib/storage/types.ts
    - supabase/migrations/YYYYMMDDHHMMSS_storage_buckets.sql
    - components/file-upload/dropzone.tsx
    - components/file-upload/file-list.tsx
depends_on: ["1A-3", "1C-1"]
boundary_tier: always
verification: "Upload, view, delete file; avatar upload works on account page; storage RLS prevents cross-user access"
standards:
  - supabase/rpc-first
  - frontend/async-ui-states
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "5A-2"
title: "Image Optimization"
agent: builder
layer: full-stack
action: create
files:
  create:
    - lib/storage/image.ts
    - components/optimized-image.tsx
depends_on: ["5A-1"]
boundary_tier: always
verification: "getOptimizedUrl returns Supabase Transformation URL; OptimizedImage component with srcset renders"
standards:
  - global/code-quality
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "5A-3"
title: "Search (Postgres FTS)"
agent: supabase-specialist
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_search_fts.sql
    - components/search/search-input.tsx
    - components/search/search-results.tsx
depends_on: ["1A-6"]
boundary_tier: always
verification: "search_records RPC returns results; GIN indexes in place; debounced input; cmd+K shortcut works"
standards:
  - supabase/rpc-first
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "5A-4"
title: "Tests for Phase 2B"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/storage/upload.test.ts
    - tests/unit/search/search.test.ts
    - tests/e2e/uploads/file-upload.spec.ts
    - tests/e2e/search/search.spec.ts
depends_on: ["5A-1", "5A-2", "5A-3"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 5B — UX Polish

> Branch: feat/ux-polish | Merge to: dev

```yaml
task_id: "5B-1"
title: "Onboarding Wizard"
agent: ui-builder
layer: frontend
action: create
files:
  create:
    - components/onboarding/step-wizard.tsx
    - components/onboarding/onboarding-flow.tsx
depends_on: ["1C-1"]
boundary_tier: always
verification: "Multi-step wizard shows on first login; progress persisted in profiles.onboarding_completed_at; skip option works"
notes:
  - "Include a Brand Setup step: primary color picker (updates --primary and related tokens in globals.css), font selection (default Geist Sans, options for Inter/System/custom), app name, logo upload"
  - "Design system tokens to expose: --primary, --primary-foreground, --accent, --accent-foreground, --radius, font-family"
  - "Generate a live preview of the selected palette during onboarding"
standards:
  - frontend/component-composition
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "5B-2"
title: "Auth UI Popup/Modal"
agent: ui-builder
layer: frontend
action: create
files:
  create:
    - components/auth/auth-dialog.tsx
  modify:
    - components/auth/login-form.tsx
    - components/auth/sign-up-form.tsx
depends_on: ["1C-2"]
boundary_tier: always
verification: "Dialog mode and page mode both work; onSuccess callback fires in dialog mode"
standards:
  - frontend/component-composition
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "5B-3"
title: "Two-Panel Auth Layout"
agent: ui-builder
layer: frontend
action: create
files:
  create:
    - app/(auth)/layout-split.tsx
  modify:
    - app/(auth)/layout.tsx
depends_on: ["1C-2"]
boundary_tier: always
verification: "Split-screen layout: cover image/branding on left, form on right. Falls back to centered card on mobile (<md). Forks customize left panel."
notes:
  - "Reference: medprosshare login/signup layout"
  - "Left panel: gradient bg with centered branding (logo, tagline, testimonial slot). Right panel: existing auth form."
  - "Mobile: left panel hidden, right panel full-width (current behavior preserved)"
standards:
  - frontend/design-first-workflow
  - frontend/responsive-design-patterns
  - frontend/tailwind-design-tokens
  - global/code-quality
tdd: false
```

```yaml
task_id: "5B-4"
title: "Cookie Consent Banner"
agent: builder
layer: frontend
action: create
files:
  create:
    - components/cookie-consent/cookie-banner.tsx
    - lib/cookie-consent/index.ts
  modify:
    - app/layout.tsx
depends_on: []
boundary_tier: always
verification: "Banner shows on first visit; accept/reject persisted in localStorage; PostHog only initializes after consent"
standards:
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "5B-4"
title: "Legal Pages (Privacy Policy + Terms of Service)"
agent: builder
layer: full-stack
action: create
files:
  create:
    - app/(public)/legal/privacy/page.tsx
    - app/(public)/legal/terms/page.tsx
    - components/legal/legal-page-shell.tsx
    - components/admin/legal-editor.tsx
    - lib/legal/sanitize-html.ts
    - lib/hooks/use-legal-content.ts
  modify:
    - supabase/seed.sql
depends_on: ["1A-4", "1D-1"]
boundary_tier: always
context_refs:
  - "app_settings table (key-value store, already exists from Phase 1A) — store legal content as keys: privacy_policy_content, terms_of_service_content"
  - "No new migration needed: app_settings already handles arbitrary text values via its value column"
  - "Public pages are Server Components — fetch content server-side via get_app_settings() RPC, no client-side loading state"
  - "Admin editor lives inside admin portal (Phase 1D) — add a Legal section/tab there"
  - "medprosshare lib/legal-html.ts — 3-layer sanitization: (1) detect if input is HTML or plain text, (2) normalize line breaks to <p>/<br>, (3) DOMPurify with conservative allowlist"
  - "SECURITY: Always sanitize on render, never trust DB content directly. DOMPurify ALLOWED_TAGS: [h1, h2, h3, p, br, strong, em, u, a, ul, ol, li]. ALLOWED_ATTR: [href, target, rel, title]"
  - "SECURITY: Admin-only write — gate upsert_app_setting() behind admin role check in the Route Handler or Server Action"
  - "Realtime: NOT needed for public pages (Server Component fetch is sufficient). Admin editor can use optimistic update locally"
  - "Seed default placeholder content for both keys in supabase/seed.sql so pages render on fresh install"
  - "Link /legal/privacy and /legal/terms in: cookie consent banner footer + sign-up form ('By signing up you agree to our Terms...')"
verification: >
  /legal/privacy and /legal/terms render server-side with sanitized content from app_settings;
  admin can edit content via admin portal legal section;
  seed provides default content on fresh install;
  links from cookie banner and sign-up form navigate correctly
standards:
  - global/security-first
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

---

## Phase 5C — Data I/O

> Branch: feat/data-io | Merge to: dev

```yaml
task_id: "5C-1"
title: "Data Export (CSV + PDF)"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/functions/export-data/index.ts
    - components/data-export/export-button.tsx
depends_on: ["1D-1"]
boundary_tier: always
verification: "CSV streamed from Edge Function; PDF generated; export button triggers download"
standards:
  - global/security-first
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "5C-2"
title: "CSV Import"
agent: builder
layer: frontend
action: create
files:
  create:
    - components/data-import/import-wizard.tsx
  modify:
    - package.json
depends_on: ["5C-1"]
boundary_tier: always
verification: "Upload CSV, preview columns, validate, import; error report shown for invalid rows"
standards:
  - frontend/component-composition
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "5C-3"
title: "Rich Text Editor (Tiptap)"
agent: ui-builder
layer: frontend
action: create
files:
  create:
    - components/rich-text/editor.tsx
    - components/rich-text/viewer.tsx
  modify:
    - package.json
depends_on: []
boundary_tier: always
verification: "Tiptap editor renders with toolbar; viewer renders stored JSON correctly"
standards:
  - frontend/component-composition
  - global/code-quality
tdd: false
```

```yaml
task_id: "5C-4"
title: "Tests for Phase 2D"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/export/export.test.ts
    - tests/unit/import/csv-import.test.ts
depends_on: ["5C-1", "5C-2", "5C-3"]
boundary_tier: always
verification: "pnpm test:unit pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 6A — Platform Infrastructure

> Branch: feat/platform-infra | Merge to: dev

```yaml
task_id: "6A-1"
title: "Invitation System"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_invitations.sql
    - app/invite/[token]/page.tsx
depends_on: ["2-1", "1A-6"]
boundary_tier: always
verification: "Admin creates invitation; email sent; token page accepts invite; role auto-assigned; revoke/resend work"
standards:
  - supabase/rpc-first
  - global/security-first
  - database/audit-fields
  - global/code-quality
tdd: false
```

```yaml
task_id: "6A-2"
title: "Background Jobs (pg_cron + Queues)"
agent: supabase-specialist
layer: database
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_background_jobs.sql
    - lib/jobs/index.ts
depends_on: ["1B-2"]
boundary_tier: always
verification: "pg_cron enabled; job_runs table exists; temp cleanup job scheduled; enqueueJob/getJobStatus work"
standards:
  - database/migration-safety
  - global/code-quality
tdd: false
```

```yaml
task_id: "6A-3"
title: "Webhooks Outgoing"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_webhooks.sql
    - lib/webhooks/index.ts
depends_on: ["6A-2"]
boundary_tier: always
verification: "User-configurable endpoints; HMAC signature verified by recipient; retry with backoff; delivery logs populated"
standards:
  - global/security-first
  - database/audit-fields
  - global/code-quality
tdd: false
```

```yaml
task_id: "6A-4"
title: "Dynamic Navigation from DB"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_nav_items.sql
    - components/navigation/dynamic-nav.tsx
    - lib/hooks/use-navigation.ts
depends_on: ["1D-1"]
boundary_tier: always
verification: "nav_items table; admin-configurable menus; DynamicNav renders from DB"
standards:
  - supabase/rpc-first
  - react-query/query-patterns
  - global/code-quality
tdd: false
```

```yaml
task_id: "6A-5"
title: "Tests for Phase 3A"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/invitations/invitation.test.ts
    - tests/unit/jobs/jobs.test.ts
    - tests/unit/webhooks/webhook-delivery.test.ts
    - tests/e2e/invitations/invitation-flow.spec.ts
depends_on: ["6A-1", "6A-2", "6A-3", "6A-4"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 6B — Auth Extensions

> Branch: feat/auth-extensions | Merge to: dev

```yaml
task_id: "6B-1"
title: "OAuth Apple"
agent: supabase-specialist
layer: full-stack
action: modify
files:
  modify:
    - supabase/config.toml
    - components/auth/oauth-button.tsx
depends_on: ["1C-2"]
boundary_tier: always
verification: "Apple OAuth available in login/signup; extends existing OAuthButton pattern"
standards:
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "6B-2"
title: "Auth Enhancements (Magic Link)"
agent: supabase-specialist
layer: full-stack
action: modify
files:
  modify:
    - components/auth/login-form.tsx
depends_on: ["1C-2"]
boundary_tier: always
verification: "Magic link option in login form; signInWithOtp sends email; user logs in via link"
standards:
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "6B-3"
title: "GitHub OAuth"
agent: supabase-specialist
layer: full-stack
action: modify
files:
  modify:
    - supabase/config.toml
    - components/auth/oauth-button.tsx
depends_on: ["1C-2"]
boundary_tier: always
verification: "GitHub OAuth available in login/signup; extends existing OAuthButton pattern"
standards:
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "6B-4"
title: "Impersonation"
agent: supabase-specialist
layer: full-stack
action: create
files:
  create:
    - lib/auth/impersonate.ts
    - components/impersonation-banner.tsx
depends_on: ["1D-1"]
boundary_tier: ask_first
verification: "Admin can start/stop impersonation; yellow banner visible; audit trail records impersonation; RLS sees impersonated user"
standards:
  - global/security-first
  - database/audit-fields
  - global/code-quality
tdd: true
```

```yaml
task_id: "6B-5"
title: "Session Deactivation (Real-time + Polling)"
agent: builder
layer: full-stack
action: create
files:
  create:
    - lib/auth/session-monitor.ts
    - hooks/use-session-monitor.ts
  modify:
    - components/providers/query-provider.tsx
depends_on: ["6B-1"]
boundary_tier: always
verification: "When admin deactivates user via RPC, user is kicked out within 10s. Supabase Realtime on profiles.is_active fires instantly. Polling fallback every 10s. visibilitychange re-check on tab focus."
notes:
  - "Reference: medprosshare AuthContext.tsx triple-layer pattern"
  - "Layer 1: Supabase Realtime subscription on profiles.is_active"
  - "Layer 2: Polling fallback every 10s (for when Realtime is unavailable)"
  - "Layer 3: visibilitychange event re-checks on tab focus"
standards:
  - global/security-first
  - supabase/realtime-cleanup
  - global/code-quality
tdd: true
```

```yaml
task_id: "6B-6"
title: "Tests for Phase 6B"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/impersonation/impersonate.test.ts
    - tests/e2e/auth/oauth-apple.spec.ts
    - tests/e2e/auth/magic-link.spec.ts
depends_on: ["6B-1", "6B-2", "6B-3", "6B-4"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

> **📚 Production notes (auth edge cases to cover in tests):**
>
> - **Double-logout:** Call `signOut()` twice in rapid succession — must not throw or leave broken session state.
> - **Password reset — user enumeration prevention:** The forgot-password endpoint must return the exact same success response (`"Check Your Email"`) for both registered and unregistered emails. A different response reveals whether an account exists. Verify with a non-existent email.
> - **Password reset link reuse:** Clicking a reset link a second time after the password has been updated must show a clear error (expired/invalid token), not a silent failure or redirect to a blank update-password page.

---

## Phase 6C — Communication Features

> Branch: feat/communication | Merge to: dev

```yaml
task_id: "6C-1"
title: "Chat (Supabase Realtime)"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_chat.sql
    - components/chat/conversation-list.tsx
    - components/chat/message-thread.tsx
    - components/chat/message-input.tsx
    - lib/hooks/use-chat.ts
depends_on: ["2-2"]
boundary_tier: always
verification: "Real-time messages in conversation; typing indicators; Supabase UI Chat block used if available"
standards:
  - supabase/rpc-first
  - supabase/realtime-cleanup
  - react-query/query-patterns
  - global/code-quality
tdd: false
```

```yaml
task_id: "6C-2"
title: "Comments/Threads"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_comments.sql
    - components/comments/comment-thread.tsx
    - components/comments/comment-input.tsx
    - lib/hooks/use-comments.ts
depends_on: ["6C-1"]
boundary_tier: always
verification: "Nested comments with parent_id; Realtime updates; likes work"
standards:
  - supabase/rpc-first
  - supabase/realtime-cleanup
  - react-query/query-patterns
  - global/code-quality
tdd: false
```

```yaml
task_id: "6C-3"
title: "i18n (next-intl)"
agent: nextjs-specialist
layer: frontend
action: create
files:
  create:
    - i18n.ts
    - middleware.ts
    - messages/en.json
    - messages/es.json
  modify:
    - package.json
    - app/layout.tsx
depends_on: []
boundary_tier: ask_first
verification: "/en/dashboard and /es/dashboard both work; locale switcher changes language"
standards:
  - global/code-quality
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "6C-4"
title: "Tests for Phase 3C"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/chat/chat.test.ts
    - tests/e2e/chat/chat.spec.ts
depends_on: ["6C-1", "6C-2", "6C-3"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 6D — UI Library + Widgets

> Branch: feat/ui-library | Merge to: dev

```yaml
task_id: "6D-1"
title: "Marketing Blocks Library"
agent: ui-builder
layer: frontend
action: create
files:
  create:
    - components/marketing/hero-section.tsx
    - components/marketing/pricing-section.tsx
    - components/marketing/features-section.tsx
    - components/marketing/cta-section.tsx
    - components/marketing/testimonials-section.tsx
    - components/marketing/faq-section.tsx
depends_on: []
boundary_tier: always
verification: "All blocks render correctly; responsive; use semantic tokens"
standards:
  - frontend/component-composition
  - global/code-quality
tdd: false
```

```yaml
task_id: "6D-2"
title: "Dashboard Widgets"
agent: ui-builder
layer: frontend
action: create
files:
  create:
    - components/dashboard/metric-card.tsx
    - components/dashboard/chart-wrapper.tsx
    - components/dashboard/progress-bar.tsx
    - components/dashboard/activity-feed.tsx
  modify:
    - package.json
depends_on: []
boundary_tier: always
verification: "Recharts charts render; metric cards show with loading/error/empty states; activity feed paginated"
standards:
  - frontend/async-ui-states
  - frontend/component-composition
  - global/code-quality
tdd: false
```

```yaml
task_id: "6D-3"
title: "Calendar/Scheduling"
agent: ui-builder
layer: frontend
action: create
files:
  create:
    - components/calendar/calendar-view.tsx
    - components/calendar/event-form.tsx
  modify:
    - package.json
depends_on: []
boundary_tier: always
verification: "Calendar views render; event creation; Cal.com embed option available"
standards:
  - frontend/component-composition
  - global/code-quality
tdd: false
```

```yaml
task_id: "6D-4"
title: "Form Builder"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_form_builder.sql
    - components/form-builder/form-designer.tsx
    - components/form-builder/form-renderer.tsx
    - lib/hooks/use-form-builder.ts
depends_on: []
boundary_tier: ask_first
verification: "JSON-config forms; drag-and-drop field ordering; form responses collected"
standards:
  - frontend/component-composition
  - supabase/rpc-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "6D-5"
title: "Drag and Drop Patterns"
agent: ui-builder
layer: frontend
action: create
files:
  create:
    - components/sortable/sortable-list.tsx
    - components/sortable/sortable-item.tsx
  modify:
    - package.json
depends_on: []
boundary_tier: always
verification: "@dnd-kit installed; SortableList wrapper works; touch support"
standards:
  - frontend/component-composition
  - global/code-quality
tdd: false
```

```yaml
task_id: "6D-6"
title: "Reviews + Ratings"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_reviews.sql
    - components/reviews/star-rating.tsx
    - components/reviews/review-list.tsx
    - lib/hooks/use-reviews.ts
depends_on: ["1A-6"]
boundary_tier: always
verification: "Star rating component; reviews list with pagination; RLS: own reviews only editable"
standards:
  - supabase/rpc-first
  - react-query/query-patterns
  - global/code-quality
tdd: false
```

```yaml
task_id: "6D-7"
title: "Address Autocomplete"
agent: builder
layer: frontend
action: create
files:
  create:
    - components/address/address-input.tsx
    - lib/address/index.ts
depends_on: []
boundary_tier: ask_first
verification: "Address autocomplete works with Google Places or Mapbox; geolocation fallback"
standards:
  - global/code-quality
tdd: false
```

---

## Phase 6E — Integrations

> Branch: feat/integrations | Merge to: dev

```yaml
task_id: "6E-1"
title: "API Keys Management"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_api_keys.sql
    - components/api-keys/api-key-list.tsx
    - components/api-keys/create-key-dialog.tsx
    - lib/hooks/use-api-keys.ts
depends_on: ["1D-1"]
boundary_tier: always
verification: "Key shown once on creation; hashed in DB; scope-based access; usage tracked"
standards:
  - global/security-first
  - supabase/rpc-first
  - global/code-quality
tdd: true
```

```yaml
task_id: "6E-2"
title: "SMS Add-on Guide (docs only)"
agent: doc-manager
layer: infrastructure
action: create
files:
  create:
    - docs/features/sms/installation-guide.md
depends_on: []
boundary_tier: always
verification: "Guide explains how to add Twilio/Vonage SMS integration; env vars documented"
standards:
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "6E-3"
title: "User Location Add-on Guide (docs only)"
agent: doc-manager
layer: infrastructure
action: create
files:
  create:
    - docs/features/location/installation-guide.md
depends_on: []
boundary_tier: always
verification: "Guide covers browser Geolocation API + PostGIS extension integration"
standards:
  - global/naming-conventions
tdd: false
```

---

## Phase 7A — Stripe + Payments

> Branch: feat/stripe-payments | Merge to: dev

```yaml
task_id: "7A-1"
title: "Stripe Integration"
agent: stripe-specialist
layer: full-stack
action: create
files:
  create:
    - lib/stripe/index.ts
    - lib/stripe/types.ts
    - lib/stripe/webhooks.ts
    - supabase/migrations/YYYYMMDDHHMMSS_stripe_tables.sql
    - supabase/functions/stripe-webhook/index.ts
    - app/api/stripe/checkout/route.ts
    - app/api/stripe/portal/route.ts
    - components/pricing/pricing-table.tsx
    - components/pricing/checkout-button.tsx
    - components/account/subscription-info.tsx
  modify:
    - package.json
depends_on: ["2-1", "1D-1a"]
boundary_tier: ask_first
verification: "Checkout in test mode; webhook processes events; subscription state syncs to DB; audit + integration logs populated"
standards:
  - global/security-first
  - database/audit-fields
  - database/migration-safety
  - global/code-quality
tdd: true
```

```yaml
task_id: "7A-2"
title: "Tests for Stripe"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/stripe/webhooks.test.ts
    - tests/unit/stripe/checkout.test.ts
    - tests/e2e/stripe/checkout.spec.ts
depends_on: ["7A-1"]
boundary_tier: always
verification: "All tests pass; Stripe tests use mocked webhook events"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 7B — AI Features

> Branch: feat/ai-features | Merge to: dev

```yaml
task_id: "7B-1"
title: "AI Features (Vercel AI SDK + OpenRouter)"
agent: ai-specialist
layer: full-stack
action: create
files:
  create:
    - lib/ai/index.ts
    - app/api/ai/chat/route.ts
    - components/ai/chat-interface.tsx
  modify:
    - package.json
depends_on: ["1A-6"]
boundary_tier: ask_first
verification: "Streaming chat response works; Vercel AI Elements used if available; admin can configure system prompt and model"
standards:
  - global/security-first
  - global/code-quality
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "7B-2"
title: "Tests for AI Features"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/ai/ai-route.test.ts
depends_on: ["7B-1"]
boundary_tier: always
verification: "pnpm test:unit pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 6F — E2E Testing

> Branch: feat/e2e-testing | Merge to: dev

```yaml
task_id: "6F-1"
title: "Vercel agent-browser Setup + Critical Flow E2E"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/e2e/.gitkeep
    - tests/e2e/auth/login-flow.spec.ts
    - tests/e2e/account/account-management.spec.ts
    - tests/e2e/admin/admin-portal.spec.ts
  modify:
    - package.json
depends_on: ["1B-1"]
boundary_tier: always
verification: "3-5 critical flows (auth, account, admin) tested via agent-browser; pnpm test:e2e runs"
standards:
  - global/code-quality
tdd: false
```

> **📚 Production-derived E2E scenarios to include (from medprosshare gotchas):**
>
> These are real bugs that escaped unit tests and only appeared in full E2E flows:
>
> 1. **Logout with expired/refreshed token** — trigger logout when the access token is stale (wait or mock expiry); verify user cannot reach `/protected` afterward and all `sb-*` cookies are gone.
> 2. **Avatar null → initials without flash** — new user (no `avatar_url`); verify the avatar area shows initials immediately with no white-frame flash between mount and fallback render.
> 3. **Avatar update reflected across tabs** — update avatar in Tab A; switch to Tab B (which has the same page open); verify the new avatar appears without a manual reload (Realtime / React Query invalidation).
> 4. **sessionStorage isolation between users** — log in as User A, trigger any state that gets persisted to `sessionStorage`, log out, log in as User B; verify User A's persisted state does not appear for User B.
> 5. **Multi-file upload: file object survives form navigation** — if the account form has multi-step sections, select an avatar file, navigate to another section and back, submit; verify the original file is still attached (not lost due to re-render serialization).

```yaml
task_id: "6F-2"
title: "Playwright Setup + CI Integration"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - playwright.config.ts
  modify:
    - package.json
depends_on: ["6F-1"]
boundary_tier: always
verification: "Playwright runs same E2E suite cross-browser; CI config includes e2e step"
standards:
  - global/code-quality
tdd: false
```

---

## Phase 8C — AI-Assisted Testing

> Branch: feat/ai-testing | Merge to: dev

```yaml
task_id: "8C-1"
title: "TestSprite Integration for Autonomous Regression"
agent: test-writer
layer: infrastructure
action: create
depends_on: ["6F-2"]
boundary_tier: ask_first
verification: "TestSprite runs regression suite against deployed preview; reports regressions automatically"
standards:
  - global/code-quality
tdd: false
```
