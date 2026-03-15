---
TITLE: Blueprint Master Plan
AI_CONTEXT: Plan ejecutable con todas las fases del boilerplate Blueprint (Phases 0-3). 43 tasks totales, 10 sub-fases, dependency chain: Phase 0 → 1A → 1B → 1C → 1D → 2A/2B/2C → 3A/3B.
TECH: [nextjs, supabase, typescript]
---

# Blueprint Master Plan — Phases 0-3

## Dependency Graph

```
Phase 0 (Dev Infra) ─── BLOCKS ──> Phase 1A (Schema Foundation)
                                        |
                                        +──> Phase 1B (Testing + Logging + Route Protection)
                                        |        |
                                        |        +──> Phase 1C (Core Features)
                                        |                 |
                                        |                 +──> Phase 1D (Stripe + File Uploads)
                                        |                          |
                                        +──────────────────────────+──> Phase 2A (Communication + UX)
                                                                   +──> Phase 2B (Data Features)
                                                                   +──> Phase 2C (Platform Features)
                                                                            |
                                                                            +──> Phase 3A (Communication + AI)
                                                                            +──> Phase 3B (Integrations + UI Library)
```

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
> Branch: feat/schema-foundation | Merge to: dev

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
context_refs:
  - ~/.claude/plans/peppy-hatching-pascal.md (Phase 1A Task 1A-1)
verification: "supabase db reset succeeds; 5 tables (tenants, profiles, roles, user_roles, app_settings) visible in Studio with correct columns and indexes"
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
context_refs:
  - ~/.claude/plans/peppy-hatching-pascal.md (Phase 1A Task 1A-2)
  - docs/operations-sop/execution-prompts.md (Prompt 2 Task 1A-2)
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
context_refs:
  - ~/.claude/plans/peppy-hatching-pascal.md (Phase 1A Task 1A-3)
  - docs/operations-sop/execution-prompts.md (Prompt 2 Task 1A-3)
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 2 Task 1A-4)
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 2 Task 1A-5)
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 2 Task 1A-6)
verification: "Hooks callable from components; types match schema; @tanstack/react-query installed and QueryClientProvider configured"
standards:
  - react-query/query-patterns
  - frontend/async-ui-states
  - global/naming-conventions
  - global/code-quality
tdd: false
```

---

## Phase 1B — Testing + Logging + Route Protection
> Branch: feat/testing-logging-routes | Merge to: dev

```yaml
task_id: "1B-1"
title: "Testing Setup (Vitest + Playwright)"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - vitest.config.ts
    - vitest.setup.ts
    - playwright.config.ts
    - tests/unit/.gitkeep
    - tests/e2e/.gitkeep
    - tests/utils/supabase-test-client.ts
  modify:
    - package.json
depends_on: ["1A-6"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 3 Task 1B-1)
verification: "pnpm test:unit runs (0 tests OK); pnpm test:e2e runs (0 tests OK); ADR-0012 recorded"
standards:
  - global/code-quality
  - global/naming-conventions
tdd: false
```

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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 3 Task 1B-2)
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
  - docs/operations-sop/execution-prompts.md (Prompt 3 Task 1B-3)
  - CLAUDE.md (Session Management section)
verification: "Deactivated user redirected to /auth/login?reason=deactivated; requireRole('admin') works; returnUrl preserved through login"
standards:
  - global/security-first
  - global/code-quality
  - global/naming-conventions
tdd: false
```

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
    - tests/e2e/auth/route-protection.spec.ts
depends_on: ["1B-1", "1B-2", "1B-3"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 3 Task 1B-4)
verification: "All tests pass: pnpm test:unit + pnpm test:e2e"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 1C — Core Features
> Branch: feat/core-features | Merge to: dev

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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 4 Task 1C-1)
verification: "User can update profile, change password, view sessions, soft-delete account; audit actions recorded"
standards:
  - frontend/async-ui-states
  - frontend/component-composition
  - react-query/query-patterns
  - global/error-messages
  - global/code-quality
tdd: false
```

```yaml
task_id: "1C-2"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 4 Task 1C-2)
verification: "Test email sent via Edge Function; all 5 templates render without errors; dev preview at /dev/email-preview"
standards:
  - global/code-quality
  - global/security-first
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "1C-3"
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
  - docs/operations-sop/execution-prompts.md (Prompt 4 Task 1C-3)
