# Test Coverage Baseline — 2026-05-03

**Phase:** 1A — Read-only coverage analysis  
**Scope:** Full monorepo (apps/web, apps/mobile, packages, supabase)  
**Standards applied:** pareto-testing, testing-strategy, mocking-strategy, test-file-organization

---

## 1. Executive Summary

| Tier | Files with tests | Total source files in scope | Coverage % (files) | Gap count |
|------|-----------------|----------------------------|--------------------|-----------|
| P0 (deploy gate) | 12 | 17 | ~71% | 5 critical gaps |
| P1 (PR gate) | 19 | 31 | ~61% | 12 gaps |
| P2 (nice-to-have) | 10 | 55+ | ~18% | 45+ gaps |
| **Total** | **51** | **103** | **~50%** | **62+ gaps** |

**Test file distribution:**
- `apps/web/tests/unit/`: 31 files
- `apps/mobile/__tests__/`: 9 files
- `packages/hooks/__tests__/`: 5 files
- `packages/utils/__tests__/`: 4 files
- `packages/validators/__tests__/`: 2 files
- **Total: 51 test files**

**Overall health:** Solid P0 auth foundation exists. Primary gaps are in: proxy.ts route protection, server action completeness (brand-settings, completeOnboarding, redirect-by-role), realtime hooks, useFileUpload, Edge Function testing, and packages/db error module.

**Estimated functional coverage:** ~50% by file count, ~65% by risk weight (P0 auth domain is well-covered).

---

## 2. Coverage Matrix per Domain

### 2.1 Auth Domain — `apps/web/lib/auth/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `redirect.ts` | `validateRedirectUrl`, `DEFAULT_AUTHENTICATED_ROUTE` | `auth/redirect.test.ts` | **Full** |
| `guards.ts` | `requireAuth`, `requireActiveUser`, `requireRole` | `auth/route-guards.test.ts` | **Full** |
| `action-guards.ts` | `requireAuthAction`, `requireActiveUserAction`, `requireRoleAction`, `requireAdminAction` | `auth/action-guards.test.ts` | **Full** |
| `server-actions.ts` | `logAuthEvent`, `recordConsent` | `auth/server-actions.test.ts` | **Full** |
| `logout.ts` | `performLogout` | `auth/logout.test.ts` | **Full** |
| `use-auth-form.ts` | `useAuthForm` | `auth/use-auth-form.test.tsx` | **Full** |
| `redirect-by-role.ts` | `resolveRedirectByRole` | None | **GAP** |
| `consent-config.ts` | `CONSENT_CONFIG` (constants only) | None | P2 — low risk |
| `login-reasons.ts` | `BLOCKING_REASONS`, `REASON_MESSAGES` (constants) | None | P2 — low risk |

**Auth domain summary: 6/9 files covered. 1 functional gap (redirect-by-role P1).**

---

### 2.2 Proxy / Session Management — `apps/web/lib/supabase/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `proxy.ts` | `isPublicRoute`, `updateSession`, `PUBLIC_ROUTES`, `PUBLIC_FILES` | None | **P0 GAP** |
| `client.ts` | Browser Supabase client factory | None | P2 (framework wrapper) |
| `server.ts` | Cookie-bound server client factory | None | P2 (framework wrapper) |
| `anon.ts` | Anon server client factory | None | P2 (framework wrapper) |
| `service.ts` | Service-role client factory | None | P2 (framework wrapper) |
| `edge.ts` | Edge Supabase client factory | None | P2 (framework wrapper) |

**Proxy domain summary: 0/1 critical files covered. `isPublicRoute` is the highest-risk untested function.**

---

