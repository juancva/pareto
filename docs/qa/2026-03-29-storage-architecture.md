# QA: Storage Architecture (Private Avatars + App-Assets Bucket)

**Date:** 2026-03-29
**Feature:** Private-default avatar bucket with signed URLs, app-assets public bucket
**Commit:** aaf1388, 3ce58fd, 82fe597

## Test Accounts

| Role   | Email           | Password     | Org       |
| ------ | --------------- | ------------ | --------- |
| Admin  | admin@test.com  | Password123! | Northwind |
| Owner  | owner@test.com  | Password123! | Acme      |
| Member | member@test.com | Password123! | Northwind |

## Prerequisites

- [ ] Dev server running: `pnpm dev` at http://localhost:3000
- [ ] DB reset with latest migrations: `pnpm supabase:reset` (18 migrations pass)
- [ ] Prepare test images: one JPEG (<5MB), one PNG (<5MB), one file >5MB, one non-image file (.txt renamed to .jpg)

---

## 1. Avatar Upload (Happy Path)

### TC-01: Upload avatar as standard user

**Role:** owner@test.com
**Route:** http://localhost:3000/account

- [ ] Log in as owner@test.com
- [ ] Navigate to /account
- [ ] Profile section shows initials fallback (no avatar yet)
- [ ] Click "Upload photo"
- [ ] Select a JPEG image (<5MB)
- [ ] Verify: "Uploading..." spinner appears on button
- [ ] Verify: "Avatar updated." toast appears
- [ ] Verify: Avatar image displays immediately (not initials)
- [ ] Refresh the page (Ctrl+R)
- [ ] Verify: Avatar still displays after refresh (server-side signed URL works)

### TC-02: Replace existing avatar

**Role:** owner@test.com (after TC-01)

- [ ] On /account, avatar from TC-01 is visible
- [ ] Click "Upload photo" and select a different image (PNG)
- [ ] Verify: New avatar replaces the old one immediately
- [ ] Verify: "Avatar updated." toast appears

### TC-03: Remove avatar

**Role:** owner@test.com (after TC-02)

- [ ] On /account, "Remove" button is visible next to "Upload photo"
- [ ] Click "Remove"
- [ ] Verify: "Avatar removed." toast appears
- [ ] Verify: Avatar reverts to initials fallback immediately
- [ ] Refresh the page
- [ ] Verify: Initials still shown (avatar_url cleared in DB)

### TC-04: Upload avatar as admin

**Role:** admin@test.com

- [ ] Log in as admin@test.com, navigate to /account
- [ ] Upload a JPEG image
- [ ] Verify: Same flow works for admin role
- [ ] Verify: Avatar displays correctly

---

## 2. Avatar Validation (Edge Cases)

### TC-05: File too large (>5MB)

**Role:** owner@test.com

- [ ] Click "Upload photo" and select a file larger than 5MB
- [ ] Verify: Error message "File must be smaller than 5 MB." appears
- [ ] Verify: No upload spinner, no toast, avatar unchanged

### TC-06: Invalid file type (non-image)

**Role:** owner@test.com

- [ ] Rename a .txt file to .jpg
- [ ] Click "Upload photo" and select the renamed file
- [ ] Verify: Error message "Failed to upload avatar. Please try again." appears
- [ ] Verify: Magic bytes validation rejects the file (not just MIME type check)

### TC-07: Upload accepted formats

**Role:** owner@test.com

- [ ] Upload JPEG: should succeed
- [ ] Upload PNG: should succeed
- [ ] Upload WebP: should succeed
- [ ] Upload GIF: should succeed
- [ ] Each upload replaces the previous avatar

---

## 3. Signed URL Behavior

### TC-08: Signed URL expiry on long-open tab

**Role:** owner@test.com (with avatar uploaded)

- [ ] Navigate to /account, avatar displays
- [ ] Leave the tab open for 6+ minutes (signed URL has 300s/5min expiry)
- [ ] Observe the avatar area
- [ ] **Expected:** Avatar gracefully falls back to initials (Radix AvatarFallback handles broken images)
- [ ] **NOT expected:** Broken image icon
- [ ] Refresh the page: avatar should reappear (fresh signed URL from server)

### TC-09: Unauthenticated access to avatar URL

**Severity:** Critical (security)

- [ ] While logged in, right-click the avatar image and copy the image URL
- [ ] Open a new incognito/private browser window (no auth)
- [ ] Paste the avatar URL
- [ ] **Expected:** 400 or 403 error (private bucket, signed URL requires auth context)
- [ ] **NOT expected:** Avatar image loads (that would mean the bucket is still public)

### TC-10: Direct storage URL without signed token

**Severity:** Critical (security)

