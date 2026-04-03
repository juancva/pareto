---
TITLE: Component Inventory
AI_CONTEXT: DRY Guard -- check before creating any new component. Lists all existing components with their type and location.
DEPENDENCIES:
  - ../standards/docs-guidelines.md
TECH:
  - nextjs
  - supabase
---

# Component Inventory

## UI Components (shadcn/ui)

Installed via `npx shadcn@latest add <component>`. Do not hand-edit these files.

| Component    | File                              | Description                                                                                                                                                                                                                                        |
| ------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alert        | `components/ui/alert.tsx`         | Alert banner with variants (default, destructive)                                                                                                                                                                                                  |
| Avatar       | `components/ui/avatar.tsx`        | Radix Avatar primitive with AvatarImage + AvatarFallback                                                                                                                                                                                           |
| Badge        | `components/ui/badge.tsx`         | Badge with variants (default, secondary, destructive, outline)                                                                                                                                                                                     |
| Button       | `components/ui/button.tsx`        | Button with variants (default, destructive, outline, secondary, ghost, link)                                                                                                                                                                       |
| Calendar     | `components/ui/calendar.tsx`      | Date picker calendar                                                                                                                                                                                                                               |
| Card         | `components/ui/card.tsx`          | Card container with Header, Title, Description, Content, Footer                                                                                                                                                                                    |
| Checkbox     | `components/ui/checkbox.tsx`      | Checkbox input                                                                                                                                                                                                                                     |
| Command      | `components/ui/command.tsx`       | Command palette / combobox primitive                                                                                                                                                                                                               |
| Dialog       | `components/ui/dialog.tsx`        | Modal dialog with trigger, content, header, footer                                                                                                                                                                                                 |
| DropdownMenu | `components/ui/dropdown-menu.tsx` | Dropdown menu with trigger, content, items                                                                                                                                                                                                         |
| Empty        | `components/ui/empty.tsx`         | Empty state placeholder with icon, title, description, and action slot                                                                                                                                                                             |
| Field        | `components/ui/field.tsx`         | Form field wrapper with label, description, and error message slots                                                                                                                                                                                |
| Input        | `components/ui/input.tsx`         | Text input field                                                                                                                                                                                                                                   |
| ScrollArea   | `components/ui/scroll-area.tsx`   | Scrollable container with custom scrollbar                                                                                                                                                                                                         |
| Select       | `components/ui/select.tsx`        | Select dropdown with trigger, content, items                                                                                                                                                                                                       |
| Spinner      | `components/ui/spinner.tsx`       | Loading spinner with size variants                                                                                                                                                                                                                 |
| Switch       | `components/ui/switch.tsx`        | Toggle switch                                                                                                                                                                                                                                      |
| Table        | `components/ui/table.tsx`         | Table with header, body, row, cell                                                                                                                                                                                                                 |
| Tabs         | `components/ui/tabs.tsx`          | Tabbed interface with list, trigger, content                                                                                                                                                                                                       |
| Textarea     | `components/ui/textarea.tsx`      | Multi-line text input                                                                                                                                                                                                                              |
| Toggle       | `components/ui/toggle.tsx`        | Toggle button with pressed/unpressed states and variants                                                                                                                                                                                           |
| ToggleGroup  | `components/ui/toggle-group.tsx`  | Group of toggle buttons with single or multiple selection                                                                                                                                                                                          |
| Tooltip      | `components/ui/tooltip.tsx`       | Tooltip with provider, trigger, content                                                                                                                                                                                                            |
| Sidebar      | `components/ui/sidebar.tsx`       | Full sidebar primitive system: SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarFooter, SidebarMenu, SidebarMenuItem, SidebarMenuButton, and collapsible variants                                                                   |
| Breadcrumb   | `components/ui/breadcrumb.tsx`    | Breadcrumb navigation with Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator                                                                                                                         |
| Chart        | `components/ui/chart.tsx`         | Recharts wrapper with ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend. Supports theme-aware color tokens via CSS variables.                                                                                                         |
| Drawer       | `components/ui/drawer.tsx`        | Bottom-sheet drawer using Vaul. DrawerTrigger, DrawerContent, DrawerHeader, DrawerFooter, DrawerTitle, DrawerDescription. Mobile-friendly alternative to Dialog.                                                                                   |
| Progress     | `components/ui/progress.tsx`      | Progress bar with value prop (0-100). Used by FileUpload for upload progress.                                                                                                                                                                      |
| Pagination   | `components/ui/pagination.tsx`    | `nav` + list primitives; **`PaginationLink`** (`<a>` via `Button asChild`). Extended with **`PaginationLinkButton`**, **`PaginationPreviousButton`**, **`PaginationNextButton`** for TanStack/server pagination without breaking link-based usage. |