### 2.3 Server Actions — `apps/web/lib/actions/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `with-action.ts` | `withAction` | `actions/with-action.test.ts` | **Full** |
| `types.ts` | `actionOk`, `actionFail` | Tested indirectly | Adequate |
| `app-settings.ts` | `upsertAppSettingAction` | `admin/app-settings.test.ts` | **Full** |
| `brand-settings.ts` | `updateBrandSettingsAction` | None | **P1 GAP** |
| `onboarding.ts` | `completeOnboardingAction` | None (only orchestrator tested) | **P1 GAP** |
| `admin/upsert-legal-page.ts` | `upsertLegalPageAction` | `admin/upsert-legal-page.test.ts` | **Full** |

**Actions domain summary: 3/6 files covered. 2 action gaps (brand-settings, onboarding).**

---

### 2.4 Admin Domain — `apps/web/lib/admin/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `server-actions.ts` | `logAdminAction` | None | **P1 GAP** |
| `utils.ts` | `getActionVariant`, `getRoleBadgeVariant`, `getStatusBadgeVariant` | `admin/admin-ui.test.ts` | **Full** |

**Admin domain summary: 1/2 files. `logAdminAction` untested (audit trail for admin mutations).**

---

### 2.5 Hooks — `apps/web/lib/hooks/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `use-admin-users.ts` | `useAdminUsers` | `hooks/use-admin-users.test.ts` | **Full** |
| `use-app-settings.ts` | `useAppSettings` | `hooks/use-app-settings.test.ts` | **Full** |
| `use-realtime-admin-users.ts` | `useRealtimeAdminUsers` | None | **P1 GAP** |
| `use-file-upload.ts` | `useFileUpload` | None | **P1 GAP** |
| `use-token-preview.ts` | Token preview hook | None | P2 |
| `use-scrolled.ts` | `useScrolled` | None | P2 |
| `use-report-boundary-error.ts` | Error boundary hook | None | P2 |
| `use-mobile.ts` | Responsive breakpoint hook | None | P2 |
| `use-lazy-ref.ts` | Lazy ref hook | None | P2 |
| `use-isomorphic-layout-effect.ts` | Layout effect hook | None | P2 |
| `use-as-ref.ts` | Ref stability hook | None | P2 |

**Hooks domain summary: 2/11 files covered. 2 P1 gaps (realtime, file-upload).**

---

### 2.6 Settings / Caching — `apps/web/lib/settings/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `get-public-app-settings.ts` | `getPublicAppSettings`, `fetchPublicAppSettings` (unstable_cache) | None | **P1 GAP** |

**Settings domain summary: 0/1 files. Cache invalidation logic untested.**

---

### 2.7 Storage Domain — `apps/web/lib/storage/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `file-actions.ts` | `createUploadUrl`, `confirmFile`, `deleteFile` | `storage/file-actions.test.ts` | **Full** |
| `avatars.ts` | `uploadAvatar`, `deleteAvatar` | `storage/avatars.test.ts` | **Full** |
| `avatars-server.ts` | `getAvatarUrl`, `deleteAvatarAdmin` | `storage/avatars-server.test.ts` | **Full** |
| `constants.ts` | Storage constants | Covered indirectly | Adequate |

**Storage domain summary: 3/4 files covered. Storage is well-tested.**

---

### 2.8 Logging / Observability — `apps/web/lib/logging/` + `lib/observability/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `logging/index.ts` | `logError`, `logWarn`, `logInfo`, `logDebug`, `logAudit`, `logAnalytics` | `logging/logging.test.ts` | **Full** |
| `observability/environment.ts` | `isObservabilityEnabled` | `observability/environment.test.ts` | **Full** |
| `observability/index.ts` | `reportError`, `trackEvent`, `identifyUser`, `resetUser` | `observability/observability.test.ts` | **Full** |
| `observability/flags.ts` + `flags-server.ts` | Feature flags | None | P2 |

**Logging/Observability summary: 3/5 files covered. Core logging well-tested.**

---

### 2.9 Consent — `apps/web/lib/consent/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `consent/index.ts` | `getConsentStatus`, `setConsentStatus`, `subscribeToConsentChanges` | `consent/consent.test.ts` | **Full** |

