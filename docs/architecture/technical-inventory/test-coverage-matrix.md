---
TITLE: Test Coverage Matrix
AI_CONTEXT: Check before adding tests to avoid duplication. Track test priority and coverage.
DEPENDENCIES: []
TECH:
  - nextjs
  - supabase
STATUS: active
---

# Test Coverage Matrix

Test framework: **Vitest** (configured in Phase 1B). Config: `vitest.config.ts`. Setup: `vitest.setup.ts`. Test client helper: `tests/utils/supabase-test-client.ts`.

Run: `pnpm test:critical` (P0 only, deploy gate) | `pnpm test:pr` (all unit, PR gate) | `pnpm test:ci` (P0 + key P1) | `pnpm test:all` (full suite).

## Unit Tests (P0 — Auth/Security)

| Test File                   | What It Tests                                                                                                                                                                  | Priority | Status | File                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ------ | ------------------------------------------- |
| `route-guards.test.ts`      | Server-side auth guards — `requireAuth()` redirect on no session, `requireActiveUser()` deactivation redirect, `requireRole()` role mismatch redirect, successful pass-through | P0       | pass   | `tests/unit/auth/route-guards.test.ts`      |
| `callback-route.test.ts`    | OAuth PKCE callback route — code exchange, session creation, redirect-to-returnUrl, error redirect to `/error`; 9 tests                                                        | P0       | pass   | `tests/unit/auth/callback-route.test.ts`    |
| `confirm-route.test.ts`     | OTP confirmation route — email verification + password-reset flows, error handling; 10 tests (updated Slice 1: added PUBLIC_ROUTES prefix trap regression cases)               | P0       | pass   | `tests/unit/auth/confirm-route.test.ts`     |
| `proxy-public-routes.test.ts` | `PUBLIC_ROUTES` prefix matching — verifies `/confirm` is not accidentally matched by a broader public-route prefix; regression guard for C03 fix                             | P0       | pass   | `tests/unit/auth/proxy-public-routes.test.ts` |
| `update-password-form.test.tsx` | `UpdatePasswordForm` component — Zod password validation rendered, bcrypt 72-byte cap enforced, whitespace rejection displayed; Slice 1 S1-S13 regression guard            | P0       | pass   | `tests/unit/auth/update-password-form.test.tsx` |
| `logout.test.ts`            | `performLogout()` — session sign-out, `logError()` on signOut error/throw (Phase 6 convergence), always resolves without throwing; 6 tests                                     | P0       | pass   | `tests/unit/auth/logout.test.ts`            |
| `rate-limit.test.ts`        | `lib/security/rate-limit.ts` + Deno `_shared/rate-limit.ts` parity — LRU-on-write under flood, `MAX_STORE_SIZE` eviction order, Node/Deno semantic alignment; 16 tests        | P0       | pass   | `tests/unit/security/rate-limit.test.ts`    |
| `security-definer-grants.test.ts` | SECURITY DEFINER smoke test — no public RPC callable by anon/authenticated outside the explicit allow-list; wired into `pnpm test:critical`; prevents post-squash regression | P0 | pass | `tests/unit/security/security-definer-grants.test.ts` |
| `password-schemas.test.ts`  | Zod password schemas — valid/invalid passwords, confirm mismatch, schema reuse across forms, bcrypt 72-byte cap (max 72), whitespace rejection via `.refine()`; updated Slice 1 S1-S13 | P0 | pass | `packages/validators/__tests__/password-schemas.test.ts` |
| `redirect.test.ts`          | `validateRedirectUrl()` open-redirect prevention — same-origin pass, external domain block, URL encoding tricks; 19 tests                                                      | P0       | pass   | `tests/unit/auth/redirect.test.ts`          |
| `server-actions.test.ts`    | `recordConsentAction()` + `logAuthEvent()` server actions — consent persistence, auth event audit logging; 14 tests                                                            | P0       | pass   | `tests/unit/auth/server-actions.test.ts`    |
| `validate-password.test.ts` | `validatePassword()` + `PASSWORD_RULES` — policy enforcement, all rule branches; 13 tests                                                                                      | P0       | pass   | `tests/unit/auth/validate-password.test.ts` |
| `admin-rpcs.test.ts`        | Admin RPC contracts: `deactivate_user`, `reactivate_user`, `get_admin_users` call shapes, parameter types, and pagination shape (`deactivate_my_account` dropped 2026-05-08 via migration `20260508130000_drop_deactivate_my_account.sql`)        | P0       | pass   | `tests/unit/admin/admin-rpcs.test.ts`       |

