# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), [Semantic Versioning](https://semver.org/).

> **Forking this template?** Development history is archived at
> `docs/archive/dev-history/changelog-dev-history.md`.
> Your project changelog starts below from your fork date.

## [Unreleased]

### Security (auth hardening 2026-05-22)

Findings from async 7-reviewer slice (code · security · frontend · mobile · perf · edge-cases · db). 14 commits; 25 IDs addressed.

**Critical fixes (C):**
- C03: `PUBLIC_ROUTES` prefix-match now uses exact segments. `/portal/dashboard` no longer matches `/portal-admin` routes (regex anchor fix in `proxy.ts`).
- C04: `profiles` INSERT policy now mirrors UPDATE policy — prevents privilege escalation by newly-created users setting `app_role` on themselves. Migration `20260522182446`.
- C05: `protect_profile_fields()` trigger now raises a structured exception instead of silently ignoring mutations on locked columns. Migration `20260522182446`.
- C06: `assert_internal_role()` gate added to `update_user_app_role` RPC — rejects direct calls from `anon`/`authenticated` roles. Migration `20260522182446`.
- C07: `onAuthStateChange` now handles `TOKEN_REFRESHED` and `SIGNED_OUT` on web auth-context and sign-up form — prevents realtime channels dying ~1h post-login after token expiry.

**Auth flow fixes (S1):**
- S1-S01: Hidden `<h1 className="sr-only">` page headings added to `update-password-form` (3 states), `forgot-password-form` (2 states) — WCAG 2.2 heading landmark.
- S1-S02: Removed `aria-atomic="true"` from password-requirements live region — screen readers no longer re-read the full list on each keystroke.
- S1-S03: `OAuthButtons` error region is now persistent (`{error ?? ""}` fallback) so `role="alert"` fires once on error, not every render.
- S1-S04: `LoginToggle` and `MagicLinkForm` buttons now meet 44×44px touch target (`min-h-11`).
- S1-S05: Magic-link success sent state now has an `sr-only` live region announcement.
- S1-S06: Nested `aria-live/aria-atomic` inside `role="progressbar"` removed from `PasswordStrengthMeter`.
- S1-S07: `PUBLIC_ROUTES` and `PUBLIC_FILES` split is now enforced in proxy: exact-path files no longer need the prefix check.
- S1-S09: `/confirm` route now redirects `type=recovery` to `/update-password` instead of `/` — recovery links land on the correct form.
- S1-S10: External URL redirect blocked in `/confirm`: `validateRedirectUrl()` fallback now uses type-appropriate default (`/update-password` for recovery, `/portal/dashboard` otherwise).
- S1-S11: All mobile auth screens (`login`, `forgot-password`, `update-password`, `auth-context`, `oauth`) now lazily construct the Supabase client inside handlers, not at module scope — prevents SecureStore adapter initialization race on cold start.
- S1-S12: Redirect parameter in web auth forms migrated from legacy `returnUrl` to canonical `return-url` (ADR-0043).
- S1-S13: `passwordSchema` max length reduced from 128 → 72 (bcrypt truncation guard). Whitespace-only passwords rejected via `.refine()`. `loginSchema.password` capped at 72 to prevent bcrypt DoS.
- S1-S14: `SplashScreen.hideAsync()` now only fires when navigation is NOT pending — prevents splash-screen flash on cold start with stale session.
- S1-S15: Duplicate `router.replace("/(app)")` removed from `login.tsx` `handleSubmit` — AuthGate in `_layout.tsx` owns all navigation post-SIGNED_IN.
- S1-S16: `AppState` token refresh handler now only stops refresh on `"background"` (not `"inactive"`) — iOS transient states (notification bar, app switcher) no longer interrupt auth.
- S1-S17: `getPublicAppSettings()` wrapped with `React.cache()` — deduplicates DB calls within an RSC request when both `login/page.tsx` and `AuthSplitLayout` call it.
- S1-S21: Sign-up consent listener now binds to the specific `user.id` captured at `signUp()` time via `pendingUserIdRef` — concurrent SIGNED_IN from another tab cannot hijack consent recording.
- S1-S23: Forgot-password always shows success state regardless of Supabase error — prevents email enumeration via UI timing difference.
- S1-S24: Duplicate-email detection now checks `identities?.length === 0` (works regardless of email-confirm fork setting) with fork-time comment guiding config path.
- S1-S25: `login.tsx` `handleSubmit` and OAuth handler now guard all state updates with `mountedRef` — prevents state updates after component unmounts during long async operations.