**Consent domain summary: 1/1 files covered. Complete.**

---

### 2.10 Onboarding — `apps/web/lib/onboarding/`

| File | Functions / exports | Test file | Coverage |
|------|--------------------|-----------|-|
| `run-completion.ts` | `runOnboardingCompletion` | `onboarding/run-completion.test.ts` | **Full (orchestrator)** |

**Onboarding domain: `completeOnboardingAction` (the actual server action) has no test. See Actions gap.**

---

### 2.11 Route Handlers — `apps/web/app/`

| Route | Handler | Test file | Coverage |
|-------|---------|-----------|---------|
| `(auth)/callback/route.ts` | OAuth PKCE code exchange | `auth/callback-route.test.ts` | **Full** |
| `(auth)/confirm/route.ts` | Email confirmation link | `auth/confirm-route.test.ts` | **Full** |
| `api/ai/chat/route.ts` | AI streaming chat endpoint | None | **P1 GAP** |

**Route handlers summary: 2/3 covered. AI chat handler untested (auth + streaming).**

---

### 2.12 packages/hooks

| File | Test file | Coverage |
|------|-----------|---------|
| `use-profile.ts` | `use-profile.test.ts` | **Full** |
| `use-admin-audit-logs.ts` | `use-admin-audit-logs.test.ts` | **Full** |
| `use-legal-pages.ts` | `use-legal-pages.test.ts` | **Full** |
| `use-horizontal-overflow.ts` | `use-horizontal-overflow.test.ts` | **Full** |
| `query-config.ts` | `query-config.test.ts` | **Full** |
| `use-notifications.ts` | `notifications.test.ts` (in apps/web) | **Partial — useMarkAllRead untested** |
| `use-realtime-profile.ts` | None | **P1 GAP** |
| `use-realtime-app-settings.ts` | None | **P1 GAP** |
| `use-realtime-legal-pages.ts` | None | **P1 GAP** |
| `use-realtime-admin-audit-logs.ts` | None | **P1 GAP** |

**packages/hooks summary: 5/10 hooks covered. 4 realtime hooks have zero tests.**

---

### 2.13 packages/utils

| File | Test file | Coverage |
|------|-----------|---------|
| `cn.ts` | `cn.test.ts` | **Full** |
| `initials.ts` | `initials.test.ts` | **Full** |
| `format-updated-at.ts` | `format-updated-at.test.ts` | **Full** |
| `sanitize.ts` | `sanitize.test.ts` | **Full** |
| `format-date.ts` | None | **P2 GAP** |
| `format-number.ts` | None | **P2 GAP** |

**packages/utils summary: 4/6 files covered.**

---

### 2.14 packages/validators

| File | Test file | Coverage |
|------|-----------|---------|
| `password-schemas.ts` | `password-schemas.test.ts` + `validate-password.test.ts` | **Full** |

**packages/validators summary: 1/1 files covered.**

---

### 2.15 packages/db

| File | Test file | Coverage |
|------|-----------|---------|
| `src/errors.ts` | `errors/supabase-errors.test.ts` (in apps/web) | **Full** |
| `src/client.ts` / `.web.ts` / `.native.ts` | None | P2 (factory wrappers) |

**packages/db summary: 1/2 effective files covered. Error mapping tested.**

---

### 2.16 Edge Functions — `supabase/functions/`

| Function | Test file | Coverage |
|----------|-----------|---------|
| `send-email/index.ts` | `email/send-email.test.ts` (tests the lib wrapper, not the Edge Function) | **Partial** |
| `send-push/index.ts` | `notifications/create-notification.test.ts` (tests RPC wrapper) | **Partial** |
| `_shared/envelope.ts` | None | **P1 GAP** |
| `_shared/rate-limit.ts` | None | **P1 GAP** |
| `_shared/email.ts` | None | **P2** |
| `_shared/supabase-client.ts` | None | P2 (factory) |

