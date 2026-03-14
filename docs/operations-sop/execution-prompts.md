---
TITLE: Execution Prompts — Blueprint Master Plan
AI_CONTEXT: Standalone prompts for each phase/sub-phase. Copy-paste into new Claude Code threads. Each prompt has full context — no dependencies on previous threads.
DEPENDENCIES:
  - ../../.claude/plans/peppy-hatching-pascal.md
TECH: [domain]
---

# Execution Prompts — Blueprint Phases 0-3

Each prompt is self-contained. Open a new Claude Code thread, paste the prompt, and go.

**Prerequisite chain:** Phase 0 → 1A → 1B → 1C → 1D → 2A/2B/2C → 3A/3B

---

## Prompt 1 — Phase 0: Dev Infrastructure

> Ya tienes los 3 prompts del thread anterior (`~/.claude/plans/quizzical-marinating-fog.md`).
> Ejecutar en orden: Prompt 2 (Supabase Local + Branch), Prompt 3 (Scripts + DX), Prompt 4 (ADR + Merge).
> Cuando `dev` branch exista y esté mergeado desde `feat/infra-setup` → Phase 0 completa.

---

## Prompt 2 — Phase 1A: Schema Foundation

```
Estoy ejecutando Phase 1A del master plan en ~/.claude/plans/peppy-hatching-pascal.md.
Lee el plan completo primero — la sección "Phase 1A — Schema Foundation".

## Contexto del proyecto

Blueprint es un Pareto boilerplate (Next.js 16 + Supabase + React 19 + shadcn/ui).
Estado actual: auth-only (email/password, proxy.ts, PostHog). Phase 0 completada
(Supabase Local, branch strategy, migration squash).

**Stack:** Next.js 16 (App Router), Supabase (auth + DB), React 19, Tailwind + shadcn/ui, TypeScript strict.
**Branch strategy:** main ← dev ← feat/*. Nunca commits directos a main.
**RPC-first:** No direct table queries from frontend — siempre via RPC o Edge Functions.
**Audit fields:** created_at, created_by, updated_at, updated_by, deleted_at, deleted_by en TODAS las tablas.
**Multi-tenant:** tenant_id FK en todas las tablas (nullable para single-tenant projects).

## Tu branch

git checkout dev && git checkout -b feat/schema-foundation

## Tareas (en orden)

### Task 1A-1: Core Tables Migration
Crear `supabase/migrations/XXXX_core_tables.sql` con:
- `tenants` — id (uuid PK default gen_random_uuid()), name (text NOT NULL), slug (text UNIQUE NOT NULL), settings (jsonb DEFAULT '{}'), + 6 audit fields
- `profiles` — id (uuid PK, FK auth.users ON DELETE CASCADE), tenant_id (uuid FK tenants, nullable), display_name (text), avatar_url (text), is_active (boolean DEFAULT true), onboarding_completed_at (timestamptz), + 6 audit fields
- `roles` — id (uuid PK default gen_random_uuid()), tenant_id (uuid FK tenants NOT NULL), name (text NOT NULL, CHECK in ('admin','member','viewer')), description (text), + 6 audit fields. UNIQUE(tenant_id, name).
- `user_roles` — id (uuid PK default gen_random_uuid()), user_id (uuid FK profiles NOT NULL), role_id (uuid FK roles NOT NULL), tenant_id (uuid FK tenants NOT NULL), + 6 audit fields. UNIQUE(user_id, role_id).
- `app_settings` — id (uuid PK default gen_random_uuid()), tenant_id (uuid FK tenants, nullable for global), key (text NOT NULL), value (jsonb NOT NULL), + 6 audit fields. UNIQUE(tenant_id, key).

Indexes: profiles(tenant_id), user_roles(tenant_id, user_id), app_settings(tenant_id, key).

### Task 1A-2: Audit Trigger Functions
Crear `supabase/migrations/XXXX_audit_triggers.sql` con:
- `set_updated_at()` — trigger function que sets updated_at = now() on UPDATE
- `set_audit_user()` — trigger function que sets created_by = auth.uid() on INSERT, updated_by = auth.uid() on UPDATE
- `auto_create_profile()` — trigger on auth.users AFTER INSERT → INSERT INTO profiles (id) VALUES (NEW.id)
- Aplicar set_updated_at y set_audit_user a las 5 tablas core
- Aplicar auto_create_profile a auth.users

### Task 1A-3: RLS Policies
Crear `supabase/migrations/XXXX_core_rls.sql` con:
- Helper function: `is_admin()` returns boolean — checks if current user has 'admin' role in their tenant
- Helper function: `get_my_tenant_id()` returns uuid — extracts tenant_id from JWT or profiles
- Enable RLS on all 5 tables
- profiles: SELECT (own OR same tenant), UPDATE (own only), INSERT (via trigger only — no direct)
- tenants: SELECT (own), UPDATE (admin only)
- roles: SELECT (same tenant), INSERT/UPDATE/DELETE (admin only)
- user_roles: SELECT (same tenant), INSERT/UPDATE/DELETE (admin only)
- app_settings: SELECT (global OR own tenant), INSERT/UPDATE/DELETE (admin only)
- CRITICAL: INSERT/UPDATE parity — every business rule in INSERT must also be in UPDATE

### Task 1A-4: Seed Data
Actualizar `supabase/seed.sql` con:
- Default tenant: "Blueprint Dev" (slug: "blueprint-dev")
- Default roles: admin, member, viewer (para el default tenant)
- Default app_settings: app_name="Blueprint", support_email="support@example.com"
- NO seed auth users — eso lo maneja Supabase Auth al hacer sign up

### Task 1A-5: RPC Functions
Crear `supabase/migrations/XXXX_core_rpcs.sql` con:
- `get_my_profile()` → returns profile + array de role names. SECURITY DEFINER con search_path = public.
- `update_my_profile(p_display_name text, p_avatar_url text)` → update own profile only
- `get_app_settings()` → returns settings for current tenant (or global if no tenant)
- `upsert_app_setting(p_key text, p_value jsonb)` → admin only, upsert by (tenant_id, key)
- `get_tenant_members(p_page int DEFAULT 1, p_search text DEFAULT '')` → admin only, paginated, search by display_name/email
- `assign_role(p_user_id uuid, p_role_name text)` → admin only, creates user_role
- `revoke_role(p_user_id uuid, p_role_name text)` → admin only, deletes user_role

### Task 1A-6: TypeScript Types + Hooks
- Regenerar types: `pnpm supabase:gen:types`
- Crear `lib/hooks/use-profile.ts` — React Query hook que llama `get_my_profile()`. Pattern: useQuery con queryKey ['profile', userId].
- Crear `lib/hooks/use-app-settings.ts` — React Query hook que llama `get_app_settings()`.
- NOTA: React Query (TanStack) no está instalado aún — instalar `@tanstack/react-query` y crear el QueryClientProvider.

## ADRs a crear (uno por task relevante)
- ADR-0009: Core Table Schema — profiles/tenants/roles/user_roles/app_settings. Por qué este schema: profiles (100% apps), roles (85%), multi-tenant (55% pero architectural — retrofitting es costosísimo). app_settings como key-value jsonb permite business rules en DB sin migrations.
- ADR-0010: Audit Triggers — triggers vs application-layer. Triggers garantizan consistency en queries directas, RPCs, y Edge Functions. auth.uid() disponible en RLS context. Profile auto-creation evita race conditions.
- ADR-0011: RLS Strategy — tenant isolation via tenant_id claim. Admin check via is_admin() helper. INSERT/UPDATE parity enforced.

## Verificación
1. `supabase db reset` — sin errores
2. Abrir Studio (localhost:54323) — las 5 tablas visibles con columnas correctas
3. Sign up en la app → profile auto-creado (verificar en Studio)
4. Seed data visible: tenant, roles, settings
5. Llamar RPCs desde la app o Studio SQL editor

## Standards a consultar
Lee estos archivos antes de implementar:
- agent-os/standards/database/audit-fields.md
- agent-os/standards/database/naming-conventions.md
- agent-os/standards/supabase/rpc-first.md
- agent-os/standards/supabase/rls-insert-update-parity.md

## Commits
Un /senior-commit por task (1A-1, 1A-2, etc.). No agrupar.

## Al terminar
- Merge feat/schema-foundation → dev
- Correr /update-docs para sync technical inventory
```