### Fixed (cleanup wave 2026-05-19)
- Admin settings tab bar on mobile now shows a right-side fade indicator when tab content overflows horizontally (BUG-002). Uses `useHorizontalOverflow` hook + `bg-gradient-to-l from-background` (semantic token, dark-mode safe).
- `template-polish-discipline.md` Phase 0 verify-premise now includes "check PM tool (Linear/ClickUp/Jira) for already-closed ticket status". Closes the iter-3 failure mode where PKO-216 was Done in Linear but the roadmap row was stale (no code-visible signal).
- Mobile image compression is no longer a stub (DEBT-013). `compress-image.native.ts` now uses `expo-image-manipulator` with resize + iterative compression loop (start at 0.8, decrement to 0.3, max 5 iterations) and matches the web sibling interface exactly. WEBP/PNG/JPEG support. Mobile uploads now respect `maxSizeMB` and `maxWidthOrHeight` from day one.
- Mobile avatar upload now goes through `@pareto/storage` (DEBT-014). New `packages/storage/src/avatar.native.ts` provides the same `uploadAvatar(file, userId)` interface as the web adapter, using Hermes-safe `fetch + FormData` internally (supabase-js `.upload()` is broken on Hermes). Mobile gets the shared retry, timeout, and error handling. `apps/mobile/src/lib/storage/avatar.native.ts` simplified to picker-only logic; `accessToken` parameter removed (session resolved internally). ADR-0090 comment updated to document RN adapter parity.
- `apps/web/app/api/ai/chat/route.ts` now has 21 unit tests covering rate limiting, auth, missing API key, malformed body, oversized payload, and the streaming happy path (BUG-003). Mocks isolate OpenRouter so tests run offline.
- `apps/web/tests/integration/rls/multi-user-rls.integration.test.ts`: real Supabase multi-user RLS smoke (5 cases across `profiles`, `notifications`, `audit_logs`, `legal_pages`). Gated by `SUPABASE_INTEGRATION=1` so default `pnpm test` skips it. Runbook in `docs/qa/2026-05-19-rls-real-smoke.md` (BUG-004).
- `AUTH_ERROR_MESSAGES` SSoT now actually exports `user_already_exists` and `over_email_send_rate_limit` (previous CHANGELOG claimed it did; the export keyword + 2 codes were missing, so 2 tests had been silently falling back to `FALLBACK_MESSAGE`).

### Removed
- `apps/mobile/src/app/(auth)/error.tsx`: unused error boundary placeholder with no callers (PKO-278, YAGNI).

### Added
- `docs/qa/2026-05-19-oauth-callback-e2e-spec.md`: spec for the OAuth callback E2E (BUG-005). Three cases (missing-code negative, invalid-code negative, valid round-trip positive) and a fixture trade-off matrix (real Google OAuth / Supabase test-mode JWT / service-role cookie injection). agent-browser CLI is wired-ready; the remaining blocker is the fixture decision (~2-4h). ADR-0021 amended to record the gap. BUG-005 row in `docs/product/app-snapshot.md` updated with spec link; row stays open until Case 3 ships.
- `AuditLogFilters` component (`components/admin/audit-log/filters.tsx`): standalone filter bar for the audit log table extracted from the god-component split.
- `AuditLogDetailSheet` component (`components/admin/audit-log/detail-sheet.tsx`): right-side Sheet with before/after diff, extracted from the god-component split.
- `GeneralTab`, `NotificationsTab`, `LegalTab` components under `components/admin/settings-tabs/`: three focused settings tab components extracted from the admin-settings-tabs god-component.
- `AUDIT_ACTION_OPTIONS` and `ENTITY_TYPE_OPTIONS` exported constants in `lib/audit/types.ts`: `{label, value}` arrays built from the existing enums; used by audit log filter dropdowns.
- `AUTH_ERROR_MESSAGES` exported from `packages/db/src/errors.ts` (was internal). Two new auth error codes added: `user_already_exists` and `over_email_send_rate_limit`.
- 2 new unit test cases in `apps/web/tests/unit/errors/supabase-errors.test.ts` covering the two new auth error codes.