verification: "Admin sees portal; non-admin gets 403; CRUD users, edit settings, view logs"
standards:
  - supabase/rpc-first
  - frontend/async-ui-states
  - react-query/query-patterns
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "1C-4"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 4 Task 1C-4)
verification: "Google login creates profile; callback redirects correctly; OAuthButton reusable for other providers"
standards:
  - supabase/rpc-first
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "1C-5"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 4 Task 1C-5)
verification: "User actions (profile update, password change, admin deactivate) appear in audit_logs table"
standards:
  - global/code-quality
  - global/naming-conventions
  - database/audit-fields
tdd: false
```

```yaml
task_id: "1C-6"
title: "Tests for Phase 1C features"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/account/profile-form.test.ts
    - tests/unit/email/send-email.test.ts
    - tests/unit/admin/admin-rpcs.test.ts
    - tests/unit/audit/audit-action.test.ts
    - tests/e2e/account/account-page.spec.ts
    - tests/e2e/admin/admin-portal.spec.ts
    - tests/e2e/auth/oauth.spec.ts
depends_on: ["1C-1", "1C-2", "1C-3", "1C-4", "1C-5"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 4 Task 1C-6)
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 1D — Stripe + File Uploads
> Branch: feat/stripe-uploads | Merge to: dev

```yaml
task_id: "1D-1"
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
depends_on: ["1C-2", "1C-3"]
boundary_tier: ask_first
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 5 Task 1D-1)
verification: "Checkout in test mode; webhook processes events; subscription state syncs to DB; audit + integration logs populated"
standards:
  - global/security-first
  - database/audit-fields
  - database/migration-safety
  - global/code-quality
tdd: true
```

```yaml
task_id: "1D-2"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 5 Task 1D-2)
verification: "Upload, view, delete file; avatar upload works on account page; storage RLS prevents cross-user access"
standards:
  - supabase/rpc-first
  - frontend/async-ui-states
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "1D-3"
title: "Tests for Stripe + File Uploads"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/stripe/webhooks.test.ts
    - tests/unit/stripe/checkout.test.ts
    - tests/unit/storage/upload.test.ts
    - tests/e2e/stripe/checkout.spec.ts
    - tests/e2e/uploads/file-upload.spec.ts
depends_on: ["1D-1", "1D-2"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 5 Task 1D-3)
verification: "All tests pass; Stripe tests use mocked webhook events"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 2A — Communication + UX Polish
> Branch: feat/communication-ux | Merge to: dev

```yaml
task_id: "2A-1"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 6 Task 2A-1)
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
task_id: "2A-2"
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
depends_on: ["1C-4"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 6 Task 2A-2)
verification: "Dialog mode and page mode both work; onSuccess callback fires in dialog mode"
standards:
  - frontend/component-composition
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "2A-3"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 6 Task 2A-3)
verification: "Multi-step wizard shows on first login; progress persisted in profiles.onboarding_completed_at; skip option works"
standards:
  - frontend/component-composition
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "2A-4"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 6 Task 2A-4)
verification: "Banner shows on first visit; accept/reject persisted in localStorage; PostHog only initializes after consent"
standards:
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "2A-5"
title: "Tests for Phase 2A features"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/notifications/notifications.test.ts
    - tests/unit/cookie-consent/consent.test.ts
    - tests/e2e/notifications/notification-bell.spec.ts
    - tests/e2e/onboarding/onboarding-flow.spec.ts
