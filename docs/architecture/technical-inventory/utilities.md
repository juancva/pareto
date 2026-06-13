---
TITLE: Utilities and Client Inventory
AI_CONTEXT: DRY Guard -- check before creating any new utility function or Supabase client variant.
DEPENDENCIES:
  - ./routes.md
TECH:
  - nextjs
  - supabase
---

# Utilities and Client Inventory

## Supabase Clients

Six client variants for different execution contexts. See `.claude/skills/project-standards/reference/backend-layers.md`.

| Client  | File                      | When to Use                                                                                                                                                                                            |
| ------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Browser | `lib/supabase/client.ts`  | `"use client"` components. Uses `createBrowserClient()` from `@supabase/ssr`.                                                                                                                          |
| Server  | `lib/supabase/server.ts`  | Server Components, Route Handlers, Server Actions. Uses `createServerClient()` with `cookies()`. Always create a new instance per function call (Fluid compute requirement).                           |
| Proxy   | `lib/supabase/proxy.ts`   | Called by `proxy.ts` middleware only. Handles session refresh via `getClaims()`, auth gate redirect (preserves `returnUrl` query param), and cookie bridging.                                          |
| Service | `lib/supabase/service.ts` | Server-only. Uses `SUPABASE_SERVICE_ROLE_KEY` — bypasses RLS. Exclusively for logging RPCs and future admin tasks. Never expose to browser or client components.                                       |
| Anon    | `lib/supabase/anon.ts`    | Cache-safe server client for `unstable_cache` and `'use cache'` scopes. Built with the publishable key and a no-op cookie adapter. Use when cookies cannot be accessed (e.g., `getPublicAppSettings`). |

## Environment & Config

| Export                       | File         | Description                                                                                                                                                                                                                                                   |
| ---------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `env` (validated env object) | `lib/env.ts` | t3-env schema for all env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_OBSERVABILITY_ENABLED`, server keys). Throws at startup if required vars are missing. |

## Shared DB package (`packages/db/src/`)

| Export | File | Description |
| ------ | ---- | ----------- |
| `getPublicStorageUrl(bucket, path)` | `packages/db/src/storage.ts` | Composes a permanent public URL for a Supabase Storage object using only the project URL and bucket/path. No async call, no client instance required. Platform-agnostic (web + mobile). Exported as `@repo/db/storage`. Use in hook mappers to compose avatar and asset URLs at the data layer. Replaces signed-URL generation for public buckets. ADR-0087. |
| `toAppError(error)` | `packages/db/src/errors.ts` | Maps a `PostgrestError` to a user-friendly `Error` via the `ERROR_MESSAGES` lookup (covers PG codes `23505`, `23503`, `42501`, `42883`, `22023`, `28000`, `P0002`, `PGRST116`, `PGRST301`). Falls back to `FALLBACK_MESSAGE` and logs the original via `reportError` for unmapped codes. Exported as `@repo/db/errors`. |
| `toAuthError(error)` | `packages/db/src/errors.ts` | Maps a Supabase `AuthError` to a user-friendly `Error` via the `AUTH_ERROR_MESSAGES` lookup (covers `invalid_credentials`, `email_not_confirmed`, `user_not_found`, `email_exists`, `weak_password`, `over_request_rate_limit`, `same_password`, `otp_expired`, `session_not_found`, `flow_state_*`, `user_already_exists`, `over_email_send_rate_limit`). **`AUTH_ERROR_MESSAGES` is now exported** (was internal) — consumers can reference the map directly. |
| `handleAuthError(err)` | `packages/db/src/errors.ts` | Catch-block helper for auth flows. Returns `toAuthError(err).message` if `isAuthError(err)`; otherwise reports and returns `FALLBACK_MESSAGE`. Used by all four mobile auth screens (login, sign-up, forgot-password, update-password) and web auth forms. |
| `handleError(err)` | `packages/db/src/errors.ts` | Unified catch-block helper for forms that hit both auth and PostgREST surfaces (e.g., `ProfileForm`). Routes `AuthError` to `toAuthError`; for plain `Error`, returns `err.message` ONLY if it appears in `USER_FACING_MESSAGES` (allowlist derived from `ERROR_MESSAGES` + `AUTH_ERROR_MESSAGES` + `FALLBACK_MESSAGE`); unmapped messages are replaced with `FALLBACK_MESSAGE` and reported. Defense-in-depth against info-disclosure regressions in future hooks. ADR-0093. |
| `FALLBACK_MESSAGE` | `packages/db/src/errors.ts` | Canonical user-facing string for unexpected errors. `"Something went wrong. Please try again."` Exported so call sites can reference it explicitly. |

## Shared storage package (`packages/storage/src/`)

Cross-platform upload module. Web + mobile import from `@repo/storage`. Server-side calls go through three Edge Functions (`storage-create-upload-url`, `storage-confirm-file`, `storage-delete-file`). ADR-0090.

| Export | File | Description |
| ------ | ---- | ----------- |
| `uploadAvatar(file, userId)` | `packages/storage/src/avatar.ts` | Compresses to WebP (400px max, 1MB cap), validates magic bytes, uploads to `avatars` bucket with `upsert:true` and `cacheControl:60`. Returns the storage path. Wraps the operation in a 30s timeout safety net. |
| `getPublicAvatarUrl(path)` | `packages/storage/src/avatar.ts` | Synchronous public URL composer for the `avatars` bucket (no network roundtrip). |
| `uploadFile(file, opts)` | `packages/storage/src/file.ts` | Validates MIME and size client-side, optionally compresses images (useWebWorker:false to avoid Radix Dialog hang), calls `storage-create-upload-url` EF for a signed URL, uploads the blob, returns `{ fileId, path }`. Configurable bucket (`files` or `temp`) and entityType. |
| `linkFile(fileId, entity)` | `packages/storage/src/file.ts` | Confirms a previously uploaded file by linking it to an entity (e.g. `{ type: "invoice", id }`) via `storage-confirm-file` EF. Idempotent. |
| `deleteFile(fileId)` | `packages/storage/src/file.ts` | Soft-deletes a file via `storage-delete-file` EF. |
| `_internal/validateImageMagicBytes` | `packages/storage/src/_internal/validate-image.ts` | Magic-byte image validation (JPEG, PNG, WebP, GIF). Used by both adapters when content is image; rejects browser MIME lies. |
| `_internal/compressImage` | `packages/storage/src/_internal/compress-image.ts` (web) + `compress-image.native.ts` (mobile stub) | Platform-resolved image compressor. Web uses `browser-image-compression` (`useWebWorker:false`, L1 lesson). Mobile stub returns the input File unchanged until a mobile caller uploads images (DEBT-013, ADR-0090 Amendment). |
| `getUploadErrorMessage(err, fallback?)` | `packages/storage/src/errors.ts` | Maps `uploadAvatar` / adapter errors to UI copy. Trusts messages already sanitized by `toUploadUserMessage` (checked against `UPLOAD_USER_FACING_MESSAGES` allowlist + `VALIDATION_ERROR_PREFIXES`). Falls back to `"Upload failed. Please try again."`. Exported from `@repo/storage`. |
| `UPLOAD_USER_FACING_MESSAGES` | `packages/storage/src/errors.ts` | Readonly allowlist of exact upload error strings safe to display in the UI. Used by `getUploadErrorMessage` and by `errors.test.ts` to assert no raw internal messages leak. |
| `_internal/toUploadUserMessage` | `packages/storage/src/_internal/error-messages.ts` | Maps Supabase error codes (RLS, payload-too-large, bucket-not-found, network, timeout) to user-friendly copy. |
| `_internal/withUploadTimeout` | `packages/storage/src/_internal/timeout.ts` | 30s safety net wrapping all storage operations. |
| `_internal/withRetry` + `defaultShouldRetryUpload` | `packages/storage/src/_internal/with-retry.ts` | Generic retry-with-backoff helper used by both upload adapters. Default policy retries network errors + HTTP 5xx/408/429; surfaces 4xx immediately (no auth-bug masking). Restored after ADR-0090 refactor dropped the pre-existing retry loop. |

## Shared utils package (`packages/utils/src/`)

| Export | File | Description |
| ------ | ---- | ----------- |
| `formatDateLong` | `packages/utils/src/format-date.ts` | Long month date string (e.g. "January 5, 2026") via `Intl`, `en-US`. |
| `formatRelativeTime` | `packages/utils/src/format-updated-at.ts` | Relative phrase (e.g. "2 hours ago") via `Intl.RelativeTimeFormat`, `en-US`. |
| `formatUpdatedAtPhrase` | `packages/utils/src/format-updated-at.ts` | Full "Last updated …" sentence for `layout: "admin"` \| `"public"`; supports optional editor name, absolute/relative/auto, and `dateLong` preset for public legal pages. |

## Monorepo DX scripts (repo root)

| Entry point | File | Description |
| ----------- | ---- | ----------- |
| `pnpm sync-env:mobile` | `scripts/sync-mobile-env.mjs` | Reads `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from `apps/web/.env.local` and writes `apps/mobile/.env.local` with `EXPO_PUBLIC_*` equivalents. Run after rotating web keys. ADR-0061. |