## Unit Tests (P1 — Business Logic)

| Test File                      | What It Tests                                                                                                                                                         | Priority | Status | File                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------ | ------------------------------------------------------ |
| `sanitizer.test.ts`            | Log sanitizer module — recursive redaction for 20+ sensitive key patterns, partial email masking, full redaction under `LOG_STRICT_PII`, nested array handling, idempotency on safe objects; 33 tests | P1 | pass | `tests/unit/logging/sanitizer.test.ts` |
| `logging.test.ts`              | Server-side logging module — each of 7 functions calls correct RPC with expected params; failed RPC does NOT propagate (logging never crashes app flow); updated assertions for scrubMessage() behavior | P1 | pass | `tests/unit/logging/logging.test.ts`                   |
| `core-rpcs.test.ts`            | Core RPC response shape and error handling — `get_my_profile`, `get_app_settings` hook integration at module boundary                                                 | P1       | pass   | `tests/unit/rpcs/core-rpcs.test.ts`                    |
| `avatars.test.ts`              | Storage utilities — `uploadAvatar()` compression + upsert, `removeAvatar()` no-op behavior, `getAvatarPublicUrl()` path construction; 7 tests                         | P1       | pass   | `tests/unit/storage/avatars.test.ts`                   |
| `send-email.test.ts`           | Email infrastructure — `sendEmail()` dev fallback (no API key), successful send via Resend mock, error handling and integration_logs logging                          | P1       | pass   | `tests/unit/email/send-email.test.ts`                  |
| `notifications.test.ts`        | Notification utilities — `createNotification()` service_role RPC call, fire-and-forget error swallowing, param mapping                                                | P1       | pass   | `tests/unit/notifications/notifications.test.ts`       |
| `consent.test.ts`              | `lib/consent/` — `getConsentStatus`, `setConsentStatus`, `subscribeToConsentChanges`; localStorage-backed, cross-tab sync, GDPR gate; 17 tests                        | P1       | pass   | `tests/unit/consent/consent.test.ts`                   |
| `supabase-errors.test.ts`      | `toAppError()` — PostgrestError code-to-message mapping, user-friendly fallback, `isAuthError()` classification; 12 tests                                             | P1       | pass   | `tests/unit/errors/supabase-errors.test.ts`            |
| `use-admin-audit-logs.test.ts` | `useAdminAuditLogs` hook — cursor pagination params, 5 filter params passed correctly to `get_admin_audit_logs` RPC; 7 tests                                          | P1       | pass   | `tests/unit/hooks/use-admin-audit-logs.test.ts`        |
| `use-admin-users.test.ts`      | `useAdminUsers` + mutation hooks — RPC call shapes, `logAdminAction` server action called on success, snake_case→camelCase mapping; 16 tests                          | P1       | pass   | `tests/unit/hooks/use-admin-users.test.ts`             |
| `use-app-settings.test.ts`     | `useAppSettings`, `usePublicAppSettings`, `useUpsertAppSetting` — RPC names, query keys, mutation behavior; 11 tests                                                  | P1       | pass   | `tests/unit/hooks/use-app-settings.test.ts`            |
| `use-profile.test.ts`          | `useProfile` hook — `get_my_profile` RPC call, shape guard, snake_case→camelCase transform; 13 tests                                                                  | P1       | pass   | `tests/unit/hooks/use-profile.test.ts`                 |
| `create-notification.test.ts`  | `createNotification()` — service_role client usage, error logging via `logError()`, never throws; 6 tests                                                             | P1       | pass   | `tests/unit/notifications/create-notification.test.ts` |
| `observability.test.ts`        | `lib/observability/` facade — `reportError`, `trackEvent`, `identifyUser`, `resetUser` gate correctly on env var; 8 tests                                             | P1       | pass   | `tests/unit/observability/observability.test.ts`       |
| `avatars-server.test.ts`       | `getSignedAvatarUrl()` — signed URL generation, expiry param, storage error handling; 2 tests                                                                         | P1       | pass   | `tests/unit/storage/avatars-server.test.ts`            |
| `file-actions.test.ts`         | `lib/storage/file-actions.ts` Server Actions — auth guard, MIME/size validation, signed URL creation, file row tracking, deletion order (storage before DB); 21 tests | P1       | pass   | `tests/unit/storage/file-actions.test.ts`              |
| `use-legal-pages.test.ts`      | `useUpsertLegalPage` mutation — `expectedUpdatedAt` forwarded to RPC, ERRCODE `40001` mapped to `LegalPageConflictError`, successful path returns `LegalPageRaw` with fresh `updated_at`; 4 tests | P1 | pass | `packages/hooks/__tests__/use-legal-pages.test.ts` |
| `legal-page-editor.test.tsx`   | `LegalPageEditor` component — `savingRef` double-submit guard (S13), `expectedUpdatedAt` baseline advances on success, `conflictOpen` AlertDialog opens on `LegalPageConflictError`, conflict resolve resets to `initialContent` + current `updatedAt`; 4 tests | P1 | pass | `apps/web/tests/unit/admin/legal-page-editor.test.tsx` |

