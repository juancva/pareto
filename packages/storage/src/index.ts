/**
 * @repo/storage: cross-platform storage adapters with two intentional shapes.
 *
 * ┌─────────────────────────┬──────────────────────────────────────────────────┐
 * │ uploadAvatar            │ uploadFile / linkFile / deleteFile                │
 * ├─────────────────────────┼──────────────────────────────────────────────────┤
 * │ Direct Supabase Storage │ Edge Function chain (create-upload-url →           │
 * │ SDK call                │ confirm-file → delete-file)                        │
 * ├─────────────────────────┼──────────────────────────────────────────────────┤
 * │ RLS only                │ RLS + entity_type allowlist + 20/min rate limit + │
 * │                         │ user_files tracking row + audit log entry          │
 * ├─────────────────────────┼──────────────────────────────────────────────────┤
 * │ Hot-path latency        │ +200-500ms cold-start                              │
 * ├─────────────────────────┼──────────────────────────────────────────────────┤
 * │ Use for: user-owned     │ Use for: entity-linked content (invoices,         │
 * │ single-file content     │ documents, attachments). Anything that needs      │
 * │ (avatars, profile pics) │ server-side validation, audit, or rate limit.     │
 * └─────────────────────────┴──────────────────────────────────────────────────┘
 *
 * The asymmetry is intentional, not oversight. Default to uploadAvatar for
 * user-owned content (RLS handles the security boundary, no cold-start tax).
 * Default to uploadFile for content with cross-entity references or
 * compliance-grade audit needs. Forks needing uniform EF-only model for all
 * uploads (fintech/HIPAA) can replace uploadAvatar's body to call the same
 * EF chain; the interface stays stable. See ADR-0090.
 */

export { uploadAvatar, getPublicAvatarUrl } from "./avatar";
export { uploadFile, linkFile, deleteFile } from "./file";
export type { FileUploadResult, UploadFileOptions } from "./file";
export {
  VALIDATION_ERROR_PREFIXES,
  UPLOAD_USER_FACING_MESSAGES,
  getUploadErrorMessage,
} from "./errors";
