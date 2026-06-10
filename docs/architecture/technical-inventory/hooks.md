---
TITLE: React Hooks Inventory
AI_CONTEXT: DRY Guard -- check before creating any new React hook.
DEPENDENCIES:
  - ./db-functions.md
  - ./edge-functions.md
TECH:
  - nextjs
  - supabase
STATUS: active
---

# React Hooks Inventory

All hooks are client-only (`"use client"`). Each creates a fresh `createClient()` inside `queryFn`/`mutationFn` — never stored in module scope (Fluid compute requirement). Error handling goes through `toAppError()` (`@repo/db/errors`), which maps PostgREST codes to user-friendly messages and reports raw errors via `reportError()`.

`QueryProvider` sets default `gcTime: CACHE_TIERS.GC` (10 min) so inactive queries stay in memory for navigations. ReactQueryDevtools loaded lazily via `next/dynamic` (`ssr: false`) to keep the dev bundle lean.

## Platform Scope

| Scope | Path | Available in |
| ----- | ---- | ------------ |
| **Universal** | `packages/hooks/src/` | Web + Mobile (no browser globals, no Next.js APIs) |
| **Web-only** | `apps/web/lib/hooks/` | Next.js app only (may use `next/headers`, observability, cookies) |
| **Mobile-only** | `apps/mobile/src/lib/` | Expo / React Native only |

## Utility Helpers

| Helper                 | Type     | Description                                                                                                                                                                                                             | File                     |
| ---------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `toAppError(error)`    | utility  | Maps a `PostgrestError` to a user-friendly `Error`; logs unexpected codes via `reportError()`                                                                                                                           | `packages/db/src/errors.ts` |
| `toAuthError(error)`   | utility  | Maps a Supabase `AuthError` to a user-friendly `Error` using `AUTH_ERROR_MESSAGES` map; logs unexpected auth codes via `reportError()`                                                                                  | `packages/db/src/errors.ts` |
| `handleAuthError(err)` | utility  | Handles `unknown` errors from auth catch blocks; delegates to `toAuthError` if the error is an `AuthError`, otherwise reports via `reportError()` and returns `FALLBACK_MESSAGE`; used in all four auth form components | `packages/db/src/errors.ts` |
| `FALLBACK_MESSAGE`     | constant | Exported fallback string `"Something went wrong. Please try again."` used by error helpers when no specific message applies                                                                                             | `packages/db/src/errors.ts` |

## Error Boundary Hooks (Web-only)

| Hook                            | Type        | Description                                                                                        | File                                     |
| ------------------------------- | ----------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `useReportBoundaryError(error)` | side-effect | Reports error boundary errors to observability via `reportError()`. Use in every `error.tsx` file. | `apps/web/lib/hooks/use-report-boundary-error.ts` |

## Hooks — Universal (`packages/hooks/src/`)

These hooks are platform-agnostic and exported from `@repo/hooks`. Safe to use in both `apps/web` and `apps/mobile`.

### P0 — Shipped

