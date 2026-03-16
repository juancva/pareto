# Blueprint QA Test Plan — Avatar & Profile Management (Phase 1C)

> Status: **Pre-implementation** — created before Phase 1C is built. Use as spec reference for the implementing agent and as the QA checklist once shipped.
> Target: `claude --chrome` (AI-executable) or human tester
> Dev server: `http://localhost:3000`
> Supabase Studio: `http://127.0.0.1:54323`

## Scope

Account page (`/account`): profile info (name, email), avatar upload/remove, password change. Covers the gotchas discovered in medprosshare production and adapted for Next.js 16 (App Router, Server Components, Route Handlers).

---

## Category 1: Prerequisites

### TEST-A001: Local stack is running

1. Navigate to `http://localhost:3000/account` (logged in)
2. **Expected:** Account page loads
3. Navigate to `http://127.0.0.1:54323/storage` in Supabase Studio
4. **Expected:** `avatars` bucket is visible and set to **Public**
5. If bucket is missing: run `pnpm supabase:reset` to apply migrations

---

## Category 2: Happy Path — Profile & Avatar

### TEST-A010: Update display name

1. Login and navigate to `/account`
2. Update first name and last name fields
3. Click "Save" (or equivalent)
4. **Expected:** Success feedback (toast or inline message)
5. Hard-refresh the page
6. **Expected:** Updated name is still showing (persisted in DB, not just local state)

### TEST-A011: Upload avatar — new user (no previous avatar)

1. Use a freshly confirmed account with no avatar
2. Navigate to `/account`
3. **Expected:** Avatar area shows initials (no white flash, no broken image icon)
4. Click the avatar upload area, select a JPEG/PNG file under 1MB
5. **Expected:** Upload progress indicator or loading state
6. **Expected:** Avatar image appears after upload (no page refresh needed)
7. Open Supabase Studio → Storage → `avatars` bucket
8. **Expected:** File exists at path `avatars/{user_id}/{timestamp}.{ext}`
9. Open the `profiles` table in Studio
10. **Expected:** `avatar_url` column is set for this user

### TEST-A012: Replace existing avatar

1. User already has an avatar from TEST-A011
2. Upload a different image file
3. **Expected:** New avatar appears immediately
4. Check Supabase Storage
5. **Expected:** Old file is still present (not deleted — history preserved)
6. **Expected:** `profiles.avatar_url` points to the new file

### TEST-A013: Remove avatar (revert to initials)

1. User has an existing avatar
2. Click "Remove avatar" (or equivalent action)
3. **Expected:** Avatar area immediately shows initials — no flash, no broken image
4. Check `profiles` table: `avatar_url` is `null`
5. Check Storage: original file is still present (soft removal — only `avatar_url` nulled)

---

## Category 3: Edge Cases — Initials Fallback

### TEST-A020: Avatar null — user with first + last name

1. Logged-in user has `first_name: "Ana"`, `last_name: "García"`, no avatar
2. **Expected:** Avatar shows `"AG"` (uppercase, both initials)
3. **Expected:** No white flash visible between component mount and initials display (Radix Avatar bypass)

### TEST-A021: Avatar null — user with first name only

1. User has `first_name: "Carlos"`, `last_name: null`, no avatar
2. **Expected:** Avatar shows `"CA"` (first two chars of first name)

### TEST-A022: Avatar null — user with neither name (email only)

1. User has `first_name: null`, `last_name: null`, `email: "user@test.com"`, no avatar
2. **Expected:** Avatar shows `"U"` (first char of email, uppercased)

### TEST-A023: Initials with leading/trailing spaces

1. User has `first_name: "  Bob  "` (with spaces), `last_name: "  Smith  "`
2. **Expected:** Avatar shows `"BS"` — spaces are trimmed before computing initials

### TEST-A024: Avatar null — completely empty profile

1. User has all name fields null and email is also null (edge case in DB)
2. **Expected:** Avatar shows `"U"` — the final fallback, no crash

---

## Category 4: Edge Cases — File Upload

### TEST-A030: Upload SVG file

1. Select an `.svg` file for avatar upload
2. **Expected:** SVG is accepted and uploaded without compression (vectors must not be run through WebP compression)
3. **Expected:** Avatar displays the SVG image correctly