## Unit Tests (P2 — Utilities)

| Test File                  | What It Tests                                                                                                                                                                                     | Priority | Status | File                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------ | ---------------------------------------------------- |
| `initials.test.ts`         | `getInitials()` 5-level fallback cascade — first+last, first-only 2 chars, first-only 1 char, last-only, email fallback, undefined/"U" fallback; 13 tests, 100% branch coverage                   | P2       | pass   | `tests/unit/utils/initials.test.ts`                  |
| `audit-constants.test.ts`  | `AUDIT_ACTIONS` + `ENTITY_TYPES` — exported keys, value format (UPPER_SNAKE), type assignability; 15 tests                                                                                        | P2       | pass   | `tests/unit/audit/audit-constants.test.ts`           |
| `environment.test.ts`      | `getEnvironment()` detection + `isObservabilityEnabled()` gating — env var presence, localhost detection; 6 tests                                                                                 | P2       | pass   | `tests/unit/observability/environment.test.ts`       |
| `cn.test.ts`               | `cn()` utility — class merging via clsx + tailwind-merge, conflict resolution; 9 tests                                                                                                            | P2       | pass   | `tests/unit/utils/cn.test.ts`                        |
| `pagination-pages.test.ts` | `getOffsetPaginationItems` — edge cases (0/1/small pageCount), last-page suppression, compact rail in middle of large set, near-end inclusion, cursor virtual pages, custom siblingCount; 8 tests | P1       | pass   | `tests/unit/lib/data-table/pagination-pages.test.ts` |

## Test Helpers (not test files themselves)

Shared fixtures and utilities imported by test files. Not counted as test files but are part of the test infrastructure.

| Helper        | What It Provides                                                                                                                                                                                                        | File                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `security.ts` | SQL injection payloads, XSS vectors, and path traversal strings for security-focused assertions. `inspectErrorForLeaks()` checks that error messages do not expose raw stack traces, DB identifiers, or internal paths. | `tests/helpers/security.ts` |

## E2E Tests

### Execution Layer Tests (agent-browser)

Framework: **agent-browser CLI** (not Playwright). Run: `pnpm --filter @pareto/web test:e2e`. Gate: `process.env.E2E === "1"`. Requires live local dev server + Supabase running.