## Storage Components

| Component  | File                         | Type   | Description                                                                                                                                                                                                            |
| ---------- | ---------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FileUpload | `components/file-upload.tsx` | Client | Reusable file upload with drag-and-drop (react-dropzone), 4 async states (idle, uploading with progress, success, error with retry). Composes useFileUpload hook for signed-URL uploads. Configurable bucket and MIME. |

## Data Table Components

Reusable DataTable built on `@tanstack/react-table`. All features opt-in via props. Server-side pagination, sorting, and filtering ready.

| Component           | File                                                | Type   | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------- | --------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DataTable           | `components/data-table/data-table.tsx`              | Client | Generic data table with sortable columns, row selection, column visibility, global filter, loading skeleton, and empty state. Accepts server-side callbacks for pagination, sorting, and filtering. Column `meta.hideBelowSm` / `hideBelowMd` / `hideBelowLg` hide header/cells until that breakpoint (Users `joined` uses `hideBelowLg`).                                                                                                                                |
| DataTablePagination | `components/data-table/data-table-pagination.tsx`   | Client | Offset: numbered rail via `getOffsetPaginationItems` (0 pages: empty rail; 1 page: `[1]` active; multi: ellipsis). `PaginationLinkButton` / `PaginationPreviousButton` / `PaginationNextButton`. Compact `totalCount` label. Rows-per-page gated by `SHOW_ADMIN_ROWS_PER_PAGE_SELECT`. Flags: `BLUEPRINT_PAGINATION_RANGE_COPY`. **Runbook:** `architecture/patterns/admin-table-pagination.md`. Composes `table-pagination-shared.tsx` + `components/ui/pagination.tsx`. |
| CursorPagination    | `components/data-table/cursor-pagination.tsx`       | Client | Cursor pagination controls: Previous/Next, "Showing X results" / "No results" count (when `currentCount` provided), optional "Rows per page" selector (when `pageSize` + `onPageSizeChange` provided). Use for append-only tables (Audit Log) where total count is unavailable. Composes `table-pagination-shared.tsx`.                                                                                                                                                   |
| (internal)          | `components/data-table/table-pagination-shared.tsx` | Client | `TablePaginationShell`, `TablePaginationSummaryText`, `RowsPerPageSelect`, `TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS`, `TablePaginationOffsetPageItems`, `TablePaginationPrevNext` (shadcn prev/next), `FIXED_ADMIN_TABLE_PAGE_SIZE`. See `admin-ui-patterns.md`. Not in the public barrel.                                                                                                                                                                                 |
| DataTableToolbar    | `components/data-table/data-table-toolbar.tsx`      | Client | Global filter input (debounced 300ms) and column visibility dropdown. Delegates to server when `onGlobalFilterChange` is provided.                                                                                                                                                                                                                                                                                                                                        |
| DataTableSkeleton   | `components/data-table/data-table-skeleton.tsx`     | Server | Loading skeleton matching table structure with configurable column and row count.                                                                                                                                                                                                                                                                                                                                                                                         |

## Composite UI Components (custom)

| Component  | File                         | Type   | Description                                                                                                                                              |
| ---------- | ---------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ErrorState | `components/error-state.tsx` | Shared | Reusable error display with Alert (destructive), title, description, and optional retry button. Pure presentational; callers handle observability.       |
| UserAvatar | `components/user-avatar.tsx` | Client | Avatar with automatic initials fallback via `getInitials()`. Bypasses Radix when `src` is null to avoid flash timing bug. Supports `sm`/`md`/`lg` sizes. |

## Auth Components

