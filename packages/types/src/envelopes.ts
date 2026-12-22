export interface PaginatedOffsetEnvelope<T> {
  data: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface PaginatedCursorEnvelope<T> {
  data: T[];
  has_more: boolean;
  next_cursor: string | null;
}
