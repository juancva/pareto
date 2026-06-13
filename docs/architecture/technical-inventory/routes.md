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

| Route               | File                                  | Auth Required | Description                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`                 | `app/(marketing)/page.tsx`            | No            | Marketing landing page: Navbar2 + Hero10 + Footer7 (shadcnblocks). Ships with real landing content out of the box; forks customize or replace components.                                                                                                                |
| `/login`            | `app/(auth)/login/page.tsx`           | No            | Renders `<LoginForm />`                                                                                                                                                                                                                                                  |
| `/sign-up`          | `app/(auth)/sign-up/page.tsx`         | No            | Renders `<SignUpForm />`                                                                                                                                                                                                                                                 |
| `/sign-up-success`  | `app/(auth)/sign-up-success/page.tsx` | No            | Post-signup confirmation message (check email)                                                                                                                                                                                                                           |
| `/forgot-password`  | `app/(auth)/forgot-password/page.tsx` | No            | Renders `<ForgotPasswordForm />`                                                                                                                                                                                                                                         |
| `/update-password`  | `app/(auth)/update-password/page.tsx` | No            | Renders `<UpdatePasswordForm />` (accessed via email link)                                                                                                                                                                                                               |
| `/error`            | `app/(auth)/error/page.tsx`           | No            | Auth error display page (distinct from root `app/error.tsx` error boundary)                                                                                                                                                                                              |
| `/logout`           | `app/(auth)/logout/page.tsx`          | No            | Signs out user via `performLogout()` and redirects to `/login`                                                                                                                                                                                                           |
| `/portal`           | `app/(app)/portal/page.tsx`           | Yes           | Authenticated home / dashboard placeholder. Starting point for fork customization. Default authenticated redirect target (`DEFAULT_AUTHENTICATED_ROUTE = "/portal"`).                                                                                                    |
| `/portal/dashboard` | `app/(app)/portal/dashboard/page.tsx` | Yes           | Portal area dashboard. Canonical home for standard users and for `useNavState(role).dashboardUrl` when in the portal area. ADR-0115. |
| `/portal/account`   | `app/(app)/portal/account/page.tsx`   | Yes           | Area-relative Account twin for the portal shell. Renders `AccountSettingsView` (same RSC as `/admin/account`). Inherits `requireActiveUser()` from the `(app)` layout. `useNavState.accountUrl` resolves here when the user is in or coming from the portal. ADR-0115. |
| `/admin/dashboard`  | `app/(app)/admin/dashboard/page.tsx`  | Yes (admin)   | Admin area dashboard. Canonical home for admin users and for `useNavState(role).dashboardUrl` when in the admin area. ADR-0115. |
| `/admin/account`    | `app/(app)/admin/account/page.tsx`    | Yes (admin)   | Area-relative Account twin for the admin shell. Renders `AccountSettingsView` (same RSC as `/portal/account`). Inherits `requireRole("admin")` from the admin layout. `useNavState.accountUrl` resolves here when the user is in the admin area. ADR-0115. |
| `/account` (legacy) | `app/(account)/account/page.tsx`      | Yes           | **Dead nav.** No nav link points here. Direct URL still works (backward compat). Live nav uses the area-relative twins `/portal/account` and `/admin/account` instead. Standalone `(account)` route group (no sidebar, `h-svh` wrapper). Renders `AccountSettingsView`. ADR-0086, ADR-0115. |
| `/legal`            | `app/legal/page.tsx`                  | No            | Index redirect to `/legal/terms`. Hit when a user lands on the bare `/legal` URL.                                                                                                                                                                                        |
| `/legal/[slug]`     | `app/legal/[slug]/page.tsx`           | No            | Dynamic legal page (in-app variant). Renders published content from `legal_pages` table via `get_legal_page(slug)` for `terms` and `privacy`; shows centered empty state (icon + dashed border) when no published content exists. Uses `generateStaticParams` + `generateMetadata`. Wrapped by `app/legal/layout.tsx` (Navbar2 + LegalRealtimeWatcher for broadcast updates). |
| `/legal/privacy` (marketing) | `app/(marketing)/legal/privacy/page.tsx` | No  | Marketing-group variant of `/privacy`. Same `get_legal_page` RPC, JSON-LD WebPage schema for SEO, marketing nav. Coexists with `/legal/[slug]` so unauthenticated visitors land on a marketing-styled page while in-app links use the dynamic route. URL collision: Next.js resolves the static route first.            |
| `/legal/terms` (marketing)   | `app/(marketing)/legal/terms/page.tsx`   | No  | Marketing-group variant of `/terms`. Mirror of the privacy variant above (same data source, same SEO pattern).                                                                                                                                                            |
| `/admin/users`      | `app/(app)/admin/users/page.tsx`      | Yes (admin)   | User management table — search, filter by role/status, assign app_role (admin/standard), activate/deactivate accounts. Uses `useAdminUsers` hook with `DataTable`.                                                                                                       |
| `/admin/audit-logs` | `app/(app)/admin/audit-logs/page.tsx` | Yes (admin)   | Audit logs viewer with cursor pagination; filter by user, action, entity type, date range; Sheet detail panel shows before/after data snapshots. Uses `useAdminAuditLogs` hook. Legacy `/admin/audit-log` (and trailing-slash variant) redirects here (308).             |
| `/admin/settings`   | `app/(app)/admin/settings/page.tsx`   | Yes (admin)   | Admin settings page with 4 tabs: General + Danger zone, Auth & security, System notifications, Roles & permissions (read-only). Uses `useAppSettings` + `useUpsertAppSetting`.                                                                                           |

## API Routes

| Route       | File                           | Method | Auth | Description                                                                                                                                                                             |
| ----------- | ------------------------------ | ------ | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/confirm`          | `app/(auth)/confirm/route.ts`            | GET    | No   | OTP token verification via `verifyOtp()`. Handles email confirmation and password recovery links. Redirects to `next` param on success, `/error` on failure.                            |
| `/callback`         | `app/(auth)/callback/route.ts`           | GET    | No   | OAuth PKCE callback handler. Exchanges the `code` query param for a session via `exchangeCodeForSession()`. Redirects to `DEFAULT_AUTHENTICATED_ROUTE` on success, `/error` on failure. |
| `/api/auth/logout`  | `app/api/auth/logout/route.ts`           | POST   | No   | Same-origin sign-out endpoint. Validates `Origin`/`Referer` against `NEXT_PUBLIC_SITE_URL`, calls `supabase.auth.signOut()`, writes a `logout` audit row via `logAudit`, and returns `{ok:true}`. Idempotent (no-op without a session). Called by `performLogout()` in `lib/auth/logout.ts`. |
| `/api/auth/post-signup-email` | `app/api/auth/post-signup-email/route.ts` | POST | Yes (Bearer JWT) | Triggers welcome email fire-and-forget. Node runtime. Validates Bearer JWT via Supabase. Rate-limited (in-memory token bucket, DEBT-016). Calls `has_welcome_email()` pre-check; skips if already sent. On send: calls `sendEmail()`, writes to `email_logs` via `log_email()`, writes to `integration_logs` via `logIntegration()`. CORS: `ALLOWED_ORIGINS` env var allowlists mobile app origin. Called by `triggerWelcomeEmail()` in `packages/utils/src/email.ts`. |
| `/functions/v1/resend-webhook` | `supabase/functions/resend-webhook/index.ts` | POST | Svix HMAC (no JWT) | Resend delivery event webhook. Edge Function. `verify_jwt=false` (Svix signature replaces JWT). Verifies Svix HMAC-SHA256 signature + 300s replay window. Response-first 200 before DB writes. Calls `record_email_event()` to append to `email_events`. Deduplicates via `svix_id` unique constraint. Optional Track C — app works without it. |

