---
TITLE: Route Inventory
AI_CONTEXT: DRY Guard -- check before creating any new page or API route.
DEPENDENCIES:
  - ./components.md
TECH:
  - nextjs
  - supabase
---

# Route Inventory

## Pages

| Route               | File                                  | Auth Required | Description                                                                                                                                                                                                                                                  |
| ------------------- | ------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`                 | `app/(marketing)/page.tsx`            | No            | Marketing landing page: Navbar2 + Hero10 + Footer7 (shadcnblocks). Ships with real landing content out of the box; forks customize or replace components.                                                                                                    |
| `/login`            | `app/(auth)/login/page.tsx`           | No            | Renders `<LoginForm />`                                                                                                                                                                                                                                      |
| `/sign-up`          | `app/(auth)/sign-up/page.tsx`         | No            | Renders `<SignUpForm />`                                                                                                                                                                                                                                     |
| `/sign-up-success`  | `app/(auth)/sign-up-success/page.tsx` | No            | Post-signup confirmation message (check email)                                                                                                                                                                                                               |
| `/forgot-password`  | `app/(auth)/forgot-password/page.tsx` | No            | Renders `<ForgotPasswordForm />`                                                                                                                                                                                                                             |
| `/update-password`  | `app/(auth)/update-password/page.tsx` | No            | Renders `<UpdatePasswordForm />` (accessed via email link)                                                                                                                                                                                                   |
| `/error`            | `app/(auth)/error/page.tsx`           | No            | Auth error display page (distinct from root `app/error.tsx` error boundary)                                                                                                                                                                                  |
| `/logout`           | `app/(auth)/logout/page.tsx`          | No            | Signs out user via `performLogout()` and redirects to `/login`                                                                                                                                                                                               |
| `/portal`           | `app/(app)/portal/page.tsx`           | Yes           | Authenticated home / dashboard placeholder. Starting point for fork customization. Default authenticated redirect target (`DEFAULT_AUTHENTICATED_ROUTE = "/portal"`).                                                                                        |
| `/account`          | `app/(app)/account/page.tsx`          | Yes           | Account management page — profile, email, password, sessions, danger zone sections. Calls `get_my_profile()` server-side via `requireActiveUser()` (DB round-trip for deactivation check).                                                                   |
| `/legal/terms`      | `app/legal/terms/page.tsx`            | No            | Terms of service page. Renders published content from `legal_pages` table via `get_legal_page('terms')`; falls back to placeholder when no published content exists.                                                                                         |
| `/legal/privacy`    | `app/legal/privacy/page.tsx`          | No            | Privacy policy page. Renders published content from `legal_pages` table via `get_legal_page('privacy')`; falls back to placeholder when no published content exists.                                                                                         |
| `/admin/users`      | `app/(app)/admin/users/page.tsx`      | Yes (admin)   | User management table — search, filter by role/status, assign app_role (admin/standard), activate/deactivate accounts. Uses `useAdminUsers` hook with `DataTable`.                                                                                           |
| `/admin/audit-logs` | `app/(app)/admin/audit-logs/page.tsx` | Yes (admin)   | Audit logs viewer with cursor pagination; filter by user, action, entity type, date range; Sheet detail panel shows before/after data snapshots. Uses `useAdminAuditLogs` hook. Legacy `/admin/audit-log` (and trailing-slash variant) redirects here (308). |
| `/admin/settings`   | `app/(app)/admin/settings/page.tsx`   | Yes (admin)   | Admin settings page with 4 tabs: General + Danger zone, Auth & security, System notifications, Roles & permissions (read-only). Uses `useAppSettings` + `useUpsertAppSetting`.                                                                               |

## API Routes

| Route       | File                           | Method | Auth | Description                                                                                                                                                                             |
| ----------- | ------------------------------ | ------ | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/confirm`  | `app/(auth)/confirm/route.ts`  | GET    | No   | OTP token verification via `verifyOtp()`. Handles email confirmation and password recovery links. Redirects to `next` param on success, `/error` on failure.                            |
| `/callback` | `app/(auth)/callback/route.ts` | GET    | No   | OAuth PKCE callback handler. Exchanges the `code` query param for a session via `exchangeCodeForSession()`. Redirects to `DEFAULT_AUTHENTICATED_ROUTE` on success, `/error` on failure. |

## Next.js Redirects (next.config.ts)

Path strings use **`ADMIN_ROUTES`** from **`lib/routes.ts`** (single source of truth).

