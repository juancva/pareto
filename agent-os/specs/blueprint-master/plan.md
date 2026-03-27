---
TITLE: Blueprint Master Plan
AI_CONTEXT: Plan ejecutable con todas las fases del boilerplate Blueprint (Phases 0-4C). 51 tasks totales, 18 fases, reordenado por "qué hace el boilerplate forkable más rápido". Testing progresivo (Vitest Tier 1, E2E Tier 3, AI Testing Tier 4). Stripe y AI al final.
TECH: [nextjs, supabase, typescript]
---

# Blueprint Master Plan — Phases 0-4C

## Dependency Graph

```
Phase 0 (Dev Infra) ── BLOCKS ──> Phase 1A (Schema Foundation)
                                       |
                                       +──> Phase 1B (Vitest + Logging + Route Guards)
                                       |        |
                                       |        +──> Phase 1C (Essential UX)
                                       |        |        |
                                       |        |        +──> Phase 1D (Admin + Audit)
                                       |        |                 |
                                       |        |                 +──> Phase 2A (Email + Notifications)
                                       |        |                 |
                                       |        |                 +──> Phase 2B (Content Management)
                                       |        |                 |
                                       |        |                 +──> Phase 2C (UX Polish)
                                       |        |                 |
                                       |        |                 +──> Phase 2D (Data I/O)
                                       |        |                          |
                                       |        |                          +──> Phase 3A (Platform Infra)
                                       |        |                          +──> Phase 3B (Auth Extensions)
                                       |        |                          +──> Phase 3C (Communication)
                                       |        |                          +──> Phase 3D (UI Library)
                                       |        |                          +──> Phase 3E (Integrations)
                                       |        |                          +──> Phase 3F (E2E Testing)
                                       |        |                                    |
                                       |        |                                    +──> Phase 4A (Stripe)
                                       |        |                                    +──> Phase 4B (AI)
                                       |        |                                    +──> Phase 4C (AI Testing)
```

## Reorder Rationale (v2, 2026-03-15)

Original plan had 10 phases mixing unrelated concerns (Stripe + File Uploads, Communication + UX). Restructured to 16 focused phases ordered by "what makes the boilerplate forkable fastest":

1. **Tier 1 (1B-1D):** Minimum for a functional fork — Vitest setup, logging, route guards, account page, admin, audit. Unit tests enabled from Phase 1B onward.
2. **Tier 2 (2A-2D):** Features 70%+ apps need — email, notifications, files, search, data I/O
3. **Tier 3 (3A-3F):** Mature platform features — invitations, background jobs, auth extensions, UI library, integrations, **E2E testing** (agent-browser + Playwright)
4. **Tier 4 (4A-4C):** Stripe, AI features, **AI-assisted testing** (TestSprite)

Key splits: old 1C → 1C + 1D, old 1D dissolved (Stripe → 4A, Files → 2B), old 3B → 3D + 3E.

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

## Phase 1D — Admin + Audit
> Branch: feat/admin-audit | Merge to: dev

```yaml
task_id: "1D-1"
title: "Admin Portal"
agent: builder
layer: full-stack
action: create
files:
  create:
    - app/admin/layout.tsx
    - app/admin/page.tsx
    - app/admin/users/page.tsx
    - app/admin/settings/page.tsx
    - app/admin/logs/page.tsx
    - supabase/migrations/YYYYMMDDHHMMSS_admin_rpcs.sql
    - lib/hooks/use-admin-users.ts
    - components/admin/user-table.tsx
    - components/admin/settings-form.tsx
    - components/admin/log-viewer.tsx
depends_on: ["1B-3", "1B-2"]
boundary_tier: always
context_refs:
  - "deactivate_my_account() RPC — MUST be created in this phase's migration. Called by components/account/danger-zone.tsx (Phase 1C). Sets profiles.deactivated_at = now(), profiles.is_active = false for auth.uid(). RLS: user can only deactivate their own account. Admin deactivation (deactivate_user(p_user_id)) is a separate RPC in the same migration."
verification: "Admin sees portal; non-admin gets 403; CRUD users, edit settings, view logs; deactivate_my_account() RPC exists and sets deactivated_at + is_active=false"
standards:
  - supabase/rpc-first
  - frontend/async-ui-states
  - react-query/query-patterns
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "1D-2"
title: "Event Logging / Audit Trails (Application Layer)"
agent: builder
layer: backend
action: create
files:
  create:
    - lib/audit/index.ts
    - lib/audit/types.ts
depends_on: ["1B-2"]
boundary_tier: always
verification: "User actions (profile update, password change, admin deactivate) appear in audit_logs table"
standards:
  - global/code-quality
  - global/naming-conventions
  - database/audit-fields
tdd: false
```

```yaml
task_id: "1D-3"
title: "Tests for Phase 1D"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/admin/admin-rpcs.test.ts
    - tests/unit/audit/audit-action.test.ts
    - tests/e2e/admin/admin-portal.spec.ts
depends_on: ["1D-1", "1D-2"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 2A — Email + Notifications
> Branch: feat/email-notifications | Merge to: dev

```yaml
task_id: "2A-1"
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
task_id: "2A-2"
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
task_id: "2A-4"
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
task_id: "2A-3"
title: "Tests for Phase 2A"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/email/send-email.test.ts
    - tests/unit/notifications/notifications.test.ts
    - tests/e2e/notifications/notification-bell.spec.ts