| Hook                                 | Type     | Calls                                    | Description                                                                                                                                                                                                                                                                                                  | File                                     |
| ------------------------------------ | -------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| `useProfile(options?)`               | query    | `get_my_profile`                         | Fetches current user profile + org name + org role; explicit `staleTime: CACHE_TIERS.STABLE`; optional `pollIntervalMs` adds a focused-tab refetch interval + `refetchOnWindowFocus: "always"` (fallback for missed realtime broadcasts; used by `DeactivationGuard`); runtime shape guard (`isProfileRaw`) reports unexpected shapes via `reportError()` + throws `FALLBACK_MESSAGE`; transforms snake_case RPC response to camelCase `Profile` type (adds `organizationName` field); mapper composes `avatarUrl` as a permanent public URL via `getPublicStorageUrl` (`@repo/db/storage`) — no signed URL, no async round-trip. ADR-0087. | `packages/hooks/src/use-profile.ts`               |
| `useUpdateProfile()`                 | mutation | `update_my_profile`                      | Updates `firstName`, `lastName`, `avatarUrl`, `timezone`; pass `null` to clear a field (maps to `p_clear_*` RPC params); invalidates profile cache on success                                                                                                                                                | `packages/hooks/src/use-profile.ts`               |
| `useUpdateOrganizationName()`        | mutation | `update_my_organization_name`            | Sets organization name and locks auto-naming permanently (`is_name_custom = true`); invalidates profile cache on success; reports errors via `reportError()`                                                                                                                                                 | `packages/hooks/src/use-profile.ts`               |
| `useNotifications(page?, pageSize?)` | query    | `get_my_notifications`                   | Fetches paginated notifications for the current user; `CACHE_TIERS.FRESH` stale time; parses JSON envelope (`data` to `notifications`, `total` to `totalCount`, `total_pages` to `totalPages`)                                                                                                               | `packages/hooks/src/use-notifications.ts`         |
| `useUnreadCount()`                   | query    | `get_unread_notification_count`          | Fetches count of unread notifications; `CACHE_TIERS.REALTIME` stale time; `placeholderData: (prev) => prev` prevents badge flicker between fetches; self-mounts `useRealtimeNotifications()` so the badge updates even when `useNotifications` is not mounted                                               | `packages/hooks/src/use-notifications.ts`         |
| `useMarkRead()`                      | mutation | `mark_notification_read`                 | Marks a single notification as read; invalidates notifications and unread-count caches on success                                                                                                                                                                                                            | `packages/hooks/src/use-notifications.ts`         |
| `useMarkAllRead()`                   | mutation | `mark_all_notifications_read`            | Marks all unread notifications as read; invalidates notifications and unread-count caches on success                                                                                                                                                                                                         | `packages/hooks/src/use-notifications.ts`         |
| `useRealtimeProfile()`               | realtime | Supabase Realtime broadcast              | Subscribes to user-scoped `user:{userId}:profile` broadcast channel; resolves userId via `getClaims()`; invalidates `profileKeys.mine()` cache on `profile_updated` event; cancelled guard for async cleanup                                                                                                | `packages/hooks/src/use-realtime-profile.ts` |
| `useRealtimeAppSettings()`           | realtime | Supabase Realtime broadcast              | Subscribes to `app-settings-updates` broadcast channel and invalidates `useAppSettings` / `usePublicAppSettings` cache on `settings_changed` event; returns void                                                                                                                                             | `packages/hooks/src/use-realtime-app-settings.ts` |
| `useRealtimeLegalPages()`            | realtime | Supabase Realtime broadcast              | Subscribes to `legal-pages-updates` broadcast channel; invalidates `legalKeys.all` cache on `legal_page_changed` event; returns void                                                                                                                                                                        | `packages/hooks/src/use-realtime-legal-pages.ts` |
| `useRealtimeAdminAuditLogs()`        | realtime | Supabase Realtime broadcast              | Subscribes to `admin-audit-logs-updates` broadcast channel; invalidates `adminKeys.auditLogs()` cache on `audit_log_created` event; returns void                                                                                                                                                            | `packages/hooks/src/use-realtime-admin-audit-logs.ts` |

### Admin Hooks (Universal)

| Hook                          | Type     | Calls                  | Description                                                                                                                                                                                                                                                                                              | File                                |
| ----------------------------- | -------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `useAdminAuditLogs(params)` | query    | `get_admin_audit_logs` | Thin hook: `useRealtimeChannel` + `useQuery(adminAuditLogsQueryOptions(createClient(), params))`. Fetch logic, types, mapper, and `CACHE_TIERS.FRESH` (30s) stale time live in the canonical factory `packages/hooks/src/queries/admin-audit-logs.ts` (no `"use client"`), shared with the RSC prefetch. Maps flat RPC envelope `{data, has_more, next_cursor}` to camelCase `AuditLogsResponse`; mapper composes actor `avatarUrl` via `getPublicStorageUrl`. `placeholderData: (prev) => prev` in the factory. ADR-0087, ADR-0113. | `packages/hooks/src/use-admin-audit-logs.ts` + `queries/admin-audit-logs.ts` |

