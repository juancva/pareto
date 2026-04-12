---
TITLE: Profile Fields
AI_CONTEXT: Load when querying or updating the profiles table, or when understanding what data the account profile form reads and writes.
DEPENDENCIES:
  - ../README.md
TECH:
  - nextjs
  - supabase
STATUS: implemented
---

# Profile Fields

The `ProfileForm` reads from and writes to the `profiles` table via the `useUpdateProfile` mutation hook.

## Fields used by the account profile tab

| Field        | Type           | Source           | Notes                                                                                                                           |
| ------------ | -------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `first_name` | `text`         | `profiles` table | Min 2, max 100 chars (enforced client-side by Zod)                                                                              |
| `last_name`  | `text`         | `profiles` table | Min 2, max 100 chars (enforced client-side by Zod)                                                                              |
| `avatar_url` | `text \| null` | `profiles` table | Stores the Supabase Storage path (not a signed URL). Signed URL is resolved client-side via `getClientSignedUrl()` for display. |

## Update behavior

- `first_name` and `last_name` are updated together via a single `updateProfile.mutateAsync({ firstName, lastName })` call.
- `avatar_url` is updated separately on avatar upload/removal. The hook maps `avatarUrl` (camelCase prop) to `avatar_url` (snake_case column).
- Passing `undefined` for a field keeps the existing value. Passing `null` explicitly clears it to `NULL`.

## Email

The user's email lives in `auth.users`, not in `profiles`. It is passed as a read-only prop to `ProfileForm` (used only to display the fallback avatar initials) and is edited separately via `EmailChangeForm` in the Security tab.