| Source              | Destination         | Permanent | Notes                                                    |
| ------------------- | ------------------- | --------- | -------------------------------------------------------- |
| `/admin/audit-log`  | `/admin/audit-logs` | Yes (308) | Legacy segment; canonical admin audit list URL is plural |
| `/admin/audit-log/` | `/admin/audit-logs` | Yes (308) | Same as above when trailing slash is present             |
| `/admin`            | `/admin/users`      | No (307)  | Admin root to default admin page (temporary redirect)    |

## Layouts

| Layout    | File                         | Description                                                                                                                                                                                                                              |
| --------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root      | `app/layout.tsx`             | PostHogProvider + ThemeProvider wrapper, Geist font setup, global styles                                                                                                                                                                 |
| Marketing | `app/(marketing)/layout.tsx` | Thin wrapper for the public marketing route group. Contains the page slot flanked by Navbar2 at top and Footer7 at bottom. No auth, no sidebar.                                                                                          |
| Auth      | `app/(auth)/layout.tsx`      | Minimal wrapper (`min-h-svh` only). Each auth page owns its layout: split (login, sign-up via `AuthSplitLayout`) or centered card (forgot/update-password).                                                                              |
| App Shell | `app/(app)/layout.tsx`       | Authenticated shell with `TooltipProvider` + `SidebarProvider` + `AppSidebar` + `SiteHeader` + `main` content area. `TooltipProvider` wraps `SidebarProvider` because sidebar internals use `<Tooltip>`. Wraps `/portal` and `/account`. |
| Legal     | `app/legal/layout.tsx`       | Wraps `/legal/terms` and `/legal/privacy` in a `<main>` landmark for a11y                                                                                                                                                                |
| Admin     | `app/(app)/admin/layout.tsx` | Wraps all `/admin/*` routes; enforces `requireRole("admin")` guard; provides consistent admin page structure.                                                                                                                            |

## Special Next.js Files

| File                                | Description                                                                                                                                                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `app/error.tsx`                     | Root error boundary. Catches unhandled React errors app-wide, calls `reportError()`, and renders a recovery UI with a "Try again" button.                                                                                            |
| `app/not-found.tsx`                 | Custom 404 page for public routes (outside the app shell). Shows SearchX icon with "Page not found" message and a "Back to home" button linking to `/`.                                                                              |
| `app/(app)/not-found.tsx`           | Custom 404 page for authenticated routes (inside the sidebar layout). Shows SearchX icon with "Page not found" message and a "Back to portal" button linking to `/portal`.                                                           |
| `app/(app)/[...not-found]/page.tsx` | Catch-all route inside `(app)` that calls `notFound()`. Required because Next.js route group `not-found.tsx` only activates via an explicit `notFound()` call — without this catch-all, unknown app routes fall through to root 404. |
| `app/robots.ts`                     | Returns `MetadataRoute.Robots` allowing all user agents and pointing to `/sitemap.xml`. Base URL derived from `VERCEL_URL` in production or `localhost:3000` for local.                                                              |
| `app/sitemap.ts`                    | Returns `MetadataRoute.Sitemap` with the landing page (`/`), `/login`, and `/sign-up`. Base URL derived from `VERCEL_URL`. Extend in forks as new public routes are added.                                                           |

## Middleware (Proxy Pattern)

This project uses `proxy.ts` at root (NOT `middleware.ts`). See `agent-os/standards/supabase/session-proxy-pattern.md`.

- **File:** `proxy.ts` exports `proxy(request)` + `config.matcher`
- **Delegates to:** `lib/supabase/proxy.ts` → `updateSession()`
- **Auth gate:** Redirects unauthenticated users to `/login`
- **Default authenticated route:** `DEFAULT_AUTHENTICATED_ROUTE = "/portal"` (defined in `lib/auth/redirect.ts`). All post-login redirects land here unless `return-url` param is provided.
- **Public routes:** Defined in `PUBLIC_ROUTES` array in `lib/supabase/proxy.ts`: `/`, `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/confirm`, `/callback`, `/logout`, `/legal`. Matching: exact path or starts with `{route}/`.
- **Excluded paths:** `_next/static`, `_next/image`, `favicon.ico`, image files (svg/png/jpg/jpeg/gif/webp)

## Related Standards

- See `agent-os/standards/global/nextjs-app-router-conventions.md`
- See `agent-os/standards/supabase/session-proxy-pattern.md`