### Legal Hooks (Universal)

| Hook                   | Type     | Calls                 | Description                                                                                                            | File                           |
| ---------------------- | -------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `useLegalPages()` | query | `get_all_legal_pages` | Thin hook: `useRealtimeChannel` + `useQuery(legalPagesQueryOptions(createClient()))`. Types, mapper, and `CACHE_TIERS.STANDARD` (60s, Realtime failsafe) live in the canonical factory `packages/hooks/src/queries/legal.ts` (no `"use client"`), shared with the RSC prefetch on the admin settings page (HydrationBoundary, not initialData). Includes `updated_by_name`. Also exports `LegalPageConflictError`. ADR-0113. | `packages/hooks/src/use-legal-pages.ts` + `queries/legal.ts` |
| `useUpsertLegalPage()` | mutation | `upsert_legal_page`   | Creates or updates a legal page (title, content, is_published, optional `expectedUpdatedAt`); `mutationFn` returns `LegalPageRaw` so callers receive the fresh `updated_at` for baseline tracking; ERRCODE `40001` is intercepted before `toAppError` and rethrown as `LegalPageConflictError` (code `"conflict"`); invalidates legal pages cache on success; admin-only (enforced by RPC). `LegalPageConflictError` (exported) exposes `currentUpdatedAt: string | null` (parsed from Postgres DETAIL payload via `parseConflictDetail`) and constructor signature `(currentUpdatedAt = null, message?)`. UI layers detect conflicts via `instanceof LegalPageConflictError`. Internal `RpcCaller` structural type wraps the Supabase RPC call for testability. | `packages/hooks/src/use-legal-pages.ts` |

### Query Key Factory (Universal)

| Factory          | File                                              | Keys                                      |
| ---------------- | ------------------------------------------------- | ----------------------------------------- |
| `adminKeys`      | `packages/hooks/src/query-keys/admin.ts`          | `['admin-users']`, `['admin-audit-logs']` |
| `appSettingsKeys`| `packages/hooks/src/query-keys/app-settings.ts`   | `['app-settings']`, `['public-app-settings']` |
| `legalKeys`      | `packages/hooks/src/query-keys/legal.ts`          | `['legal-pages']`, `['legal-page', slug]` |
| `notificationKeys`| `packages/hooks/src/query-keys/notifications.ts` | `['notifications']`, `['unread-count']`   |
| `profileKeys`    | `packages/hooks/src/query-keys/profile.ts`        | `['profile', 'mine']`                     |

### Query Options Factories (Universal)

Canonical pattern (ADR-0113, standard `global/data-fetching-strategy`): each entity has ONE server-safe factory module `packages/hooks/src/queries/<entity>.ts` (NO `"use client"`) exporting types + `mapper(raw, client)` + `<entity>QueryOptions(client, params?)`. The factory is shared by the RSC prefetch (`prefetchQuery` + `HydrationBoundary`) AND the thin browser hook; param defaults live inside the factory so the server and client `queryKey` match. NEVER import `next/headers` or a cookie-bound client here; the client is passed as an argument.

| Factory | File |
| ------- | ---- |
| `legalPagesQueryOptions(client)` | `packages/hooks/src/queries/legal.ts` |
| `profileQueryOptions(client)` | `packages/hooks/src/queries/profile.ts` |
| `appSettingsQueryOptions(client)` | `packages/hooks/src/queries/app-settings.ts` |
| `notificationFlagsQueryOptions(client)` | `packages/hooks/src/queries/notification-flags.ts` |
| `notificationsQueryOptions(client, params?)` | `packages/hooks/src/queries/notifications.ts` |
| `adminUsersQueryOptions(client, params?)` | `packages/hooks/src/queries/admin-users.ts` |
| `adminAuditLogsQueryOptions(client, params?)` | `packages/hooks/src/queries/admin-audit-logs.ts` |

### Controlled Input Helpers (Universal)