---

## Prompt 3 — Phase 1B: Testing + Logging + Route Protection

```
Estoy ejecutando Phase 1B del master plan en ~/.claude/plans/peppy-hatching-pascal.md.
Lee el plan completo primero — la sección "Phase 1B — Testing + Logging + Route Protection".

## Contexto del proyecto

Blueprint es un Pareto boilerplate (Next.js 16 + Supabase + React 19 + shadcn/ui).
Estado: Phase 1A completada — core tables (tenants, profiles, roles, user_roles, app_settings),
audit triggers, RLS policies, RPCs, TypeScript hooks.

**Observability existente:** lib/observability/index.ts exporta reportError, trackEvent, identifyUser, resetUser (PostHog).
**Session management:** proxy.ts con getClaims() (JWT-only, no network call).
**Supabase clients:** 3 variantes en lib/supabase/ (client, server, proxy).

## Tu branch

git checkout dev && git checkout -b feat/testing-logging-routes

## Tareas

### Task 1B-1: Testing Setup
Instalar y configurar:
- `pnpm add -D vitest @testing-library/react @testing-library/jest-dom jsdom @playwright/test`
- Crear `vitest.config.ts` — environment: jsdom, setupFiles: ./vitest.setup.ts, include: tests/unit/**/*.test.ts
- Crear `vitest.setup.ts` — import @testing-library/jest-dom
- Crear `playwright.config.ts` — baseURL: http://localhost:3000, webServer config (pnpm dev)
- Crear dirs: `tests/unit/`, `tests/e2e/`, `tests/utils/`
- Crear `tests/utils/supabase-test-client.ts` — helper que crea Supabase client para tests
- Agregar scripts a package.json: "test": "vitest", "test:unit": "vitest run", "test:e2e": "playwright test", "test:e2e:ui": "playwright test --ui"
- ADR-0012: /record-decision "Vitest for unit/integration (fast, Vite-native, ESM). Playwright for E2E (cross-browser, CI-ready). TDD for auth/payments/state-machines, 80/20 for CRUD. Testing from Phase 1 so features are born tested."

### Task 1B-2: Four-Table Logging System
**Migration:** Crear `supabase/migrations/XXXX_logging_tables.sql`:
- `system_logs` — id (uuid PK), level (text CHECK in ('debug','info','warn','error','fatal')), message (text NOT NULL), metadata (jsonb DEFAULT '{}'), stack_trace (text), user_id (uuid FK profiles), tenant_id (uuid FK tenants), + 6 audit fields. INDEX on (tenant_id, created_at DESC). INDEX on (level, created_at DESC).
- `audit_logs` — id (uuid PK), action (text NOT NULL), entity_type (text NOT NULL), entity_id (uuid), old_data (jsonb), new_data (jsonb), user_id (uuid FK profiles), tenant_id (uuid FK tenants), ip_address (inet), + 6 audit fields. INDEX on (tenant_id, created_at DESC). INDEX on (entity_type, entity_id).
- `analytics_events` — id (uuid PK), event_name (text NOT NULL), properties (jsonb DEFAULT '{}'), user_id (uuid FK profiles), tenant_id (uuid FK tenants), session_id (text), + 6 audit fields. INDEX on (tenant_id, event_name, created_at DESC).
- `integration_logs` — id (uuid PK), provider (text NOT NULL), direction (text CHECK in ('inbound','outbound')), endpoint (text), method (text), status_code (int), request_body (jsonb), response_body (jsonb), duration_ms (int), error_message (text), tenant_id (uuid FK tenants), + 6 audit fields. INDEX on (tenant_id, provider, created_at DESC).
- Apply audit triggers to all 4 tables.
- RLS: INSERT for authenticated (own tenant_id), SELECT for admin only, no UPDATE/DELETE.

**TypeScript API:** Crear `lib/logging/index.ts` y `lib/logging/types.ts`:
- `logError(message, metadata?, stackTrace?)` → inserts system_logs level='error'
- `logInfo(message, metadata?)` → inserts system_logs level='info'
- `logAudit(action, entityType, entityId, oldData?, newData?)` → inserts audit_logs
- `logAnalytics(eventName, properties?)` → inserts analytics_events
- `logIntegration(provider, direction, endpoint, statusCode, request?, response?, durationMs?, error?)` → inserts integration_logs
- Todas usan Supabase server client. Todas capturan user_id y tenant_id automáticamente del JWT.
- Server-only — no exportar para client components.

- ADR-0013: /record-decision "Four separate logging tables (not one generic). Each has optimized schema, specific indexes, different retention (system: 30d, audit: 1yr+, analytics: 90d, integration: 30d). PostHog remains primary error tracking — system_logs is DB fallback. Extends ADR-0001."

### Task 1B-3: Route Protection Advanced
Modificar proxy.ts y lib/supabase/proxy.ts:
- Después de getClaims(), verificar is_active del profile. Si is_active = false → redirect a /auth/login?reason=deactivated
- Agregar returnUrl: cuando redirect a login, incluir ?returnUrl={original_path}

Crear `lib/auth/guards.ts`:
- `requireAuth()` — server component helper. Si no hay session → redirect(/auth/login?returnUrl=current_path). Returns user claims.
- `requireRole(role: string)` — server component helper. Si no tiene el role → redirect o 403 page.
- `isAdmin()` — helper que verifica role 'admin' en claims/profile.

Crear `lib/auth/types.ts`:
- `UserClaims` — id, email, tenant_id, roles[], is_active
- `AuthGuardResult` — success + claims, or redirect

Modificar login form: leer searchParams.returnUrl, redirect ahí después de login exitoso en vez de /protected.

- ADR-0014: /record-decision "Three-layer route protection: (1) proxy.ts for session refresh + active check on every request, (2) server component guards for role-based page access, (3) RPC-level guards for function permissions. Each layer distinct — not redundant."

### Task 1B-4: Tests
- `tests/unit/logging/logging.test.ts` — test que logError/logAudit/logAnalytics/logIntegration insertan correctamente (mock Supabase client)
- `tests/e2e/auth/route-protection.spec.ts` — test que unauthenticated user gets redirected, returnUrl works, deactivated user gets kicked

## Verificación
1. `pnpm test:unit` — logging tests pass
2. `pnpm test:e2e` — route protection tests pass
3. Manual: sign up, deactivate user in Studio, verify redirect happens
4. Manual: access /protected without session → redirected with returnUrl → login → back to /protected

## Standards a consultar
- agent-os/standards/database/audit-fields.md
- agent-os/standards/database/naming-conventions.md
- agent-os/standards/supabase/rpc-first.md
- agent-os/standards/frontend/async-ui-states.md
- agent-os/standards/global/error-messages.md

## Commits
Un /senior-commit por task. Al terminar: merge feat/testing-logging-routes → dev.
```

