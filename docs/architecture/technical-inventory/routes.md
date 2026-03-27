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

| Route | File | Auth Required | Description |
|-------|------|---------------|-------------|
| `/` | `app/page.tsx` | No | Landing page with tutorial steps and conditional auth UI |
| `/auth/login` | `app/auth/login/page.tsx` | No | Renders `<LoginForm />` |
| `/auth/sign-up` | `app/auth/sign-up/page.tsx` | No | Renders `<SignUpForm />` |
| `/auth/sign-up-success` | `app/auth/sign-up-success/page.tsx` | No | Post-signup confirmation message (check email) |
| `/auth/forgot-password` | `app/auth/forgot-password/page.tsx` | No | Renders `<ForgotPasswordForm />` |
| `/auth/update-password` | `app/auth/update-password/page.tsx` | No | Renders `<UpdatePasswordForm />` (accessed via email link) |
| `/auth/error` | `app/auth/error/page.tsx` | No | Auth error display page |
| `/logout` | `app/(auth)/logout/page.tsx` | No | Signs out user via `performLogout()` and redirects to `/login` |
| `/protected` | `app/protected/page.tsx` | Yes | Shows user claims via `getClaims()`, redirects to `/auth/login` if no session |
| `/account` | `app/account/page.tsx` | Yes | Account management page — profile, email, password, sessions, danger zone sections. Calls `get_my_profile()` server-side via `requireActiveUser()` (DB round-trip for deactivation check). |

## API Routes

| Route | File | Method | Auth | Description |
|-------|------|--------|------|-------------|
| `/auth/confirm` | `app/auth/confirm/route.ts` | GET | No | OTP token verification via `verifyOtp()`. Handles email confirmation and password recovery links. Redirects to `next` param on success, `/auth/error` on failure. |
| `/auth/callback` | `app/auth/callback/route.ts` | GET | No | OAuth callback — exchanges `code` for session via `exchangeCodeForSession()`, calls `identifyUser` + `trackEvent("oauth_login_success")`, redirects to `next` param (validated via `getSafeRedirect()`). |

## Layouts

| Layout | File | Description |
|--------|------|-------------|
| Root | `app/layout.tsx` | PostHogProvider + ThemeProvider wrapper, Geist font setup, global styles |
| Protected | `app/protected/layout.tsx` | Shared nav/footer for authenticated routes |

## Special Next.js Files

| File | Description |
|------|-------------|
| `app/error.tsx` | Root error boundary. Catches unhandled React errors app-wide, calls `reportError()`, and renders a recovery UI with a "Try again" button. |

## Middleware (Proxy Pattern)

This project uses `proxy.ts` at root (NOT `middleware.ts`). See `agent-os/standards/supabase/session-proxy-pattern.md`.

- **File:** `proxy.ts` exports `proxy(request)` + `config.matcher`
- **Delegates to:** `lib/supabase/proxy.ts` → `updateSession()`
- **Auth gate:** Redirects unauthenticated users to `/auth/login`
- **Public routes:** `/`, `/auth/*`
- **Excluded paths:** `_next/static`, `_next/image`, `favicon.ico`, image files (svg/png/jpg/jpeg/gif/webp)

## Related Standards

- See `agent-os/standards/global/nextjs-app-router-conventions.md`
- See `agent-os/standards/supabase/session-proxy-pattern.md`
