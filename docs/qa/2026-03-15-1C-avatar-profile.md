# Pareto QA Test Plan — Account Management (Phase 1C)

> Status: **Post-implementation + review-loop**
> Target: `claude --chrome` (AI-executable, self-contained)
> Dev server: `http://localhost:3000`
> Supabase Studio: `http://127.0.0.1:54323`
> Prerequisite: Logged-in user session

## Scope

Account page (`/account`): profile info (name update, avatar upload/remove), password change with strength indicator, email change, sessions management, account deactivation, OAuth Google button, and the password reset flow (`/auth/update-password`).

Page layout: vertical sections separated by `<Separator />` — Profile, Password, Email address, Active sessions, Danger zone. No tabs.

---

## Category 1: Prerequisites

### TEST-A001: Local stack is running

1. Navigate to `http://localhost:3000/account` (logged in)
2. **Expected:** Account page loads with heading "Account" and subtext "Manage your profile, security, and account settings."
3. **Expected:** Five sections visible: Profile, Password, Email address, Active sessions, Danger zone
4. Navigate to `http://127.0.0.1:54323/storage` in Supabase Studio
5. **Expected:** `avatars` bucket is visible and set to **Public**
6. If bucket is missing: run `pnpm supabase:reset` to apply migrations

### TEST-A002: Unauthenticated access redirects

1. Open incognito window, navigate to `http://localhost:3000/account`
2. **Expected:** Redirected to `/auth/login` (enforced by `requireActiveUser()` in server component)

---

## Category 2: Profile — Name Update

### TEST-A010: Update display name (happy path)

1. Navigate to `/account`
2. Update first name to "TestFirst" and last name to "TestLast"
3. Click "Save changes"
4. **Expected:** Toast "Profile updated." appears
5. Hard-refresh the page (Cmd+Shift+R)
6. **Expected:** Fields show "TestFirst" and "TestLast" (persisted via RPC)

### TEST-A011: Name validation — too short

1. Clear first name, type "A" (1 character)
2. Click "Save changes"
3. **Expected:** Error below first name field: "First name must be at least 2 characters"
4. **Expected:** Error element has `role="alert"` and input has `aria-describedby="first-name-error"`

### TEST-A012: Name validation — too long

1. Type 101 characters in first name field
2. Click "Save changes"
3. **Expected:** Error: "First name must be 100 characters or fewer"

### TEST-A013: Submit button disabled during save

1. Fill valid name, click "Save changes"
2. **Expected:** Button text changes to "Saving..." and button is disabled until completion

---

## Category 3: Profile — Avatar Upload

### TEST-A020: Upload avatar — new user (no previous avatar)

1. Use account with no avatar
2. Navigate to `/account`
3. **Expected:** Avatar area shows initials in a circular `div` — no white flash, no broken image icon
4. Click "Upload photo" button, select a JPEG file under 5 MB
5. **Expected:** Button shows spinner + "Uploading..." text while uploading
6. **Expected:** Avatar image appears after upload (no page refresh needed)
7. **Expected:** Toast "Avatar updated." appears
8. Open Supabase Studio → Storage → `avatars` bucket
9. **Expected:** File exists at path `{user_id}/avatar.webp` (compressed to WebP by `browser-image-compression`)
10. Open `profiles` table in Studio
11. **Expected:** `avatar_url` column is set for this user

### TEST-A021: Replace existing avatar

1. User already has an avatar from TEST-A020
2. Click "Upload photo", select a different image
3. **Expected:** New avatar appears immediately with cache-buster query param
4. Check Supabase Storage
5. **Expected:** File at `{user_id}/avatar.webp` is overwritten (uses `upsert: true`)
6. **Expected:** `profiles.avatar_url` points to the public URL

### TEST-A022: Remove avatar (revert to initials)

1. User has an existing avatar (Remove button visible)
2. Click "Remove"
3. **Expected:** Avatar area immediately shows initials — no flash, no broken image
4. **Expected:** Toast "Avatar removed." appears
5. Check `profiles` table: `avatar_url` is `null`
6. Check Storage: file at `{user_id}/avatar.webp` is still present (soft removal — only DB reference cleared)
7. **Expected:** "Remove" button is no longer visible

### TEST-A023: Upload file exceeding size limit

1. Try to upload an image > 5 MB
2. **Expected:** Error message: "File must be smaller than 5 MB." (displayed below avatar, `role="alert"`)
3. **Expected:** Upload does not proceed — no request to storage

### TEST-A024: Upload non-image file (security check)

1. Try to select a `.pdf` or `.txt` file via the file picker
2. **Expected:** File picker filters to only show jpeg, png, webp, gif files (`accept="image/jpeg,image/png,image/webp,image/gif"`)
3. SVG files are NOT accepted

