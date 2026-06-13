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
| `logout.test.ts`            | `performLogout()` — POST contract (credentials+keepalive), always resolves without throwing, concurrent-call dedupe (Strict Mode double-effect regression) + fresh POST after settle; 6 tests | P0       | pass   | `tests/unit/auth/logout.test.ts`            |
| `rate-limit.test.ts`        | `lib/security/rate-limit.ts` + Deno `_shared/rate-limit.ts` parity — LRU-on-write under flood, `MAX_STORE_SIZE` eviction order, Node/Deno semantic alignment; 16 tests        | P0       | pass   | `tests/unit/security/rate-limit.test.ts`    |
| `security-definer-grants.test.ts` | SECURITY DEFINER smoke test — no public RPC callable by anon/authenticated outside the explicit allow-list; wired into `pnpm test:critical`; prevents post-squash regression | P0 | pass | `tests/unit/security/security-definer-grants.test.ts` |
| `password-schemas.test.ts`  | Zod password schemas — valid/invalid passwords, confirm mismatch, schema reuse across forms, bcrypt 72-byte cap (max 72), and the error-message contract (empty -> "required", any other failure -> generic "does not meet all requirements"; never the word "whitespace", never a standalone length message: the checklist owns the 8-char rule) | P0 | pass | `packages/validators/__tests__/password-schemas.test.ts` |
| `redirect.test.ts`          | `validateRedirectUrl()` open-redirect prevention — same-origin pass, external domain block, URL encoding tricks; 19 tests                                                      | P0       | pass   | `tests/unit/auth/redirect.test.ts`          |
| `auth-route-taxonomy.test.ts` | Auth route taxonomy guard — `RELOGIN_AUTH_ROUTES`/`TERMINAL_AUTH_ROUTES` disjoint, `PUBLIC_AUTH_ROUTES` exact union, `validateRedirectUrl()` rejects every relogin route (exact/`?`/`/` variants) and accepts every terminal route as `return-url`; 21 tests | P0       | pass   | `tests/unit/auth/auth-route-taxonomy.test.ts` |
| `server-actions.test.ts`    | `recordConsentAction()` + `logAuthEvent()` server actions — consent persistence, auth event audit logging; 14 tests                                                            | P0       | pass   | `tests/unit/auth/server-actions.test.ts`    |
| `validate-password.test.ts` | `validatePassword()` + `PASSWORD_RULES` — policy enforcement, all rule branches; 13 tests                                                                                      | P0       | pass   | `tests/unit/auth/validate-password.test.ts` |

## Unit Tests (P1 — Business Logic)