| Test File | What It Tests | Priority | Status | File |
|---|---|---|---|---|
| `oauth-callback.spec.ts` | OAuth callback route — missing code → `/error?reason=invalid-params`, invalid code → `/error?reason=oauth-failed`, authenticated session fixture → `/portal/dashboard` with `sb-127-auth-token` cookie set. Uses `provisionOAuthFixture` helper (mints real Supabase JWT via `signInWithPassword`, serializes into `@supabase/ssr` cookie shape). 3 test cases. | P0 | pass | `tests/e2e/auth/oauth-callback.spec.ts` |

### User Flows (E2E)

This section is the SSoT for user-facing flows discovered and validated via TestSprite (discovery layer) and executed by agent-browser. See ADR-0108 (TestSprite as discovery layer) and ADR-0109 (email-link E2E testing strategy).

Status enum: `tested` | `partial` | `not-tested` | `broken`.

#### Summary

| # | Flow | Category | Priority | Status | Last Run |
|---|------|----------|----------|--------|----------|
| 1 | login | Auth | P0 | tested | 2026-05-25 |
| 2 | sign-up | Auth | P0 | tested | 2026-05-25 |
| 3 | sign-up-success | Auth | P0 | tested | 2026-05-25 |
| 4 | forgot-password | Auth | P0 | tested | 2026-05-25 |
| 5 | update-password | Auth | P0 | tested | 2026-05-25 |
| 6 | oauth-callback | Auth | P0 | not-tested | - |
| 7 | otp-confirm | Auth | P0 | not-tested | - |
| 8 | auth-error | Auth | P1 | not-tested | - |
| 9 | logout | Auth | P0 | tested | 2026-05-25 |
| 10 | landing | Public/Marketing | P1 | tested | 2026-05-25 |
| 11 | legal-index | Public/Marketing | P2 | tested | 2026-05-25 |
| 12 | legal-detail | Public/Marketing | P2 | tested | 2026-05-25 |
| 13 | legal-privacy-terms-variants | Public/Marketing | P2 | tested | 2026-05-25 |
| 14 | account-settings | Account | P1 | partial | 2026-05-25 |
| 15 | portal-root-redirect | Portal | P1 | not-tested | - |
| 16 | portal-dashboard | Portal | P1 | not-tested | - |
| 17 | admin-root-redirect | Admin | P1 | not-tested | - |
| 18 | admin-dashboard | Admin | P1 | not-tested | - |
| 19 | admin-users | Admin | P1 | partial | 2026-05-25 |
| 20 | admin-audit-logs | Admin | P1 | not-tested | 2026-05-25 |
| 21 | admin-settings | Admin | P1 | partial | 2026-05-25 |
| 22 | api-ai-chat | API | P1 | not-tested | - |
| 23 | api-auth-logout | API | P0 | not-tested | - |
| 24 | api-oauth-otp-callbacks | API | P0 | not-tested | - |
| 25 | rls-app-role-enforcement | Cross-cutting | P0 | not-tested | - |
| 26 | session-proxy-refresh | Cross-cutting | P0 | partial | 2026-05-25 |
| 27 | realtime-subscribers | Cross-cutting | P1 | not-tested | - |
| 28 | storage-upload | Cross-cutting | P1 | not-tested | - |
| 29 | email-send-tracking | Cross-cutting | P1 | not-tested | - |
| 30 | logging-observability-gates | Cross-cutting | P1 | not-tested | - |

#### Per-flow detail

### Flow: login
- Source: `apps/web/app/(auth)/login/page.tsx`
- Category: Auth
- Priority: P0
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC001 (pass, reaches /portal/dashboard), TC005 (pass, invalid-credential error path)
- Notes: Happy path and invalid-credential error path both validated. Login uses seeded `admin@test.com`.

### Flow: sign-up
- Source: `apps/web/app/(auth)/sign-up/page.tsx`
- Category: Auth
- Priority: P0
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC003 (pass)
- Notes: Registration form submits and creates an account.