---

## Prompt 4 — Phase 1C: Core Features

```
Estoy ejecutando Phase 1C del master plan en ~/.claude/plans/peppy-hatching-pascal.md.
Lee el plan completo — sección "Phase 1C — Core Features".

## Contexto

Blueprint boilerplate. Next.js 16 + Supabase + React 19 + shadcn/ui + TypeScript strict.
Phase 1A done: core tables (tenants, profiles, roles, user_roles, app_settings), audit triggers, RLS, RPCs, React Query hooks.
Phase 1B done: Vitest + Playwright, 4-table logging (system_logs, audit_logs, analytics_events, integration_logs), route protection advanced (role guards, returnUrl, is_active check).

**Key patterns:**
- RPC-first: frontend calls RPCs, never direct table queries
- lib/observability/ for error tracking (PostHog). lib/logging/ for DB logging.
- lib/auth/guards.ts: requireAuth(), requireRole(), isAdmin()
- lib/hooks/use-profile.ts, use-app-settings.ts (React Query)
- shadcn/ui components in components/ui/ — never edit source, customize via props/cn()
- Supabase UI platform blocks first (dropzone, chat, etc.) before custom
- Audit fields on ALL tables. Soft delete (deleted_at/deleted_by).
- Semantic CSS tokens: bg-background, text-foreground. Never hardcoded colors.
- Named exports, @/ path alias, no default exports.

## Tu branch

git checkout dev && git checkout -b feat/core-features

## Tareas (5 features en paralelo — files disjuntos)

### Task 1C-1: Account Page (~90% coverage)
Crear:
- `app/account/layout.tsx` — authenticated layout with sidebar nav (Profile, Security, Sessions, Danger Zone)
- `app/account/page.tsx` — redirects to /account/profile or shows all sections
- `components/account/profile-form.tsx` — edit display_name, avatar_url. Calls update_my_profile RPC. React Hook Form + Zod. Loading/error/success states.
- `components/account/password-form.tsx` — current password + new password + confirm. Calls supabase.auth.updateUser(). Min 8 chars.
- `components/account/email-change-form.tsx` — new email + confirm. Calls supabase.auth.updateUser({ email }). Shows "verification email sent".
- `components/account/sessions-list.tsx` — lists active sessions. Option to sign out other sessions.
- `components/account/danger-zone.tsx` — deactivate account (is_active=false, sign out). AlertDialog confirmation.

ADR-0015: /record-decision "Account page uses sections (not tabs) — simpler UX, deep-linkable, mobile-friendly. Soft delete via deleted_at + is_active=false. Hard delete only with explicit confirmation + waiting period. ~90% coverage."

### Task 1C-2: Email Templates + Resend (~85% coverage)
Install: `pnpm add @react-email/components resend`
Crear:
- `lib/email/index.ts` — `sendEmail(to, template, data)`. Resend SDK. Server-only.
- `lib/email/templates/welcome.tsx` — React Email component. Clean, branded.
- `lib/email/templates/password-reset.tsx` — reset link + expiry notice.
- `lib/email/templates/email-change.tsx` — verify new email.
- `lib/email/templates/admin-invite.tsx` — join tenant, accept link.
- `lib/email/templates/payment-receipt.tsx` — Stripe receipt (amount, product, date).
- `supabase/functions/send-email/index.ts` — Edge Function: receives (to, template, data), renders, sends via Resend. Auth required.
- Dev preview: `/dev/email-preview` route (development only).

Env vars: RESEND_API_KEY, EMAIL_FROM_ADDRESS, EMAIL_FROM_NAME → .env.example.

ADR-0016: /record-decision "Resend as email provider: best DX (native React Email), generous free tier, simple API. React Email for templates: server-rendered, cross-client. Edge Function for sending — never client-side. ~85% coverage."

### Task 1C-3: Admin Portal (~85% coverage, XL)
Migration: `supabase/migrations/XXXX_admin_rpcs.sql`:
- `admin_list_users(p_page, p_per_page, p_search, p_status)` → paginated user list with roles. Admin only.
- `admin_deactivate_user(p_user_id)` → sets is_active=false + audit. Admin only.
- `admin_reactivate_user(p_user_id)` → sets is_active=true + audit. Admin only.
- `admin_get_system_logs(p_page, p_level, p_from, p_to)` → paginated. Admin only.
- `admin_get_audit_logs(p_page, p_entity_type, p_user_id)` → paginated. Admin only.

Crear:
- `app/admin/layout.tsx` — requireRole('admin'). Sidebar: Dashboard, Users, Settings, Logs.
- `app/admin/page.tsx` — stats dashboard (total users, active, recent signups, recent errors). Server component.
- `app/admin/users/page.tsx` — data table: search, status filter, pagination. Actions: deactivate/reactivate.
- `app/admin/settings/page.tsx` — edit app_settings via upsert_app_setting RPC.
- `app/admin/logs/page.tsx` — tabs: System Logs | Audit Logs. Filterable.
- `components/admin/user-table.tsx` — shadcn Table. Columns: name, email, role, status, last login, actions.
- `components/admin/settings-form.tsx` — dynamic form from app_settings.
- `components/admin/log-viewer.tsx` — table with expandable rows for metadata.
- `lib/hooks/use-admin-users.ts` — React Query hook with pagination.

ADR-0017: /record-decision "Admin portal as route-based sections with shared layout. Role guard in layout.tsx — single enforcement point. shadcn Table with server-side pagination via RPCs. ~85% coverage."

### Task 1C-4: OAuth Google (~75% coverage)
Modificar `supabase/config.toml` — enable Google OAuth (placeholder client_id/secret for local dev).
Crear:
- `components/auth/oauth-button.tsx` — reusable `<OAuthButton provider="google" />`. signInWithOAuth. Loading state. Extensible for apple/github.
- `app/auth/callback/route.ts` — Route Handler. exchangeCodeForSession(code). Redirect to returnUrl or /protected.

Modificar:
- `components/auth/login-form.tsx` — add OAuthButton with "Or continue with" divider.
- `components/auth/sign-up-form.tsx` — same.

Env vars: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET → .env.example.

ADR-0018: /record-decision "Google OAuth first (largest market share). Reusable OAuthButton with provider prop — extensible for Apple/GitHub. Callback route handler exchanges code for session. Profile auto-created by DB trigger. ~75% coverage."

### Task 1C-5: Event Logging / Audit Trails (Application Layer)
Crear:
- `lib/audit/index.ts` — `auditAction(action, entityType, entityId, oldData?, newData?)`. Wraps logAudit() with standardized action names. Auto-captures user_id, tenant_id.
- `lib/audit/types.ts` — `AuditAction` const: 'user.profile.update', 'user.password.change', 'admin.user.deactivate', 'admin.settings.update', etc.
- Integrate into: account forms (profile update → auditAction), admin portal (deactivate/reactivate, settings → auditAction).

ADR-0019: /record-decision "Application-layer audit via auditAction() wrapper. Standardized action names (entity.field.verb). Integrated at service/hook level, not UI. Every mutation gets audit entry. ~90% coverage."

### Task 1C-6: Tests
- `tests/unit/account/profile-form.test.ts`, `tests/unit/email/send-email.test.ts`, `tests/unit/admin/admin-rpcs.test.ts`, `tests/unit/audit/audit-action.test.ts`
- `tests/e2e/account/account-page.spec.ts`, `tests/e2e/admin/admin-portal.spec.ts`, `tests/e2e/auth/oauth.spec.ts`

## Verificación
1. All tests pass
2. Account page: update profile, change password, deactivate
3. Admin: list users, deactivate, edit settings, view logs
4. OAuth: Google button on login/signup, callback route works
5. Audit: actions appear in audit_logs table

## Standards
- agent-os/standards/frontend/async-ui-states.md
- agent-os/standards/frontend/component-patterns.md
- agent-os/standards/supabase/rpc-first.md
- agent-os/standards/global/error-messages.md
- agent-os/standards/database/audit-fields.md
- agent-os/standards/react-query/query-patterns.md

## Commits
Un /senior-commit por task (1C-1 through 1C-6). Al terminar: merge feat/core-features → dev.
```

