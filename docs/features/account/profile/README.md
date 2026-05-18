---
TITLE: User Profile
AI_CONTEXT: Load when working on the Profile tab of the account page (avatar upload, name fields).
DEPENDENCIES:
  - ../README.md
  - fields.md
TECH:
  - nextjs
  - supabase
STATUS: implemented
---

# User Profile

The Profile tab renders a single section: personal information (`ProfileForm`) with avatar upload and first/last name fields.

## ProfileForm

**Component:** `components/account/profile-form.tsx`

Receives `initialFirstName`, `initialLastName`, `avatarUrl`, `email`, and `userId` from the server-rendered page.

### Avatar upload

- Triggered by a hidden `<input type="file">` (JPEG, PNG, WebP, GIF; max 5 MB).
- Uploading calls `uploadAvatar(file, userId)` then `updateProfile.mutateAsync({ avatarUrl: path })` and `getClientSignedUrl(path)` in parallel.
- The avatar updates immediately (optimistic local state) without requiring a full page reload.
- Removing an avatar calls `updateProfile.mutateAsync({ avatarUrl: null })`. The file is kept in storage; only the profile reference is cleared.
- Errors surface inline below the avatar section via a `role="alert"` paragraph.

### Name fields

- First name and last name are controlled inputs with Zod validation (min 2, max 100 chars each).
- Saving submits only `firstName` / `lastName`. Avatar URL is updated separately via the upload handler (the hook treats `undefined` as "keep existing" and `null` as "clear to NULL").
- Save button is right-aligned via `flex justify-end`.

## Removed: Danger zone

Account deactivation UI (`DangerZone`) and the `deactivate_my_account` RPC were removed on 2026-05-08 (migration `20260508130000_drop_deactivate_my_account.sql`). Reintroduce as a fork-time decision once GDPR/cascade rules are defined.