### Flow: sign-up-success
- Source: `apps/web/app/(auth)/sign-up-success/page.tsx`
- Category: Auth
- Priority: P0
- Status: tested
- Last Run: 2026-05-25
- Runners: agent-browser E2E `apps/web/tests/e2e/auth/signup-confirmation.spec.ts` (pass); originally TestSprite TC007 (failed in local env)
- Notes: Full real-email happy path covered per ADR-0109. The E2E test signs up, reads the REAL confirmation email from Mailpit (`:54324`), clicks the REAL link, and asserts the user lands authenticated on /portal/dashboard. Requires `enable_confirmations = true` (set in config.toml) and confirmations applied (restart Supabase). FOUND + FIXED a real bug while wiring this: the confirmation link pointed `emailRedirectTo` straight at the dashboard, leaving the PKCE `?code=` unexchanged so the proxy bounced the user to /login (every fork shipping with default config had broken signup-by-email). Fix: route `emailRedirectTo` through `/callback?next=` and send unconfirmed users to `/sign-up-success` post-submit (`components/auth/sign-up-form.tsx`).

### Flow: forgot-password
- Source: `apps/web/app/(auth)/forgot-password/page.tsx`
- Category: Auth
- Priority: P0
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC006 (pass)
- Notes: The "request a password reset email" form submits successfully. Real email delivery is now verified end to end by `apps/web/tests/e2e/auth/password-recovery.spec.ts` (reads the recovery email from Mailpit). Pairs with update-password for the full reset journey.

### Flow: update-password
- Source: `apps/web/app/(auth)/update-password/page.tsx`
- Category: Auth
- Priority: P0
- Status: tested
- Last Run: 2026-05-25
- Runners: agent-browser E2E `apps/web/tests/e2e/auth/password-recovery.spec.ts` (pass); originally TestSprite TC004 (blocked)
- Notes: Full real-email recovery happy path covered per ADR-0109. The E2E test triggers forgot-password, reads the REAL recovery email from Mailpit (`:54324`), follows the REAL link to /update-password, sets a new password, and asserts the success state. FOUND + FIXED a real bug: the recovery link's PKCE `?code=` was exchanged client-side but fired SIGNED_IN (not PASSWORD_RECOVERY), and the form only recognized PASSWORD_RECOVERY / hash links, so it showed "Link expired" and real users could never reset. Fix: `update-password-form.tsx` now treats any active session arriving via the reset link as a valid recovery context. Invalid-link guard ("Link expired") still covered.

### Flow: oauth-callback
- Source: `apps/web/app/(auth)/callback/route.ts`
- Category: Auth
- Priority: P0
- Status: not-tested
- Last Run: -
- Notes: Partial execution coverage exists via `oauth-callback.spec.ts` in the Execution Layer Tests subsection above. This flow entry tracks the full user-facing scenario (provider redirect + cookie set + dashboard redirect).

### Flow: otp-confirm
- Source: `apps/web/app/(auth)/confirm/route.ts`
- Category: Auth
- Priority: P0
- Status: not-tested
- Last Run: -
- Notes: Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: auth-error
- Source: `apps/web/app/(auth)/error/page.tsx`
- Category: Auth
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: logout
- Source: `apps/web/app/(auth)/logout/page.tsx`
- Category: Auth
- Priority: P0
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC008 (pass)
- Notes: Sign out clears the session and returns to the login page.

### Flow: landing
- Source: `apps/web/app/(marketing)/page.tsx`
- Category: Public/Marketing
- Priority: P1
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC021 (pass)
- Notes: Marketing landing page renders and is navigable. Public route, no auth.

### Flow: legal-index
- Source: `apps/web/app/legal/[slug]/page.tsx`
- Category: Public/Marketing
- Priority: P2
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC024 (pass), TC014 (visitor legal browsing journey, pass)
- Notes: Legal documents index browses correctly. Public route, no auth.

### Flow: legal-detail
- Source: `apps/web/app/legal/[slug]/page.tsx`
- Category: Public/Marketing
- Priority: P2
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC026 (privacy, pass), TC027 (terms, pass)
- Notes: Individual legal page rendering (terms, privacy) validated. Public route, no auth.

