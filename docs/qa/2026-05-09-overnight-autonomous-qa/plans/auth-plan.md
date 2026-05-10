# Auth QA Plan — 2026-05-09

Branch: feat/adr-0082-audit-deferral
Runner: agent-browser + Mailpit + db-assert (service role)
Base URL: http://localhost:3000
Mailpit: http://127.0.0.1:54324
Supabase local: http://127.0.0.1:54321

## Implementation notes

- Local dev has `enable_confirmations = false` in supabase/config.toml. Signup does NOT require email confirmation and redirects directly to `/portal/dashboard` (DEFAULT_AUTHENTICATED_ROUTE). The `/sign-up-success` page exists for when confirmations are enabled (not active in this env).
- Scenario A covers both branches: happy path (direct redirect to portal) + DB assert on the auth.users row.
- Scenario B uses a freshly signed-up user (not a seed user) so password change does not corrupt seed data.
- All test emails use namespace `qa-auth-<flow>-<timestamp>@example.com`.
- Cleanup runs at start AND end of each script.

---

## Scenario A: Signup (auth-signup.mjs)

### Pre-conditions
- Dev server running on :3000
- Mailpit running on :54324
- No prior QA user in auth.users for this namespace

### Steps
1. cleanupNamespace(`qa-auth-signup-`)
2. clearMail()
3. Open `http://localhost:3000/sign-up`
4. Assert: page title contains "Sign up" (h1 text visible)
5. Fill `input[type="email"]` with EMAIL
6. Fill password field (name="password") with `Password123!`
7. Fill confirm password field (name="confirmPassword") with `Password123!`
8. Screenshot: form filled
9. Click `button[type="submit"]`
10. Wait for navigation
11. Assert: URL contains `/portal/dashboard` (confirmation disabled in local dev)
12. Screenshot: post-signup state
13. DB assert: findUserByEmail(EMAIL) returns non-null
14. DB assert: user.email_confirmed_at is non-null (auto-confirmed when confirmations disabled)
15. DB assert: findProfileByEmail(EMAIL) returns non-null
16. ab(['errors']) — filter out CSP report-only noise
17. ab(['network', 'requests', '--filter', '5..']) — should be empty
18. cleanupNamespace(`qa-auth-signup-`)

### Assertions
- DOM: URL match to portal after submit
- DB: auth.users row created
- DB: profiles row created (auto-created by trigger)
- Console: no unexpected errors

---

## Scenario B: Password Reset (auth-reset.mjs)

### Pre-conditions
- A temporary user exists (created in-script, not seed user)
- Mailpit is clean

### Steps
1. cleanupNamespace(`qa-auth-reset-`)
2. clearMail()
3. Sign up temp user (same flow as A but inline, no screenshot)
4. Sign out temp user (navigate to /logout, wait for redirect)
5. Open `http://localhost:3000/forgot-password`
6. Assert: "Reset your password" card visible
7. Fill `input[type="email"]` with TEMP_EMAIL
8. Screenshot: forgot-password form filled
9. Click `button[type="submit"]`
10. Assert: "Check your email" card visible (success state)
11. Screenshot: success state
12. Poll Mailpit: waitForEmailLink({ to: TEMP_EMAIL, subject: 'reset' })
13. Navigate to reset link URL
14. Assert: update-password form visible ("Reset your password" card with password fields)
15. Screenshot: update-password page
16. Fill new password (both fields) with `NewPassword456!`
17. Click `button[type="submit"]`
18. Assert: success state visible ("Password updated" card)
19. Screenshot: success state
20. Wait for redirect to /login (3 second timer in component)
21. Assert: URL is /login
22. Fill email + new password on login form
23. Click submit
24. Assert: URL contains /portal/dashboard
25. Screenshot: logged in with new password
26. DB assert: findUserByEmail(TEMP_EMAIL) still exists
27. ab(['errors']) — filter noise
28. cleanupNamespace(`qa-auth-reset-`)

### Assertions
- DOM: success state after forgot-password submit
- DOM: update-password form loads after reset link nav
- DOM: success card after password update
- DOM: redirect to /login
- DOM: portal access with new password
- DB: user still exists after password change

---

## Scenario C: Login (auth-login.mjs)

### Sub-scenario C1: Happy path
### Pre-conditions
- Seed user member@test.com exists with Password123!

### Steps
1. Open `http://localhost:3000/login`
2. Assert: h1 "Login" visible
3. Fill email with `member@test.com`
4. Fill password with `Password123!`
5. Screenshot: form filled
6. Click `button[type="submit"]`
7. Wait for navigation
8. Assert: URL contains `/portal/dashboard`
9. Screenshot: dashboard
10. ab(['errors']) — filter noise

### Sub-scenario C2: Wrong password (fail path)
### Steps
1. Open `http://localhost:3000/login`
2. Fill email with `member@test.com`
3. Fill password with `WrongPassword999!`
4. Click `button[type="submit"]`
5. Wait (no navigation expected)
6. Assert: error message visible in form (AuthFormError renders root error)
7. Assert: URL still /login
8. Screenshot: error state

### Teardown
- No teardown needed (seed users not modified)

---

## Scenario D: Logout (auth-logout.mjs)

### Pre-conditions
- Seed user member@test.com can log in

### Steps
1. Open /login, fill member@test.com / Password123!, submit
2. Assert: URL contains /portal/dashboard
3. Screenshot: logged in
4. Navigate to `http://localhost:3000/logout` directly
5. Wait for redirect to /login (component calls performLogout() then pushes /login)
6. Assert: URL is /login
7. Screenshot: back at login
8. Navigate to `http://localhost:3000/portal/dashboard`
9. Assert: URL redirects back to /login (proxy rejects unauthenticated request)
10. Screenshot: redirect confirmed
11. ab(['errors']) — filter noise

### Assertions
- DOM: /login after /logout navigation
- DOM: /portal/dashboard redirects to /login after logout (proxy-enforced)
