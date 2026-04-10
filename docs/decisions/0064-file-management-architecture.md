# ADR-0048: File Management Architecture

**Status:** Accepted
**Date:** 2026-03-30
**Deciders:** JC
**Context:** Phase 14 (File Management)

## Context

Blueprint needs a generic, reusable file upload system for all fork types (SaaS, marketplace, admin tools, etc.). Key constraints: Supabase Storage `move()` and `copy()` are intra-bucket only; direct SDK uploads bypass server-side validation; avatars use a legacy direct-upload pattern that should not be replicated.

## Decisions

### 1. Single bucket with `is_confirmed` flag (not two-bucket move)

Supabase `move()` and `copy()` only work within the same bucket. A two-bucket pattern (temp -> files) would require download + re-upload, doubling bandwidth and latency. Instead, all files go to the `files` bucket with `is_confirmed` tracking in the `user_files` table. Orphan cleanup via optional pg_cron (documented, not shipped).

### 2. Signed upload URLs via Server Actions (not direct SDK upload)

Server Actions validate auth, MIME type, and file size before generating a signed upload URL. The client uploads with the token only. This provides server-side validation without proxying the actual file bytes. The avatar pattern (direct `supabase.storage.from().upload()`) is a legacy exception; all new upload flows use signed URLs.

### 3. Composable UI: react-dropzone + custom hook (not Supabase UI Dropzone)

Supabase UI Dropzone ships with its own upload hook tightly coupled to direct SDK uploads. Our `useFileUpload` hook uses signed URLs (Decision 2). Instead of modifying pre-built code, we compose `react-dropzone` (already a dependency) for the drag-and-drop UI with our custom hook for the upload logic. Clean separation of concerns.

### 4. Two-layer image optimization

Client-side: `browser-image-compression` converts images to WebP (max 1MB, max 1920px) before upload. Server-side: Supabase Image Transformations (Pro Plan, documented as upgrade path). No custom server-side pipeline in boilerplate.

### 5. Frontend limit vs infra limit

Bucket infra limit: 50MB (for future TUS large file support). Frontend constant: 10MB (configurable via `FILE_UPLOAD_MAX_SIZE_BYTES`). TUS documented as upgrade path but not included in boilerplate.

## Consequences

- All new file upload features use `createUploadUrl` Server Action + `useFileUpload` hook + `FileUpload` component
- Avatar upload remains as-is (legacy exception, works correctly)
- Orphan cleanup is an extension point, not a default feature
- Forks can adjust `FILE_UPLOAD_MAX_SIZE_BYTES` and `FILE_UPLOAD_MIME_TYPES` in `lib/storage/constants.ts`

## Related

- ADR-0033: Private-by-default storage, entity-based naming
- `docs/database/supabase-foundation.md` Section 9