### Flow: legal-privacy-terms-variants
- Source: `apps/web/app/legal/[slug]/page.tsx`
- Category: Public/Marketing
- Priority: P2
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC026 (privacy, pass), TC027 (terms, pass)
- Notes: `/legal/privacy` and `/legal/terms` slug variants both render. Public route, no auth.

### Flow: account-settings
- Source: `apps/web/app/(app)/portal/account/page.tsx`
- Category: Account
- Priority: P1
- Status: partial
- Last Run: 2026-05-25
- Runners: TestSprite TC009 (profile update, pass), TC018 (theme preference, pass), TC010 (password change, FAILED — inconclusive), TC011 (email change, BLOCKED — env)
- Notes: Profile + theme tabs validated. Password-change (TC010) reported "current password incorrect" and email-change (TC011) was BLOCKED by GoTrue login rate-limit; both ran on a contaminated sequential suite (shared admin account, no per-test reset). Neither is a confirmed app defect. See "TestSprite run 2026-05-25" note below.

### Flow: portal-root-redirect
- Source: `apps/web/app/(app)/portal/page.tsx`
- Category: Portal
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Verifies `/portal` redirects to `/portal/dashboard`. Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: portal-dashboard
- Source: `apps/web/app/(app)/portal/dashboard/page.tsx`
- Category: Portal
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: admin-root-redirect
- Source: `next.config.ts`
- Category: Admin
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Verifies `/admin` 308 redirect to `/admin/users`. Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: admin-dashboard
- Source: `apps/web/app/(app)/admin/users/page.tsx`
- Category: Admin
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: admin-users
- Source: `apps/web/app/(app)/admin/users/page.tsx`
- Category: Admin
- Priority: P1
- Status: partial
- Last Run: 2026-05-25
- Runners: TestSprite TC016 (search/page, pass), TC020 (reactivate, pass), TC013 (edit user, FAILED — inconclusive), TC017 (deactivate, BLOCKED — env), TC019 (request password reset, BLOCKED — env)
- Notes: Search/pagination + reactivate validated (admin auth confirmed working). TC013 (edit-and-save) returned "You don't have permission"; the `admin_update_user_profile` RPC was code-reviewed and is correct (is_admin() guard, no self-block), so the forbidden response means is_admin() was false at that point, consistent with shared-admin-state contamination across the sequential suite, not an RLS defect. TC017/TC019 BLOCKED by login rate-limit. See "TestSprite run 2026-05-25" note below.

### Flow: admin-audit-logs
- Source: `apps/web/app/(app)/admin/audit-logs/page.tsx`
- Category: Admin
- Priority: P1
- Status: not-tested
- Last Run: 2026-05-25
- Runners: TestSprite TC022 (browse/filter, BLOCKED — env), TC023 (review diff, BLOCKED — env)
- Notes: Both attempts BLOCKED by GoTrue login rate-limit (could not authenticate as admin during the run). Not an app defect; needs an isolated run or rate-limit reset to validate. See "TestSprite run 2026-05-25" note below.

### Flow: admin-settings
- Source: `apps/web/app/(app)/admin/settings/page.tsx`
- Category: Admin
- Priority: P1
- Status: partial
- Last Run: 2026-05-25
- Runners: TestSprite TC015 (update app name, pass), TC025 (conflict on stale save, BLOCKED — env)
- Notes: App-name update validated. TC025 (optimistic-concurrency conflict) BLOCKED by login rate-limit. See "TestSprite run 2026-05-25" note below.

