# Blueprint QA Test Plan — Auth & Foundation

> Generated: 2026-03-15 | Branch: `dev` vs `main`
> Target: `claude --chrome` (AI-executable)
> Dev server: `http://localhost:3000`
> Email testing: Inbucket at `http://127.0.0.1:54324`

## Scope

Auth-only boilerplate: sign up, login, forgot password, update password, logout, route protection, session management via `proxy.ts`, dark mode, error handling. Database foundation (6 tables, 9 RPCs, RLS) is backend-only — tested indirectly through auth flows.

---

## Category 1: Prerequisites

### TEST-001: Dev server is running

1. Navigate to `http://localhost:3000`
2. **Expected:** Page loads, shows "Next.js Supabase Starter" nav text, hero section, and footer with "Powered by Supabase"
3. **Expected:** No console errors on load
4. If server is not running, execute `cd /Users/juancamilovasquezardila/code/blueprint && pnpm dev` and wait for "Ready" message

### TEST-002: Supabase local is running

1. Navigate to `http://127.0.0.1:54323` (Supabase Studio)
2. **Expected:** Studio dashboard loads
3. If not running, execute `cd /Users/juancamilovasquezardila/code/blueprint && pnpm supabase:start`

### TEST-003: Inbucket is accessible

1. Navigate to `http://127.0.0.1:54324`
2. **Expected:** Inbucket email testing UI loads

---

## Category 2: Happy Path — Auth Flows

### TEST-010: Sign up — new user

1. Navigate to `http://localhost:3000/auth/sign-up`
2. **Expected:** Card with title "Sign up", subtitle "Create a new account"
3. **Expected:** Three fields: Email, Password, Repeat Password. All required.
4. **Expected:** "Sign up" button, "Already have an account? Login" link at bottom
5. Enter email: `qatest1@test.com`, password: `TestPass123!`, repeat: `TestPass123!`
6. Click "Sign up"
7. **Expected:** Button shows "Creating an account..." while loading
8. **Expected:** Redirects to `/auth/sign-up-success`
9. **Expected:** Success page shows confirmation message about checking email

### TEST-011: Confirm email via Inbucket

1. Navigate to `http://127.0.0.1:54324`
2. Find email sent to `qatest1@test.com`
3. Open email, click confirmation link
4. **Expected:** Redirected to `/protected` after confirmation
5. **Expected:** Protected page shows "This is a protected page that you can only see as an authenticated user"
6. **Expected:** User details JSON block is visible with user claims

### TEST-012: Logout

1. From `/protected`, look for sign out button in navigation
2. Click sign out
3. **Expected:** Redirected to `/auth/login`
4. Navigate to `http://localhost:3000/protected`
5. **Expected:** Redirected to `/auth/login` (session cleared)

### TEST-013: Login — existing user

1. Navigate to `http://localhost:3000/auth/login`
2. **Expected:** Card with title "Login", subtitle "Enter your email below to login to your account"
3. **Expected:** Email field, Password field, "Forgot your password?" link, Login button
4. **Expected:** "Don't have an account? Sign up" link at bottom
5. Enter email: `qatest1@test.com`, password: `TestPass123!`
6. Click "Login"
7. **Expected:** Button shows "Logging in..." while loading
8. **Expected:** Redirects to `/protected`
9. **Expected:** Protected page loads with user claims JSON

### TEST-014: Forgot password flow

1. Logout first (if logged in)
2. Navigate to `http://localhost:3000/auth/forgot-password`
3. **Expected:** Card with title "Reset Your Password", description about sending a link
4. **Expected:** Email field, "Send reset email" button, "Already have an account? Login" link
5. Enter email: `qatest1@test.com`
6. Click "Send reset email"
7. **Expected:** Button shows "Sending..." while loading
8. **Expected:** Card changes to "Check Your Email" with message about password reset email
9. Go to Inbucket (`http://127.0.0.1:54324`), find reset email for `qatest1@test.com`
10. Click reset link in email
11. **Expected:** Lands on `/auth/update-password`

### TEST-015: Update password