| Test File                      | What It Tests                                                                                                                                                         | Priority | Status | File                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------ | ------------------------------------------------------ |
| `sanitizer.test.ts`            | Log sanitizer module — recursive redaction for 20+ sensitive key patterns, partial email masking, full redaction under `LOG_STRICT_PII`, nested array handling, idempotency on safe objects; 33 tests | P1 | pass | `tests/unit/logging/sanitizer.test.ts` |
| `logging.test.ts`              | Server-side logging module — each of 7 functions calls correct RPC with expected params; failed RPC does NOT propagate (logging never crashes app flow); alertable escalation `logError({ alert: true })` pages PostHog once with the same sanitized payload, no double page on RPC failure (ADR-0135) | P1 | pass | `tests/unit/logging/logging.test.ts`                   |
| `scrub-parity.test.ts`         | Unified scrub core cross-sink parity (ADR-0135 acceptance) — same dirty payload through `DB_POLICY` and `POSTHOG_POLICY`: key-redaction + pattern-redaction in both sinks; deliberate UUID divergence (DB preserves, PostHog redacts); 7 tests | P1 | pass | `tests/unit/sanitization/scrub-parity.test.ts` |
| `core-rpcs.test.ts`            | Core RPC response shape and error handling — `get_my_profile`, `get_app_settings` hook integration at module boundary                                                 | P1       | pass   | `tests/unit/rpcs/core-rpcs.test.ts`                    |
| `avatars.test.ts`              | Storage utilities — `uploadAvatar()` compression + upsert, `removeAvatar()` no-op behavior, `getAvatarPublicUrl()` path construction; 7 tests                         | P1       | pass   | `tests/unit/storage/avatars.test.ts`                   |
| `send-email.test.ts`           | Email infrastructure — `sendEmail()` dev fallback (no API key), successful send via Resend mock, error handling and integration_logs logging                          | P1       | pass   | `tests/unit/email/send-email.test.ts`                  |
| `consent.test.ts`              | `lib/consent/` — `getConsentStatus`, `setConsentStatus`, `subscribeToConsentChanges`; localStorage-backed, cross-tab sync, GDPR gate; 17 tests                        | P1       | pass   | `tests/unit/consent/consent.test.ts`                   |
| `supabase-errors.test.ts`      | `toAppError()` — PostgrestError code-to-message mapping, user-friendly fallback, `isAuthError()` classification; 12 tests                                             | P1       | pass   | `tests/unit/errors/supabase-errors.test.ts`            |
| `use-admin-audit-logs.test.ts` | `useAdminAuditLogs` hook — cursor pagination params, 5 filter params passed correctly to `get_admin_audit_logs` RPC; 7 tests                                          | P1       | pass   | `tests/unit/hooks/use-admin-audit-logs.test.ts`        |
| `use-admin-users.test.ts`      | `useAdminUsers` + mutation hooks — RPC call shapes, `logAdminAction` server action called on success, snake_case→camelCase mapping; 16 tests                          | P1       | pass   | `tests/unit/hooks/use-admin-users.test.ts`             |
| `use-app-settings.test.ts`     | `useAppSettings`, `usePublicAppSettings`, `useUpsertAppSetting` — RPC names, query keys, mutation behavior; 11 tests                                                  | P1       | pass   | `tests/unit/hooks/use-app-settings.test.ts`            |
| `use-profile.test.ts`          | `useProfile` hook — `get_my_profile` RPC call, shape guard, snake_case→camelCase transform, `pollIntervalMs` poll opt-in/default-off; 17 tests                        | P1       | pass   | `packages/hooks/__tests__/use-profile.test.ts`         |
| `deactivation-guard.test.tsx`  | `DeactivationGuard` — once-only kick (toast + signOut + redirect), no kick while loading/active, redirect on signOut failure, 10s poll wired into `useProfile`; 5 tests | P1       | pass   | `tests/unit/components/deactivation-guard.test.tsx`    |
| `observability.test.ts`        | `lib/observability/` facade — `reportError`, `trackEvent`, `identifyUser`, `resetUser` gate correctly on env var; 8 tests                                             | P1       | pass   | `tests/unit/observability/observability.test.ts`       |
| `avatars-server.test.ts`       | `getSignedAvatarUrl()` — signed URL generation, expiry param, storage error handling; 2 tests                                                                         | P1       | pass   | `tests/unit/storage/avatars-server.test.ts`            |
| `file-actions.test.ts`         | `lib/storage/file-actions.ts` Server Actions — auth guard, MIME/size validation, signed URL creation, file row tracking, deletion order (storage before DB); 21 tests | P1       | pass   | `tests/unit/storage/file-actions.test.ts`              |
| `storage-constants-parity.test.ts` | Cross-runtime storage constants parity (ADR-0080) — imports the three mirrored copies (packages/storage TS, supabase/functions Deno `_shared`, apps/web lib TS) and compares content: entity types, upload buckets, MIME allowlist (`ALLOWED_MIME_TYPES` Deno vs `FILE_UPLOAD_MIME_TYPES` TS), MIME maps, size cap, timeout bounds; pins the documented avatars-bucket bypass; 9 tests | P1 | pass | `packages/storage/src/_internal/storage-constants-parity.test.ts` |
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
| `cursor-pagination-helpers.test.ts` | `getCursorVirtualPageCount` + `canActivateCursorPageIndex` + `getTrustedCursorTotalCount` — virtual rail math, adjacent-page activation, stale-estimate trust gate (regression: total 0 under real rows); 7 tests | P2       | pass   | `tests/unit/components/data-table/cursor-pagination-helpers.test.ts` |