### TEST-A025: Upload error recovery

1. Disconnect from network (DevTools → Offline mode)
2. Click "Upload photo" and select a valid image
3. **Expected:** Error message: "Failed to upload avatar. Please try again." (not a raw SDK error)
4. **Expected:** "Upload photo" button returns to normal state (not stuck on "Uploading...")
5. Reconnect network, try again
6. **Expected:** Upload succeeds normally

### TEST-A026: Re-select same file after failed upload

1. Select a file, let it fail (offline)
2. Select the exact same file again
3. **Expected:** File picker opens and allows re-selection (input value is reset via `e.target.value = ""`)

---

## Category 4: Initials Fallback

### TEST-A030: First + last name

1. User has `first_name: "Ana"`, `last_name: "Garcia"`, no avatar
2. **Expected:** Avatar shows `"AG"`

### TEST-A031: First name only (2+ chars)

1. User has `first_name: "Carlos"`, `last_name: null`, no avatar
2. **Expected:** Avatar shows `"CA"` (first two chars)

### TEST-A032: First name only (1 char)

1. User has `first_name: "X"`, `last_name: null`
2. **Expected:** Avatar shows `"X"`

### TEST-A033: Last name only (2+ chars)

1. User has `first_name: null`, `last_name: "Smith"`
2. **Expected:** Avatar shows `"SM"` (first two chars of last name)

### TEST-A034: Email only (no names)

1. User has `first_name: null`, `last_name: null`, `email: "user@test.com"`
2. **Expected:** Avatar shows `"U"` (first char of email, uppercased)

### TEST-A035: Completely empty profile

1. User has all name fields null and email null
2. **Expected:** Avatar shows `"U"` — final fallback, no crash

### TEST-A036: Leading/trailing spaces in names

1. User has `first_name: "  Bob  "`, `last_name: "  Smith  "`
2. **Expected:** Avatar shows `"BS"` — spaces trimmed before computing

### TEST-A037: No-src avatar bypasses Radix

1. User with no avatar — inspect DOM
2. **Expected:** Initials render in a plain `<div>` (not Radix Avatar), with `aria-label="Avatar for {firstName}"`
3. **Expected:** No timing flash from Radix AvatarFallback delay

---

## Category 5: Password Change

### TEST-A040: Password change (happy path)

1. Navigate to `/account`, scroll to Password section
2. Enter new password "StrongP4ss!" in both fields
3. Click "Update password"
4. **Expected:** Toast "Password updated."
5. **Expected:** Both fields cleared after success

### TEST-A041: Strength indicator — 4 bars

1. Start typing in "New password" field
2. Type "a"
3. **Expected:** 1 bar filled (red/destructive), label "Weak", rule "Lowercase letter" shows checkmark
4. Type "aB"
5. **Expected:** 2 bars filled, label "Fair"
6. Type "aB1"
7. **Expected:** 3 bars filled, label "Good"
8. Type "aB1cdefg" (8+ chars)
9. **Expected:** 4 bars filled (primary color), label "Strong"
10. **Expected:** All 4 rules show checkmarks: "At least 8 characters", "Uppercase letter", "Lowercase letter", "Number"

### TEST-A042: Strength indicator a11y

1. Start typing password
2. **Expected:** Bars container has `aria-hidden="true"` (decorative)
3. **Expected:** Strength label has `id="password-strength"` and input has `aria-describedby="password-strength"`
4. **Expected:** Each rule `<li>` has `aria-label` like "At least 8 characters: met" or "not met"

### TEST-A043: Password mismatch

1. Type "Password1" in new password, "Password2" in confirm
2. Click "Update password"
3. **Expected:** Error "Passwords do not match" with `role="alert"`

### TEST-A044: Weak password rejected

1. Type "abc" in both fields
2. Click "Update password"
3. **Expected:** Validation error from `validatePassword()` shown with `role="alert"`

### TEST-A045: Submit button loading state

1. Fill valid matching passwords, click "Update password"
2. **Expected:** Button shows "Updating..." and is disabled during the request

---

## Category 6: Email Change

### TEST-A050: Email change (happy path)

1. Scroll to "Email address" section
2. **Expected:** Current email displayed as "Current address: user@example.com"
3. Type new email "newemail@test.com"
4. Click "Send confirmation"
5. **Expected:** Form replaced with confirmation message: 'Check your email at **newemail@test.com** to confirm the change.'
6. **Expected:** "Change a different address" link visible to reset the form

### TEST-A051: Invalid email validation

1. Type "not-an-email" in the new email field
2. Click "Send confirmation"
3. **Expected:** Error "Please enter a valid email address" with `role="alert"`

