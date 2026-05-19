/**
 * Canonical pagination envelope shapes returned by paginated RPCs.
 * Standard: agent-os/standards/supabase/response-envelope.md
 * Use in list-read hooks; do NOT use for write RPCs (those return the raw row).
 */

/**
 * Offset-paginated list response. Use for bounded admin tables where the user
 * navigates by page numbers and wants "Page X of Y" controls.
 *
 * Backed by the `count_strategies` patterns in:
 * agent-os/standards/database/count-strategies.md
 */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

/**
 * Cursor-paginated list response. Use for unbounded feeds (audit logs,
 * notifications, infinite scroll) keyed on (created_at DESC, id DESC).
 *
 * Backed by: agent-os/standards/database/cursor-pagination.md
 */
export interface CursorResponse<T> {
  data: T[];
  has_more: boolean;
  next_cursor: string | null;
}