---

## Prompt 5 — Phase 1D: Stripe + File Uploads

```
Estoy ejecutando Phase 1D del master plan en ~/.claude/plans/peppy-hatching-pascal.md.
Lee la sección "Phase 1D — Stripe + File Uploads".

## Contexto

Blueprint boilerplate. Next.js 16 + Supabase + React 19 + shadcn/ui.
Phases 1A-1C done: core tables + RLS + RPCs, testing (Vitest + Playwright), 4-table logging,
route protection (guards, returnUrl), account page, admin portal, email templates (Resend),
OAuth Google, audit trails.

**Fintech rules:** money as integers (cents, never float), idempotency keys, audit trails.

## Tu branch

git checkout dev && git checkout -b feat/stripe-uploads

## Tareas (2 features en paralelo)

### Task 1D-1: Stripe Integration (~65% coverage, XL)
Install: `pnpm add stripe @stripe/stripe-js`

**Migration:** `supabase/migrations/XXXX_stripe_tables.sql`:
- `customers` — id (uuid PK), user_id (uuid FK profiles UNIQUE NOT NULL), tenant_id (uuid FK tenants), stripe_customer_id (text UNIQUE NOT NULL), + 6 audit fields
- `products` — id (uuid PK), tenant_id (uuid FK tenants), stripe_product_id (text UNIQUE NOT NULL), name (text NOT NULL), description (text), active (boolean DEFAULT true), metadata (jsonb DEFAULT '{}'), + 6 audit fields
- `prices` — id (uuid PK), product_id (uuid FK products NOT NULL), stripe_price_id (text UNIQUE NOT NULL), currency (text DEFAULT 'usd'), unit_amount (integer NOT NULL), interval (text CHECK in ('month','year','one_time')), active (boolean DEFAULT true), metadata (jsonb DEFAULT '{}'), + 6 audit fields
- `subscriptions` — id (uuid PK), customer_id (uuid FK customers NOT NULL), tenant_id (uuid FK tenants), stripe_subscription_id (text UNIQUE NOT NULL), status (text NOT NULL CHECK in ('trialing','active','canceled','incomplete','incomplete_expired','past_due','unpaid','paused')), price_id (uuid FK prices), current_period_start (timestamptz), current_period_end (timestamptz), cancel_at (timestamptz), canceled_at (timestamptz), trial_start (timestamptz), trial_end (timestamptz), metadata (jsonb DEFAULT '{}'), + 6 audit fields
- RLS: customers read own, subscriptions read own, products/prices read all authenticated. Admin read all. No direct INSERT/UPDATE from frontend (webhook-only).
- Indexes: customers(stripe_customer_id), products(stripe_product_id), subscriptions(stripe_subscription_id, status).

**Backend:**
- `lib/stripe/index.ts` — Stripe SDK singleton (server-only). Helpers: getOrCreateCustomer(userId), createCheckoutSession(priceId, customerId), createPortalSession(customerId)
- `lib/stripe/types.ts` — StripeWebhookEvent type, SubscriptionStatus union
- `lib/stripe/webhooks.ts` — handlers: handleCheckoutComplete, handleSubscriptionUpdate, handleSubscriptionDelete, handleInvoicePaid. Each: verify event → upsert DB → log integration → audit trail.
- `supabase/functions/stripe-webhook/index.ts` — Edge Function. Verify signature. Parse event. Dispatch to handler. Idempotency: check integration_logs for duplicate event IDs. Return 200 always.

**Frontend:**
- `app/api/stripe/checkout/route.ts` — Route Handler. Auth required. Creates checkout session, returns URL.
- `app/api/stripe/portal/route.ts` — Route Handler. Auth required. Creates portal session, returns URL.
- `components/pricing/pricing-table.tsx` — products + prices. Server component.
- `components/pricing/checkout-button.tsx` — client component. Calls /api/stripe/checkout, redirects.
- `components/account/subscription-info.tsx` — subscription status on account page.
- Admin: subscription list view.

Env vars: STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET → .env.example.

ADR-0020: /record-decision "Webhook-first Stripe: Stripe is source of truth, DB syncs via webhooks. Amounts in integer cents (never float). Idempotency via integration_logs duplicate check. Signature verification + replay prevention. Based on Vercel Stripe Subscription Starter. ~65% coverage, critical for monetization."

### Task 1D-2: File Uploads — Supabase Storage (~70% coverage, L)
**Migration:** `supabase/migrations/XXXX_storage_buckets.sql`:
- Buckets: avatars (public, 2MB, image/*), documents (private, 10MB), temp (private, 10MB)
- Storage RLS: avatars — anyone read, authenticated upload own path. documents/temp — authenticated read/write own path.
- pg_cron job: clean temp files older than 24h (or document as manual step).

**Backend:**
- `lib/storage/index.ts` — `uploadFile(bucket, path, file)`, `getPublicUrl(bucket, path)`, `getSignedUrl(bucket, path, expiresIn)`, `deleteFile(bucket, path)`, `listFiles(bucket, prefix)`. Server-side.
- `lib/storage/types.ts` — `StorageBucket`, `UploadResult`, `FileMetadata`

**Frontend:**
- Check Supabase UI for Dropzone first (`pnpm dlx shadcn@latest add https://supabase.com/ui/r/dropzone.json`). If not available, build custom.
- `components/file-upload/dropzone.tsx` — drag-and-drop + click. Preview, progress bar. Props: bucket, maxSize, acceptedTypes, onUpload.
- `components/file-upload/file-list.tsx` — download/delete actions.
- Integrate avatar upload into account page profile form.

