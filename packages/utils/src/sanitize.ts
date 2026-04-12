/**
 * Sanitize a user search query for safe use in UI and RPC calls.
 * Trims whitespace, collapses multiple spaces, and strips characters
 * that could interfere with SQL LIKE/ILIKE or full-text search.
 *
 * Server RPCs should ALSO sanitize via `v_safe_search` or parameterized queries.
 * This is a client-side convenience for cleaner UI display and reduced noise.
 */
export function sanitizeSearchQuery(query: string): string {
  return query.trim().replace(/\s+/g, " ").replace(/[%\\]/g, "\\$&").replace(/_/g, "\\_");
}

/**
 * Sanitize a filename for safe storage.
 * Strips path traversal, control characters, and OS-reserved names.
 * Preserves the extension. Returns "file" if nothing remains.
 */
export function sanitizeFilename(name: string): string {
  // Decode URL-encoded characters first to catch %2F, %2E%2E, etc.
  let clean = name;
  try {
    clean = decodeURIComponent(clean);
  } catch {
    // malformed encoding: proceed with raw string
  }
  // Strip path separators and traversal
  clean = clean.replace(/[/\\]/g, "").replace(/\.\./g, "");
  // Strip control characters and OS-problematic chars
  clean = clean.replace(/[\x00-\x1f<>:"|?*]/g, "");
  // Collapse whitespace, trim dots/spaces from edges (Windows restriction)
  clean = clean
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "");
  // Guard against empty result
  if (!clean) return "file";
  // Guard against Windows reserved names (CON, PRN, AUX, NUL, COM1-9, LPT1-9)
  const base = clean.replace(/\.[^.]*$/, "");
  if (/^(CON|PRN|AUX|NUL|COM\d|LPT\d)$/i.test(base)) {
    clean = `_${clean}`;
  }
  // Truncate to 255 chars (filesystem limit)
  if (clean.length > 255) {
    const extMatch = clean.match(/\.[^.]{1,10}$/);
    const ext = extMatch ? extMatch[0] : "";
    clean = clean.slice(0, 255 - ext.length) + ext;
  }
  return clean;
}