1. (Continuing from TEST-014) On `/auth/update-password` page
2. **Expected:** Card with title "Reset Your Password", subtitle "Please enter your new password below."
3. **Expected:** "New password" field with placeholder "New password", "Save new password" button
4. Enter new password: `NewTestPass456!`
5. Click "Save new password"
6. **Expected:** Button shows "Saving..." while loading
7. **Expected:** Redirects to `/protected`

### TEST-016: Login with new password

1. Logout
2. Navigate to `http://localhost:3000/auth/login`
3. Login with `qatest1@test.com` / `NewTestPass456!`
4. **Expected:** Redirects to `/protected` successfully
5. Try old password `TestPass123!`
6. **Expected:** Error message "Invalid email or password."

---

## Category 3: Navigation & Links

### TEST-020: Cross-page navigation links

1. Navigate to `http://localhost:3000/auth/login`
2. Click "Sign up" link
3. **Expected:** Goes to `/auth/sign-up`
4. Click "Login" link
5. **Expected:** Goes to `/auth/login`
6. Click "Forgot your password?" link
7. **Expected:** Goes to `/auth/forgot-password`
8. Click "Login" link on forgot password page
9. **Expected:** Goes to `/auth/login`

### TEST-021: Landing page auth button

1. Navigate to `http://localhost:3000`
2. **Expected:** Navigation bar has auth-related button/link (Sign in or user info if logged in)
3. If logged out: clicking should go to login
4. If logged in: should show user info and sign out option

---

## Category 4: Edge Cases & Validation

### TEST-030: Login — invalid credentials

1. Navigate to `http://localhost:3000/auth/login`
2. Enter email: `nonexistent@test.com`, password: `WrongPass123!`
3. Click "Login"
4. **Expected:** Error message displayed: "Invalid email or password." (NOT a raw SDK error)
5. **Expected:** Error has `role="alert"` attribute
6. **Expected:** Form is still interactive (not stuck in loading state)

### TEST-031: Login — empty fields

1. Navigate to `http://localhost:3000/auth/login`
2. Click "Login" without entering anything
3. **Expected:** Browser native validation prevents submission (fields have `required` attribute)
4. Enter only email, leave password empty, try submit
5. **Expected:** Browser native validation on password field

### TEST-032: Login — invalid email format

1. Navigate to `http://localhost:3000/auth/login`
2. Enter email: `notanemail`, password: `Test123!`
3. Click "Login"
4. **Expected:** Browser native validation catches invalid email (field is `type="email"`)

### TEST-033: Sign up — passwords don't match

1. Navigate to `http://localhost:3000/auth/sign-up`
2. Enter email: `mismatch@test.com`, password: `Pass123!`, repeat: `Different456!`
3. Click "Sign up"
4. **Expected:** Error message: "Passwords do not match"
5. **Expected:** No network request made (client-side validation)

### TEST-034: Sign up — weak password

1. Navigate to `http://localhost:3000/auth/sign-up`
2. Enter email: `weak@test.com`, password: `123`, repeat: `123`
3. Click "Sign up"
4. **Expected:** Error message about weak password (NOT raw SDK error)

### TEST-035: Sign up — duplicate email