ADR-0021: /record-decision "Three storage buckets: avatars (public, images, 2MB), documents (private, 10MB), temp (auto-cleaned 24h). Platform-first: Supabase UI Dropzone. Orphan cleanup via pg_cron. ~70% coverage."

### Task 1D-3: Tests
- `tests/unit/stripe/webhooks.test.ts` — each handler with mock events
- `tests/unit/stripe/checkout.test.ts` — checkout session creation
- `tests/unit/storage/upload.test.ts` — upload/download/delete
- `tests/e2e/stripe/checkout.spec.ts` — pricing page, checkout button (test mode)
- `tests/e2e/uploads/file-upload.spec.ts` — upload, verify, delete

## Verificación
1. All tests pass
2. Stripe: checkout → webhook → subscription active → account page → admin
3. Storage: avatar upload on account → document upload → download → delete
4. Audit + integration logs populated

## Post-Phase 1 (después de merge 1D a dev)
1. supabase migration squash (en dev)
2. supabase db reset — verificar todo desde cero
3. git checkout main && git merge --squash dev → "feat: Phase 1 — Foundation + Core Features"
4. git checkout dev && git merge main (sync)
5. /ship-feature → CHANGELOG + app-snapshot + roadmap
6. /update-docs → technical inventory completo

## Commits
/senior-commit per task. Merge feat/stripe-uploads → dev.
```

---

## Prompt 6 — Phase 2A: Communication + UX Polish

```
Estoy ejecutando Phase 2A del master plan en ~/.claude/plans/peppy-hatching-pascal.md.
Lee la sección "Phase 2A — Communication + UX Polish".