| Component          | File                                  | Type   | Description                                                                                                                                                                                                          |
| ------------------ | ------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AuthSplitLayout    | `components/auth-split-layout.tsx`    | Server | Shared two-column grid layout for auth pages (login, sign-up). Left panel has branding + dot-grid CSS pattern (`dot-grid-pattern` class in globals.css). Pages using centered card layout do not use this component. |
| LoginForm          | `components/login-form.tsx`           | Client | Email/password login via react-hook-form + Zod. Supports `return-url` param with allowlist validation. Renders `OAuthButtons` below the submit button. Redirects to `/portal` on success.                            |
| SignUpForm         | `components/sign-up-form.tsx`         | Client | Registration with PasswordStrengthMeter + PasswordRequirementsChecklist. Feature-flagged T&C checkbox (disabled by default). Renders `OAuthButtons` below the submit button. Redirects to `/sign-up-success`.        |
| ForgotPasswordForm | `components/forgot-password-form.tsx` | Client | Password reset request with email persistence. Success state shows inline Spinner and "Back to login" link.                                                                                                          |
| UpdatePasswordForm | `components/update-password-form.tsx` | Client | New password submission with strength meter and confirmPassword field. Redirects to `/login` with 5-second countdown on success. Uses `<Link>` for navigation (not `<a>`).                                           |
| PasswordFieldGroup | `components/password-field-group.tsx` | Client | Reusable password + confirm-password field pair with PasswordStrengthMeter and PasswordRequirementsChecklist. Accepts `autoFocus` prop. Used by SignUpForm and UpdatePasswordForm.                                   |
| AuthButton         | `components/auth-button.tsx`          | Server | Conditionally renders login link or user email + logout button based on session.                                                                                                                                     |
| LogoutButton       | `components/logout-button.tsx`        | Client | Calls `signOut()` and redirects to `/login`.                                                                                                                                                                         |
| AuthFormSkeleton   | `components/auth-form-skeleton.tsx`   | Server | Shared Suspense fallback skeleton for all auth pages. Accepts `variant` and `noCard` props for form-specific sizing. Sets `aria-busy="true"` for correct loading semantics.                                          |
| LoginToggle        | `components/login-toggle.tsx`         | Client | Manages `authMethod` state (`password` vs `magic-link`). Renders `LoginForm` or `MagicLinkForm` based on selected method. Used by `/login` page (Server Component wrapper).                                          |
| MagicLinkForm      | `components/magic-link-form.tsx`      | Client | Passwordless login via `signInWithOtp`. Handles 4 async states: idle, loading, success, error. Sends a magic link to the provided email address.                                                                     |
| OAuthButtons       | `components/oauth-buttons.tsx`        | Client | Apple and GitHub OAuth sign-in buttons. Reads enabled providers from `NEXT_PUBLIC_AUTH_PROVIDERS` env var. Renders nothing when no providers are configured.                                                         |
| AuthModal          | `components/auth-modal.tsx`           | Client | Controlled Dialog overlay that renders `LoginForm` or `SignUpForm`. Accepts `open`, `onOpenChange`, and `defaultView` props. Used to trigger auth from non-auth pages without a full navigation.                     |

## Password UI Components

| Component                     | File                                             | Type   | Description                                                                                                                                |
| ----------------------------- | ------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| PasswordInput                 | `components/password-input.tsx`                  | Client | Input wrapper with eye toggle for show/hide password. Extends `<Input>` with a ghost button toggling `type` between `text` and `password`. |
| PasswordStrengthMeter         | `components/password-strength-meter.tsx`         | Client | 4-segment colored bar showing password strength (0-4 rules met). Consumes `PASSWORD_RULES` from `lib/auth/validate-password.ts` as SSoT.   |
| PasswordRequirementsChecklist | `components/password-requirements-checklist.tsx` | Client | Animated checklist of password requirements. Each rule animates green check on pass. Consumes `PASSWORD_RULES` as SSoT.                    |

## Account Components

| Component           | File                                           | Type   | Description                                                                                                                                                                                                                 |
| ------------------- | ---------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AccountTabs         | `components/account/account-tabs.tsx`          | Client | Tab container driving Profile, Security, and Notifications tabs via nuqs URL state. Renders ProfileForm + DangerZone (Profile), PasswordForm + EmailChangeForm + SessionsList (Security), NotificationsTab (Notifications). |
| NotificationsTab    | `components/account/notifications-tab.tsx`     | Client | Empty state placeholder for notification preferences using shadcn Empty component with Bell icon.                                                                                                                           |
| AccountPageSkeleton | `components/account/account-page-skeleton.tsx` | Server | Loading skeleton for the account page Suspense fallback. Renders 3 tab triggers and a content area skeleton matching the tabbed account layout.                                                                             |
| ProfileForm         | `components/account/profile-form.tsx`          | Client | Avatar upload/remove + first_name/last_name fields. Calls `uploadAvatar()` / `removeAvatar()` then `useUpdateProfile()` mutation. Form-handler-guard prevents double submission.                                            |
| EmailChangeForm     | `components/account/email-change-form.tsx`     | Client | Email change with OTP confirmation state. Uses Supabase `updateUser({ email })`.                                                                                                                                            |
| PasswordForm        | `components/account/password-form.tsx`         | Client | Password change using shared PasswordInput + PasswordStrengthMeter + PasswordRequirementsChecklist. Uses `validatePassword()` + `updateUser({ password })`. Form-handler-guard prevents double submission.                  |
| SessionsList        | `components/account/sessions-list.tsx`         | Client | Lists active sessions and allows revoking all others via `signOut({ scope: 'others' })`.                                                                                                                                    |
| DangerZone          | `components/account/danger-zone.tsx`           | Client | Account deactivation with typed "DELETE" confirmation dialog. Calls `deactivate_my_account()` RPC (not yet implemented — Phase 1D).                                                                                         |

