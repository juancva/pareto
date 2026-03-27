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

| Component | File | Description |
|-----------|------|-------------|
| Alert | `components/ui/alert.tsx` | Alert banner with variants (default, destructive) |
| Avatar | `components/ui/avatar.tsx` | Radix Avatar primitive with AvatarImage + AvatarFallback |
| Badge | `components/ui/badge.tsx` | Badge with variants (default, secondary, destructive, outline) |
| Button | `components/ui/button.tsx` | Button with variants (default, destructive, outline, secondary, ghost, link) |
| Calendar | `components/ui/calendar.tsx` | Date picker calendar |
| Card | `components/ui/card.tsx` | Card container with Header, Title, Description, Content, Footer |
| Checkbox | `components/ui/checkbox.tsx` | Checkbox input |
| Command | `components/ui/command.tsx` | Command palette / combobox primitive |
| Dialog | `components/ui/dialog.tsx` | Modal dialog with trigger, content, header, footer |
| DropdownMenu | `components/ui/dropdown-menu.tsx` | Dropdown menu with trigger, content, items |
| Input | `components/ui/input.tsx` | Text input field |
| ScrollArea | `components/ui/scroll-area.tsx` | Scrollable container with custom scrollbar |
| Select | `components/ui/select.tsx` | Select dropdown with trigger, content, items |
| Switch | `components/ui/switch.tsx` | Toggle switch |
| Table | `components/ui/table.tsx` | Table with header, body, row, cell |
| Tabs | `components/ui/tabs.tsx` | Tabbed interface with list, trigger, content |
| Textarea | `components/ui/textarea.tsx` | Multi-line text input |
| Tooltip | `components/ui/tooltip.tsx` | Tooltip with provider, trigger, content |

## Data Table Components

Reusable DataTable built on `@tanstack/react-table`. All features opt-in via props. Server-side pagination, sorting, and filtering ready.

| Component | File | Type | Description |
|-----------|------|------|-------------|
| DataTable | `components/data-table/data-table.tsx` | Client | Generic data table with sortable columns, row selection, column visibility, global filter, loading skeleton, and empty state. Accepts server-side callbacks for pagination, sorting, and filtering. |
| DataTablePagination | `components/data-table/data-table-pagination.tsx` | Client | Pagination controls with Previous/Next buttons and rows-per-page select. Uses `<Button>` (not `<a>` tags). |
| DataTableToolbar | `components/data-table/data-table-toolbar.tsx` | Client | Global filter input (debounced 300ms) and column visibility dropdown. Delegates to server when `onGlobalFilterChange` is provided. |
| DataTableSkeleton | `components/data-table/data-table-skeleton.tsx` | Server | Loading skeleton matching table structure with configurable column and row count. |

## Composite UI Components (custom)

| Component | File | Type | Description |
|-----------|------|------|-------------|
| UserAvatar | `components/ui/user-avatar.tsx` | Client | Avatar with automatic initials fallback via `getInitials()`. Bypasses Radix when `src` is null to avoid flash timing bug. Supports `sm`/`md`/`lg` sizes. |

## Auth Components

| Component | File | Type | Description |
|-----------|------|------|-------------|
| LoginForm | `components/login-form.tsx` | Client | Email/password login via `signInWithPassword()` + Google OAuth button. Redirects to `/protected` on success. |
| SignUpForm | `components/sign-up-form.tsx` | Client | Registration via `signUp()` with password confirmation + Google OAuth button. Redirects to `/auth/sign-up-success`. |
| ForgotPasswordForm | `components/forgot-password-form.tsx` | Client | Password reset request via `resetPasswordForEmail()`. |
| UpdatePasswordForm | `components/update-password-form.tsx` | Client | New password submission via `updateUser({ password })`. Redirects to `/protected`. |
| AuthButton | `components/auth-button.tsx` | Server | Conditionally renders login link or user email + logout button based on session. |
| LogoutButton | `components/logout-button.tsx` | Client | Calls `signOut()` and redirects to `/auth/login`. |
| OAuthButton | `components/auth/oauth-button.tsx` | Client | Reusable Google (and future GitHub) OAuth trigger. Calls `signInWithOAuth()` with `redirectTo: /auth/callback`. Accepts `provider` prop. |

## Account Components

| Component | File | Type | Description |
|-----------|------|------|-------------|
| AccountPageSkeleton | `components/account/account-page-skeleton.tsx` | Server | Loading skeleton for the account page Suspense fallback. Renders five `SectionSkeleton` blocks separated by `<Separator>` elements, matching the account page section layout. |
| ProfileForm | `components/account/profile-form.tsx` | Client | Avatar upload/remove + first_name/last_name fields. Calls `uploadAvatar()` / `removeAvatar()` then `useUpdateProfile()` mutation. |
| EmailChangeForm | `components/account/email-change-form.tsx` | Client | Email change with OTP confirmation state. Uses Supabase `updateUser({ email })`. |
| PasswordForm | `components/account/password-form.tsx` | Client | Password change with 4-rule visual strength indicator. Uses `validatePassword()` + `updateUser({ password })`. |
| SessionsList | `components/account/sessions-list.tsx` | Client | Lists active sessions and allows revoking all others via `signOut({ scope: 'others' })`. |
| DangerZone | `components/account/danger-zone.tsx` | Client | Account deactivation with typed "DELETE" confirmation dialog. Calls `deactivate_my_account()` RPC (not yet implemented — Phase 1D). |

## Provider Components

| Component | File | Type | Description |
|-----------|------|------|-------------|
| PostHogProvider | `components/providers/posthog-provider.tsx` | Client | Initializes PostHog client and wraps children with `PHProvider`. Skips initialization if `NEXT_PUBLIC_POSTHOG_KEY` is absent. Renders children undecorated until init completes. |

## Special Next.js Files

| File | Type | Description |
|------|------|-------------|
| `app/error.tsx` | Client | Root error boundary. Calls `reportError()` on unhandled React errors and renders a "Try again" recovery UI. |

## Layout Components

| Component | File | Type | Description |
|-----------|------|------|-------------|
| Hero | `components/hero.tsx` | Server | Landing page hero section |
| ThemeSwitcher | `components/theme-switcher.tsx` | Client | Dark/light mode toggle using `next-themes` |
| DeployButton | `components/deploy-button.tsx` | Server | Vercel deploy button link |
| EnvVarWarning | `components/env-var-warning.tsx` | Server | Warning banner when Supabase env vars are missing |
| NextLogo | `components/next-logo.tsx` | Server | Next.js SVG logo |
| SupabaseLogo | `components/supabase-logo.tsx` | Server | Supabase SVG logo |

## Tutorial Components

Template components for the starter kit tutorial. Remove when building real features.

| Component | File | Type | Description |
|-----------|------|------|-------------|
| ConnectSupabaseSteps | `components/tutorial/connect-supabase-steps.tsx` | Server | Tutorial step: connect Supabase project |
| SignUpUserSteps | `components/tutorial/sign-up-user-steps.tsx` | Server | Tutorial step: create first user |
| FetchDataSteps | `components/tutorial/fetch-data-steps.tsx` | Server | Tutorial step: query data with `.from().select()` |
| TutorialStep | `components/tutorial/tutorial-step.tsx` | Server | Reusable tutorial step wrapper |
| CodeBlock | `components/tutorial/code-block.tsx` | Server | Code snippet display |

## Related Standards

- See `agent-os/standards/frontend/component-patterns.md`
- See `agent-os/standards/global/this-project-structure.md`
