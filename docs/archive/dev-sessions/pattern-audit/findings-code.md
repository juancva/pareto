# Code Pattern Findings — 2026-05-19

## Critical

| # | FILE:LINE | Category | Description | Bucket |
|---|---|---|---|---|
| C1 | `apps/web/lib/hooks/use-admin-update-user.ts:73-87` | Error envelope / ADR-0093 violation | `useAdminUpdateEmail` throws messages NOT in USER_FACING_MESSAGES allowlist. User sees generic FALLBACK_MESSAGE instead of specific error. Fix: add error codes to allowlist in `packages/db/src/errors.ts` or use code-throwing pattern like `useResetUserPassword`. | C |

## Should-fix

| # | FILE:LINE | Category | Description | Bucket |
|---|---|---|---|---|
| S1 | `packages/hooks/src/use-admin-users.ts:50-56` | Response envelope drift | Returns `{ users, total, page, pageSize, totalPages }` — canonical is `{ data, total, page, page_size, total_pages }`. Hook renames `data -> users`. 3 list hooks, 3 different envelope shapes. | C |
| S2 | `packages/hooks/src/use-notifications.ts:28-32` | Response envelope drift | Returns `{ notifications, totalCount, totalPages }` — third distinct DTO naming across list hooks. | C |
| S3 | `packages/hooks/src/use-admin-audit-logs.ts:52-57` | Response envelope drift | Returns `{ data, hasMore, nextCursor, totalCount }`. `totalCount` not in canonical cursor envelope. | C |
| S4 | `packages/hooks/src/use-admin-users.ts:151` + `use-admin-audit-logs.ts:153` | Cache+realtime double-invalidation | `staleTime: CACHE_TIERS.REALTIME` (0) on hooks that already have realtime. Realtime invalidates; staleTime:0 adds extra refetch on remount + focus. Use CACHE_TIERS.FRESH or STANDARD. | B |
| S5 | `supabase/functions/storage-*.ts (3 files)` | Edge function logging sibling drift | 3 storage edge functions use `log_event` RPC directly. `send-push` was already migrated to `logSystemEvent()` via `_shared/system-log.ts`. Same failure mode the comment in system-log.ts was written to prevent. | B |
| S6 | `packages/hooks/src/use-profile.ts:118-151`, `use-notifications.ts:241-297,299-349`, `use-profile.ts:154-169` | Observability coverage gap | `useUpdateProfile`, `useMarkRead`, `useMarkAllRead` have no `onError: reportError`. `useUpdateOrganizationName` uses `console.error` instead of `reportError`. | B |
| S7 | `packages/db/src/errors.ts:23`, `apps/web/lib/observability/*` | Duplicate `reportError` symbol | Two different `reportError` exports with same name. db/errors version is fallback; observability version is the real one. Risk: wrong import. | C |
| S8 | `packages/utils/src/format-number.ts:25-43` | YAGNI + fintech footgun | `formatCurrency`, `formatPrice`, `formatFileSize` — zero callers in apps/. `formatCurrency` accepts JS `number` for money (NEVER float per project rules). Ships a footgun for forks. | A/B |
| S9 | `packages/validators/src/validate-password.ts:9-15` | DRY duplication | Standalone `validatePassword()` has zero callers outside tests. Zod `passwordSchema` is the actual SSoT. Two sources of truth, diverging failure messages. | A |
| S10 | `apps/web/lib/hooks/use-admin-users.ts:8-9,40-46` | Client-side audit emit | `useDeactivateUser`, `useReactivateUser`, `useUpdateUserRole` emit audit client-side in `onSuccess`. `useAdminUpdateProfile` documents atomic server-side pattern. Two patterns for same concern in adjacent files. | C |
| S11 | `supabase/functions/storage-*.ts:39,34,36` | Module-level service client | `createServiceClient()` at module scope shared across concurrent requests. Sibling `send-email`/`send-push` create per-request. | C |
| S12 | `packages/hooks/src/use-notifications.ts:86,107-149` | Module-level WeakMap coupling | `realtimeRegistry` keyed by QueryClient, not by (QueryClient, clientId). Multi-tenant fork would get two channels but one ref count. | C |

## Nice-to-have

| # | FILE:LINE | Category | Description | Bucket |
|---|---|---|---|---|
| N1 | `packages/utils/src/format-date.ts:39-41` | Dead exports | `formatTime`, `formatDateLong` — unused outside tests. | A |
| N2 | `packages/hooks/src/use-notifications.ts:11-78` | F6 comment slop | Section-divider banners restate what next declaration says. | A |
| N3 | `packages/hooks/src/use-admin-users.ts:13-15`, `use-admin-audit-logs.ts:13-15` | F6 comment slop | Section banners `/* Types */`, `/* Mapping */`, `/* Hook */` — restate code. | A |
| N4 | `packages/hooks/src/use-realtime-channel.ts:8-18` | F6 verbose JSDoc | Most JSDoc restates field semantics. Keep `invalidateKey` ref-stability note only. | A |
| N5 | `apps/web/lib/hooks/use-admin-users.ts:11`, `use-app-settings.ts:8`, `use-notification-flags.ts:12` | Undocumented convention | Web-only mutation files re-export read hook + add web mutations. Pattern is correct (ADR-0088) but undocumented. Should be in entity-hook-ssot.md standard. | C |
| N6 | `packages/db/src/errors.ts:11-96` | F6 minor comment slop | Reset-behavior comment + toAppError/toAuthError doc lines restate signature. | A |
| N7 | `apps/web/lib/hooks/use-as-ref.ts`, `use-lazy-ref.ts`, `use-isomorphic-layout-effect.ts` | Cross-platform parity opportunity | Generic utils (no next/* imports), only consumed by file-upload.tsx. Could be in packages/hooks. Decide: single-consumer stays local is acceptable. | C |
| N8 | `supabase/functions/send-push/index.ts:113-120` | Local logError shadow | Two error-logging names across EFs. After fixing S5, promote one helper. | C |

## Hooks Duplicate Analysis

| Hook | web/lib/hooks | packages/hooks | Status | Bucket |
|---|---|---|---|---|
| use-admin-users | 4 mutations (Server Actions, client-side audit) + re-exports read hook | Read-only query + realtime | INTENTIONAL SPLIT per ADR-0088 | D |
| use-app-settings | 1 mutation (Server Action upsert) + re-exports read hooks | 2 read-only query hooks | INTENTIONAL SPLIT per ADR-0088 | D |
| use-notification-flags | 1 mutation (optimistic + Server Action) + re-exports read hook | Read-only + NOTIFICATION_FLAG_KEYS SSoT | INTENTIONAL SPLIT per ADR-0088 | D |

**CONCLUSION: No hook consolidation needed. The "duplicates" are correct ADR-0088 splits.**