## Notification Components

| Component        | File                                             | Type   | Description                                                                                                                                                                                       |
| ---------------- | ------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NotificationBell | `components/notifications/notification-bell.tsx` | Client | Bell icon button showing unread count badge; opens NotificationList in a dropdown Popover; calls `useUnreadCount()` and `useMarkAllRead()`; subscribes to Realtime via `useRealtimeNotifications` |
| NotificationList | `components/notifications/notification-list.tsx` | Client | Scrollable list of notification items rendered inside NotificationBell dropdown; calls `useNotifications()` and `useMarkRead()`; shows skeleton while loading, empty state when no notifications  |

## Legal / Consent Components

| Component           | File                                   | Type   | Description                                                                                                                                                                                                                                                                                     |
| ------------------- | -------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CookieConsentBanner | `components/cookie-consent-banner.tsx` | Client | Fixed bottom GDPR/CCPA banner. Reads consent from localStorage via `getConsentStatus()`; dispatches `CONSENT_GRANTED_EVENT` on accept so `PostHogProvider` can initialize late. Subscribes to cross-tab changes via `subscribeToConsentChanges()`. Renders nothing if consent already recorded. |

## Provider Components

| Component       | File                                        | Type   | Description                                                                                                                                                                                                                                                                                         |
| --------------- | ------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostHogProvider | `components/providers/posthog-provider.tsx` | Client | Initializes PostHog only after cookie consent is granted. Listens for `CONSENT_GRANTED_EVENT` (same-tab) and `subscribeToConsentChanges` (cross-tab). Calls `posthog.opt_out_capturing()` on consent revoke and `posthog.opt_in_capturing()` on re-grant. Skips init entirely if env key is absent. |

## Special Next.js Files

| File                          | Type   | Description                                                                                                                                 |
| ----------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/error.tsx`               | Client | Root error boundary. Uses `useReportBoundaryError` hook and renders `<ErrorState>` with retry.                                              |
| `app/(app)/account/error.tsx` | Client | Account route error boundary. Uses `useReportBoundaryError` hook and renders `<ErrorState>` with account-specific copy.                     |
| `app/(auth)/error/page.tsx`   | Server | Auth error page. Maps raw error codes to user-friendly messages via `ERROR_MESSAGES` map. Renders `<ErrorState>` with "Back to login" link. |

## App Shell Components

Components that make up the authenticated app shell (sidebar layout). Live in `components/`.

| Component  | File                         | Type   | Description                                                                                                                                                         |
| ---------- | ---------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AppSidebar | `components/app-sidebar.tsx` | Client | Primary navigation sidebar. Wraps `NavMain` (nav items) + `NavUser` (user menu at bottom). Composed via shadcn Sidebar primitives with `SidebarProvider` in layout. |
| NavMain    | `components/nav-main.tsx`    | Client | Renders the main nav item list inside `AppSidebar`. Accepts an array of `{ title, url, icon }` items and highlights the active route.                               |
| NavUser    | `components/nav-user.tsx`    | Client | User identity menu in sidebar footer. Shows avatar + name + email with a dropdown for account, settings, and logout. Auth-wired via Supabase browser client.        |
| SiteHeader | `components/site-header.tsx` | Client | Top header bar rendered inside the (app) layout. Contains a breadcrumb built from the current pathname segments and a `ThemeSwitcher`.                              |

## Layout Components

| Component     | File                            | Type   | Description                                                                                                                                                                                                                                                             |
| ------------- | ------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ThemeSwitcher | `components/theme-switcher.tsx` | Client | Dark/light mode toggle using `next-themes`                                                                                                                                                                                                                              |
| PageShell     | `components/page-shell.tsx`     | Server | Reusable page wrapper handling outer padding, max-width, h1 title, description, and Separator. Accepts `title`, `description`, `maxWidth` ("2xl" \| "5xl"), and `children`. Use for all `app/(app)/` pages that follow the standard title+description+separator layout. |

## Related Standards

- See `agent-os/standards/frontend/component-patterns.md`
- See `agent-os/standards/global/this-project-structure.md`