### TEST-A031: Upload non-image file (security check)

1. Try to upload a `.pdf` or `.txt` file via the avatar input
2. **Expected:** File rejected with a clear error message before upload
3. **Expected:** No request sent to storage (client-side MIME validation)

### TEST-A032: Upload file exceeding size limit

1. Try to upload an image > 5MB (or whatever the configured limit is)
2. **Expected:** Error message: "File too large. Maximum size is X MB."
3. **Expected:** Upload does not proceed

### TEST-A033: File object persists through form navigation

1. On the account page, select a new avatar file (do NOT submit yet)
2. Navigate to another section of the account page (e.g., click into the password change section and back)
3. Submit the form / save the avatar
4. **Expected:** The originally selected file is still attached and uploads correctly (not lost due to re-render)

---

## Category 5: Multi-tab & Realtime

### TEST-A040: Avatar update reflects in other tabs

1. Open `/account` in Tab A and Tab B (both logged in as the same user)
2. Upload a new avatar in Tab A
3. Switch to Tab B without refreshing
4. **Expected:** Avatar in Tab B updates automatically (via Realtime subscription or React Query invalidation)

### TEST-A041: Name update reflects across tabs

1. Open two tabs with the account page
2. Update first name in Tab A and save
3. Switch to Tab B
4. **Expected:** Updated name visible in Tab B (or re-fetched on next focus/visit)

---

## Category 6: Visual Quality

### TEST-A050: Avatar loading skeleton

1. Throttle network in DevTools (Slow 3G)
2. Navigate to `/account`
3. **Expected:** Skeleton or placeholder visible while avatar loads — no layout shift
4. **Expected:** Avatar image fades in or snaps in without layout jump

### TEST-A051: Upload error toast

1. Disconnect from network (DevTools → Offline mode)
2. Try to upload an avatar
3. **Expected:** User-friendly error toast: "Upload failed. Please check your connection." (NOT a raw Supabase error)
4. **Expected:** Form is still interactive after the error (not stuck in loading)

### TEST-A052: Dark mode consistency

1. Toggle to dark mode
2. Navigate to `/account`
3. **Expected:** Avatar area, forms, and buttons all use semantic tokens (no hardcoded white backgrounds)
4. **Expected:** Initials fallback `div` respects dark mode colors

---

## Category 7: Regression

### TEST-A060: Password change still works after profile update

1. Update first name and save
2. In the same session, change password
3. **Expected:** Password change succeeds and session is maintained

### TEST-A061: Profile RPC uses correct user context

1. Try to update profile while logged in as User A
2. Verify in Supabase Studio that only User A's row was updated (no cross-user writes possible)
3. **Expected:** RLS prevents writing to another user's profile

### TEST-A062: Avatar upload Route Handler requires authentication

1. With no active session (incognito), attempt a direct POST to the avatar upload Route Handler
2. **Expected:** 401 Unauthorized response — no file written to storage

---

## Expected Values Summary

| Test | Key Expected Value |
|------|--------------------|
| New user avatar | Initials shown immediately, no flash |
| `"Ana García"` initials | `"AG"` |
| First name only | First 2 chars uppercased |
| No name at all | `"U"` |
| Upload JPEG | Compressed to WebP ≤ 1MB before storage |
| Upload SVG | No compression, stored as-is |
| Upload non-image | Rejected client-side before upload |
| Remove avatar | `avatar_url = null`, file still in Storage |
| Replace avatar | Old file kept, new URL in `avatar_url` |
| Upload after form navigation | File still attached (not lost in re-render) |
| Upload while offline | User-friendly error toast, form remains interactive |
| Unauthenticated upload attempt | 401 from Route Handler |

---

## Known Pre-implementation Constraints

- **Image Transforms (Pro-tier only):** If `NEXT_PUBLIC_SUPABASE_IMAGE_TRANSFORMS` is not `true`, all avatar URLs use the plain public URL — do not test resize/crop transforms in local dev.
- **Realtime in local dev:** Realtime (`postgres_changes`) works in local dev via Docker — TEST-A040 should be executable locally.
- **File size limit:** Defined in the Route Handler. Check `lib/storage/avatars.ts` for the exact value before running TEST-A032.
