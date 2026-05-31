# Frontend Pattern Findings — 2026-05-19

## Critical

| # | FILE:LINE | Category | Description | Bucket |
|---|---|---|---|---|
| C1 | `apps/web/components/data-table/data-table-toolbar.tsx:40-60` | SearchInput adoption | DataTableToolbar uses raw `<Input>` + manual useEffect debounce. Missing: minLength=3, clear button, aria-describedby, placeholderData focus protection. Shipped as template code that forks will copy. Fix: replace with `<SearchInput onChange={...} />`. | A |

## Should-fix

| # | FILE:LINE | Category | Description | Bucket |
|---|---|---|---|---|
| S1 | `apps/web/components/admin/admin-audit-log-table.tsx:202-208` | SearchInput stability | AuditLogFilters (contains SearchInput) unmounts on first-load early-return guard. Narrow failure: user types before first network round-trip, component unmounts. Fix: hoist AuditLogFilters above early-return, show skeleton only for table body. | A |
| S2 | `apps/web/components/admin/audit-log/detail-sheet.tsx:48` | Design system | `!w-full` Tailwind important modifier fights base styles. Remove `!`. `sm:max-w-lg` already handles desktop. | A |
| S3 | `apps/web/components/data-table/data-table-toolbar.tsx:52` | Modular layout | Root container missing `min-w-0`. Can overflow in flex column parent. | A |
| S4 | `apps/web/components/data-table/data-table-toolbar.tsx:55` | Sidebar-aware breakpoints | `max-w-sm` is static. In sidebar layout, `lg:max-w-sm` or `w-full lg:max-w-sm` needed. | A |

## Nice-to-have

| # | FILE:LINE | Category | Description | Bucket |
|---|---|---|---|---|
| N1 | `apps/web/components/admin/admin-audit-log-table.tsx:189-199` | DRY error state | Inline error div vs canonical `<ErrorState>` used in AdminUsersTable. 2 tables, same pattern — flag because 3rd table will split. | A |
| N2 | `apps/web/components/data-table/data-table-toolbar.tsx:22` | YAGNI | `enableColumnVisibility` default `true` but never wired through DataTable. Fork developers won't understand why it doesn't work. | C |

## Realtime Compliance Matrix (MANDATORY)

| Page / Component | Mutable data? | Realtime mechanism | Skip comment? | Status |
|---|---|---|---|---|
| `AdminUsersTable` (admin/users) | YES | `useAdminUsers` → `useRealtimeChannel("admin-users-updates")` | N/A | COMPLIANT |
| `AdminAuditLogTable` (admin/audit-logs) | YES | `useAdminAuditLogs` → `useRealtimeChannel("admin-audit-log-updates")` | N/A | COMPLIANT |
| `NotificationsTabContent` (admin/settings) | YES | `useNotificationFlags` → `useRealtimeChannel("notification-flags-updates")` | N/A | COMPLIANT |
| `GeneralTabContent` (admin/settings) | YES (RSC cached) | `AppSettingsRealtimeListener` in root layout → `router.refresh()` on `settings_changed` | Implicit (RSC arch) | COMPLIANT |
| `LegalTabContent` (admin/settings) | YES | `useLegalPages` → `useRealtimeChannel("legal-pages-updates")` | N/A | COMPLIANT |
| `ProfileForm` (account/profile) | YES | `useProfile` → `useRealtimeProfile` (postgres_changes, JWT-gated) | N/A | COMPLIANT |
| `AccountTabs` Security/Email | NO (static SSR) | None needed | — | N/A |
| `AppSettingsRealtimeListener` | Infrastructure | Direct supabase.channel (IS the channel) | N/A | COMPLIANT |
| `DashboardHome` (portal/dashboard + admin/dashboard) | NO (static placeholders) | None needed | — | N/A |

**RESULT: 0 realtime violations. All mutable-data UIs fully compliant.**

## SearchInput Adoption

| Page / Component | Has search? | Uses canonical SearchInput? | Status |
|---|---|---|---|
| AdminUsersTable | YES | YES | COMPLIANT |
| AdminAuditLogTable (via AuditLogFilters) | YES | YES | COMPLIANT |
| DataTableToolbar (template, dormant) | YES (when enableGlobalFilter=true) | NO — raw Input + useEffect | VIOLATION (C1) |

## Pagination Adoption

| Page / Component | Pagination type | Canonical? | Status |
|---|---|---|---|
| AdminUsersTable | Offset (server-side) | DataTablePagination inside DataTable | COMPLIANT |
| AdminAuditLogTable | Cursor (keyset) | CursorPagination directly | COMPLIANT |

## URL State

All admin/portal filter state uses nuqs `useQueryState`/`useQueryStates` (11 usages). Auth components use `useSearchParams` for read-once redirect params (correct pattern).

## Semantic Tokens

COMPLIANT. Zero hardcoded hex colors in scope.

## Margin-free Components

COMPLIANT. DataTablePagination, CursorPagination, SearchInput have no outer margin classes.