- [ ] Construct URL: `{SUPABASE_URL}/storage/v1/object/public/avatars/{user_id}/avatar.webp`
- [ ] Open in any browser
- [ ] **Expected:** 400 error (bucket is no longer public, "public" path doesn't work)

---

## 4. App-Assets Bucket (RLS Verification)

### TC-11: Admin can upload to app-assets

**Role:** admin@test.com
**Method:** Supabase Studio or API

- [ ] Open Supabase Studio: http://127.0.0.1:54323
- [ ] Navigate to Storage > app-assets bucket
- [ ] Upload a small image (logo.png)
- [ ] **Expected:** Upload succeeds (admin has INSERT permission)

### TC-12: Standard user cannot upload to app-assets

**Role:** owner@test.com
**Method:** Supabase Studio or API

- [ ] Log in to Supabase Studio as owner@test.com (or use RPC)
- [ ] Attempt to upload to app-assets bucket
- [ ] **Expected:** Permission denied (only admins can write)

### TC-13: Anyone can read app-assets (public bucket)

**Method:** Direct URL

- [ ] After TC-11, get the public URL of the uploaded logo
- [ ] Open in incognito browser (no auth)
- [ ] **Expected:** Image loads (public bucket, SELECT for everyone)

---

## 5. Data Migration Verification

### TC-14: Existing avatar_url values migrated to paths

- [ ] Run: `docker exec supabase_db_blueprint psql -U postgres -d postgres -c "SELECT id, avatar_url FROM public.profiles WHERE avatar_url IS NOT NULL"`
- [ ] **Expected:** avatar_url values are relative paths (e.g., `uuid/avatar.webp`), NOT full URLs starting with `http`
- [ ] Run: `docker exec supabase_db_blueprint psql -U postgres -d postgres -c "SELECT count(*) FROM public.profiles WHERE avatar_url LIKE 'http%'"`
- [ ] **Expected:** count = 0 (no un-migrated URLs remain)

### TC-15: Bucket configuration verified

- [ ] Run: `docker exec supabase_db_blueprint psql -U postgres -d postgres -c "SELECT id, public FROM storage.buckets ORDER BY id"`
- [ ] **Expected:**
  - `app-assets` | `t` (public)
  - `avatars` | `f` (private)

### TC-16: RLS policies correct

- [ ] Run: `docker exec supabase_db_blueprint psql -U postgres -d postgres -c "SELECT policyname, cmd FROM pg_policies WHERE tablename = 'objects' AND schemaname = 'storage' ORDER BY policyname"`
- [ ] **Expected:** 8 policies total:
  - Admins can delete app assets (DELETE)
  - Admins can update app assets (UPDATE)
  - Admins can upload app assets (INSERT)
  - Anyone can view app assets (SELECT)
  - Authenticated users can view avatars (SELECT)
  - User can delete own avatar (DELETE)
  - User can update own avatar (UPDATE)
  - User can upload own avatar (INSERT)

---

## 6. Cross-User Isolation

### TC-17: User A cannot see User B's avatar via path manipulation

**Severity:** Critical (security)

- [ ] Upload avatar as owner@test.com (User A)
- [ ] Log in as member@test.com (User B)
- [ ] Navigate to /account
- [ ] User B sees their OWN avatar (or initials), not User A's
- [ ] User B cannot construct a signed URL for User A's path (RLS restricts to authenticated, but SELECT is open to all authenticated users by design)

### TC-18: User A cannot upload to User B's path

**Severity:** Critical (security)

- [ ] This is enforced by RLS (INSERT requires foldername = auth.uid())
- [ ] Attempting `supabase.storage.from('avatars').upload('other-user-id/avatar.webp', file)` as owner@test.com should fail
- [ ] Verify via Supabase Studio or API call

---

## 7. Regression Checks

### TC-19: Profile form still saves name changes

**Role:** owner@test.com

- [ ] Navigate to /account
- [ ] Change first name and last name
- [ ] Click "Save changes"
- [ ] Verify: "Profile updated." toast
- [ ] Refresh: names persisted

### TC-20: Password change still works

**Role:** owner@test.com

- [ ] Navigate to /account > Password section
- [ ] Change password (current: Password123!, new: NewPassword123!)
- [ ] Verify: success toast
- [ ] Log out, log back in with new password
- [ ] Reset password back to Password123! for future tests

---

## Severity Guide

| Level            | Examples                                                                               |
| ---------------- | -------------------------------------------------------------------------------------- |
| **Critical**     | Avatar loads without auth (security), data loss on upload, wrong user's avatar shown   |
| **Should-fix**   | Broken image icon instead of initials fallback, upload succeeds but no visual feedback |
| **Nice-to-have** | Slight delay before avatar appears, toast wording could be clearer                     |

---

## Self-Review

- **Roles covered:** admin, owner, member, unauthenticated
- **Routes covered:** /account, /login, direct storage URLs
- **Confidence:** 9/10
- **Known gaps:** Cannot test Supabase Image Transformations locally (Pro Plan only). Cannot test custom domain URL migration (no custom domain in local dev).
