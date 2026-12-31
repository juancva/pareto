import type { PaginationState } from "@tanstack/react-table";

export function localPage<Row>(rows: Row[], { pageIndex, pageSize }: PaginationState) {
  const pageCount = Math.ceil(rows.length / pageSize);
  const existing = Math.min(pageIndex, Math.max(0, pageCount - 1));
  return {
    data: rows.slice(existing * pageSize, (existing + 1) * pageSize),
    pageCount,
    totalCount: rows.length,
    pagination: { pageIndex: existing, pageSize },
  };
}
