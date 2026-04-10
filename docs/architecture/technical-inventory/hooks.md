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

All hooks are client-only (`"use client"`). Each creates a fresh `createClient()` inside `queryFn`/`mutationFn` — never stored in module scope (Fluid compute requirement). Error handling goes through `toAppError()` (`lib/supabase/errors.ts`), which maps PostgREST codes to user-friendly messages and reports raw errors via `reportError()`.

`QueryProvider` sets default `gcTime: CACHE_TIERS.GC` (10 min) so inactive queries stay in memory for navigations. ReactQueryDevtools loaded lazily via `next/dynamic` (`ssr: false`) to keep the dev bundle lean.

## Utility Helpers

| Helper                 | Type     | Description                                                                                                                                                                                                             | File                     |
| ---------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `toAppError(error)`    | utility  | Maps a `PostgrestError` to a user-friendly `Error`; logs unexpected codes via `reportError()`                                                                                                                           | `lib/supabase/errors.ts` |
| `toAuthError(error)`   | utility  | Maps a Supabase `AuthError` to a user-friendly `Error` using `AUTH_ERROR_MESSAGES` map; logs unexpected auth codes via `reportError()`                                                                                  | `lib/supabase/errors.ts` |
| `handleAuthError(err)` | utility  | Handles `unknown` errors from auth catch blocks; delegates to `toAuthError` if the error is an `AuthError`, otherwise reports via `reportError()` and returns `FALLBACK_MESSAGE`; used in all four auth form components | `lib/supabase/errors.ts` |
| `FALLBACK_MESSAGE`     | constant | Exported fallback string `"Something went wrong. Please try again."` used by error helpers when no specific message applies                                                                                             | `lib/supabase/errors.ts` |

## Error Boundary Hooks

| Hook                            | Type        | Description                                                                                        | File                                     |
| ------------------------------- | ----------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `useReportBoundaryError(error)` | side-effect | Reports error boundary errors to observability via `reportError()`. Use in every `error.tsx` file. | `lib/hooks/use-report-boundary-error.ts` |

## Hooks (P0 — Shipped)

| Hook                                 | Type     | Calls                                    | Description                                                                                                                                                                                                                                                                                                  | File                                     |
| ------------------------------------ | -------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| `useProfile()`                       | query    | `get_my_profile`                         | Fetches current user profile + org name + org role; explicit `staleTime: CACHE_TIERS.STABLE`; runtime shape guard (`isProfileRaw`) reports unexpected shapes via `reportError()` + throws `FALLBACK_MESSAGE`; transforms snake_case RPC response to camelCase `Profile` type (adds `organizationName` field) | `lib/hooks/use-profile.ts`               |
| `useUpdateProfile()`                 | mutation | `update_my_profile`                      | Updates `firstName`, `lastName`, `avatarUrl`, `timezone`; pass `null` to clear a field (maps to `p_clear_*` RPC params); invalidates profile cache on success                                                                                                                                                | `lib/hooks/use-profile.ts`               |
| `useUpdateOrganizationName()`        | mutation | `update_my_organization_name`            | Sets organization name and locks auto-naming permanently (`is_name_custom = true`); invalidates profile cache on success; reports errors via `reportError()`                                                                                                                                                 | `lib/hooks/use-profile.ts`               |
| `useAppSettings()`                   | query    | `get_app_settings`                       | Fetches global app settings as `AppSettingRow[]`; uses `CACHE_TIERS.STABLE` stale time                                                                                                                                                                                                                       | `lib/hooks/use-app-settings.ts`          |
| `usePublicAppSettings()`             | query    | `get_public_app_settings`                | Fetches public app settings (`is_public = true`); uses `CACHE_TIERS.STABLE` stale time; anonymous-safe                                                                                                                                                                                                       | `lib/hooks/use-app-settings.ts`          |
| `useUpsertAppSetting()`              | mutation | `upsertAppSettingAction` (Server Action) | Creates or updates a global setting; routes through `upsertAppSettingAction` Server Action which calls `revalidateTag(PUBLIC_APP_SETTINGS_TAG)` when `isPublic = true`; app admin only (enforced by RPC); invalidates settings cache on success                                                              | `lib/hooks/use-app-settings.ts`          |
| `useNotifications(page?, pageSize?)` | query    | `get_my_notifications`                   | Fetches paginated notifications for the current user; `CACHE_TIERS.FRESH` stale time; parses JSON envelope (`data` to `notifications`, `total` to `totalCount`, `total_pages` to `totalPages`)                                                                                                               | `lib/hooks/use-notifications.ts`         |
| `useUnreadCount()`                   | query    | `get_unread_notification_count`          | Fetches count of unread notifications; `CACHE_TIERS.REALTIME` stale time; self-mounts `useRealtimeNotifications()` so the badge updates even when `useNotifications` is not mounted                                                                                                                          | `lib/hooks/use-notifications.ts`         |
| `useMarkRead()`                      | mutation | `mark_notification_read`                 | Marks a single notification as read; invalidates notifications and unread-count caches on success                                                                                                                                                                                                            | `lib/hooks/use-notifications.ts`         |
| `useMarkAllRead()`                   | mutation | `mark_all_notifications_read`            | Marks all unread notifications as read; invalidates notifications and unread-count caches on success                                                                                                                                                                                                         | `lib/hooks/use-notifications.ts`         |
| `useRealtimeAppSettings()`           | realtime | Supabase Realtime broadcast              | Subscribes to `app-settings-updates` broadcast channel and invalidates `useAppSettings` / `usePublicAppSettings` cache on `settings_changed` event; returns void                                                                                                                                             | `lib/hooks/use-realtime-app-settings.ts` |
| `useRealtimeProfile()`               | realtime | Supabase Realtime broadcast              | Subscribes to user-scoped `user:{userId}:profile` broadcast channel; resolves userId via `getClaims()`; invalidates `profileKeys.mine()` cache on `profile_updated` event; cancelled guard for async cleanup                                                                                                | `packages/hooks/src/use-realtime-profile.ts` |
| `useRealtimeLegalPages()`            | realtime | Supabase Realtime broadcast              | Subscribes to `legal-pages-updates` broadcast channel; invalidates `legalKeys.all` cache on `legal_page_changed` event; returns void                                                                                                                                                                        | `packages/hooks/src/use-realtime-legal-pages.ts` |
| `useRealtimeAdminAuditLogs()`        | realtime | Supabase Realtime broadcast              | Subscribes to `admin-audit-logs-updates` broadcast channel; invalidates `adminKeys.auditLogs()` cache on `audit_log_created` event; returns void                                                                                                                                                            | `packages/hooks/src/use-realtime-admin-audit-logs.ts` |