**Edge Functions: 0 direct Deno unit tests. Partial coverage via companion lib tests.**

---

### 2.17 Supabase RPCs (SQL functions)

**50+ RPCs defined in migrations.** Testing strategy (no mock Supabase for RLS) means true integration tests require a live local DB.

| RPC | Contract test | Integration test | Coverage |
|-----|--------------|-----------------|---------|
| `get_my_profile` | `rpcs/core-rpcs.test.ts` (mock) | None | **Mock-only** |
| `get_app_settings` | `rpcs/core-rpcs.test.ts` (mock) | None | **Mock-only** |
| `deactivate_user` | `admin/admin-rpcs.test.ts` | None | **Mock-only** |
| `reactivate_user` | `admin/admin-rpcs.test.ts` | None | **Mock-only** |
| `get_admin_users` | `admin/admin-rpcs.test.ts` | None | **Mock-only** |
| `record_consent` | `auth/server-actions.test.ts` | None | **Mock-only** |
| `upsert_legal_page` | `admin/upsert-legal-page.test.ts` | None | **Mock-only** |
| `complete_onboarding` | None | None | **GAP** |
| `update_brand_settings` | None | None | **GAP** |
| `create_user_file` | `storage/file-actions.test.ts` | None | **Mock-only** |
| `register_push_token` | None | None | **GAP** |
| `check_and_record_webhook_event` | None | None | **GAP — idempotency critical** |
| `bulk_insert_notifications` | `notifications/create-notification.test.ts` | None | **Mock-only** |
| `get_my_notifications` | `notifications/notifications.test.ts` | None | **Mock-only** |
| All broadcast trigger RPCs (6) | None | None | P2 — trigger functions |
| All `is_admin`, `is_org_admin` helper RPCs | None | None | P1 — used in RLS |

**RPC summary: ~15 RPCs have mock-level contract tests. ~35 have zero tests. No true RLS integration tests exist.**

---

### 2.18 Mobile — `apps/mobile/`

| Screen/Module | Test file | Coverage |
|---------------|-----------|---------|
| `(auth)/login.tsx` | `auth/login.test.tsx` | **Full** |
| `(auth)/sign-up.tsx` | `auth/sign-up.test.tsx` | **Full** |
| `(auth)/forgot-password.tsx` | `auth/forgot-password.test.tsx` | **Full** |
| `(auth)/auth/callback.tsx` | None | **P0 GAP** |
| `(auth)/update-password.tsx` | None | **P1 GAP** |
| `lib/auth/oauth.ts` | `auth/oauth.test.ts` | **Full** |
| `lib/auth-context.tsx` | None | **P0 GAP** |
| `(app)/index.tsx` (dashboard) | `dashboard/dashboard.test.tsx` | **Full** |
| `(app)/account.tsx` | `account/profile.test.tsx` | **Full** |
| `(app)/admin/users.tsx` | `admin/users.test.tsx` | **Full** |
| `(app)/notifications.tsx` | None | **P1 GAP** |
| `(app)/admin/settings.tsx` | None | **P1 GAP** |
| `lib/notifications/register.ts` | `notifications/register.test.ts` | **Full** |
| `components/notification-bell.tsx` | `notifications/notification-bell.test.tsx` | **Full** |
| `lib/notifications/handler.ts` | None | **P1 GAP** |
| `lib/notifications/route-allowlist.ts` | None | P2 |
| `lib/storage/avatar.native.ts` | None | P2 |

**Mobile summary: 9/17 key files covered. 2 P0 gaps (auth-context, callback). 4 P1 gaps.**

---

## 3. P0 Gaps Table (Deploy Gate)

