# ADR-0120: Form Field Persistence Model — Stage File/Avatar Edits Until Save

**Status:** Accepted  
**Date:** 2026-05-31  
**Deciders:** Juan Camilo Vásquez  

## Context

Three forms in the codebase shared `AvatarUploader` but applied inconsistent persistence models:

| Form | Avatar persistence | Text field persistence |
|---|---|---|
| `ProfileForm` | Immediate (Storage upload + DB write on select/remove) | Staged until "Save changes" |
| `EditUserDialog` | DB write staged; Storage bytes uploaded eager | Staged until "Save changes" |
| `AppearanceSettings` | N/A | Immediate (theme toggle, no Save button) |

This created a UX inconsistency: uploading a profile photo in `ProfileForm` persisted it before
the user clicked "Save changes". If the user cancelled without saving (e.g., closed the tab,
refreshed), the avatar was already changed on their account. Worse: because the storage path is
stable (`${userId}/avatar.webp` with `upsert: true`), selecting a new photo overwrote the existing
storage object immediately, with no way to undo without a second save.

Additionally, text fields (firstName, lastName) and avatar changes in `ProfileForm` had different
persistence semantics within the SAME form — an inconsistency invisible to the user but confusing
to maintain.

## Decision

**All edits inside a form with a Save button are staged in local state and persisted ONLY on
`onSubmit`.** This applies to ALL field types, including file/avatar inputs.

For file inputs specifically:
- The **bytes-to-Storage upload** is deferred to `onSubmit` (not just the DB write).
- The component (`AvatarUploader`) performs client-side validation (size, MIME) and generates a
  local object URL preview immediately so the UI responds instantly.
- The parent form holds the staged `File` and uploads it atomically with the text fields on Save.

**Exception:** Preference toggles with no Save button (e.g., theme in `AppearanceSettings`) MAY
persist immediately on `onChange`. This is an intentional exception for controls where instant
feedback is expected and the operation is reversible by design (theme switch is a toggle, not a
data mutation with downstream effects).

## Consequences

**Positive:**
- Avatar changes are transactional with name changes: both save atomically or neither does.
- Cancelling without saving leaves the server state untouched (no orphaned storage overwrites).
- `AvatarUploader` is simpler: no upload logic, no toast, no `userId` needed for upload.
- Consistent dirty-state model: Save enabled only when something changed.
- Forks inherit the convention via `form-patterns.md` + this ADR.

**Negative:**
- Users must click Save to persist avatar changes (breaking from previous immediate-persist UX).
- If the upload fails during Save, the form shows a submit error and the user must retry Save;
  partial save is prevented (text fields do NOT save if avatar upload fails).

**Neutral:**
- `AvatarUploader`'s props change from `onAvatarChange(url | null)` to `onFileStaged(file)` +
  `onAvatarRemoved()`. Both callers (`ProfileForm`, `EditUserDialog`) are updated in the same commit.
- Storage bytes are still uploaded exactly once per save (not deferred to "after save" — the upload
  is part of the save transaction from the user's perspective).

## Related

- `agent-os/standards/frontend/form-patterns.md` §"Field persistence model" (the enforcing standard)
- `agent-os/standards/supabase/storage-and-images.md` (stable-path avatar pattern)
- ADR-0064: `file-management-architecture` (upload architecture; this ADR governs WHEN not HOW)
- `packages/hooks/src/use-server-synced-field.ts` (dirty-flag pattern for text fields)