| Hook                                        | Type    | Description                                                                                                                                                                                                                                                                                                                                 | File                                              |
| ------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `useServerSyncedField(externalValue, opts?)` | utility | Syncs a server-sourced value into a controlled input without overwriting text the user is actively typing. Checks `document.activeElement` before applying the incoming `externalValue`; if the field is focused, the update is skipped. Prevents the React bug where a parent refetch clears a field mid-keystroke. Used by `ColorPicker` and `LegalPageEditor`. | `packages/hooks/src/use-server-synced-field.ts` |

### Admin Settings Hooks (Universal)

| Hook                         | Type     | Calls / Channel                     | Description                                                                                                                                                                                    | File                                                 |
| ---------------------------- | -------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `useNotificationFlags()`     | query    | `get_app_settings` (filtered)        | Fetches boolean feature-flag settings used by the Notifications tab in `/admin/settings` (e.g. `email_welcome_enabled`). Reads from `app_settings` table; admin-only via RPC. Backed by `useAppSettings()` with a domain filter for notification keys. | `packages/hooks/src/use-notification-flags.ts` |

### Realtime Primitives (Universal)

> MANDATORY COMPANION: every `private: true` broadcast topic needs a matching SELECT policy on
> `realtime.messages`, or the client subscribes but receives ZERO events (silent failure; the
> 30s dev guard below flags it). Those policies live OUTSIDE the `public` schema, so
> `supabase db dump` / squash DROPS them (this regressed on the 2026-05-19 AND 2026-05-24
> squashes). They are restored by `*_post_squash_security_hardening.sql` (Section B) and asserted
> by `scripts/verify-post-squash-hardening.sql`. Topics: `admin-users-updates`,
> `admin-audit-logs-updates`, `legal-pages-updates` (admin only), `app-settings-updates` (ALL
> authenticated, drives branding), `user:{uid}:profile` (owner only). See ADR-0096 +
> `agent-os/standards/supabase/realtime-broadcast-hardening.md`.

| Hook                                            | Type     | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                      | File                                             |
| ----------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `useRealtimeChannel(channelName, opts)`         | realtime | Universal broadcast-invalidation hook. Replaces the four near-clone per-feature realtime hooks that existed before ADR-0078. Subscribes to a named Supabase Realtime broadcast channel, calls `queryClient.invalidateQueries(opts.queryKey)` on matching events, and handles lifecycle: `TOKEN_REFRESHED` triggers a re-subscribe, `SIGNED_OUT` tears down the channel. `private: true` is set on the channel for ACL enforcement. Dev-only guard: logs a 30s warning if the hook is subscribed but receives no events (surfaces misconfigured channels during development without impacting production). | `packages/hooks/src/use-realtime-channel.ts` |

### UI / Layout Hooks (Web-only — moved from packages/hooks)

| Hook                                  | Type    | Description                                                                                                                                                                                                                                                                                                                                                    | File                                   |
| ------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `useHorizontalOverflow(ref, enabled)` | utility | Client-only. DOM-only hook (not cross-platform). `true` when `scrollWidth` exceeds `clientWidth` by more than **8px** (meaningful overflow). Subscribes via `ResizeObserver` (element + first child) and `window.resize`. Used by `Table` when `horizontalOverflowHint` is set. Moved from `packages/hooks/` to `apps/web/hooks/` (Phase 0: DOM-only, mobile cannot use it). | `apps/web/hooks/use-horizontal-overflow.ts` |

### Navigation Hooks (Web-only)

