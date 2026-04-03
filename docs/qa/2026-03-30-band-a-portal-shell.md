# QA Checklist: Band A (Portal Shell, Account Settings, Route Restructure)

Branch: feat/portal-shell | Date: 2026-03-30

## Test Accounts

| Role         | Email                 | Password                                    |
| ------------ | --------------------- | ------------------------------------------- |
| Regular user | test@example.com      | (from seed or sign up fresh)                |
| Admin        | admin@example.com     | (from seed or sign up + set app_role=admin) |
| New user     | (sign up during test) | TestPass1!                                  |

## What to Test

### Flow 1: Sign Up (new user)

Open the app at `http://localhost:3000/sign-up`.

**Steps:**

1. Verify the page has a split layout (form on right, branded panel on left at desktop)
2. Fill in email, password, confirm password
3. Accept terms if checkbox is present
4. Click "Sign up"
5. You should be redirected to `/portal`

**What to look for:**

- [ ] Password strength meter updates as you type (weak/medium/strong)
- [ ] Password requirements checklist shows which rules are met
- [ ] Eye toggle shows/hides password
- [ ] Submitting with a duplicate email shows an error (not a redirect)
- [ ] The left branded panel is hidden on mobile, visible on desktop
- [ ] On mobile, only the form is visible (no empty gray area)

---

### Flow 2: Login

Navigate to `http://localhost:3000/login`.

**Steps:**

1. Enter credentials for the test user
2. Click "Login"
3. Should redirect to `/portal`

**What to look for:**

- [ ] Split layout matches sign-up page style
- [ ] Error message shows for wrong password (user-friendly, not raw SDK error)
- [ ] After login, sidebar is visible with navigation items
- [ ] User name and avatar appear in sidebar footer
- [ ] "Forgot password?" link works and goes to `/forgot-password`

---

### Flow 3: Forgot Password

Navigate to `http://localhost:3000/forgot-password`.

**Steps:**

1. Enter your email
2. Click "Send reset link"
3. Should show a success card with "Check your email"

**What to look for:**

- [ ] Centered card layout (no split panel)
- [ ] Success state shows email address you entered
- [ ] "Back to login" link works
- [ ] Submitting an unregistered email still shows success (prevents enumeration)

---

### Flow 4: Portal Home

After login, you should be at `http://localhost:3000/portal`.

**What to look for:**

- [ ] Sidebar is visible on desktop, collapsible
- [ ] Sidebar trigger (hamburger) works on mobile
- [ ] Navigation items: Home, Account are visible
- [ ] Admin section (Users, Audit Logs, Settings) only visible if you are admin
- [ ] User dropdown in sidebar footer shows your name and email
- [ ] Theme switcher works (Light/Dark/System) with radio selection indicator

---

### Flow 5: Account Settings (Profile tab)

Navigate to `http://localhost:3000/account` (or click "Account" in sidebar).

**Steps:**

1. Should land on the Profile tab by default
2. Edit first name and last name
3. Click "Save changes"
4. Upload an avatar image (JPEG, PNG, or WebP under 5MB)
5. Remove the avatar

**What to look for:**

- [ ] Three tabs visible: Profile, Security, Notifications
- [ ] URL updates to `?tab=profile` (check browser address bar)
- [ ] Profile form shows current values
- [ ] Save shows a success toast
- [ ] Avatar preview updates immediately after upload
- [ ] Avatar remove shows success toast and reverts to initials
- [ ] Uploading a file > 5MB shows an error
- [ ] Uploading a non-image file shows an error

---

### Flow 6: Account Settings (Security tab)

Click the "Security" tab or navigate to `http://localhost:3000/account?tab=security`.

**What to look for:**

- [ ] URL updates to `?tab=security`
- [ ] Password change section with current password + new password fields
- [ ] Email change section with current email displayed
- [ ] Sessions section showing "Current session"
- [ ] "Sign out all other devices" button works (confirmation dialog)
- [ ] Changing password requires meeting strength requirements
- [ ] Changing email to the same email shows an error

---

### Flow 7: Account Settings (Notifications tab)

Click the "Notifications" tab.