## Contexto

Blueprint boilerplate. Next.js 16 + Supabase + React 19 + shadcn/ui.
Phase 1 complete: core tables, multi-tenant, RLS, RPCs, testing, logging, route protection,
account page, admin portal, email (Resend), OAuth Google, audit trails, Stripe, file uploads.

## Tu branch

git checkout dev && git checkout -b feat/communication-ux

## Tareas (4 features en paralelo)

### Task 2A-1: Notifications — in-app + Realtime (L)
- Migration: `notifications` table — id, user_id, tenant_id, type, title, body, data (jsonb), read_at, + audit fields. RLS: read/update own only.
- RPCs: `get_my_notifications(p_page, p_unread_only)`, `mark_notification_read(p_id)`, `mark_all_read()`, `get_unread_count()`
- `lib/notifications/index.ts` — `sendNotification(userId, type, title, body, data?)` server function
- `components/notifications/notification-bell.tsx` — bell icon + unread badge + dropdown. Supabase Realtime subscription.
- `components/notifications/notification-list.tsx` — mark-as-read, click to navigate
- `lib/hooks/use-notifications.ts` — React Query + Realtime
- ADR-0022: "In-app notifications via DB + Supabase Realtime. Bell with unread badge. Mark as read via RPC. Web push deferred. ~85% coverage."

### Task 2A-2: Auth UI Popup/Modal (M)
- `components/auth/auth-dialog.tsx` — shadcn Dialog wrapping LoginForm + SignUpForm with tabs. Props: defaultTab, onSuccess, trigger.
- Modify forms to accept onSuccess callback (dialog mode) alongside redirect (page mode).
- ADR-0023: "Auth modal as Dialog wrapper — not a rewrite. Two modes: full-page and dialog. ~80% coverage."

### Task 2A-3: Onboarding Wizard (M)
- `components/onboarding/step-wizard.tsx` — reusable multi-step. Props: steps[], currentStep, onNext/onBack/onComplete.
- `components/onboarding/onboarding-flow.tsx` — profile, preferences, team/plan. Sets onboarding_completed_at. Skip option.
- Show on first login if onboarding_completed_at is null.
- ADR-0024: "Multi-step onboarding. Reusable StepWizard. Progress in profiles. Resume if abandoned. ~75% coverage."