| Hook                | Type    | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | File                                        |
| ------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `useNavState(role)` | utility | Single reader for all nav state across AppSidebar and the three user-menu surfaces. Returns `isOnAdmin`, `isOnPortal`, `showAdminLink`, `showPortalLink`, `accountUrl`, `dashboardUrl`. Owns both switcher visibility AND area-relative URL resolution: `inAdminArea = isOnAdmin \|\| (!isOnPortal && role === "admin")`; current area wins, neutral pages (marketing/legal) fall back to home area by role. `accountUrl` appends `DEFAULT_ACCOUNT_TAB` so the link lands on `/area/account/profile` directly. `showPortalLink = !isOnPortal && role !== "admin"` (Portal is standard-only; admins navigate via Admin Portal). `showAdminLink = role === "admin" && !isOnAdmin`. ADR-0115, ADR-0117. | `apps/web/lib/hooks/use-nav-state.ts` [web] |
| `useNavMenuItems(role)` | utility | SSoT for user-menu items (Admin Portal / Portal / Account / Log out). Wraps `useNavState`; returns `NavMenuItem[][]` in 2 sections (`[navigation (switchers + Account), session (Log out)]`). Consumed by all three nav surfaces (`NavUser`, `NavUserMenu`, `NavUserMobile`); the dropdown surfaces render via `NavUserDropdownItems`. Changing items or labels: edit this hook + `ACCOUNT_TAB_LABELS`. ADR-0117. | `apps/web/lib/hooks/use-nav-menu-items.ts` [web] |

## Hooks — Web-only (`apps/web/lib/hooks/`)

These hooks depend on Next.js APIs, the web observability layer, or browser-only behavior. They are NOT exported from `@repo/hooks` and must not be used in `apps/mobile`.

### Data Hooks (Web-only)

| Hook                          | Type     | Calls                  | Description                                                                                                                                                                                                                                                                                              | File                                |
| ----------------------------- | -------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `useAdminUsers(params?)`     | query    | `get_admin_users`      | Thin hook: `useRealtimeChannel` + `useQuery(adminUsersQueryOptions(createClient(), params))`. Fetch logic, types, mapper, `CACHE_TIERS.FRESH` (30s), and `placeholderData: (prev) => prev` live in the canonical factory `packages/hooks/src/queries/admin-users.ts` (no `"use client"`), shared with the RSC prefetch on `/admin/users` (matched via shared nuqs `search-params.ts`). Transforms envelope `{data, total, page, page_size, total_pages}` to camelCase `AdminUsersResponse`. Each row includes `lastSignInAt` + `lastActiveAt` (`string | null`). Mapper composes `avatarUrl` via `getPublicStorageUrl`. Web-only mutations (deactivate/reactivate/reset-pwd) re-exported from `apps/web/lib/hooks/use-admin-users.ts`. ADR-0087, ADR-0113. | `packages/hooks/src/use-admin-users.ts` + `queries/admin-users.ts`      |
| `useUpdateUserRole()`         | mutation | `update_user_app_role` | Updates a user's `app_role` (admin/standard); fires `logAdminAction` audit log server action on success; invalidates admin users cache                                                                                                                                                                   | `apps/web/lib/hooks/use-admin-users.ts`      |
| `useDeactivateUser()`         | mutation | `deactivate_user`      | Admin deactivates another user's account; fires `logAdminAction` audit log; invalidates admin users cache                                                                                                                                                                                                | `apps/web/lib/hooks/use-admin-users.ts`      |
| `useReactivateUser()`         | mutation | `reactivate_user`      | Admin reactivates a deactivated user; fires `logAdminAction` audit log; invalidates admin users cache                                                                                                                                                                                                    | `apps/web/lib/hooks/use-admin-users.ts`      |
| `useResetUserPassword()`      | mutation | `sendPasswordResetEmailAction` (Server Action) | Admin-initiated password reset email; delegates to `sendPasswordResetEmailAction` Server Action which enforces the admin-on-admin guard (`assertCanModifyUser`) and writes the audit row server-side (prevents `entity_id` forgery from DevTools); surfaces stable error codes (`cannot_modify_admin`, `internal_error`) to the dialog | `apps/web/lib/hooks/use-admin-users.ts` |
| `useAppSettings()`            | query    | `get_app_settings`     | Fetches global app settings as `AppSettingRow[]`; uses `CACHE_TIERS.STABLE` stale time; web-only because it uses the Next.js cookie-bound Supabase client                                                                                                                                                | `apps/web/lib/hooks/use-app-settings.ts`     |
| `usePublicAppSettings()`      | query    | `get_public_app_settings` | Fetches public app settings (`is_public = true`); uses `CACHE_TIERS.STABLE` stale time; anonymous-safe; web-only because it uses the Next.js cookie-bound Supabase client                                                                                                                             | `apps/web/lib/hooks/use-app-settings.ts`     |
| `useUpsertAppSetting()`       | mutation | `upsertAppSettingAction` (Server Action) | Creates or updates a global setting; routes through `upsertAppSettingAction` Server Action which calls `revalidateTag(PUBLIC_APP_SETTINGS_TAG)` when `isPublic = true`; app admin only (enforced by RPC); invalidates settings cache on success; web-only because it uses a Server Action | `apps/web/lib/hooks/use-app-settings.ts` |
| `useRealtimeAdminUsers()`     | realtime | Supabase Realtime broadcast | Subscribes to `admin-users-updates` broadcast channel; invalidates `adminKeys.users()` cache on `user_updated` event; web-only (not in packages/hooks/)                                                                                                                                            | `apps/web/lib/hooks/use-realtime-admin-users.ts` |