**What to look for:**

- [ ] URL updates to `?tab=notifications`
- [ ] Shows a placeholder/coming-soon state
- [ ] No console errors

---

### Flow 8: Danger Zone (Account Deactivation)

Scroll to the bottom of the Profile tab.

**What to look for:**

- [ ] Red-bordered card with "Danger Zone" heading
- [ ] "Deactivate account" button opens a confirmation dialog
- [ ] Dialog requires typing "DEACTIVATE" to confirm
- [ ] Cancel button closes the dialog without action
- [ ] (Optional: do NOT actually deactivate unless you have a spare account)

---

### Flow 9: Auth Error Page

Navigate to `http://localhost:3000/error`.

**What to look for:**

- [ ] Centered card layout
- [ ] Shows a generic error message
- [ ] "Back to login" button works
- [ ] Adding `?reason=otp_expired` to URL shows "Your confirmation link has expired"

---

### Flow 10: Sign-up Success Page

Navigate to `http://localhost:3000/sign-up-success`.

**What to look for:**

- [ ] Centered card with "You're in!" heading
- [ ] "Continue to login" button works

---

### Flow 11: Logout

Click "Log out" from the user dropdown in the sidebar.

**What to look for:**

- [ ] Redirects to `/login`
- [ ] Sidebar is no longer visible
- [ ] Navigating to `/portal` redirects back to `/login`

---

### Flow 12: Route Protection

While logged out, try navigating directly to:

**What to look for:**

- [ ] `/portal` redirects to `/login?return-url=%2Fportal`
- [ ] `/account` redirects to `/login?return-url=%2Faccount`
- [ ] After logging in from the redirect, you land on the original page (not `/portal`)
- [ ] Public pages (`/`, `/login`, `/sign-up`, `/forgot-password`) work without login

---

### Flow 13: Admin Navigation (admin user only)

Log in as the admin user.

**What to look for:**

- [ ] Sidebar shows "Admin" section with Users, Audit Logs, Settings
- [ ] Admin items are NOT visible when logged in as a regular user
- [ ] Navigating to `/admin/users` as a non-admin redirects to `/`

---

### Flow 14: Dark Mode

Switch to dark mode via the theme switcher in the user dropdown.

**What to look for:**

- [ ] All pages switch to dark theme
- [ ] No white flashes on navigation
- [ ] Text remains readable (proper contrast)
- [ ] Auth pages (login, sign-up) also respect dark mode
- [ ] Theme persists after page refresh

---

### Flow 15: Responsive Design

Resize the browser window to mobile width (~375px).

**What to look for:**

- [ ] Sidebar collapses to a hamburger menu
- [ ] Auth pages show only the form (no split panel)
- [ ] Account tabs stack properly on small screens
- [ ] Forms are usable without horizontal scrolling
- [ ] Buttons are at least 44px tall (tap-friendly)

---

### Flow 16: Tab URL State Persistence

On the account page, switch between tabs and use browser navigation.

**What to look for:**

- [ ] Clicking Security tab updates URL to `?tab=security`
- [ ] Browser back button returns to previous tab
- [ ] Sharing the URL `http://localhost:3000/account?tab=security` opens Security tab directly
- [ ] Invalid tab value in URL (e.g., `?tab=invalid`) defaults to Profile

---

## Known Limitations (not bugs)

- Sessions list only shows "Current session" (no detailed session metadata yet)
- Notifications tab is a placeholder
- Admin pages (`/admin/users`, `/admin/audit-logs`, `/admin/settings`) have a layout guard but no page content yet
- The left panel on auth pages shows only "Blueprint" text (intentional placeholder for fork customization)
- Portal home page is a placeholder with centered welcome text

## Your Report

For each flow, mark one:

- **PASS** - everything works as expected
- **ISSUE** - describe what is wrong + attach screenshot
- **BLOCKED** - could not complete the flow (explain why)

### Severity Guide

- **Critical:** Feature does not work at all, data loss, wrong money amounts
- **Should-fix:** Works but looks wrong, confusing UX, missing information
- **Nice-to-have:** Minor visual glitch, small improvement opportunity
