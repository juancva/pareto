/**
 * Shared PII/secret regex patterns for sanitization and scrubbing.
 *
 * Single source of truth for EMAIL_RE, JWT_RE, and UUID_RE, consumed by the
 * unified scrub core (lib/sanitization/scrub.ts) via its sink policies.
 *
 * UUID_RE policy by sink (data, not code — see scrub.ts):
 *   - POSTHOG_POLICY includes UUID_RE: UUIDs in PostHog observability
 *     contexts are redacted because they can be used to reconstruct resource
 *     paths and enumerate entities across users.
 *   - DB_POLICY omits UUID_RE: UUIDs in DB logs are legitimate audit
 *     identifiers (user_id, entity_id, file_id). Redacting them would
 *     break incident investigation by removing the correlation keys.
 *   If your new sink should redact UUIDs, include UUID_RE in its policy's
 *   valuePatterns. If it should preserve them, leave it out.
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