## Next.js Redirects (next.config.ts)

Path strings use **`ADMIN_ROUTES`** from **`lib/routes.ts`** (single source of truth).

| Source              | Destination         | Permanent | Notes                                                    |
| ------------------- | ------------------- | --------- | -------------------------------------------------------- |
| `/admin/audit-log`  | `/admin/audit-logs` | Yes (308) | Legacy segment; canonical admin audit list URL is plural |
| `/admin/audit-log/` | `/admin/audit-logs` | Yes (308) | Same as above when trailing slash is present             |
| `/admin`            | `/admin/users`      | No (307)  | Admin root to default admin page (temporary redirect)    |

> **Removed redirects (ADR-0115):** permanent 308 redirects from `/portal/account` and `/admin/account` to `/account` were present in older versions of the template. They were removed when the area-relative twins were created, as they silently hijacked the new routes. Never use `permanent: true` for a redirect that may later gain a real page.

## Layouts

| Layout    | File                         | Description                                                                                                                                                                                                                              |
| --------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root      | `app/layout.tsx`             | PostHogProvider + ThemeProvider wrapper, Geist font setup, global styles                                                                                                                                                                 |
| Marketing | `app/(marketing)/layout.tsx` | Thin wrapper for the public marketing route group. Navbar2 at top (with `mobileTopBarSlot={<AuthButtonCompact />}` in Suspense for mobile auth) + page slot + Footer7 at bottom. No auth, no sidebar.                                    |
| Auth      | `app/(auth)/layout.tsx`      | Minimal wrapper (`min-h-svh` only). Each auth page owns its layout: split (login, sign-up via `AuthSplitLayout`) or centered card (forgot/update-password).                                                                              |
| App Shell | `app/(app)/layout.tsx`       | Authenticated shell with `TooltipProvider` + `SidebarProvider` + `AppSidebar` + `SiteHeader` + `main` content area. `TooltipProvider` wraps `SidebarProvider` because sidebar internals use `<Tooltip>`. Wraps `/portal` and all `/admin/*` routes. `/account` moved to the standalone `(account)` group. |
| Account Shell | `app/(account)/layout.tsx` | Standalone authenticated layout for `/account`. No `SidebarProvider`. `h-svh` flex wrapper + `SiteHeaderStandalone` (logo + appName link + compact avatar menu). Created per ADR-0086 to give the account page a clean full-height canvas without the app sidebar. |
| Legal     | `app/legal/layout.tsx`       | Wraps `/legal/terms` and `/legal/privacy` in a `<main>` landmark for a11y. Mounts `<LegalRealtimeWatcher />` for live content updates via Supabase broadcast. Passes `mobileTopBarSlot={<AuthButtonCompact />}` to Navbar2 (same pattern as marketing layout). |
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

This project uses `proxy.ts` at root (NOT `middleware.ts`). See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`.

- **File:** `proxy.ts` exports `proxy(request)` + `config.matcher`
- **Delegates to:** `lib/supabase/proxy.ts` → `updateSession()`
- **Auth gate:** Redirects unauthenticated users to `/login`
- **Default authenticated route:** `DEFAULT_AUTHENTICATED_ROUTE = "/portal"` (defined in `lib/auth/redirect.ts`). All post-login redirects land here unless `return-url` param is provided.
- **Public routes:** Defined in `PUBLIC_ROUTES` array in `lib/supabase/proxy.ts`: `/`, `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/confirm`, `/callback`, `/logout`, `/legal`. Matching: exact path or starts with `{route}/`.
- **Excluded paths:** `_next/static`, `_next/image`, `favicon.ico`, image files (svg/png/jpg/jpeg/gif/webp)

## Related Standards

- See `.claude/skills/project-standards/reference/backend-layers.md`
- See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