### Changed
- `use-horizontal-overflow` hook moved from `packages/hooks/src/` to `apps/web/hooks/` — the hook uses DOM APIs (`ResizeObserver`, `scrollWidth`) and is not cross-platform. Mobile cannot use it; keeping it in the universal package was misleading. Corresponding test moved from `packages/hooks/__tests__/` to `apps/web/tests/unit/hooks/`.
- `apps/mobile/src/lib/utils.ts` converted to a re-export shim from `@pareto/utils` (cross-platform parity: eliminates mobile-local duplicate).
- Mobile auth screens (login, sign-up, forgot-password, update-password) migrated from local `friendlyAuthError` to canonical `handleAuthError` from `@pareto/db/errors`. Single error-handling path for both platforms.
- `apps/mobile/src/lib/auth/oauth.ts`: OAuth init error now sanitized via `handleAuthError` instead of raw error propagation.
- `apps/mobile/src/app/(auth)/sign-up.tsx`: silent-duplicate guard now uses canonical SSoT error code (`user_already_exists`).
- `admin-audit-log-table.tsx` reduced from 552 to 314 lines (god-component split into shell + `AuditLogFilters` + `AuditLogDetailSheet`).
- `admin-settings-tabs.tsx` reduced from 372 to 66 lines (god-component split into shell + three dedicated tab components).

#### Standards curation 2026-05-19
- Consolidate forms cluster into single SSoT: `agent-os/standards/frontend/form-patterns.md` (407 lines) now absorbs `form-submission-patterns.md` and `react-19-forms.md`. Covers react-hook-form (3+ fields), useActionState (1-2 fields, React 19), useFormStatus, useOptimistic, Zod shared schema, client+server validation flow, error display, submit states, multi-step, async validation, shadcn FieldGroup/Field, validation modes. Net -146 lines, zero info loss.
- Normalize ADR-0076 and ADR-0088 frontmatter to canonical pattern (ID + TITLE + AI_CONTEXT + TECH + DEPENDENCIES). ADR-0088 previously had no YAML frontmatter at all.
- Archive 2 superseded ADRs to `docs/decisions/archive/`: ADR-0013 (two-tier-role-system, superseded by ADR-0028) and ADR-0036 (stay-radix-defer-base-ui, superseded by ADR-0076). 8 cross-references updated to archive/ path; `archive/README.md` added as policy + supersession trail.
- CLAUDE.md adds "Critical Standards by Role" + "ADRs Hot by Domain" tables for discoverability (28 critical standards + 27 hot ADRs as fast lookup vs `index.yml` deep discovery).
- Add `standards:` frontmatter field to 4 Pareto rules (`backend-layer-selection`, `cross-platform-parity`, `entity-hook-ssot`, `proxy-public-files`) and 3 global rules (in `~/.claude/`) for declarative SSoT pointers.
- `mobile-builder` agent gets `standards-for-agent` skill (was the only of the top 5 builders missing it).

### Removed

#### Standards curation 2026-05-19
- 7 orphan standards (Tier A high-certainty + Tier B borderline, user-approved) covered by skills or CLAUDE.md: `global/build-process`, `global/deployment-basics`, `global/spec-driven-development`, `global/ai-assisted-testing`, `global/ai-code-review-checklist`, `global/e2e-playwright-patterns` (0 Playwright usage in Pareto stack), `global/package-management`. Net -706 lines. All gates documented (G2 Obsoleto, G3 Cubierto).
- Standards inventory: 194 -> 185 (-9 = 2 forms + 7 orphans).