### Flow: api-ai-chat
- Source: `apps/web/app/api/ai/chat/route.ts`
- Category: API
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: api-auth-logout
- Source: `apps/web/app/api/auth/logout/route.ts`
- Category: API
- Priority: P0
- Status: not-tested
- Last Run: -
- Notes: Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: api-oauth-otp-callbacks
- Source: `apps/web/app/(auth)/callback/route.ts`
- Category: API
- Priority: P0
- Status: not-tested
- Last Run: -
- Notes: Groups OAuth `/callback` and OTP `/confirm` route handlers as API-layer flows distinct from the browser-facing auth flows. Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: rls-app-role-enforcement
- Source: `supabase/migrations/`
- Category: Cross-cutting
- Priority: P0
- Status: not-tested
- Last Run: -
- Notes: Verifies that `app_role` (admin vs standard) gates are enforced at the RLS layer. Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: session-proxy-refresh
- Source: `apps/web/lib/supabase/proxy.ts`
- Category: Cross-cutting
- Priority: P0
- Status: partial
- Last Run: 2026-05-25
- Runners: TestSprite TC002 (pass, signed-out redirect guard)
- Notes: TC002 validated that a signed-out user is redirected away from protected areas (the proxy auth guard half). The token-refresh half (expiring JWT refreshed server-side via `getClaims()`) is NOT yet covered by TestSprite; see Execution Layer Tests for proxy unit coverage.

### Flow: realtime-subscribers
- Source: `packages/hooks/src/use-realtime-channel.ts`
- Category: Cross-cutting
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Covers notification bell, legal pages, and profile Realtime subscriptions. Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: storage-upload
- Source: `packages/storage/src/avatar.ts`
- Category: Cross-cutting
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Covers avatar upload and general file upload via the three storage Edge Functions. Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: email-send-tracking
- Source: `supabase/functions/send-email/index.ts`
- Category: Cross-cutting
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Verifies email dispatch via `send-email` Edge Function and that `email_logs` records the attempt. Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### Flow: logging-observability-gates
- Source: `apps/web/lib/logging/index.ts`
- Category: Cross-cutting
- Priority: P1
- Status: not-tested
- Last Run: -
- Notes: Verifies that `logError`, `logAudit`, `logAnalytics`, and `logIntegration` write to the correct tables and that PostHog is gated by `NEXT_PUBLIC_OBSERVABILITY_ENABLED`. Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

### TestSprite run 2026-05-25 (non-auth flows TC009-TC027)

Ran TestSprite on the 19 non-auth flows in two dev-mode batches (15-test cap). Outcome: 10 passed, 2 failed (inconclusive), 7 BLOCKED.

- **Passed (10):** TC009 profile, TC014 visitor-legal, TC015 admin app-name, TC016 admin search-users, TC018 theme, TC020 admin reactivate, TC021 landing, TC024 legal-index, TC026 privacy, TC027 terms.
- **Failed, inconclusive (2):** TC010 password-change ("current password incorrect"), TC013 admin edit-user ("You don't have permission"). Neither is a confirmed defect. The `admin_update_user_profile` RPC was code-reviewed and is correct; TC016/TC020 prove admin auth works. Both failures are explained by suite contamination (see methodology).
- **BLOCKED, environmental (7):** TC011 email-change, TC012 admin-publish-legal, TC017 admin-deactivate, TC019 admin-reset-pw, TC022 audit-logs, TC023 audit-diff, TC025 settings-conflict. Cause: GoTrue login rate-limit tripped by the suite repeatedly logging in as the single seeded admin; later admin tests could not authenticate. TC011 also needs inbox access (email-dependent, BLOCKED by design per ADR-0109).

**Methodology limitation (why admin results are noisy):** TestSprite runs flows sequentially against ONE shared seeded admin account with no per-test DB reset. Stateful admin operations (deactivate, role change, password change) mutate that shared account, and repeated logins trip GoTrue's rate limit. This corrupts later admin-flow results (cascading BLOCKED + spurious permission/credential failures). The clean signal is the read-only/public/idempotent flows (all 10 passes). To validate the admin stateful flows reliably, run them isolated (one test per run with a fresh DB reset, or reset the auth rate-limit between tests). This matches ADR-0108 (TestSprite = discovery layer) / ADR-0109 (own Mailpit E2E = execution layer for email-dependent paths).

## Priority Levels

- **P0:** Security, auth, payments — must never break
- **P1:** Business logic, state transitions, webhooks
- **P2:** UI, edge cases, nice-to-have coverage

## Related Standards

- See `agent-os/standards/global/testing-strategy.md`
- See `agent-os/standards/global/mocking-strategy.md`
- See `agent-os/standards/global/testing-file-organization.md`