depends_on: ["2A-1", "2A-2", "2A-3", "2A-4"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 2B — Data Features
> Branch: feat/data-features | Merge to: dev

```yaml
task_id: "2B-1"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 7 Task 2B-1)
verification: "search_records RPC returns results; GIN indexes in place; debounced input; cmd+K shortcut works"
standards:
  - supabase/rpc-first
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "2B-2"
title: "Data Export (CSV + PDF)"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/functions/export-data/index.ts
    - components/data-export/export-button.tsx
depends_on: ["1C-3"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 7 Task 2B-2)
verification: "CSV streamed from Edge Function; PDF generated; export button triggers download"
standards:
  - global/security-first
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "2B-3"
title: "CSV Import"
agent: builder
layer: frontend
action: create
files:
  create:
    - components/data-import/import-wizard.tsx
  modify:
    - package.json
depends_on: ["2B-2"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 7 Task 2B-3)
verification: "Upload CSV, preview columns, validate, import; error report shown for invalid rows"
standards:
  - frontend/component-composition
  - frontend/async-ui-states
  - global/code-quality
tdd: false
```

```yaml
task_id: "2B-4"
title: "Image Optimization"
agent: builder
layer: full-stack
action: create
files:
  create:
    - lib/storage/image.ts
    - components/optimized-image.tsx
depends_on: ["1D-2"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 7 Task 2B-4)
verification: "getOptimizedUrl returns Supabase Transformation URL; OptimizedImage component with srcset renders"
standards:
  - global/code-quality
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "2B-5"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 7 Task 2B-5)
verification: "Tiptap editor renders with toolbar; viewer renders stored JSON correctly"
standards:
  - frontend/component-composition
  - global/code-quality
tdd: false
```

```yaml
task_id: "2B-6"
title: "Tests for Phase 2B features"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/search/search.test.ts
    - tests/unit/export/export.test.ts
    - tests/unit/import/csv-import.test.ts
    - tests/e2e/search/search.spec.ts
depends_on: ["2B-1", "2B-2", "2B-3", "2B-4", "2B-5"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 2C — Platform Features
> Branch: feat/platform-features | Merge to: dev

```yaml
task_id: "2C-1"
title: "Invitation System"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_invitations.sql
    - app/invite/[token]/page.tsx
depends_on: ["1C-2", "1A-6"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 8 Task 2C-1)
verification: "Admin creates invitation; email sent; token page accepts invite; role auto-assigned; revoke/resend work"
standards:
  - supabase/rpc-first
  - global/security-first
  - database/audit-fields
  - global/code-quality
tdd: false
```

```yaml
task_id: "2C-2"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 8 Task 2C-2)
verification: "pg_cron enabled; job_runs table exists; temp cleanup job scheduled; enqueueJob/getJobStatus work"
standards:
  - database/migration-safety
  - global/code-quality
tdd: false
```

```yaml
task_id: "2C-3"
title: "Webhooks Outgoing"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_webhooks.sql
    - lib/webhooks/index.ts
depends_on: ["2C-2"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 8 Task 2C-3)
verification: "User-configurable endpoints; HMAC signature verified by recipient; retry with backoff; delivery logs populated"
standards:
  - global/security-first
  - database/audit-fields
  - global/code-quality
tdd: false
```

```yaml
task_id: "2C-4"
title: "Impersonation"
agent: supabase-specialist
layer: full-stack
action: create
files:
  create:
    - lib/auth/impersonate.ts
    - components/impersonation-banner.tsx
depends_on: ["1C-3"]
boundary_tier: ask_first
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 8 Task 2C-4)
verification: "Admin can start/stop impersonation; yellow banner visible; audit trail records impersonation; RLS sees impersonated user"
standards:
  - global/security-first
  - database/audit-fields
  - global/code-quality
tdd: true
```

```yaml
task_id: "2C-5"
title: "OAuth Apple"
agent: supabase-specialist
layer: full-stack
action: modify
files:
  modify:
    - supabase/config.toml
    - components/auth/oauth-button.tsx
depends_on: ["1C-4"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 8 Task 2C-5)
verification: "Apple OAuth available in login/signup; extends existing OAuthButton pattern"
standards:
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "2C-6"
title: "Auth Enhancements (Magic Link)"
agent: supabase-specialist
layer: full-stack
action: modify
files:
  modify:
    - components/auth/login-form.tsx
depends_on: ["1C-4"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 8 Task 2C-6)
verification: "Magic link option in login form; signInWithOtp sends email; user logs in via link"
standards:
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "2C-7"
title: "Tests for Phase 2C features"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/invitations/invitation.test.ts
    - tests/unit/jobs/jobs.test.ts
    - tests/unit/webhooks/webhook-delivery.test.ts
    - tests/unit/impersonation/impersonate.test.ts
    - tests/e2e/invitations/invitation-flow.spec.ts