| File : Function | Risk if Untested | Suggested Test Type |
|-----------------|-----------------|---------------------|
| `apps/web/lib/supabase/proxy.ts : isPublicRoute()` | Open redirect: a wrong entry in PUBLIC_ROUTES exposes an auth-required route to unauthenticated users, or blocks access to a legitimate public route. The function uses prefix-match which is subtle. | Unit (vitest) — test known public routes, known protected routes, PUBLIC_FILES exact match, root `/` edge case, route prefix vs full-path collision |
| `apps/web/lib/supabase/proxy.ts : updateSession()` | If the session refresh breaks (wrong cookie handling, missing supabaseResponse return), all users get randomly logged out. Critical for Fluid compute correctness. | Integration (vitest + mock NextRequest) — test cookie passthrough, redirect to login for unauth, session refresh flow |
| `apps/mobile/src/lib/auth-context.tsx` | The entire mobile auth state machine: session lifecycle, AppState background refresh, and `onAuthStateChange` cleanup. A bug here means all mobile screens see wrong auth state. | Unit (Jest + RNTL) — mock supabase.auth, test state transitions (signed-in, signed-out, background-resume), cleanup on unmount |
| `apps/mobile/src/app/(auth)/auth/callback.tsx` | OAuth PKCE callback for mobile. A bug here silently leaves the user stuck on the auth screen after Google/Apple sign-in. | Unit (Jest + RNTL) — test successful exchange, error from Supabase, missing `code` param |
| `supabase/functions/_shared/envelope.ts : envelopeError, envelopeOk` | All Edge Function responses use this envelope. A shape change breaks every Edge Function caller (the send-email and send-push functions return `{ data, error }` via this helper). | Unit (Deno test or vitest) — test envelope shapes, status codes, CORS headers |

---

## 4. P1 Gaps Table (PR Gate)

| File : Function | Risk if Untested | Suggested Test Type |
|-----------------|-----------------|---------------------|
| `apps/web/lib/actions/brand-settings.ts : updateBrandSettingsAction` | Zod validation for hex colors, font family, border radius, app name. Invalid input silently persists malformed brand settings. | Unit (vitest) — test schema rejections, happy path, admin guard |
| `apps/web/lib/actions/onboarding.ts : completeOnboardingAction` | The RPC call (`complete_onboarding`) is never independently tested. The orchestrator test (`run-completion.test.ts`) mocks this action. | Unit (vitest) — test RPC call, error propagation via withAction |
| `apps/web/lib/admin/server-actions.ts : logAdminAction` | Admin audit trail. A silent failure here leaves admin mutations unlogged, breaking compliance requirements. | Unit (vitest) — test user resolution, logAudit call, error swallowing |
| `apps/web/lib/settings/get-public-app-settings.ts : getPublicAppSettings` | Cache-wrapped function using `unstable_cache` + anon client. Bugs here break every unauthenticated page that needs app settings (e.g., support email in footer). | Unit (vitest) — mock anon client, test fallback on RPC error, `supportEmail` field extraction |
| `apps/web/app/api/ai/chat/route.ts : POST` | Auth check (cookie vs. Bearer), message validation, 401/400 responses. A missing auth check would expose AI inference to unauthenticated users. | Unit (vitest + mock Request) — test cookie auth path, Bearer auth path, missing messages, 401 for unauth |
| `apps/web/lib/auth/redirect-by-role.ts : resolveRedirectByRole` | Post-login redirect routing. A bug sends all admins to the wrong route after login. Includes timeout race condition (`Promise.race`). | Unit (vitest) — test admin redirect, standard redirect, timeout fallback, RPC error fallback |
| `packages/hooks/src/use-realtime-profile.ts : useRealtimeProfile` | Channel setup, user ID resolution, `broadcast` subscription, and cleanup on unmount. Race condition if `cancelled=true` arrives during async `setup()`. | Unit (vitest + @testing-library/react) — test channel subscribe/cleanup, cancelled-before-setup race |
| `packages/hooks/src/use-realtime-app-settings.ts` | Same pattern as above for app settings invalidation. | Unit (vitest + RTL) |
| `packages/hooks/src/use-realtime-legal-pages.ts` | Same pattern for legal page cache invalidation. | Unit (vitest + RTL) |
| `packages/hooks/src/use-realtime-admin-audit-logs.ts` | Admin audit log cache invalidation. | Unit (vitest + RTL) |
| `apps/mobile/src/lib/notifications/handler.ts` | Push notification deep-link routing. A bug here means tapping a notification sends the user to the wrong screen. | Unit (Jest) — test route mapping, notification data parsing |
| `apps/mobile/src/app/(app)/notifications.tsx` | Notification list + mark-read interaction on mobile. | Widget (Jest + RNTL) |
| `supabase/functions/_shared/rate-limit.ts` | Rate limiting for Edge Functions. If broken, send-email and send-push become unbounded API callers. | Unit (Deno test or vitest) |
| `packages/hooks/src/use-notifications.ts : useMarkAllRead` | Optimistic update rollback: if `mark_all_notifications_read` fails, all notifications must revert to unread. Only `useMarkRead` is tested. | Unit (vitest + RTL) — test rollback on RPC error, optimistic unread-count reset |

