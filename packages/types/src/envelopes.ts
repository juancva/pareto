/** Offset-pagination envelope returned by RPCs that support paged queries. */
export interface PaginatedOffsetEnvelope<T> {
  data: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

/** Cursor-pagination envelope returned by RPCs that support keyset queries. */
export interface PaginatedCursorEnvelope<T> {
  data: T[];
  has_more: boolean;
  next_cursor: string | null;
}