### TEST-A052: Email change loading state

1. Submit valid email
2. **Expected:** Button shows "Sending..." and is disabled during request

### TEST-A053: Return to form after confirmation

1. After successful email change request, click "Change a different address"
2. **Expected:** Form reappears with current email shown and empty input

---

## Category 7: Sessions Management

### TEST-A060: Current session card

1. Scroll to "Active sessions" section
2. **Expected:** Card showing "Current session" title with "Active" badge
3. **Expected:** Description: "This device — signed in now. Signing out other devices will not affect this session."

### TEST-A061: Sign out other devices — confirmation dialog

1. Click "Sign out all other devices"
2. **Expected:** AlertDialog appears with title "Sign out other devices?"
3. **Expected:** Description mentions other sessions will end, current unaffected
4. Click "Cancel"
5. **Expected:** Dialog closes, no action taken

### TEST-A062: Sign out other devices — confirm

1. Click "Sign out all other devices"
2. Click "Sign out" in the AlertDialog
3. **Expected:** Toast "All other sessions have been signed out."
4. **Expected:** Current session remains active (page does not redirect)

### TEST-A063: Sign out loading state

1. During sign-out operation
2. **Expected:** Button shows "Signing out..." and is disabled

---

## Category 8: Account Deactivation

### TEST-A070: Deactivation dialog

1. Scroll to "Danger zone" section
2. **Expected:** Warning text about deactivation (data retained, can be restored)
3. Click "Deactivate account" (destructive button)
4. **Expected:** Dialog opens with title "Deactivate account"
5. **Expected:** Dialog asks to type "DELETE" to confirm
6. **Expected:** "Deactivate account" button in dialog is disabled until "DELETE" is typed

### TEST-A071: Deactivation — wrong confirmation text

1. In the dialog, type "delete" (lowercase)
2. **Expected:** "Deactivate account" button remains disabled (exact match "DELETE" required)

### TEST-A072: Deactivation — cancel resets state

1. Type something in the confirmation input
2. Click "Cancel" or close dialog
3. Reopen dialog
4. **Expected:** Confirmation input is empty, no error shown (state resets on close)

### TEST-A073: Deactivation — success flow

1. Type "DELETE" in the confirmation input
2. Click "Deactivate account"
3. **Expected:** Button shows "Deactivating..." and is disabled
4. **Expected:** After success, toast "Your account has been deactivated."
5. **Expected:** Redirected to `/auth/login?reason=deactivated`
6. **Expected:** User is signed out (session cleared)

---

## Category 9: OAuth Google Button

### TEST-A080: Google OAuth button on login page

1. Navigate to `/auth/login` (or `/auth/sign-up` if button is present there)
2. **Expected:** Button with Google icon (brand colors, `aria-hidden="true"` on SVG) and text "Continue with Google"
3. Click the button
4. **Expected:** Button shows "Redirecting..." and is disabled
5. **Expected:** Browser redirects to Google consent screen

### TEST-A081: OAuth error recovery

1. Simulate OAuth failure (e.g., block network to Google)
2. **Expected:** Toast "Could not connect to the provider. Please try again."
3. **Expected:** Button returns to "Continue with Google" (not stuck on "Redirecting...")
4. **Expected:** Button is clickable again

---

## Category 10: Password Reset Flow (`/auth/update-password`)

### TEST-A090: Skeleton loading state

1. Navigate to `/auth/update-password` (via reset email link)
2. **Expected:** While waiting for PASSWORD_RECOVERY event, skeleton placeholders visible (animated pulse divs)

### TEST-A091: Valid reset link

1. Trigger password reset email from `/auth/forgot-password`
2. Click the link in Inbucket (`http://127.0.0.1:54324`)
3. **Expected:** "Reset Your Password" card with password input and "Save new password" button

### TEST-A092: Submit new password

1. On the reset form, enter valid password (8+ chars, mixed case, number)
2. Click "Save new password"
3. **Expected:** Button shows "Saving..." during request
4. **Expected:** On success, redirected to `/protected`

### TEST-A093: Expired/invalid reset link

1. Navigate directly to `/auth/update-password` without a valid reset token (no PASSWORD_RECOVERY event)
2. **Expected:** "Link Expired" card with message "Your password reset link has expired or is invalid."
3. **Expected:** Button "Request a new reset link" linking to `/auth/forgot-password`

### TEST-A094: Weak password on reset

1. On reset form, enter "abc"
2. Click "Save new password"
3. **Expected:** Validation error from `validatePassword()` shown with `role="alert"`

---

## Category 11: Accessibility

### TEST-A100: Section headings with aria-labelledby