## Test Helpers (not test files themselves)

Shared fixtures and utilities imported by test files. Not counted as test files but are part of the test infrastructure.

| Helper        | What It Provides                                                                                                                                                                                                        | File                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `security.ts` | SQL injection payloads, XSS vectors, and path traversal strings for security-focused assertions. `inspectErrorForLeaks()` checks that error messages do not expose raw stack traces, DB identifiers, or internal paths. | `tests/helpers/security.ts` |

## E2E Tests

### Execution Layer Tests (agent-browser)

Framework: **agent-browser CLI** (not Playwright). Run: `pnpm --filter @repo/web test:e2e`. Gate: `process.env.E2E === "1"`. Requires live local dev server + Supabase running.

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
| 2 | sign-up | Auth | P0 | tested | 2026-05-26 |
| 3 | sign-up-success | Auth | P0 | tested | 2026-05-25 |
| 4 | forgot-password | Auth | P0 | tested | 2026-05-25 |
| 5 | update-password | Auth | P0 | tested | 2026-05-25 |
| 6 | oauth-callback | Auth | P0 | tested | 2026-06-03 |
| 7 | otp-confirm | Auth | P0 | tested | 2026-06-03 |
| 8 | auth-error | Auth | P1 | tested | 2026-06-03 |
| 9 | logout | Auth | P0 | tested | 2026-05-25 |
| 10 | landing | Public/Marketing | P1 | tested | 2026-05-25 |
| 11 | legal-index | Public/Marketing | P2 | tested | 2026-05-25 |
| 12 | legal-detail | Public/Marketing | P2 | tested | 2026-05-25 |
| 13 | legal-privacy-terms-variants | Public/Marketing | P2 | tested | 2026-05-25 |
| 14 | account-settings | Account | P1 | partial | 2026-05-25 |
| 15 | portal-root-redirect | Portal | P1 | tested | 2026-06-03 |
| 16 | portal-dashboard | Portal | P1 | tested | 2026-06-03 |
| 17 | admin-root-redirect | Admin | P1 | tested | 2026-06-03 |
| 18 | admin-dashboard | Admin | P1 | not-tested | - |
| 19 | admin-users | Admin | P1 | tested | 2026-05-25 |
| 20 | admin-audit-logs | Admin | P1 | tested | 2026-05-25 |
| 21 | admin-settings | Admin | P1 | tested | 2026-05-25 |
| 22 | api-ai-chat | API | P1 | partial | 2026-06-03 |
| 23 | api-auth-logout | API | P0 | tested | 2026-06-03 |
| 24 | api-oauth-otp-callbacks | API | P0 | tested | 2026-06-03 |
| 25 | rls-app-role-enforcement | Cross-cutting | P0 | tested | 2026-06-03 |
| 26 | session-proxy-refresh | Cross-cutting | P0 | partial | 2026-05-25 |
| 27 | realtime-subscribers | Cross-cutting | P1 | tested | 2026-06-03 |
| 28 | storage-upload | Cross-cutting | P1 | partial | 2026-06-03 |
| 29 | email-send-tracking | Cross-cutting | P1 | partial | 2026-06-03 |
| 30 | logging-observability-gates | Cross-cutting | P1 | not-tested | - |
| 31 | email-change | Account | P0 | tested | 2026-05-26 |

#### Per-flow detail

### Flow: login
- Source: `apps/web/app/(auth)/login/page.tsx`
- Category: Auth
- Priority: P0
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC001 (pass, reaches /portal/dashboard), TC005 (pass, invalid-credential error path)
- Notes: Happy path and invalid-credential error path both validated. Login uses seeded `admin@example.com`.