depends_on: ["2C-1", "2C-2", "2C-3", "2C-4", "2C-5", "2C-6"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 3A — Communication + AI
> Branch: feat/communication-ai | Merge to: dev

```yaml
task_id: "3A-1"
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
depends_on: ["2A-1"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 9 Task 3A-1)
verification: "Real-time messages in conversation; typing indicators; Supabase UI Chat block used if available"
standards:
  - supabase/rpc-first
  - supabase/realtime-cleanup
  - react-query/query-patterns
  - global/code-quality
tdd: false
```

```yaml
task_id: "3A-2"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 9 Task 3A-2)
verification: "Streaming chat response works; Vercel AI Elements used if available; admin can configure system prompt and model"
standards:
  - global/security-first
  - global/code-quality
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "3A-3"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 9 Task 3A-3)
verification: "/en/dashboard and /es/dashboard both work; locale switcher changes language"
standards:
  - global/code-quality
  - global/naming-conventions
tdd: false
```

```yaml
task_id: "3A-4"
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
depends_on: ["3A-1"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 9 Task 3A-4)
verification: "Nested comments with parent_id; Realtime updates; likes work"
standards:
  - supabase/rpc-first
  - supabase/realtime-cleanup
  - react-query/query-patterns
  - global/code-quality
tdd: false
```

```yaml
task_id: "3A-5"
title: "Tests for Phase 3A features"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/chat/chat.test.ts
    - tests/unit/ai/ai-route.test.ts
    - tests/e2e/chat/chat.spec.ts
depends_on: ["3A-1", "3A-2", "3A-3", "3A-4"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```

---

## Phase 3B — Integrations + UI Library
> Branch: feat/integrations-ui | Merge to: dev

```yaml
task_id: "3B-1"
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
depends_on: ["1C-3"]
boundary_tier: always
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 10 Task 3B-1)
verification: "Key shown once on creation; hashed in DB; scope-based access; usage tracked"
standards:
  - global/security-first
  - supabase/rpc-first
  - global/code-quality
tdd: true
```

```yaml
task_id: "3B-2"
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
task_id: "3B-3"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 10 Task 3B-3)
verification: "All blocks render correctly; responsive; use semantic tokens"
standards:
  - frontend/component-composition
  - global/code-quality
tdd: false
```

```yaml
task_id: "3B-4"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 10 Task 3B-4)
verification: "Recharts charts render; metric cards show with loading/error/empty states; activity feed paginated"
standards:
  - frontend/async-ui-states
  - frontend/component-composition
  - global/code-quality
tdd: false
```

```yaml
task_id: "3B-5"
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
task_id: "3B-6"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 10 Task 3B-6)
verification: "Calendar views render; event creation; Cal.com embed option available"
standards:
  - frontend/component-composition
  - global/code-quality
tdd: false
```

```yaml
task_id: "3B-7"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 10 Task 3B-7)
verification: "JSON-config forms; drag-and-drop field ordering; form responses collected"
standards:
  - frontend/component-composition
  - supabase/rpc-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "3B-8"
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
task_id: "3B-9"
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
context_refs:
  - docs/operations-sop/execution-prompts.md (Prompt 10 Task 3B-9)
verification: "Address autocomplete works with Google Places or Mapbox; geolocation fallback"
standards:
  - global/code-quality
tdd: false
```

```yaml
task_id: "3B-10"
title: "GitHub OAuth"
agent: supabase-specialist
layer: full-stack
action: modify
files:
  modify:
    - supabase/config.toml
    - components/auth/oauth-button.tsx
depends_on: ["1C-4"]
verification: "GitHub OAuth available in login/signup; extends existing OAuthButton pattern"
standards:
  - global/security-first
  - global/code-quality
tdd: false
```

```yaml
task_id: "3B-11"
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

```yaml
task_id: "3B-12"
title: "Dynamic Navigation from DB"
agent: builder
layer: full-stack
action: create
files:
  create:
    - supabase/migrations/YYYYMMDDHHMMSS_nav_items.sql
    - components/navigation/dynamic-nav.tsx
    - lib/hooks/use-navigation.ts
depends_on: ["1C-3"]
boundary_tier: always
verification: "nav_items table; admin-configurable menus; DynamicNav renders from DB"
standards:
  - supabase/rpc-first
  - react-query/query-patterns
  - global/code-quality
tdd: false
```

```yaml
task_id: "3B-13"
title: "Tests for Phase 3B features"
agent: test-writer
layer: infrastructure
action: create
files:
  create:
    - tests/unit/api-keys/api-keys.test.ts
    - tests/unit/reviews/reviews.test.ts
    - tests/e2e/api-keys/api-keys.spec.ts
depends_on: ["3B-1", "3B-2", "3B-3", "3B-4", "3B-5", "3B-6", "3B-7", "3B-8", "3B-9", "3B-10", "3B-11", "3B-12"]
boundary_tier: always
verification: "pnpm test:unit + pnpm test:e2e pass"
standards:
  - global/code-quality
tdd: true
```