depends_on: ["2A-1", "2A-2"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 2B — Content Management
> Branch: feat/content-management | Merge to: dev

```yaml
task_id: "2B-1"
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
task_id: "2B-2"
title: "Image Optimization"
agent: builder
layer: full-stack
action: create
files:
  create:
    - lib/storage/image.ts
    - components/optimized-image.tsx
depends_on: ["2B-1"]
boundary_tier: always
verification: "getOptimizedUrl returns Supabase Transformation URL; OptimizedImage component with srcset renders"
standards:
  - global/code-quality
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "2B-3"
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
task_id: "2B-4"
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
depends_on: ["2B-1", "2B-2", "2B-3"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 2C — UX Polish
> Branch: feat/ux-polish | Merge to: dev

```yaml
task_id: "2C-1"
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
task_id: "2C-2"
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
task_id: "2C-3"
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
task_id: "2C-4"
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

## Phase 2D — Data I/O
> Branch: feat/data-io | Merge to: dev

```yaml
task_id: "2D-1"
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
task_id: "2D-2"
title: "CSV Import"
agent: builder
layer: frontend
action: create
files:
  create:
    - components/data-import/import-wizard.tsx
  modify:
    - package.json
depends_on: ["2D-1"]
boundary_tier: always
verification: "Upload CSV, preview columns, validate, import; error report shown for invalid rows"
standards:
  - frontend/component-composition
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "2D-3"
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
task_id: "2D-4"
title: "Tests for Phase 2D"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/export/export.test.ts
    - tests/unit/import/csv-import.test.ts
depends_on: ["2D-1", "2D-2", "2D-3"]
boundary_tier: always
verification: "pnpm test:unit pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 3A — Platform Infrastructure
> Branch: feat/platform-infra | Merge to: dev

```yaml
task_id: "3A-1"
title: "Invitation System"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_invitations.sql
    - app/invite/[token]/page.tsx
depends_on: ["2A-1", "1A-6"]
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
task_id: "3A-2"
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
task_id: "3A-3"
title: "Webhooks Outgoing"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_webhooks.sql
    - lib/webhooks/index.ts
depends_on: ["3A-2"]
boundary_tier: always
verification: "User-configurable endpoints; HMAC signature verified by recipient; retry with backoff; delivery logs populated"
standards:
  - global/security-first
  - database/audit-fields
  - global/code-quality
tdd: false
```

```yaml
task_id: "3A-4"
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
task_id: "3A-5"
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
depends_on: ["3A-1", "3A-2", "3A-3", "3A-4"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 3B — Auth Extensions
> Branch: feat/auth-extensions | Merge to: dev

```yaml
task_id: "3B-1"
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
task_id: "3B-2"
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
task_id: "3B-3"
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
task_id: "3B-4"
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
task_id: "3B-5"
title: "Tests for Phase 3B"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/impersonation/impersonate.test.ts
    - tests/e2e/auth/oauth-apple.spec.ts
    - tests/e2e/auth/magic-link.spec.ts
depends_on: ["3B-1", "3B-2", "3B-3", "3B-4"]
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

## Phase 3C — Communication Features
> Branch: feat/communication | Merge to: dev

```yaml
task_id: "3C-1"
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
depends_on: ["2A-2"]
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
task_id: "3C-2"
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
depends_on: ["3C-1"]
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
task_id: "3C-3"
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
task_id: "3C-4"
title: "Tests for Phase 3C"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/chat/chat.test.ts
    - tests/e2e/chat/chat.spec.ts
depends_on: ["3C-1", "3C-2", "3C-3"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 3D — UI Library + Widgets
> Branch: feat/ui-library | Merge to: dev

```yaml
task_id: "3D-1"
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
task_id: "3D-2"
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
task_id: "3D-3"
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
task_id: "3D-4"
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
task_id: "3D-5"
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
task_id: "3D-6"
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
task_id: "3D-7"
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

## Phase 3E — Integrations
> Branch: feat/integrations | Merge to: dev

```yaml
task_id: "3E-1"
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
task_id: "3E-2"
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
task_id: "3E-3"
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

## Phase 4A — Stripe + Payments
> Branch: feat/stripe-payments | Merge to: dev

```yaml
task_id: "4A-1"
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
depends_on: ["2A-1", "1D-1"]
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
task_id: "4A-2"
title: "Tests for Stripe"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/stripe/webhooks.test.ts
    - tests/unit/stripe/checkout.test.ts
    - tests/e2e/stripe/checkout.spec.ts
depends_on: ["4A-1"]
boundary_tier: always
verification: "All tests pass; Stripe tests use mocked webhook events"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 4B — AI Features
> Branch: feat/ai-features | Merge to: dev

```yaml
task_id: "4B-1"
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
task_id: "4B-2"
title: "Tests for AI Features"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/ai/ai-route.test.ts
depends_on: ["4B-1"]
boundary_tier: always
verification: "pnpm test:unit pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 3F — E2E Testing
> Branch: feat/e2e-testing | Merge to: dev

```yaml
task_id: "3F-1"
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
task_id: "3F-2"
title: "Playwright Setup + CI Integration"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - playwright.config.ts
  modify:
    - package.json
depends_on: ["3F-1"]
boundary_tier: always
verification: "Playwright runs same E2E suite cross-browser; CI config includes e2e step"
standards:
  - global/code-quality
tdd: false
```

---

## Phase 4C — AI-Assisted Testing
> Branch: feat/ai-testing | Merge to: dev

```yaml
task_id: "4C-1"
title: "TestSprite Integration for Autonomous Regression"
agent: test-writer
layer: infrastructure
action: create
depends_on: ["3F-2"]
boundary_tier: ask_first
verification: "TestSprite runs regression suite against deployed preview; reports regressions automatically"
standards:
  - global/code-quality
tdd: false
```