### Removed
- `apps/web/lib/validation/string-validation.ts` (`trimmedString`, `nonWhitespaceString`): 0 callers found. Cross-platform equivalents should live in `packages/validators/src/` if needed.
- `apps/mobile/src/lib/storage/resolve-avatar-url.ts`: was a no-op. `useProfile` already composes the avatar URL via `getPublicStorageUrl` in the hook mapper.
- `apps/mobile/src/lib/auth/error-messages.ts` (`friendlyAuthError`): replaced by canonical `handleAuthError` from `@pareto/db/errors` across all mobile auth screens.
- `stripe_webhook_events` table, `check_and_record_webhook_event()` RPC, and `supabase/functions/_examples/stripe-webhook/` scaffold. Template is auth-only per CLAUDE.md; Stripe lives in `roadmap-ideas.md` for future. Pattern docs preserved in `integrations/stripe-integration.md` and spec in project memory. ADR-0094.
- `logAIUsage()` function, `AIUsagePayload` type, and its single callsite in `/api/ai/chat/route.ts`. The `log_ai_usage_event` RPC was never migrated to the database, causing silent failures on every AI prompt. ADR-0094.

### Changed
- Re-squashed database migration baseline: 3 files (`20260518185121_squashed_baseline.sql`, `20260518195330_security_p0_close_open_grants_and_realtime_acl.sql`, `20260518221649_drop_dead_logging_features.sql`) consolidated into a single `20260519015130_squashed_baseline.sql`. Absorbs the 2 P0 security fixes (`assert_internal_role` gate + REVOKE on `create_notification` + `log_analytics_event`, plus 2 SELECT policies on `realtime.messages`) and the ADR-0094 drops into the canonical baseline. Closes DEBT-015: forks now clone one migration with no insecure-schema window. ADR-0095.
- `AUDIT_ACTIONS` enum in `apps/web/lib/audit/types.ts` is now the single source of truth for auth event names. Removed the duplicate Zod schema in `lib/auth/server-actions.ts`; the schema is now built from `AUTH_EVENT_ACTIONS` (subset of the enum). `AUDIT_ACTIONS.LOGOUT` added, `ENTITY_TYPES.AUTH` added.
- `/api/auth/logout` uses `AUDIT_ACTIONS.LOGOUT` and `ENTITY_TYPES.AUTH` (previously hardcoded strings).

### Security
- Hardened `protect_profile_fields()` trigger function search_path from `'pg_temp', 'pg_catalog', 'public'` to `''` + fully qualified refs (`pg_catalog.current_setting`, `pg_catalog.string_to_array`). Defense-in-depth per standard `supabase/security-definer-trigger-bypass`. Migration `20260519195650_harden_protect_profile_fields_searchpath.sql`. Resolves PKO-279.
- Closed 2 P0 grant holes in `create_notification` and `log_analytics_event` (anon/authenticated had GRANT ALL with no role gate; any visitor could inject phishing notifications or poison analytics). Added `assert_internal_role(p_allow_direct => true)` gate + REVOKE from PUBLIC/anon/authenticated + explicit GRANT TO service_role. Now in baseline: `20260519015130`.
- Restored 2 missing SELECT policies on `realtime.messages` for private broadcasts: `"Admin realtime topics"` (4 admin channels, `is_admin()` gate) and `"Profile topic owner only"` (per-user profile channel, `auth.uid()` gate). Now in baseline: `20260519015130`.

### Fixed
- Test path for `notification-flag-consistency` updated to point to re-squashed baseline migration (`20260519015130`).

#### Cleanup wave 2026-05-19
- `pnpm test:critical` deploy gate now covers `packages/validators` (validate-password + password-schemas, P0), `packages/hooks` (use-realtime-channel + use-profile + use-realtime-profile, P0/P1 auth), and `packages/utils` (sanitize, P0 security). A regression in these critical paths will now fail the deploy gate. Resolves DEBT-016.

## [1.0.0] - YYYY-MM-DD

Replace YYYY-MM-DD with your fork date and update entries to reflect your project.

### Added
- Auth-only template: Next.js 16 + Supabase + Expo monorepo
- Auth flows: login, signup, OAuth (Google), password reset, magic link
- Admin portal: user management, audit logs, settings, legal pages editor
- Realtime notifications (bell icon, mark-read, preferences)
- Push notifications: iOS + Android via Expo Notifications
- Legal pages: Terms, Privacy, Cookie Policy, DPA with publish workflow
- Row-level security on all tables
- DB-first logging: system_logs + audit_logs tables
- PostHog observability (opt-in, disabled by default)
- Cross-platform: shared hooks, validators, types in packages/