---

## 5. P2 Gaps Table (Low Priority)

| Domain | Files / Functions | Notes |
|--------|-------------------|-------|
| `packages/utils/src/format-date.ts` | `formatDate`, `formatDateTime`, `formatTime`, `formatDateLong` | Pure formatters, low risk. Locale-dependent output is tricky to test deterministically without fixing locale. |
| `packages/utils/src/format-number.ts` | `formatNumber`, `formatCurrency`, `formatPrice`, `formatFileSize` | Pure formatters. `formatFileSize` has boundary math worth a test. |
| `apps/web/lib/auth/consent-config.ts` | `CONSENT_CONFIG` (env-driven constants) | Constants only. No logic. |
| `apps/web/lib/auth/login-reasons.ts` | `BLOCKING_REASONS`, `REASON_MESSAGES` | Constants only. |
| `apps/web/lib/supabase/client.ts / server.ts / anon.ts / service.ts / edge.ts` | Supabase client factory wrappers | Framework configuration. Testing factory creation would test Supabase SDK internals. Skip. |
| `apps/web/lib/hooks/use-scrolled.ts` | Scroll position tracking | Browser DOM hook. Integration test if scroll behavior causes visual regressions. |
| `apps/web/lib/hooks/use-token-preview.ts` | CSS token preview | UI utility with no business logic. |
| `apps/web/lib/hooks/use-mobile.ts` | Responsive breakpoint hook | Window resize hook; jsdom doesn't support real resize. |
| `apps/web/lib/marketing/site-config.ts` | Marketing constants | Constants only. |
| `apps/web/lib/observability/flags.ts + flags-server.ts` | Feature flags | Thin PostHog wrappers. |
| `apps/web/lib/validation/string-validation.ts` | `trimmedString`, `nonWhitespaceString` | Zod schema helpers. Covered transitively by any test that uses them. |
| `apps/web/lib/sanitize-html.ts` | `sanitizeHtml` | HTML sanitization. Worth testing with known XSS vectors but not P0/P1. |
| `apps/mobile/src/lib/notifications/route-allowlist.ts` | Push notification route allowlist | Constants + allowlist check. Simple enough. |
| `apps/mobile/src/lib/storage/avatar.native.ts` | Mobile avatar upload | Storage wrapper; covered by web avatar tests in principle. |
| `apps/mobile/src/app/(app)/admin/settings.tsx` | Mobile admin settings | UI only; no critical logic. |
| `apps/web/app/(marketing)/**` pages | Marketing static pages | No logic. |
| `apps/web/components/**` (145 files) | UI components | shadcn primitives in `ui/` are never tested. Custom components with logic (e.g., `file-upload.tsx`) could use widget tests. |