## Admin Hooks

| Hook                          | Type     | Calls                  | Description                                                                                                                                                                                                                                                                                              | File                                |
| ----------------------------- | -------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `useAdminUsers(filters?)`     | query    | `get_admin_users`      | Fetches paginated user list for platform admins; accepts search, role, status, and page filters; transforms RPC envelope `{data, total, page, page_size, total_pages}` to camelCase `AdminUsersResponse` (`users`, `total`, `page`, `pageSize`, `totalPages`)                                            | `lib/hooks/use-admin-users.ts`      |
| `useUpdateUserRole()`         | mutation | `update_user_app_role` | Updates a user's `app_role` (admin/standard); fires `logAdminAction` audit log server action on success; invalidates admin users cache                                                                                                                                                                   | `lib/hooks/use-admin-users.ts`      |
| `useDeactivateUser()`         | mutation | `deactivate_user`      | Admin deactivates another user's account; fires `logAdminAction` audit log; invalidates admin users cache                                                                                                                                                                                                | `lib/hooks/use-admin-users.ts`      |
| `useReactivateUser()`         | mutation | `reactivate_user`      | Admin reactivates a deactivated user; fires `logAdminAction` audit log; invalidates admin users cache                                                                                                                                                                                                    | `lib/hooks/use-admin-users.ts`      |
| `useAdminAuditLogs(filters?)` | query    | `get_admin_audit_logs` | Fetches cursor-paginated audit log entries for platform admins; accepts user_id, action, entity_type, date_from, date_to, and cursor filters; maps flat RPC envelope `{data, has_more, next_cursor}` to camelCase `AuditLogsResponse` (`data`, `hasMore`, `nextCursor`); `CACHE_TIERS.STABLE` stale time | `lib/hooks/use-admin-audit-logs.ts` |
| `useRealtimeAdminUsers()`     | realtime | Supabase Realtime broadcast | Subscribes to `admin-users-updates` broadcast channel; invalidates `adminKeys.users()` cache on `user_updated` event; web-only (not in packages/hooks/)                                                                                                                                            | `apps/web/lib/hooks/use-realtime-admin-users.ts` |

## Legal Hooks

| Hook                   | Type     | Calls                 | Description                                                                                                                            | File                           |
| ---------------------- | -------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `useLegalPages()`      | query    | `get_all_legal_pages` | Fetches all legal pages; used by admin Legal tab to list editable pages; `CACHE_TIERS.STABLE` stale time                               | `lib/hooks/use-legal-pages.ts` |
| `useUpsertLegalPage()` | mutation | `upsert_legal_page`   | Creates or updates a legal page (title, content, is_published); invalidates legal pages cache on success; admin-only (enforced by RPC) | `lib/hooks/use-legal-pages.ts` |

### Query Key Factory

| Factory     | File                           | Keys                                      |
| ----------- | ------------------------------ | ----------------------------------------- |
| `legalKeys` | `lib/hooks/use-legal-pages.ts` | `['legal-pages']`, `['legal-page', slug]` |

## UI / Layout Hooks

| Hook                                  | Type    | Description                                                                                                                                                                                                                                                                                                                                                    | File                                   |
| ------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `useIsMobile()`                       | utility | Returns `true` when the viewport width is below the mobile breakpoint (768px). Uses `window.matchMedia` with a `resize` event listener. Used by the Sidebar primitive to collapse automatically on mobile.                                                                                                                                                     | `hooks/use-mobile.ts`                  |
| `useHorizontalOverflow(ref, enabled)` | utility | Client-only. `true` when `scrollWidth` exceeds `clientWidth` by more than **8px** (meaningful overflow). Subscribes via `ResizeObserver` (element + first child) and `window.resize`. Used by `Table` when `horizontalOverflowHint` is set.                                                                                                                    | `lib/hooks/use-horizontal-overflow.ts` |
| `useTokenPreview(settings)`           | utility | Applies brand settings (`primaryColor`, `borderRadius`, `fontFamily`) to CSS custom properties for live preview. Converts hex colors to OKLCH via `culori` (`parse` + `converter("oklch")`) and derives `--primary-foreground` using a perceptual lightness threshold (0.6). Saves original values on mount, restores on unmount. Used by `BrandSettingsForm`. | `lib/hooks/use-token-preview.ts`       |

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