### Task 2A-4: Cookie Consent Banner (S)
- `components/cookie-consent/cookie-banner.tsx` — bottom banner, accept/reject, localStorage.
- Modify PostHog init: only if consent given.
- `lib/cookie-consent/index.ts` — hasConsent(), giveConsent(), revokeConsent()
- ADR-0025: "Cookie consent for GDPR. localStorage state. PostHog conditional on consent. ~80% EU-facing."

### Task 2A-5: Tests for all features.

## Commits, merge feat/communication-ux → dev.
```

---

## Prompt 7 — Phase 2B: Data Features

```
Estoy ejecutando Phase 2B del master plan en ~/.claude/plans/peppy-hatching-pascal.md.

## Contexto

Blueprint boilerplate. Phase 1 + 2A complete.

## Tu branch

git checkout dev && git checkout -b feat/data-features

## Tareas

### Task 2B-1: Search — Postgres FTS (L)
- Migration: tsvector columns + GIN indexes on searchable tables
- RPC: `search_records(p_query, p_entity_types[], p_page)` — FTS across tables
- `components/search/search-input.tsx` — debounced, cmd+K shortcut
- `components/search/search-results.tsx` — grouped, highlighted
- ADR-0026: "Postgres FTS (tsvector/tsquery). GIN indexes. RPC-based. Upgrade path to Vector/Algolia."

### Task 2B-2: Data Export — CSV, PDF (M)
- `supabase/functions/export-data/index.ts` — Edge Function. Auth + admin. CSV streamed, PDF via jsPDF.
- `components/data-export/export-button.tsx` — dropdown: CSV, PDF.
- ADR-0027: "Edge Function for export. CSV streamed. PDF server-side."

### Task 2B-3: CSV Import (M, after 2B-2)
- `components/data-import/import-wizard.tsx` — upload, preview, map columns, validate, import.
- Uses papaparse.
- ADR-0028: "Client-side parse (papaparse), preview + validate, server-side import via RPC."

### Task 2B-4: Image Optimization (M)
- `lib/storage/image.ts` — `getOptimizedUrl(path, { width, height, quality, format })`. Supabase Transformations.
- `components/optimized-image.tsx` — wrapper with srcset.
- ADR-0029: "Supabase Image Transformations. getOptimizedUrl. WebP/AVIF. srcset."

### Task 2B-5: Rich Text Editor (M)
- Install: `pnpm add @tiptap/react @tiptap/starter-kit`
- `components/rich-text/editor.tsx` — Tiptap with toolbar.
- `components/rich-text/viewer.tsx` — read-only renderer.
- ADR-0030: "Tiptap: MIT, extensible, React. Stores as JSON."

### Task 2B-6: Tests.

## Commits, merge feat/data-features → dev.
```

---

## Prompt 8 — Phase 2C: Platform Features

```
Estoy ejecutando Phase 2C del master plan en ~/.claude/plans/peppy-hatching-pascal.md.

## Contexto

Blueprint boilerplate. Phase 1 + 2A + 2B complete.

## Tu branch

git checkout dev && git checkout -b feat/platform-features

## Tareas

### Task 2C-1: Invitation System (L)
- Migration: `invitations` table — id, tenant_id, email, role_name, invited_by, token (UNIQUE), expires_at, accepted_at, + audit.
- RPCs: create_invitation (admin), accept_invitation (token), list/revoke (admin).
- Email: admin-invite template. Magic link with token.
- `app/invite/[token]/page.tsx` — accept page.
- ADR-0031: "Magic link invitation. Auto-assign role + tenant. 7-day expiry. Resend/revoke."

### Task 2C-2: Background Jobs — pg_cron + Queues (L)
- Migration: `job_runs` table. Enable pg_cron. Scheduled jobs: temp cleanup, log retention.
- `lib/jobs/index.ts` — enqueueJob, getJobStatus, listJobRuns.
- ADR-0032: "pg_cron scheduled, pgmq async. job_runs for tracking. Edge Functions as executors."

### Task 2C-3: Webhooks Outgoing (L, after 2C-2)
- Migration: `webhook_endpoints`, `webhook_deliveries`.
- `lib/webhooks/index.ts` — deliverWebhook with HMAC + retry via pgmq.
- ADR-0033: "User-configurable endpoints. HMAC signing. Retry with backoff. Delivery logs."

### Task 2C-4: Impersonation (M)
- `lib/auth/impersonate.ts` — start/stop impersonation. Session/cookie for original admin ID.
- `components/impersonation-banner.tsx` — yellow banner.
- ADR-0034: "JWT claim-based impersonation. Visual banner. Full audit trail. RLS-aware."

### Task 2C-5: OAuth Apple (S)
- Config in supabase/config.toml. Add OAuthButton provider="apple".
- ADR-0035: "Apple OAuth for App Store compliance. Extends existing pattern."

### Task 2C-6: Auth Enhancements — Magic Link (M)
- Magic link option in login form. signInWithOtp({ email }).
- ADR-0036: "Magic link as passwordless option. Phone auth deferred to P3."

### Task 2C-7: Tests.

## Post-Phase 2
Squash to main: "feat: Phase 2 — High-Value Features". /ship-feature + /update-docs.

