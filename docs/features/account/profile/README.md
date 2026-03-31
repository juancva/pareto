---
TITLE: User Profile
AI_CONTEXT: Load when working on the Profile tab of the account page — avatar upload, name fields, or the account deactivation danger zone.
DEPENDENCIES:
  - ../README.md
  - fields.md
TECH:
  - nextjs
  - supabase
STATUS: implemented
---

# User Profile

The Profile tab renders two sections separated by a `<Separator />`:

1. **Personal information** (`ProfileForm`) — avatar upload and first/last name fields.
2. **Danger zone** (`DangerZone`) — account deactivation with typed confirmation.

## ProfileForm

**Component:** `components/account/profile-form.tsx`

Receives `initialFirstName`, `initialLastName`, `avatarUrl`, `email`, and `userId` from the server-rendered page.

### Avatar upload

- Triggered by a hidden `<input type="file">` (JPEG, PNG, WebP, GIF; max 5 MB).
- Uploading calls `uploadAvatar(file, userId)` then `updateProfile.mutateAsync({ avatarUrl: path })` and `getClientSignedUrl(path)` in parallel.
- The avatar updates immediately (optimistic local state) without requiring a full page reload.
- Removing an avatar calls `updateProfile.mutateAsync({ avatarUrl: null })` — the file is kept in storage, only the profile reference is cleared.
- Errors surface inline below the avatar section via a `role="alert"` paragraph.

### Name fields

- First name and last name are controlled inputs with Zod validation (min 2, max 100 chars each).
- Saving submits only `firstName` / `lastName`. Avatar URL is updated separately via the upload handler (the hook treats `undefined` as "keep existing" and `null` as "clear to NULL").
- Save button is right-aligned via `flex justify-end`.

## DangerZone

**Component:** `components/account/danger-zone.tsx`

Rendered inside a `<Card className="border-destructive">` with `CardHeader` + `CardContent`.

- Trigger button: `<Button variant="destructive">Deactivate account</Button>`.
- Dialog: user must type the exact word `DELETE` into a text input before the confirm button enables.
- **Backend status:** the `handleDeactivate` function is stubbed. The RPC call (`supabase.rpc('deactivate_my_account')`) is a TODO (task 1C-2). The dialog currently returns an error message: "Account deactivation is not yet available."
- Data retention note: deactivation prevents sign-in but retains all data (user can contact support to restore).