## Routes (pathname SSoT)

| Export                                                       | File            | Description                                                                                                                                                                                                                          |
| ------------------------------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ADMIN_ROUTES`, `PORTAL_ROUTES`, `ACCOUNT_ROUTE`, `ACCOUNT_TABS`, `DEFAULT_ACCOUNT_TAB`, `ADMIN_BREADCRUMB_SEGMENTS`, `isUnderAdmin()`, `isUnderPortal()` | `lib/routes.ts` | Canonical path strings + navigation constants. `ACCOUNT_TABS = ["profile","security","appearance"]` and `DEFAULT_ACCOUNT_TAB = "profile"` are the SSoT for account tab routing (ADR-0117). `isUnderAdmin/isUnderPortal`: boolean helpers for area detection. ADR-0115. |
| `buildCrumbs(pathname)` | `lib/navigation/breadcrumbs.ts` | Pure function: absolute pathname string → `Crumb[]` array (`{ label, href }`). Omits the leading portal/admin area-root segment; remaining segments link to their own path prefix. `SEGMENT_LABELS` covers dashboard, account, users, audit-logs, settings, profile, security, appearance (updated for account tab routes). `/admin/account/profile` → `[Account, Profile]`. ADR-0115, ADR-0116, ADR-0117. |
| `RELOGIN_AUTH_ROUTES`, `TERMINAL_AUTH_ROUTES`, `PUBLIC_AUTH_ROUTES`, `PUBLIC_ROUTES`, `PUBLIC_FILES`, `isPublicRoute()`, `isApiRoute()` | `lib/auth/routes.ts` | Client-safe route allowlists (ADR-0106). Auth route taxonomy: `RELOGIN_AUTH_ROUTES` (re-prompt for credentials; rejected as `return-url` by `validateRedirectUrl`) vs `TERMINAL_AUTH_ROUTES` (terminal/error-state; safe as `return-url`); `PUBLIC_AUTH_ROUTES` is their union (exact-match, no public descendants). `proxy.ts` re-exports for the middleware path. |

## General Utilities

| Function                                                                                | File                                 | Description                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cn(...inputs)`                                                                         | `lib/utils.ts`                       | Merges CSS class names via `clsx` + `tailwind-merge`. Use for conditional Tailwind classes.                                                                                                                                                                                                                                                     |
| `getOffsetPaginationItems(pageIndex, pageCount, siblingCount?)`                         | `lib/data-table/pagination-pages.ts` | Returns ordered `number \| "ellipsis"` items for offset pagination UI. Includes first page always; last page conditionally suppressed when active page is far from end (`pagesAfterNeighborhood > siblingCount + 2`), producing compact rails like `1 … 7 8 9`. Used by `DataTablePagination` and **`CursorPagination`** (virtual `pageCount`). |
| `getCursorVirtualPageCount(pageIndex, hasMore)`                                         | `lib/data-table/pagination-pages.ts` | Virtual page count for cursor rail: known pages plus one placeholder when `hasMore`. Used by **`CursorPagination`**.                                                                                                                                                                                                                            |
| `canActivateCursorPageIndex(target, pageIndex, hasPrevious, hasNext, goToFirstEnabled)` | `lib/data-table/pagination-pages.ts` | Pure helper: which numbered rail indices are one-click reachable (current, ±1, optional page 0 when go-to-first wired). Used by **`CursorPagination`**.                                                                                                                                                                                         |
| `PASSWORD_RULES`                                                                        | `lib/auth/validate-password.ts`      | Exported `const` array of 4 password rules (min 8 chars, uppercase, lowercase, digit) with `label` + `regex`. SSoT for both validation logic and the visual strength indicator in `PasswordForm`.                                                                                                                                               |
| `validatePassword(password)`                                                            | `lib/auth/validate-password.ts`      | Returns a user-facing error string if the password fails policy (min 8 chars, uppercase, lowercase, digit), or `null` if valid. Used in sign-up and update-password forms.                                                                                                                                                                      |
| `validateRedirectUrl(url)`                                                              | `lib/auth/redirect.ts`               | Validates a redirect URL against an allowlist using URL parser (not string match). Returns the URL if safe, or `DEFAULT_AUTHENTICATED_ROUTE` (`"/portal"`) as fallback. Prevents open redirects and rejects `RELOGIN_AUTH_ROUTES` (redirect-loop guard). Used by proxy and auth forms for `return-url` param.                                   |
| `DEFAULT_AUTHENTICATED_ROUTE`                                                           | `lib/auth/redirect.ts`               | Exported constant (`"/portal"`). SSoT for the default post-login destination. Import from here — never hardcode `"/portal"` in auth flows.                                                                                                                                                                                                      |
| `performLogout()`                                                                       | `lib/auth/logout.ts`                 | Signs out user via Supabase browser client. Used by `LogoutButton` and `/logout` page.                                                                                                                                                                                                                                                          |
| `passwordSchema` / `signUpPasswordSchema` / `updatePasswordSchema`                      | `lib/auth/password-schemas.ts`       | Shared Zod v4 schemas for auth form password fields. `passwordSchema` = single field; `signUpPasswordSchema` and `updatePasswordSchema` = objects with `password` + `confirmPassword` + `.refine()` equality check. SSoT for password validation across all auth forms.                                                                         |
| `CONSENT_CONFIG`                                                                        | `lib/auth/consent-config.ts`         | Feature-flagged consent configuration. `ENABLE_TOS_CONSENT` boolean flag (default `false`). Exports consent version and text for the T&C checkbox in `SignUpForm`.                                                                                                                                                                              |
| `BLOCKING_REASONS` / `REASON_MESSAGES`                                                  | `lib/auth/login-reasons.ts`          | SSoT for login blocking states. `BLOCKING_REASONS` is a string union (`"deactivated"`). `REASON_MESSAGES` maps each reason to a user-facing title + description. Consumed by `LoginForm` (blocking screen) and `LoginToggle` (hides magic link when a blocking reason is active). Add new blocking reasons here first, then wire UI.            |
| `recordConsent(documentType, documentVersion)`                                          | `lib/auth/server-actions.ts`         | Server Action that records user consent to `user_consents` via `record_consent` RPC. Captures real IP from `x-forwarded-for` / `x-real-ip` headers and `user-agent`. Returns `{ success, error? }`. Called from `SignUpForm` when T&C consent is enabled.                                                                                       |
| `logAuthEvent(type: AuthEventType)`                                                     | `lib/auth/server-actions.ts`         | Server Action that records an auth lifecycle event (login, signup, password_reset, etc.) to `audit_logs` via `logAudit()` and to `analytics_events` via `logAnalytics()` (login/signup only). Resolves userId server-side. Fire-and-forget: swallows errors.                                                                                    |
| `getInitials(firstName?, lastName?, email?)`                                            | `lib/utils/initials.ts`              | Derives 1-2 char display initials with a 5-level fallback cascade: first+last initials → first 2 chars of first → first char of first → first 2 of last → first of last → first of email → "U". Accepts `string \| null` for all params (previously `string \| undefined`). Used by `UserAvatar`.                                               |
| `formatNumber(value)`                                                                   | `lib/utils/format-number.ts`         | Formats a number with comma thousands separator (e.g. 1,234) via `Intl.NumberFormat`. Used by pagination components for result counts.                                                                                                                                                                                                          |
| `formatCurrency(value)`                                                                 | `lib/utils/format-number.ts`         | Formats a number as USD currency (e.g. $1,234.56) via `Intl.NumberFormat`. Available for fintech features.                                                                                                                                                                                                                                      |
| `formatPrice(value, currency?)`                                                         | `lib/utils/format-number.ts`         | Formats an integer price in cents as a locale currency string (e.g. 1999 → "$19.99"). Accepts optional ISO 4217 currency code; defaults to "USD".                                                                                                                                                                                               |
| `formatFileSize(bytes)`                                                                 | `lib/utils/format-number.ts`         | Converts a byte count to a human-readable string (e.g. 1536000 → "1.5 MB"). Returns "0 B" for falsy input.                                                                                                                                                                                                                                      |
| `formatDate(date, options?)`                                                            | `lib/utils/format-date.ts`           | Formats a Date, ISO string, or Unix timestamp to a locale date string (e.g. "Apr 4, 2026") via `Intl.DateTimeFormat`. Accepts optional options.                                                                                                                                                                                                 |
| `formatTime(date, options?)`                                                            | `lib/utils/format-date.ts`           | Formats a Date, ISO string, or Unix timestamp to a locale time string (e.g. "2:30 PM") via `Intl.DateTimeFormat`.                                                                                                                                                                                                                               |
| `formatDateTime(date, options?)`                                                        | `lib/utils/format-date.ts`           | Formats a Date, ISO string, or Unix timestamp to a locale date-time string (e.g. "Apr 4, 2026, 2:30 PM") via `Intl.DateTimeFormat`.                                                                                                                                                                                                             |
| `sanitizeSearchQuery(raw)`                                                              | `lib/utils/sanitize.ts`              | Trims and escapes SQL LIKE special characters (`%`, `_`, `\`) so the string is safe to pass to `LIKE`/`ILIKE`. Returns empty string for blank input.                                                                                                                                                                                            |
| `sanitizeFilename(raw, maxLength?)`                                                     | `lib/utils/sanitize.ts`              | URL-decodes, strips control characters and path separators, normalizes whitespace, and truncates to `maxLength` (default 255). Safe to persist or surface as a user-facing filename.                                                                                                                                                            |
| `sanitizeHtml(html)`                                                                    | `lib/sanitize-html.ts`               | Sanitizes HTML via `isomorphic-dompurify`. Strips dangerous tags (script, iframe, object, embed) and attributes (onclick, onerror, javascript: URIs). Used by `HtmlRenderer` and legal page storage. `jsdom@25.0.1` pnpm override for Vercel ESM compatibility.                                                                                 |

## App Config

Central configuration toggles for fork customization. Import from here — never hardcode behavior in individual files.

| Export                                          | File                   | Description                                                                                                                                                                                                             |
| ----------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `appConfig`                                     | `lib/config/app.ts`    | SSoT object for fork-time toggles: `defaultAuthenticatedRoute` (string), `features.magicLink`, `features.oauth`, `features.twoFactor`, `features.impersonation`, `features.notifications`, `features.files` (booleans). |
| `DEFAULT_AUTHENTICATED_ROUTE` (via `appConfig`) | `lib/auth/redirect.ts` | Re-exported from `appConfig.defaultAuthenticatedRoute`. Import from `lib/auth/redirect.ts` for backward compatibility.                                                                                                  |

## Validation Helpers (Zod)

`lib/validation/string-validation.ts` was deleted (Phase 0 dead-weight cleanup, 2026-05-19): `trimmedString` and `nonWhitespaceString` had zero callers. If a future feature needs trimmed-string Zod helpers, define them inline in `packages/validators/src/` to keep them cross-platform.

## Shared Validators Package (`packages/validators/src/`)

Cross-platform Zod schemas shared between web (`apps/web/`) and mobile (`apps/mobile/`). Consumed via `@repo/validators` workspace import.

| Export | File | Description |
| ------ | ---- | ----------- |
| `loginSchema` / `LoginInput` | `packages/validators/src/auth-schemas.ts` | Email + password login fields. Used by mobile `(auth)/login.tsx` via `safeParse`. |
| `signUpSchema` / `SignUpInput` | `packages/validators/src/auth-schemas.ts` | Email + password + confirmPassword. Includes `.refine()` equality check. Used by mobile `(auth)/sign-up.tsx`. |
| `forgotPasswordSchema` / `ForgotPasswordInput` | `packages/validators/src/auth-schemas.ts` | Email-only. Used by mobile `(auth)/forgot-password.tsx`. |
| `updatePasswordSchema` / `UpdatePasswordInput` | `packages/validators/src/auth-schemas.ts` | Password + confirmPassword with refine equality check. Used by mobile `(auth)/update-password.tsx`. |
| `passwordSchema` / `signUpPasswordSchema` / `updatePasswordSchema` | `packages/validators/src/password-schemas.ts` | Web auth form password fields. See web utilities section above. |

**Note:** `auth-schemas.ts` is imported by mobile auth screens but is not yet present in `packages/validators/src/`. The schemas are referenced by mobile code (`loginSchema`, `signUpSchema`, etc.). This file needs to be created and re-exported from `packages/validators/src/index.ts`. [doc-critical: missing file]

## Admin Display Utilities

Shared display helpers for admin portal tables. Centralized in one file to keep badge variant logic SSoT. Standard: `frontend/admin-ui-patterns` (badge color strategy: "color = exception, neutral = expected state").

| Function                          | File                 | Description                                                                                                         |
| --------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `AUDIT_ACTION_OPTIONS` / `ENTITY_TYPE_OPTIONS` | `lib/audit/types.ts` | New exported constants (Phase 2, 2026-05-19): `AUDIT_ACTION_OPTIONS` = array of `{label, value}` pairs built from `AUDIT_ACTIONS` enum; `ENTITY_TYPE_OPTIONS` = same from `ENTITY_TYPES`. Used by the audit log filter dropdowns (replaces ad-hoc array construction at call sites). |
| `getActionVariant(action)`        | `lib/admin/utils.ts` | Maps audit action to Badge variant. Always returns `secondary` (neutral-first strategy per ADR-0054).               |
| `getRoleBadgeVariant(role)`       | `lib/admin/utils.ts` | Maps user role to Badge variant. `admin` returns `default` (highlighted); others return `secondary` (neutral).      |
| `getStatusBadgeVariant(isActive)` | `lib/admin/utils.ts` | Maps active status to Badge variant. `true` returns `outline` (neutral); `false` returns `destructive` (exception). |

## Cookie Consent Utilities

Client-side consent state management for GDPR/CCPA. Consent is stored in `localStorage`. Forks requiring server-side proof of consent should persist to `user_consents` table when the user is authenticated.

| Export                                | File                   | Description                                                                                                                                                                        |
| ------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getConsentStatus()`                  | `lib/consent/index.ts` | Returns `"granted"`, `"denied"`, or `null` (no decision yet) from localStorage. Safe to call during SSR (returns `null` on server).                                                |
| `setConsentStatus(status)`            | `lib/consent/index.ts` | Persists consent decision to localStorage. Returns `true` on success, `false` if localStorage write failed (restricted browser, full storage).                                     |
| `subscribeToConsentChanges(callback)` | `lib/consent/index.ts` | Listens for cross-tab consent changes via the `"storage"` event. Returns a cleanup function. Used by `CookieConsentBanner` and `PostHogProvider` for multi-tab sync.               |
| `CONSENT_GRANTED_EVENT`               | `lib/consent/index.ts` | Event name constant (`"cookie-consent-granted"`). Dispatched on `window` by `CookieConsentBanner` on accept; `PostHogProvider` listens to initialize analytics after late consent. |

## Server-Side Settings Helpers

Cached helpers for reading app settings from Server Components and Server Actions without a per-request DB round-trip.

| Export                    | File                                      | Description                                                                                                                                                                                                                                                      |
| ------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getPublicAppSettings()`  | `lib/settings/get-public-app-settings.ts` | Server-only. Fetches `app_settings` rows where `is_public = true` via `get_public_app_settings` RPC. Wrapped in `unstable_cache` with tag `"public-app-settings"` and a 5-minute TTL. Safe to call in unauthenticated Server Components (login page, marketing). |
| `PUBLIC_APP_SETTINGS_TAG` | `lib/settings/get-public-app-settings.ts` | Exported cache tag constant (`"public-app-settings"`). Pass to `updateTag()` (hard expire, read-your-writes; NOT SWR `revalidateTag`, ADR-0132) wherever `app_settings` with `is_public = true` are mutated (e.g., `upsertAppSettingAction`). |
| `getLegalPage(slug)` | `lib/legal/get-legal-page.ts` | Server-only. Fetches one published legal page via the anon-callable `get_legal_page` RPC with `createAnonServerClient()`. `React.cache` (per-request dedup) + `unstable_cache` tag `"legal-pages"`, 5-minute TTL. Returns the mapped `LegalPage` DTO (`toLegalPage` from `@repo/hooks`). Mirror of `getPublicAppSettings`. |
| `LEGAL_PAGES_TAG` | `lib/legal/get-legal-page.ts` | Exported cache tag constant (`"legal-pages"`). `upsertLegalPageAction` calls `updateTag(LEGAL_PAGES_TAG)` after a successful upsert; the legal layout's `RealtimeRefreshListener` pushes the change live to open tabs (ADR-0132). |
| `AUTH_MAGIC_LINK_KEY` / `parseBooleanSetting()` | `lib/settings/flags.ts` | SSoT for public boolean app_settings flag keys (TS side) + shared fail-open parser (missing/malformed row = enabled). Imported by `getPublicAppSettings`, `SignInMethodsCard`, and the `upsertAppSettingAction` zod variant so server read, admin UI, and schema can never disagree on key or fallback. |

## Shared Action Types

| Export          | File                    | Description                                                                                                                                        |
| --------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ActionResult<T>` | `lib/actions/types.ts` | Discriminated union return type for all server actions: `ActionSuccess<T>` (`{data: T, error: null}`) or `ActionError` (`{data: null, error: {code, message}}`). SSoT — import from here, never redefine. |
| `ActionErrorCode` | `lib/actions/types.ts` | Canonical error code union (`"auth_required" \| "deactivated" \| "forbidden" \| "invalid_input" \| "not_found" \| "conflict" \| "rate_limited" \| "unexpected"`). Extend with feature-specific codes via `(string & {})`. Standard: `global/error-taxonomy`. |
| `actionFail(code, message)` | `lib/actions/types.ts` | Helper that builds an `ActionError` with the given code and user-facing message. |
| `actionOk(data)` | `lib/actions/types.ts` | Helper that builds an `ActionSuccess<T>` wrapping the given data. Use `actionOk(null)` for actions that return only success. |
| `withAction(name, options, fn)` | `lib/actions/with-action.ts` | Wrapper that runs an action body with auth guard (`auth` / `active` / `admin`), `revalidatePath`, try/catch, and Postgres error mapping (`42501` and `PGRST301` -> `forbidden`). Centralizes 90% of server-action boilerplate. The `fn` receives a typed context (`{user, supabase}` or `{user, profile, supabase}`) and may return data, `null`, or an `ActionError` (short-circuit). |

## App Settings Server Actions

| Export                          | File                          | Description                                                                                                                                                                                                                                                          |
| ------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `upsertAppSettingAction(input)` | `lib/actions/app-settings.ts` | Server Action. Creates or updates a global `app_settings` row via `upsert_app_setting` RPC. On success, calls `revalidateTag(PUBLIC_APP_SETTINGS_TAG)` when the setting has `isPublic = true`. Consumed by `useUpsertAppSetting` hook. Admin-only (enforced by RPC). |

## Admin User Server Actions

Server Actions in `apps/web/lib/admin/server-actions.ts`. All gated by `requireAdminAction()` (active user + `app_role=admin`). Use `AdminUserActionResult<T>` as return type: `{data: T, error: null} | {data: null, error: AdminUserActionError}`. Stable error codes: `"forbidden" | "invalid_input" | "cannot_modify_admin" | "email_exists" | "invalid_email" | "internal_error"`.

| Export | File | Description |
| --- | --- | --- |
| `logAdminAction(input)` | `lib/admin/server-actions.ts` | Fire-and-forget Server Action; records an admin audit row to `audit_logs` via `logAudit()`; validates input with Zod (action from `ADMIN_AUDIT_ACTIONS` whitelist, entityType, entityId, optional before/after data); resolves `userId` server-side (prevents DevTools forgery); never throws. |
| `generateRecoveryLinkAction(input)` | `lib/admin/server-actions.ts` | Generates an OTP-style password recovery link via `supabase.auth.admin.generateLink` (emits hash-fragment token, not PKCE code); enforces `assertCanModifyUser` guard; writes `USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN` audit row server-side; returns `{actionLink}` to the admin (not emailed). |
| `sendPasswordResetEmailAction(input)` | `lib/admin/server-actions.ts` | Admin-initiated password reset email via `supabase.auth.resetPasswordForEmail` (service client, OTP token flow); enforces `assertCanModifyUser` guard (blocks admin-on-admin resets); writes `USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN` audit row server-side; redirects to `/update-password` (hash fragment URL). |
| `changeEmailAction(input)` | `lib/admin/server-actions.ts` | Admin changes another user's email via `supabase.auth.admin.updateUserById`; enforces `assertCanModifyUser` guard; writes `USER_EMAIL_CHANGED_BY_ADMIN` audit row server-side. |
| `assertCanModifyUser(actorUserId, target)` | `lib/admin/server-actions.ts` | Internal guard (not exported). Blocks admin-on-admin modifications by checking the target's `app_role` from `profiles`; accepts `{id}` or `{email}` target keyed on the same identifier the downstream SDK uses; fail-closed on DB error or missing profile. |

## Email Utilities

| Function / Export | File | Description |
| --- | --- | --- |
| `sendEmail(options)` | `apps/web/lib/email/index.ts` | Sends an email via Resend SDK; logs every attempt to `integration_logs`; dev fallback logs to console when `RESEND_API_KEY` is not set. Server-only (`import "server-only"`). Accepts `{ to, subject, react, tags? }`. Returns `{ data, error }`. |
| `getBrand()` / `buildEmailLogoUrl()` | `apps/web/lib/email/get-brand.ts` | Server-only, React `cache()`-wrapped. Reads `app_name`, `support_email`, and `postal_address` from `get_public_app_settings()` RPC. `logoUrl` is NOT a setting: `buildEmailLogoUrl()` derives it as a constant from `NEXT_PUBLIC_SUPABASE_URL` (`/storage/v1/object/public/app-assets/branding/email-logo.png`). Returns `Brand`: `{ appName, supportEmail, dashboardUrl, logoUrl?, postalAddress? }`. `logoUrl` returns `undefined` (never `""`) when the base URL is empty, and `postalAddress` when its row is absent/empty, preventing `EmailLayout` from rendering a broken `<Img src="">`. Node adapter; Deno mirror at `supabase/functions/_shared/get-brand.ts` must stay in sync (ADR-0080, ADR-0130). |
| `welcomeSubject(appName)` | `apps/web/lib/email/templates/welcome.tsx` | Returns the welcome email subject string (`"Welcome to {appName}"`). Named export so the Route Handler imports it without duplicating the string. |
| `EmailLayout` + 5 primitives | `apps/web/lib/email/components/` | React Email design-system components. Barrel at `components/index.ts`. Exports: `EmailLayout`, `EmailButton`, `EmailHeading`, `EmailText`, `EmailFooter`, `EmailDivider`. Token SSoT: `apps/web/lib/email/styles.ts`. Full doc: `docs/features/email/templates/react-email.md`. Standard: `.claude/skills/project-standards/reference/integrations.md`. |

## Auth Guards (Server-Side)

Server-side guards for protected pages and role-gated routes. Never call from `proxy.ts` (proxy stays JWT-only via `getClaims()`). Each guard beyond `requireAuth` makes a DB round-trip.

| Function                      | File                 | Description                                                                                                                                                                                                                     |
| ----------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loadMyProfile(supabase)` | `lib/auth/load-my-profile.ts` | Client-safe core that owns the `get_my_profile` RPC call: single `UserProfile` cast, failure taxonomy `{ok: true, profile} \| {ok: false, reason: "rpc_failed" \| "no_profile", detail}`. Never throws, never logs. Adapters (guards, action-guards, redirect-by-role, auth-button) compose logging, redirects, timeouts, and `is_active` policy. ADR-0134. |
| `requireAuth()`               | `lib/auth/guards.ts` | Verifies session via JWT claims (no DB call). Redirects to `/login` if no valid session. Returns `JwtClaims`. Use when only session presence is needed.                                                                         |
| `requireActiveUser()`         | `lib/auth/guards.ts` | Verifies session AND active profile (DB round-trip via `get_my_profile`). Redirects to `/login?reason=deactivated` if `is_active === false`. Returns `{ profile: UserProfile }`. Use on pages that need deactivation awareness. |
| `requireRole(role, options?)` | `lib/auth/guards.ts` | Calls `requireActiveUser()` first, then checks `profile.role`. Redirects to `options.redirectTo` (default: `/`) if role does not match. Returns `{ profile: UserProfile }`.                                                     |
| `requireAuthAction()` | `lib/auth/action-guards.ts` | Server-action counterpart to `requireAuth`. Returns `{user, supabase} \| ActionError` instead of redirecting. Use inside server actions that return `ActionResult`. |
| `requireActiveUserAction()` | `lib/auth/action-guards.ts` | Server-action counterpart to `requireActiveUser`. Returns `{user, profile, supabase} \| ActionError` with deactivation check. |
| `requireRoleAction(role)` | `lib/auth/action-guards.ts` | Server-action counterpart to `requireRole`. Returns context or `ActionError("forbidden")` when role mismatch. |
| `requireAdminAction()` | `lib/auth/action-guards.ts` | Sugar over `requireRoleAction("admin")`. Most common gate for admin-only server actions. |
| `useAuthForm({schema, defaultValues, onSubmit})` | `lib/auth/use-auth-form.ts` | Client hook encapsulating the auth-form submission pipeline. Forces `mode="onTouched"` (ADR-0075), wraps `onSubmit` in try/catch and surfaces thrown errors on `form.errors.root` via `handleAuthError`. Returns `{form, isSubmitting, submit}`. Used by login, sign-up, forgot-password, update-password, magic-link forms. |

## Storage Utilities

| Function                     | File                            | Description                                                                                                                                                                                      |
| ---------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AVATARS_BUCKET`             | `lib/storage/constants.ts`      | Shared constant: bucket name `"avatars"`. Import from here — never hardcode the bucket name.                                                                                                     |
| `SIGNED_URL_EXPIRY_SECONDS`  | `lib/storage/constants.ts`      | Shared constant: signed URL TTL in seconds (300). SSoT for both client and server URL generation.                                                                                                |
| `uploadAvatar(file, userId)` | `lib/storage/avatars.ts`        | Validates MIME type via magic bytes (JPEG, PNG, WebP, GIF), compresses via `browser-image-compression` (1 MB, 400px, WebP), upserts to `avatars/{userId}/avatar.webp` bucket path. Browser-only. |
| `removeAvatar(_userId)`      | `lib/storage/avatars.ts`        | No-op by design — avatar file is preserved in storage; caller clears `avatar_url` via `update_my_profile` RPC. Prevents re-upload cost on accidental removal.                                    |
| `getPublicAvatarUrl(userId)` | `lib/storage/avatars.ts`        | Composes a permanent public URL for a user's avatar by delegating to `getPublicStorageUrl` from `@repo/db/storage`. No async call required. Browser-safe. Replaces the deprecated `getClientSignedUrl`. |
| `getClientSignedUrl(userId)` | `lib/storage/avatars.ts`        | **Deprecated.** Generates a signed URL for the caller's avatar via the Supabase browser client. Replaced by `getPublicAvatarUrl` following the `avatars` bucket becoming public (ADR-0087). |
| `FILES_BUCKET`               | `lib/storage/constants.ts`      | Shared constant: bucket name `"files"`. Import from here — never hardcode.                                                                                                                       |
| `TEMP_BUCKET`                | `lib/storage/constants.ts`      | Shared constant: bucket name `"temp"`. Import from here — never hardcode.                                                                                                                        |
| `FILE_UPLOAD_MIME_TYPES`     | `lib/storage/constants.ts`      | Readonly array of allowed MIME types for file uploads (PDF, JPG, PNG, WebP, DOCX, XLSX). SSoT for client and server validation.                                                                  |
| `FILE_UPLOAD_MAX_SIZE_BYTES` | `lib/storage/constants.ts`      | Frontend size limit for file uploads (10 MB). Infra bucket limit is 50 MB; this is the user-facing cap.                                                                                          |

## File Management

File management operations migrated from Server Actions to Edge Functions in ADR-0090. The three Server Actions (`createUploadUrl`, `confirmFileUpload`, `deleteFile`) at `lib/storage/file-actions.ts` were deleted. Cross-platform replacements live in `@repo/storage` (`uploadFile`, `linkFile`, `deleteFile`) and call Edge Functions (`storage-create-upload-url`, `storage-confirm-file`, `storage-delete-file`). See `docs/architecture/technical-inventory/edge-functions.md` (storage section) for the Edge Function specs and `db-functions.md` for the underlying RPCs.

## Observability Utilities

Centralized API — all code uses these functions, never PostHog/Sentry directly.

| Function                                      | File                                | Description                                                                                                                                                                                     |
| --------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reportError(error, context?)`                | `lib/observability/index.ts`        | Reports errors to PostHog (client or server). Server-side requires `context.distinctId`; falls back to `"anonymous"`. In development, also emits `console.warn` when PostHog is not configured. |
| `trackEvent(name, properties?)`               | `lib/observability/index.ts`        | Tracks custom events. Server-side requires `properties.distinctId` — silently no-ops if missing.                                                                                                |
| `identifyUser(userId, traits?)`               | `lib/observability/index.ts`        | Associates the current user with a distinct ID and optional trait properties.                                                                                                                   |
| `resetUser()`                                 | `lib/observability/index.ts`        | Resets PostHog user identity (client-side only). Call on logout.                                                                                                                                |
| `getFeatureFlag(flagKey)`                     | `lib/observability/flags.ts`        | Client-only async feature flag check; guards on `isObservabilityEnabled()` + `window`; returns `boolean \| string \| undefined`.                                                                |
| `isFeatureEnabled(flagKey)`                   | `lib/observability/flags.ts`        | Client-only async boolean check if flag is active; returns `false` when observability is off.                                                                                                   |
| `getEnvironment()`                            | `lib/observability/environment.ts`  | Returns current deployment tier (`development` \| `preview` \| `production`) using `VERCEL_ENV` or `NODE_ENV`.                                                                                  |
| `isObservabilityEnabled()`                    | `lib/observability/environment.ts`  | Returns `true` in preview/production or when `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true`; `false` in localhost by default. Used to gate all PostHog calls.                                         |
| `getFeatureFlagServer(flagKey, distinctId)`   | `lib/observability/flags-server.ts` | Server-side async feature flag check via `posthog-node`; returns `undefined` when PostHog key is absent.                                                                                        |
| `isFeatureEnabledServer(flagKey, distinctId)` | `lib/observability/flags-server.ts` | Server-side async boolean check if flag is active.                                                                                                                                              |

### Internal Observability Files (do not import directly)

| File                                  | Description                                                                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/observability/posthog-client.ts` | Returns the `posthog-js` singleton via `getPostHogClient()`. Initialization is handled by `PostHogProvider`.                                |
| `lib/observability/posthog-server.ts` | Returns a lazily-initialized `posthog-node` singleton via `getPostHogServer()`. Returns `null` when `NEXT_PUBLIC_POSTHOG_KEY` is unset.     |
| `lib/observability/environment.ts`    | Exports `getEnvironment()` and `isObservabilityEnabled()`. Client-safe — uses `window.location.hostname` on client, `VERCEL_ENV` on server. |

## Server-Side Logging Utilities

Centralized logging API — all server code uses these functions to write to the four logging tables. Never call RPCs directly; always use these wrappers. Server-only: do not import from client components.

| Function                                         | File                   | Description                                                                                                 |
| ------------------------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| `logError(source, message, context?, opts?)`     | `lib/logging/index.ts` | Writes an `error`-level entry to `system_logs` via `log_event()` RPC. `opts.alert: true` (Alertable error, ADR-0135) also pages PostHog via `reportError` with the SAME sanitized payload, single page guaranteed even if the logging RPC fails. |
| `logWarn(source, message, context?)`             | `lib/logging/index.ts` | Writes a `warn`-level entry to `system_logs` via `log_event()` RPC.                                         |
| `logInfo(source, message, context?)`             | `lib/logging/index.ts` | Writes an `info`-level entry to `system_logs` via `log_event()` RPC.                                        |
| `logDebug(source, message, context?)`            | `lib/logging/index.ts` | Writes a `debug`-level entry to `system_logs` via `log_event()` RPC.                                        |
| `logAudit(payload: AuditEventPayload)`           | `lib/logging/index.ts` | Records a user action + optional before/after snapshots into `audit_logs` via `log_audit_event()` RPC.      |
| `logAnalytics(payload: AnalyticsEventPayload)`   | `lib/logging/index.ts` | Records a server-side product event into `analytics_events` via `log_analytics_event()` RPC.                |
| `logIntegration(payload: IntegrationLogPayload)` | `lib/logging/index.ts` | Records an inbound/outbound third-party API call into `integration_logs` via `log_integration_event()` RPC. |

All functions swallow errors silently — logging must never crash app flow. In development (`NODE_ENV === "development"`), failures also emit `console.error` for visibility. Types defined in `lib/logging/types.ts`.

## Unified Scrub Core (`lib/sanitization/scrub.ts`) + Sink Appliers (ADR-0135)

ONE traversal (key-name redaction with SAFE_KEYS allowlist, value regex scrub, JSON-shaped-string recursion, cycle safety, depth ceiling 16) with sink policies as data. Keys/patterns SSoT: `lib/sanitization/keys.ts` / `lib/sanitization/regex.ts`. Universal module (no server-only imports). Parity acceptance test: `tests/unit/sanitization/scrub-parity.test.ts`.

| Export | Description |
| ------ | ----------- |
| `scrub(value, policy)` | Recursively redacts any JSON-compatible value under the given `ScrubPolicy`. |
| `scrubText(text, policy)` | Applies the policy's value regexes to a freeform string. |
| `DB_POLICY` | DB logging sink: `"[REDACTED]"` token, emails partial-masked, UUIDs PRESERVED (forensic audit correlation ids). |
| `POSTHOG_POLICY` | PostHog sink: `"[redacted]"` token, email keys fully redacted, UUIDs REDACTED (anti resource-path reconstruction / enumeration). |

### DB applier (`lib/logging/sanitizer.ts`, server-only)

Applied automatically inside `lib/logging/index.ts` before every RPC call. Call sites do not need to sanitize manually; the wiring is at the library boundary. Resolves the DB policy variant: `LOG_STRICT_PII` env override and `exemptEmail` forensic option (ADR-0123). Canonical sensitive-key list and behavior: `.claude/skills/project-standards/reference/observability-logging.md`. Edit-time guard: `.claude/rules/log-sanitization.md`.

| Export | Description |
| ------ | ----------- |
| `sanitize(value, opts?)` | `scrub(value, DB_POLICY)` with per-call options: `exemptEmail` (forensic audit paths preserve full emails), `strict` (force full email redaction; defaults from `LOG_STRICT_PII`). |
| `scrubMessage(str)` | Regex-based scrubber for inline log message strings (emails + JWTs). Returns the cleaned string. |
| `REDACTED` | Canonical replacement string (`"[REDACTED]"`). Import when a call site needs to supply the sentinel value explicitly. |

### PostHog applier (`lib/observability/scrub.ts`, isomorphic)

Runs inside `lib/observability/index.ts` on every context before it crosses the PostHog SDK boundary. Exports `scrubPII(value)` and `scrubContext(context)` = `scrub(..., POSTHOG_POLICY)`.

## Mobile Utilities (Expo — `apps/mobile/src/lib/`)

Mobile-only utilities. Platform: `[expo]`.

| Function / Export | File | Description |
| ----------------- | ---- | ----------- |
| `reportError(error, context?)` | `apps/mobile/src/lib/observability/index.ts` | Console-backed observability shim. Calls `console.error`. Phase 6+ will swap for `posthog-react-native` without changing callers. |
| `trackEvent(name, properties?)` | `apps/mobile/src/lib/observability/index.ts` | Console-backed event tracking shim. Calls `console.log`. |
| `pickAvatar()` | `apps/mobile/src/lib/storage/avatar.native.ts` | Pick-only: prompts the user to pick an image via `expo-image-picker`, validates MIME type (JPEG/PNG/WebP) and 5 MB cap. Returns the picked asset for the caller to stage; does NOT upload. Used by the account screen to implement staged-until-save behavior (ADR-0120). Never throws. |
| `pickAndUploadAvatar(userId, accessToken)` | `apps/mobile/src/lib/storage/avatar.native.ts` | Pick + upload in one call (kept for backward-compat use cases). Calls `pickAvatar()` then uploads to `avatars/{userId}/avatar.{ext}` via Supabase Storage REST API with `FormData {uri, name, type}` (Hermes-compatible). `upsert: true`, stable filename per extension. Returns storage path. Handles 401 with session-expired message. Never throws. |
| ~~`resolveAvatarUrl(path)`~~ | ~~`apps/mobile/src/lib/storage/resolve-avatar-url.ts`~~ | **Deleted (Phase 0, 2026-05-19).** Was a no-op shim; `useProfile` already composes the avatar URL via `getPublicStorageUrl` (`@repo/db/storage`) in the hook mapper. |
| ~~`friendlyAuthError(error)`~~ | ~~`apps/mobile/src/lib/auth/error-messages.ts`~~ | **Deleted (Phase 1, 2026-05-19).** Replaced by the canonical `handleAuthError` from `@repo/db/errors` — all four mobile auth screens now use the shared error handler instead of the mobile-only duplicate. |

## Related Standards

- See `.claude/skills/project-standards/reference/backend-layers.md`
- See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
- See `.claude/skills/project-standards/reference/observability-logging.md`