## Commits, merge feat/platform-features → dev.
```

---

## Prompt 9 — Phase 3A: Communication + AI

```
Estoy ejecutando Phase 3A del master plan en ~/.claude/plans/peppy-hatching-pascal.md.

## Contexto

Blueprint boilerplate. Phases 1-2 complete.

## Tu branch

git checkout dev && git checkout -b feat/communication-ai

## Tareas

### Task 3A-1: Chat — Supabase Realtime (XL)
- Migration: `conversations`, `messages`, `conversation_participants`.
- Supabase Realtime channels for live messages.
- Check Supabase UI Chat block first (platform-first).
- Components: conversation list, message thread, input, typing indicators.
- ADR-0037: "Supabase Realtime chat. Supabase UI Chat block as base. 1:1 + group."

### Task 3A-2: AI Features — Vercel AI SDK + OpenRouter (XL)
- Install: `pnpm add ai @ai-sdk/openai`
- `lib/ai/index.ts` — OpenRouter client, model selection.
- `app/api/ai/chat/route.ts` — streaming endpoint.
- Check Vercel AI Elements first (elements.ai-sdk.dev).
- Admin: system prompt config, model selection, rate limiting.
- ADR-0038: "OpenRouter gateway. Vercel AI SDK streaming. AI Elements UI. Admin-configurable."

### Task 3A-3: i18n — next-intl (L)
- Install: `pnpm add next-intl`
- URL-based: /en/dashboard, /es/dashboard. English + Spanish.
- ADR-0039: "next-intl. URL-based locale routing. EN + ES default."

### Task 3A-4: Comments/Threads (M, after 3A-1)
- Migration: `comments` with parent_id. Realtime. Nested replies.
- ADR-0040: "Self-referencing parent_id. Realtime. Reuses chat patterns."

### Task 3A-5: Tests.

## Commits, merge feat/communication-ai → dev.
```

---

## Prompt 10 — Phase 3B: Integrations + UI Library

```
Estoy ejecutando Phase 3B del master plan en ~/.claude/plans/peppy-hatching-pascal.md.

## Contexto

Blueprint boilerplate. Phases 1-3A complete.

## Tu branch

git checkout dev && git checkout -b feat/integrations-ui

## Tareas (almost all independent)

### 3B-1: API Keys Management (M)
- Migration: `api_keys` (hashed, scopes, rate limits, usage). Show key once.
- ADR-0041: "Hashed storage. Scope-based. Rate limiting. Usage tracking."

### 3B-2: SMS Add-on Guide (S, docs only)
- `docs/features/sms/installation-guide.md`

### 3B-3: Marketing Blocks Library (L)
- Hero, pricing, features, CTA, testimonials, FAQ. Tailwind UI / Preline base.
- ADR-0042: "Marketing blocks from Tailwind UI / Preline."

### 3B-4: Dashboard Widgets (L)
- Recharts, metric cards, progress bars, activity feed.
- ADR-0043: "Recharts wrappers. Metric cards. Activity feed."

### 3B-5: Reviews + Ratings (M)
- `reviews` table. Star rating component.

### 3B-6: Calendar/Scheduling (L)
- FullCalendar or react-day-picker. Cal.com embed.
- ADR-0044: "FullCalendar for views. Cal.com for booking."

### 3B-7: Form Builder (XL)
- JSON-config forms. Evaluate Typeform/Tally embeds first.
- ADR-0045: "JSON-config. Evaluate embeds before custom."

### 3B-8: Drag and Drop (M)
- @dnd-kit/core + @dnd-kit/sortable. SortableList wrapper.

### 3B-9: Address Autocomplete (M)
- Google Places or Mapbox. Browser geolocation.

### 3B-10: GitHub OAuth (S)
- Same pattern as Google/Apple.

### 3B-11: User Location Add-on Guide (S, docs only)
- `docs/features/location/installation-guide.md`

### 3B-12: Dynamic Navigation from DB (S)
- `nav_items` table. Admin-configurable menus.

### 3B-13: Tests.

## Post-Phase 3 (FINAL)
Squash to main: "feat: Phase 3 — Niche Features". /ship-feature + /update-docs.
Verify: fresh clone + supabase start + pnpm dev works with everything.

## Commits, merge feat/integrations-ui → dev.
```

---

## Resumen de Ejecución

| # | Prompt | Branch | Prerequisite | Size |
|---|--------|--------|-------------|------|
| 1 | Phase 0: Dev Infrastructure | feat/infra-setup | — | M |
| 2 | Phase 1A: Schema Foundation | feat/schema-foundation | Phase 0 | L |
| 3 | Phase 1B: Testing + Logging + Routes | feat/testing-logging-routes | 1A | L |
| 4 | Phase 1C: Core Features | feat/core-features | 1B | XL |
| 5 | Phase 1D: Stripe + Uploads | feat/stripe-uploads | 1C | XL |
| 6 | Phase 2A: Communication + UX | feat/communication-ux | Phase 1 | L |
| 7 | Phase 2B: Data Features | feat/data-features | Phase 1 | L |
| 8 | Phase 2C: Platform Features | feat/platform-features | Phase 1 | L |
| 9 | Phase 3A: Communication + AI | feat/communication-ai | Phase 2 | XL |
| 10 | Phase 3B: Integrations + UI | feat/integrations-ui | Phase 2 | XL |

**Phases 2A, 2B, 2C pueden correr en paralelo** (después de Phase 1 completa).
**Phases 3A, 3B pueden correr en paralelo** (después de Phase 2 completa).