1. Inspect each section on `/account`
2. **Expected:** Each `<section>` has `aria-labelledby` pointing to its `<h2>` id
3. IDs: `profile-heading`, `password-heading`, `email-heading`, `sessions-heading`, `danger-heading`

### TEST-A101: Error messages use role="alert"

1. Trigger validation errors on each form (profile, password, email, deactivation)
2. **Expected:** All error `<p>` elements have `role="alert"` for screen reader announcement

### TEST-A102: aria-describedby on form fields

1. Trigger first name validation error
2. **Expected:** Input has `aria-describedby="first-name-error"` and error has `id="first-name-error"`
3. Trigger last name validation error
4. **Expected:** Input has `aria-describedby="last-name-error"` and error has `id="last-name-error"`

### TEST-A103: Password strength aria

1. Type in new password field
2. **Expected:** Input has `aria-describedby="password-strength"` when password is non-empty
3. **Expected:** Strength bars div has `aria-hidden="true"`
4. **Expected:** Rule checkmarks (decorative) have `aria-hidden="true"`

### TEST-A104: Avatar alt text

1. With avatar image loaded, inspect the `<img>` element
2. **Expected:** `alt="Avatar for {firstName}"` (or email or "user" as fallback)

---

## Category 12: Visual Quality

### TEST-A110: Dark mode consistency

1. Toggle to dark mode
2. Navigate to `/account`
3. **Expected:** All sections use semantic tokens — no hardcoded white backgrounds
4. **Expected:** Initials fallback `div` uses `bg-muted text-foreground`
5. **Expected:** Strength indicator bars use semantic colors (destructive, muted, primary)

### TEST-A111: Responsive layout

1. Resize viewport to mobile (375px width)
2. **Expected:** Account page is readable, forms stack vertically, max-width `max-w-2xl` centers content
3. **Expected:** Avatar and "Upload photo" / "Remove" buttons fit without overflow

---

## Category 13: Regression & Security

### TEST-A120: Password change after profile update

1. Update first name and save
2. In the same session, change password
3. **Expected:** Password change succeeds and session is maintained

### TEST-A121: Profile RPC uses correct user context

1. Update profile while logged in as User A
2. Verify in Supabase Studio that only User A's row was updated
3. **Expected:** RLS prevents writing to another user's profile

### TEST-A122: Avatar storage uses authenticated upload

1. Avatar upload goes through Supabase Storage client SDK (authenticated via session token)
2. **Expected:** No unauthenticated upload possible (RLS on storage bucket)

---

## Expected Values Summary

| Test | Key Expected Value |
|------|--------------------|
| Account page layout | 5 sections with separators, no tabs |
| New user avatar | Initials in plain `<div>`, no Radix flash |
| `"Ana Garcia"` initials | `"AG"` |
| First name only (2+ chars) | First 2 chars uppercased (e.g., `"CA"`) |
| No name, has email | First char of email uppercased |
| No name, no email | `"U"` |
| Accepted image types | jpeg, png, webp, gif (NO svg) |
| Pre-upload size limit | 5 MB (client-side in `profile-form.tsx`) |
| Compression | WebP, max 1 MB, max 1200px via `browser-image-compression` |
| Storage path | `avatars/{userId}/avatar.webp` (upsert) |
| Remove avatar | `avatar_url = null` in DB, file kept in storage |
| Password strength | 4 bars: Weak (1), Fair (2), Good (3), Strong (4) |
| Password rules | 8+ chars, uppercase, lowercase, number |
| Deactivation confirm word | `"DELETE"` (exact, case-sensitive) |
| Deactivation redirect | `/auth/login?reason=deactivated` |
| Sessions sign-out scope | `scope: "others"` — current session unaffected |
| Email change | Confirmation message shown, form hidden until "Change a different address" |
| OAuth error toast | "Could not connect to the provider. Please try again." |
| Reset password expired | "Link Expired" card with link to `/auth/forgot-password` |
| Reset password loading | Skeleton pulse animation |

---

## Known Limitations

- **Deactivation RPC:** RESOLVED 2026-05-08. The `deactivate_my_account` RPC and `DangerZone` UI were removed via migration `20260508130000_drop_deactivate_my_account.sql`. Self-service deactivation is a fork-time decision once GDPR/cascade rules are defined.
- **Image Transforms (Pro-tier only):** Avatar URLs use plain public URLs — no resize/crop transforms in local dev.
- **No current password verification:** Password change does not require the current password (uses `supabase.auth.updateUser` which relies on the active session).
- **Avatar removal is soft:** `removeAvatar()` in `avatars.ts` is a no-op — only the DB reference is cleared, file stays in storage permanently.