### UI / Layout Hooks (Web-only)

| Hook                                  | Type    | Description                                                                                                                                                                                                                                                                                                                                                    | File                                   |
| ------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `useIsMobile()`                       | utility | Returns `true` when the viewport width is below the mobile breakpoint (768px). Uses `window.matchMedia` with a `resize` event listener. Used by the Sidebar primitive to collapse automatically on mobile.                                                                                                                                                     | `apps/web/lib/hooks/use-mobile.ts`                  |
| `useIsomorphicLayoutEffect()`         | utility | Uses `React.useLayoutEffect` in browser, `React.useEffect` during SSR. Avoids the "useLayoutEffect does nothing on the server" warning in Next.js.                                                                                                                                                                                                             | `apps/web/lib/hooks/use-isomorphic-layout-effect.ts` |
| `useAsRef(props)`                     | utility | Stores latest props in a ref to avoid stale closure problems in callbacks. Uses `useIsomorphicLayoutEffect` internally.                                                                                                                                                                                                                                         | `apps/web/lib/hooks/use-as-ref.ts`     |
| `useLazyRef(fn)`                      | utility | Lazy-initializes a ref by calling `fn()` only on the first render. Avoids expensive initialization on every render while keeping the result in a ref.                                                                                                                                                                                                           | `apps/web/lib/hooks/use-lazy-ref.ts`   |
| `useFileUpload()`                     | utility | Manages file upload state (progress, error, cancel). Uploads to Supabase Storage via `createClient()`. Returns `upload`, `progress`, `error`, and `abort` helpers.                                                                                                                                                                                              | `apps/web/lib/hooks/use-file-upload.ts`|

## Mobile Hooks (Expo — `apps/mobile/src/`)

These are React Native hooks used only in the mobile app. They are NOT in `packages/hooks` because they depend on Expo native modules.

| Hook | Type | Calls / Module | Description | File |
| ---- | ---- | -------------- | ----------- | ---- |
| `usePushRegistration()` | side-effect | `register_push_token` RPC + `expo-notifications` | Requests push permission on mount and on `AppState` resume (24h throttle). Fetches `ExpoPushToken`, calls `register_push_token` RPC. Errors via `reportError`. Returns void. Dev Client mandatory (APNs/FCM requires native modules). | `apps/mobile/src/lib/notifications/register.ts` |

## Mobile Form Primitives (`apps/mobile/src/components/forms/`)

Margin-free form UI primitives for React Native. Parent composes via `flex flex-col gap-*` (standard: `frontend/component-patterns`).

| Component | Description | File |
| --------- | ----------- | ---- |
| `FormField` | Label + input + error layout wrapper. Accepts `label`, `error`, and `children`. | `apps/mobile/src/components/forms/form-field.tsx` |
| `FormInput` | NativeWind-styled text input with RN TextInput semantics. Forwards all TextInput props. | `apps/mobile/src/components/forms/form-input.tsx` |
| `FormError` | Error message display. Hidden when error is falsy. | `apps/mobile/src/components/forms/form-error.tsx` |

## Related Standards

- See `agent-os/standards/react-query/query-key-factory.md`
- See `agent-os/standards/react-query/staletime-tiers.md`