1. Navigate to `http://localhost:3000/auth/sign-up`
2. Enter email: `qatest1@test.com` (already registered), password: `Test123!`, repeat: `Test123!`
3. Click "Sign up"
4. **Expected:** Appropriate error message (may show success for security — Supabase doesn't reveal if email exists by default)

### TEST-036: Forgot password — non-existent email

1. Navigate to `http://localhost:3000/auth/forgot-password`
2. Enter email: `nobody@test.com`
3. Click "Send reset email"
4. **Expected:** Shows success message "Check Your Email" (does NOT reveal whether email exists — security best practice)

### TEST-037: Update password — same as current

1. Complete forgot password flow to get to update password page
2. Enter the same current password
3. **Expected:** Error: "New password must be different from your current password." (NOT raw SDK error)

### TEST-038: Rapid form submission (double-click protection)

1. Navigate to `http://localhost:3000/auth/login`
2. Enter valid credentials
3. Click "Login" rapidly multiple times
4. **Expected:** Button becomes disabled after first click (shows "Logging in...")
5. **Expected:** Only one request is sent, no duplicate submissions

---

## Category 5: Route Protection & Session

### TEST-050: Protected route — unauthenticated

1. Clear cookies / use incognito window
2. Navigate directly to `http://localhost:3000/protected`
3. **Expected:** Redirected to `/auth/login`

### TEST-051: Public routes accessible without auth

1. Clear cookies / use incognito window
2. Navigate to `http://localhost:3000` — **Expected:** Loads normally
3. Navigate to `http://localhost:3000/auth/login` — **Expected:** Loads normally
4. Navigate to `http://localhost:3000/auth/sign-up` — **Expected:** Loads normally
5. Navigate to `http://localhost:3000/auth/forgot-password` — **Expected:** Loads normally
6. Navigate to `http://localhost:3000/auth/error` — **Expected:** Loads (error page)

### TEST-052: Session persists across tabs

1. Login in one tab
2. Open new tab, navigate to `http://localhost:3000/protected`
3. **Expected:** Loads protected page without re-login (session cookie shared)

### TEST-053: Session persists after page refresh

1. Login and navigate to `/protected`
2. Hard refresh (Cmd+Shift+R)
3. **Expected:** Still on protected page, user claims still visible

---

## Category 6: UI & Visual Quality

### TEST-060: Dark mode toggle

1. Navigate to `http://localhost:3000`
2. Find theme switcher in footer
3. Toggle to dark mode
4. **Expected:** Background changes to dark, text to light, all cards and forms remain readable
5. Navigate to `/auth/login`
6. **Expected:** Login form card has appropriate dark mode styling (no white backgrounds, text is readable)
7. Toggle back to light mode
8. **Expected:** Returns to light theme correctly

### TEST-061: Responsive — mobile viewport (375px)

1. Resize browser to 375px width (or use device toolbar)
2. Navigate to `http://localhost:3000` — **Expected:** Content stacks vertically, no horizontal overflow
3. Navigate to `/auth/login` — **Expected:** Login card takes full width with padding, all fields visible
4. Navigate to `/auth/sign-up` — **Expected:** All three fields visible, card doesn't overflow

### TEST-062: Responsive — tablet viewport (768px)

1. Resize browser to 768px width
2. Navigate to `http://localhost:3000` — **Expected:** Layout adjusts appropriately
3. Navigate to `/auth/login` — **Expected:** Form centered, readable

### TEST-063: Console errors check

1. Open browser DevTools console
2. Navigate through: `/` -> `/auth/login` -> `/auth/sign-up` -> `/auth/forgot-password`
3. **Expected:** No JavaScript errors in console (warnings are acceptable)
4. Login and navigate to `/protected`
5. **Expected:** No errors after authentication

### TEST-064: Loading states

1. Navigate to `/auth/login`, enter credentials, click Login
2. **Expected:** Button text changes to "Logging in..." and button is disabled during request
3. Navigate to `/auth/sign-up`, fill form, click Sign up
4. **Expected:** Button text changes to "Creating an account..." and button is disabled
5. Navigate to `/auth/forgot-password`, enter email, click Send
6. **Expected:** Button text changes to "Sending..." and button is disabled

### TEST-065: Error state display

1. Navigate to `/auth/login`, enter wrong credentials
2. **Expected:** Error text appears in red (`text-destructive` class), below form fields
3. **Expected:** Error text has `role="alert"` for screen readers
4. Correct credentials and submit
5. **Expected:** Error clears when form is resubmitted

### TEST-066: Auth error page

1. Navigate to `http://localhost:3000/auth/error`
2. **Expected:** Page loads without crashing, shows appropriate error content

### TEST-067: Sign-up success page

1. Navigate to `http://localhost:3000/auth/sign-up-success`
2. **Expected:** Page loads, shows success/confirmation message

---

## Category 7: Regression & Stability

### TEST-070: Landing page components render

1. Navigate to `http://localhost:3000`
2. **Expected:** Hero section visible
3. **Expected:** Nav bar with "Next.js Supabase Starter" text
4. **Expected:** Footer with "Powered by Supabase" and theme switcher
5. **Expected:** Auth button in nav (sign in link or user info)

### TEST-071: Full auth cycle (end-to-end)

1. Sign up with `e2e-test@test.com` / `E2ETest123!`
2. Confirm email via Inbucket
3. Verify protected page loads
4. Logout
5. Login with same credentials
6. Verify protected page loads again
7. Request password reset
8. Confirm via Inbucket
9. Set new password `E2ENew456!`
10. Logout and login with new password
11. **Expected:** All steps complete without errors

### TEST-072: Error boundary

1. Navigate to `http://localhost:3000`
2. **Expected:** `app/error.tsx` exists as a catch-all for unhandled React errors
3. No way to trigger naturally in current state — verify file exists and has `reportError()` call

---

## Phase 3: Expected Values Summary

| Test | Key Expected Value |
|------|-------------------|
| Login success | Redirect to `/protected`, claims JSON visible |
| Login failure | "Invalid email or password." (user-friendly) |
| Sign up success | Redirect to `/auth/sign-up-success` |
| Password mismatch | "Passwords do not match" (client-side) |
| Forgot password | Card changes to "Check Your Email" |
| Update password | Redirect to `/protected` |
| Route protection | Unauthenticated -> redirect to `/auth/login` |
| Dark mode | All pages readable in both themes |
| Loading states | Button text changes + disabled attribute |
| Error display | Red text, `role="alert"`, clears on retry |

---

## Category 8: Session Cleanup & Auth Edge Cases

> Source: production gotchas from medprosshare. These are scenarios that passed unit tests but failed in full E2E flows.

### TEST-073: Logout with expired session

1. Login normally
2. Simulate an expired session: either wait for token expiry or manually clear/corrupt the access token cookie in DevTools (keep the refresh token cookie invalid too)
3. Click sign out
4. **Expected:** Redirect to `/auth/login`
5. Open DevTools → Application → Cookies
6. **Expected:** No `sb-*` cookies remain (both access token and refresh token cleared)
7. Navigate directly to `http://localhost:3000/protected`
8. **Expected:** Redirected to `/auth/login` — not able to access protected route

### TEST-074: Double sign-out (rapid consecutive clicks)

1. Login and navigate to any page with a sign-out button
2. Click sign out twice in rapid succession (or call the sign-out action twice programmatically)
3. **Expected:** No JavaScript error thrown on second call
4. **Expected:** User ends up at `/auth/login` exactly once (no double-redirect loop)
5. **Expected:** Console shows no unhandled promise rejections

### TEST-075: Password reset — non-existent email (user enumeration check)

1. Navigate to `http://localhost:3000/auth/forgot-password`
2. Enter an email that has **never been registered**: `doesnotexist-xyz@test.com`
3. Click "Send reset email"
4. **Expected:** Same "Check Your Email" success message as a registered email
5. **Expected:** Response time is comparable — no timing difference that reveals whether the account exists
6. Compare with TEST-036 (registered email) — both must show identical UI

### TEST-076: Password reset link reuse

1. Complete the full forgot-password flow for `qatest1@test.com` (get reset link from Inbucket)
2. Click the reset link — land on `/auth/update-password`
3. Set a new password and submit
4. **Expected:** Redirects to `/protected`
5. Logout
6. Go back to the **same reset link** from Inbucket and click it again
7. **Expected:** Clear error message (e.g., "This link has expired" or "Invalid or expired token") — NOT a blank update-password form that silently fails on submit

---

## Phase 4: Self-Review

**Confidence score: 88/100**

**Covered well:**
- All 4 auth forms (login, sign-up, forgot-password, update-password)
- Route protection (proxy.ts behavior)
- Error handling (user-friendly messages via `toAuthError`)
- Client-side validation (password match, required fields, email format)
- Loading states (all 4 forms)
- Dark mode
- Responsive (3 viewpoints)
- Session persistence
- Navigation links between auth pages
- Full end-to-end auth cycle

**Not covered (by design):**
- Database RPCs and RLS policies — no UI exposes these yet (backend-only, verified via migration review)
- PostHog events — observability is OFF in localhost by default
- React Query hooks (`useProfile`, `useAppSettings`) — wired but no UI consumes them yet
- Email templates — not implemented (tech debt noted in app-snapshot)

**Risks:**
- Supabase local email confirmation behavior may differ from production (Inbucket vs real SMTP)
- Update password flow requires valid recovery token from email link — cannot test directly without completing forgot-password flow first
- Sign up duplicate email behavior depends on Supabase project config (may silently succeed for security)