---

## 6. Stale Tests (Potential)

| Test File | Potential Issue | Verification Needed |
|-----------|----------------|---------------------|
| `apps/web/tests/unit/onboarding/run-completion.test.ts` | Imports `DEFAULT_BRAND_SETTINGS` from `@/types/brand-settings`. This type path (`apps/web/types/brand-settings.ts`) exists but is NOT the server action's source (`lib/actions/brand-settings.ts`). The test may be testing an orchestrator that uses a type from a separate file — structurally valid but worth verifying these are in sync. | Run `pnpm test:pr` and confirm no import errors |
| `apps/web/tests/unit/rpcs/core-rpcs.test.ts` | Tests call `mockRpc("get_my_profile")` directly on a mock — this verifies mock behavior, not real RPC contract. The pattern is a contract stub, not a true integration test. | Low risk — acceptable for P1 contract tests |
| `packages/hooks/__tests__/use-profile.test.ts` | Mocks `use-realtime-profile` entirely. If realtime integration is the source of a profile update bug, this test will not catch it. | Acceptable isolation — pair with realtime hook test when writing |

**No tests reference deleted files. No obvious dead imports detected.**

---

## 7. Top 10 Highest-Leverage Tests to Write Next (Pareto)

Ranked by: risk surface × ease of test × forkability value (Blueprint is a template — tests propagate to every fork).

| # | Test | Why High Leverage | Effort |
|---|------|-------------------|--------|
| 1 | `isPublicRoute()` in `proxy.ts` | Every request goes through this. Wrong prefix exposes admin routes to public or breaks public pages. Easy to unit test with plain strings. | Low |
| 2 | `resolveRedirectByRole()` in `redirect-by-role.ts` | Post-login redirect is P0 UX. The timeout race (`Promise.race`) is a concurrency bug waiting to happen. Tests in <30 lines. | Low |
| 3 | `useRealtimeProfile` + `useRealtimeAdminUsers` (cancel race) | The `cancelled = true` + async `setup()` pattern appears in 4+ realtime hooks. One well-written test pattern covers all of them. The race condition is the key edge case. | Medium |
| 4 | Mobile `auth-context.tsx` — `onAuthStateChange` + `AppState` | The mobile auth state machine is untested. A bug here means the entire mobile app sees wrong session state. Highest-value mobile test. | Medium |
| 5 | `updateBrandSettingsAction` — schema validation | Zod discriminated union validation. Tests confirm invalid hex, non-string values, and missing required fields are rejected before RPC is called. Tests in <40 lines. | Low |
| 6 | `getPublicAppSettings()` — cache + fallback | The `unstable_cache` wrapper + anon client + fallback logic needs one test each for: RPC success, RPC error (returns fallback), cache tag constant. | Low |
| 7 | `completeOnboardingAction` — RPC wire-up | The action is only 5 lines but is completely untested. High symbolic value in a forkable template. | Low |
| 8 | `logAdminAction` — audit trail | Admin mutations without audit logging is a compliance failure. Test should verify: user ID resolved server-side, `logAudit` called with correct params, errors swallowed. | Low |
| 9 | `envelopeOk` / `envelopeError` in `supabase/functions/_shared/envelope.ts` | Every Edge Function response uses this. Shape correctness and CORS headers in one test file. | Low |
| 10 | `useMarkAllRead` — optimistic rollback | The mutation is in production but only `useMarkRead` is tested. Rollback on RPC failure (reverting cache to previous state) is the interesting edge case. | Medium |

---

## 8. Phase 4 Recommended Test Writing Sequence

### Phase 4A: Proxy + Auth Completions (P0 closures)

