/**
 * Sanitize a user search query for safe use in UI and RPC calls.
 * Trims whitespace, collapses multiple spaces, and strips characters
 * that could interfere with SQL LIKE/ILIKE or full-text search.
 *
 * Server RPCs should ALSO sanitize via `v_safe_search` or parameterized queries.
 * This is a client-side convenience for cleaner UI display and reduced noise.
 */
export function sanitizeSearchQuery(query: string): string {
  return query
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[%_\\]/g, "");
}
