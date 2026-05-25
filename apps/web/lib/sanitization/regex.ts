/**
 * Shared PII/secret regex patterns for sanitization and scrubbing.
 *
 * Single source of truth for EMAIL_RE, JWT_RE, and UUID_RE used by:
 *   - lib/logging/sanitizer.ts  (DB log field-level scrubbing)
 *   - lib/observability/scrub.ts (PostHog context scrubbing)
 *
 * UUID_RE policy by consumer:
 *   - scrub.ts IMPORTS and uses UUID_RE: UUIDs in PostHog observability
 *     contexts are redacted because they can be used to reconstruct resource
 *     paths and enumerate entities across users.
 *   - sanitizer.ts does NOT import UUID_RE: UUIDs in DB logs are legitimate
 *     audit identifiers (user_id, entity_id, file_id). Redacting them would
 *     break incident investigation by removing the correlation keys.
 *   If your consumer should redact UUIDs, import UUID_RE explicitly. If it
 *   should preserve them, do not import it.
 */

/** Email address pattern (local@domain). Global flag: use with String.replace(). */
export const EMAIL_RE = /[\w.+\-]+@[\w-]+\.[\w.-]+/g;

/**
 * JWT pattern: three base64url segments separated by dots; min ~50 chars.
 * Matches the eyJ... header that all JWTs start with.
 * Global flag: use with String.replace().
 */
export const JWT_RE = /\beyJ[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+\b/g;

/**
 * UUID v4 pattern (all variants).
 * Global flag: use with String.replace().
 *
 * Import only when your consumer should redact UUIDs (e.g. observability).
 * Do NOT import in DB logging contexts where UUIDs are audit identifiers.
 */
export const UUID_RE =
  /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g;