### Flow: sign-up
- Source: `apps/web/app/(auth)/sign-up/page.tsx`
- Category: Auth
- Priority: P0
- Status: tested
- Last Run: 2026-05-26
- Runners: agent-browser E2E `apps/web/tests/e2e/auth/signup-direct-entry.spec.ts` (pass); TestSprite TC003 (pass)
- Notes: Covers the CURRENT zero-friction default (`enable_confirmations = false`): sign-up form submits, GoTrue returns a session immediately, the user lands on `/portal/dashboard`, and the welcome email fires (asserted via the `has_welcome_email` RPC, the robust signal; the welcome is NOT in Mailpit locally because `lib/email` uses the dev-fallback console when `RESEND_API_KEY` is unset). Gate `E2E=1`. The confirmation-ON path lives in `signup-confirmation.spec.ts` (gated `E2E_CONFIRMATIONS=1`).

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

### Flow: email-change
- Source: `apps/web/components/account/change-email-dialog.tsx` (account security tab)
- Category: Account
- Priority: P0
- Status: tested
- Last Run: 2026-05-26
- Runners: agent-browser E2E `apps/web/tests/e2e/auth/email-change.spec.ts` (pass)
- Notes: Covers the TC011 gap per ADR-0109 (the email-link happy path is the execution layer's job). Logs in, opens the account security tab (`/account/security`), opens the ChangeEmailDialog via the `change-email-trigger` test id, requests an email change, reads the REAL "Confirm your new email" message from Mailpit (`:54324`), follows the link, and asserts the new address took effect (admin lookup). `double_confirm_changes = false` so a single confirmation link suffices. Gate `E2E=1`.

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
- Runners: TestSprite TC009 (profile update, pass), TC018 (theme preference, pass), TC010 (password change, app VERIFIED working — see below), TC011 (email change, BLOCKED by design — needs inbox)
- Notes: Profile + theme tabs validated. Password-change (TC010): on an isolated clean stack, the app WORKS — the password was confirmed changed at the DB level (hash matched the new password after submit). TestSprite reported a false FAIL because its browser agent double-submitted: after the first successful change, the now-stale current password correctly returned "Current password is incorrect", and the agent missed the success toast (modal closes on success). Minor robustness nit (not blocking): the change-password dialog maps ANY re-auth error (rate-limit 429, network) to "Current password is incorrect" (`components/account/change-password-dialog.tsx`). Email-change (TC011) is BLOCKED by design (email-link, no inbox in TestSprite per ADR-0109); no automated coverage yet — a Mailpit E2E should own it. Flow stays `partial` only because email-change lacks coverage.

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
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC016 (search/page, pass), TC020 (reactivate, pass), TC013 (edit user, pass after fix), TC017 (deactivate, pass), TC019 (request password reset, pass)
- Notes: All five admin-user flows validated on isolated clean stacks. TC017/TC019 were false BLOCKED in the batch (login rate-limit contamination); both pass when run isolated. TC013 (edit-and-save) was a REAL BUG, now fixed: `admin_update_user_profile` wrote its audit row via `log_audit_event()`, whose role gate (`assert_internal_role`) only accepts service_role/supabase_admin/postgres. A real admin calls the RPC through PostgREST with session role=`authenticated`; SECURITY DEFINER changes `current_user` but NOT the `role` GUC, so the audit write raised 'service_role required' (42501) and the whole edit transaction aborted (no admin could edit any user). The prior "contamination" hypothesis was wrong: reproduced on a clean isolated stack via direct curl. Fix: migration `20260525221021_fix_admin_update_user_profile_audit_role.sql` writes the audit row with a DIRECT INSERT into audit_logs, mirroring the already-reviewed `update_user_app_role`/`update_member_role` (2026-05-23 fix for this exact class). Verified at API level (edit succeeds + audit row written) and end-to-end (TC013 re-run pass). db-review: APPROVE, no Critical/High/Medium. See "TestSprite run 2026-05-25" note below.

### Flow: admin-audit-logs
- Source: `apps/web/app/(app)/admin/audit-logs/page.tsx`
- Category: Admin
- Priority: P1
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC022 (browse/filter, pass), TC023 (review diff, pass)
- Notes: Both validated on an isolated clean stack (read-only group run). The prior BLOCKED was login rate-limit contamination, not an app defect. See "TestSprite run 2026-05-25" note below.

### Flow: admin-settings
- Source: `apps/web/app/(app)/admin/settings/page.tsx`
- Category: Admin
- Priority: P1
- Status: tested
- Last Run: 2026-05-25
- Runners: TestSprite TC015 (update app name, pass), TC025 (conflict on stale save, pass)
- Notes: App-name update + optimistic-concurrency conflict both validated. TC025 passed on an isolated clean stack; its prior BLOCKED was login rate-limit contamination. See "TestSprite run 2026-05-25" note below.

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
- Notes: Covers legal pages and profile Realtime subscriptions. Seeded skeleton; awaiting TestSprite discovery (Phase 3-4).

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

#### Isolated re-run 2026-05-25 (the 9 admin/stateful flows, one clean stack each)

Re-ran the 9 BLOCKED/inconclusive flows isolated (`supabase stop && start` to clear the GoTrue rate-limit + `db reset` to restore the pristine seeded admin before each run). Definitive outcome:

- **Confirmed green (8):** TC012 publish-legal, TC022 audit-logs, TC023 audit-diff, TC025 settings-conflict (read-only group); TC010 password-change (app verified, see below); TC013 edit-user (after fix); TC017 deactivate; TC019 reset-pw-for-user. Seven of these were false BLOCKED/FAIL caused purely by contamination — they pass cleanly in isolation.
- **TC010 password-change — app verified working, TestSprite false-negative.** On a clean stack the password DID change (confirmed at DB: hash matched the new password). TestSprite reported FAIL because its agent double-submitted; after the first successful change, the stale current password correctly returned "Current password is incorrect" and the agent missed the success toast.
- **TC013 edit-user — REAL BUG, fixed.** The prior "contamination" hypothesis was wrong. Reproduced on a clean isolated stack via direct curl: `admin_update_user_profile` aborted with 42501 'service_role required' because it wrote audit via `log_audit_event` (role gate rejects `authenticated` callers; SECURITY DEFINER does not change the `role` GUC). No admin could edit any user. Fix: migration `20260525221021_fix_admin_update_user_profile_audit_role.sql` (direct audit INSERT, mirrors the 2026-05-23 `update_user_app_role`/`update_member_role` fix). Verified at API + end-to-end. db-review APPROVE.
- **TC011 email-change — BLOCKED by design (unchanged).** Email-link flow; TestSprite cannot read an inbox (ADR-0109). Not re-run. Execution-layer coverage should be a Mailpit E2E, not TestSprite.

**Lesson (audit-role bug class):** any admin-facing SECURITY DEFINER RPC that writes its audit row via `log_audit_event` will fail for real authenticated admins (the helper's `assert_internal_role` gate rejects role=`authenticated`). The correct pattern for admin RPCs is a direct INSERT into `audit_logs` (the RPC's `is_admin()` guard + postgres ownership is the real authorization). The long-term fix is at the helper layer (an admin-context audit helper), tracked as DRY debt — this is now the 3rd RPC repeating the direct-INSERT workaround.

**Lesson (TestSprite stateful false-negatives):** never trust a single TestSprite FAIL/BLOCKED on a stateful flow without verifying against DB ground truth. Its browser agent retries/double-submits, which produces spurious failures after the first successful mutation. Run stateful admin flows isolated and confirm the DB state.

## Fase 3 coverage additions (audit-cert, 2026-06-03)

Closed the 13 coverage gaps from `docs/qa/2026-06-02-audit-cert-findings.md`. New test files:

| Layer | File | Covers |
|---|---|---|
| Unit P0 | `apps/web/tests/unit/lib/sanitize-html.test.ts` | DOMPurify XSS guard (legal whitelist + render pass), 15 cases |
| Unit P0 | `apps/web/tests/unit/auth/logout-route.test.ts` | POST /api/auth/logout (CSRF gate, audit, fail-safe), 8 cases |
| Unit (added) | `tests/unit/errors/supabase-errors.test.ts` | +40001 concurrent_modification mapping (EC1) |
| Integration P0 | `apps/web/tests/integration/rls/multi-user-rls.integration.test.ts` | +admin-positive audit_logs read (was restrictive-only) |
| Edge (Deno) P1 | `supabase/functions/{send-email,storage-create-upload-url,storage-confirm-file,storage-delete-file}/index.test.ts` | guard-order (method, auth, rate-limit, body cap, validation) |
| E2E P1 | `apps/web/tests/e2e/redirects.spec.ts` | /portal->dashboard, /admin->users |
| E2E P2 | `apps/web/tests/e2e/error-page.spec.ts` | /error reason->message render |
| E2E P0 | `apps/web/tests/e2e/auth/otp-confirm.spec.ts` | /confirm negatives + real-token positive |
| E2E P2 | `apps/web/tests/e2e/api-ai-chat.spec.ts` | auth 401 + 503 degradation (+ AI_CHAT_LIVE=1 streaming) |

## Storage constants parity (C5, 2026-06-11)

ADR-0080 declared the storage allowlists MUST-match across runtimes, but nothing enforced it. Two layers now do:

| Layer | File | Covers |
|---|---|---|
| Unit P1 (PR gate) | `packages/storage/src/_internal/storage-constants-parity.test.ts` | The three importable copies (packages/storage TS, Deno `_shared`, apps/web lib TS) compared by content |
| Integration P1 (`SUPABASE_INTEGRATION=1`) | `apps/web/tests/integration/storage/entity-type-sql-parity.integration.test.ts` | SQL `is_valid_entity_type` vs TS `ALLOWED_ENTITY_TYPES` against real local Postgres: every allowed value true, non-allowlisted false, NULL in returns NULL; service-role client (EXECUTE revoked from anon/authenticated) |

## Admin RPC invariants (C6, 2026-06-11)

`tests/unit/admin/admin-rpcs.test.ts` was DELETED: it mocked `supabase.rpc` and asserted the mock received what the test passed in (zero production code involved; the param shape is already locked by `database.types.ts` + the canonical hooks). Replaced by a real-invariant integration suite. Same change set moved the deactivate/reactivate audit write INTO the RPC transaction (migration `20260612024824_audit_in_deactivate_reactivate_rpcs.sql`; previously a skippable client-side fire-and-forget Server Action call).

| Layer | File | Covers |
|---|---|---|
| Integration P1 (`SUPABASE_INTEGRATION=1`) | `apps/web/tests/integration/admin/admin-deactivate-reactivate.integration.test.ts` | `deactivate_user`/`reactivate_user` against real local Supabase: non-admin caller rejected (authz inside the RPC), self-deactivation rejected, happy paths flip `is_active` + write the audit row atomically, last-admin lockout guard (kill criterion: removing the guard from the SQL fails the suite; message-specific assertion). NOT covered: `no_change` idempotent envelope. |
| Unit P1 (PR gate) | `apps/web/tests/unit/hooks/use-admin-users.test.ts` | Updated: hooks must NOT fire client-side `logAdminAction` for deactivate/reactivate (audit row now written by the RPC; a client call would double-write) |

**EF Deno runner (known limitation):** `pnpm test:functions` runs with `--node-modules-dir=auto --no-check`. The `auto` flag is required because pnpm's symlinked `node_modules` is not followed by Deno's `npm:` resolution; `--no-check` is required because that flag then exposes pnpm's `@types/react`, which conflicts with `send-email-hook`'s React Email render type-check. Net: EF tests validate guard-order at RUNTIME; per-file type-checking is still available via `deno check <file>`. send-email-hook's react import is pinned to the exact lockfile version so the runner does not clobber `node_modules/react`.

## Priority Levels

- **P0:** Security, auth, payments — must never break
- **P1:** Business logic, state transitions, webhooks
- **P2:** UI, edge cases, nice-to-have coverage

## Related Standards

- See `.claude/skills/project-standards/reference/testing-tooling.md`
- See `.claude/skills/project-standards/reference/testing-tooling.md`
- See `.claude/skills/project-standards/reference/testing-tooling.md`