1. `proxy.ts` — `isPublicRoute()` unit tests (5-8 cases: public routes, protected routes, PUBLIC_FILES, root, prefix collision)
2. `auth/redirect-by-role.ts` — `resolveRedirectByRole()` unit tests (admin redirect, standard fallback, timeout race, RPC error)
3. Mobile `auth-context.tsx` — `AuthProvider` state machine (RNTL, mock supabase)
4. Mobile `(auth)/auth/callback.tsx` — OAuth exchange (RNTL, mock expo-router)

**Gate: run `pnpm test:critical` + mobile test suite before moving to Phase 4B.**

### Phase 4B: Server Action Completions (P1)

5. `actions/brand-settings.ts` — `updateBrandSettingsAction` (schema + guard + RPC path)
6. `actions/onboarding.ts` — `completeOnboardingAction` (minimal RPC wire-up)
7. `admin/server-actions.ts` — `logAdminAction` (user ID resolution, logAudit call)
8. `settings/get-public-app-settings.ts` — cache + fallback test

### Phase 4C: Realtime Hooks (P1)

9. Template test for realtime hooks — covers the `cancelled` race condition pattern
10. Apply to: `use-realtime-profile`, `use-realtime-app-settings`, `use-realtime-legal-pages`, `use-realtime-admin-audit-logs`

**Reuse one shared test pattern; do not write 4 independent tests from scratch.**

### Phase 4D: Edge Function Shared Utilities (P1)

11. `supabase/functions/_shared/envelope.ts` — shape + status + CORS
12. `supabase/functions/_shared/rate-limit.ts` — rate limiting logic

### Phase 4E: AI Chat Route + Mutation Completions (P1)

13. `api/ai/chat/route.ts` — auth paths, validation, 401/400 responses
14. `use-notifications.ts` → `useMarkAllRead` optimistic rollback

### Phase 4F: P2 Utilities (when bandwidth allows)

15. `format-date.ts`, `format-number.ts` — formatters with fixed locale
16. `sanitize-html.ts` — XSS vector tests

---

## Appendix: Test File Index (as of 2026-05-03)

```
apps/web/tests/unit/
  actions/with-action.test.ts
  admin/admin-rpcs.test.ts
  admin/admin-ui.test.ts
  admin/app-settings.test.ts
  admin/legal-page-editor.test.tsx
  admin/upsert-legal-page.test.ts
  audit/audit-constants.test.ts
  auth/action-guards.test.ts
  auth/callback-route.test.ts
  auth/confirm-route.test.ts
  auth/logout.test.ts
  auth/redirect.test.ts
  auth/route-guards.test.ts
  auth/server-actions.test.ts
  auth/use-auth-form.test.tsx
  consent/consent.test.ts
  email/send-email.test.ts
  errors/supabase-errors.test.ts
  hooks/use-admin-users.test.ts
  hooks/use-app-settings.test.ts
  lib/data-table/pagination-pages.test.ts
  logging/logging.test.ts
  notifications/create-notification.test.ts
  notifications/notifications.test.ts
  observability/environment.test.ts
  observability/observability.test.ts
  onboarding/run-completion.test.ts
  rpcs/core-rpcs.test.ts
  storage/avatars-server.test.ts
  storage/avatars.test.ts
  storage/file-actions.test.ts

apps/mobile/__tests__/
  account/profile.test.tsx
  admin/users.test.tsx
  auth/forgot-password.test.tsx
  auth/login.test.tsx
  auth/oauth.test.ts
  auth/sign-up.test.tsx
  dashboard/dashboard.test.tsx
  notifications/notification-bell.test.tsx
  notifications/register.test.ts

packages/hooks/__tests__/
  query-config.test.ts
  use-admin-audit-logs.test.ts
  use-horizontal-overflow.test.ts
  use-legal-pages.test.ts
  use-profile.test.ts

packages/utils/__tests__/
  cn.test.ts
  format-updated-at.test.ts
  initials.test.ts
  sanitize.test.ts

packages/validators/__tests__/
  password-schemas.test.ts
  validate-password.test.ts

Total: 51 test files
```
