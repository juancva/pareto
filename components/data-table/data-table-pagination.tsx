/**
 * Offset pagination bar for `DataTable`.
 *
 * **Numbered rail:** `getOffsetPaginationItems` drives Prev | page buttons (+ ellipsis when needed) | Next
 * at all breakpoints. `pageCount === 0` (e.g. empty RPC): no page buttons. `pageCount === 1`: one active
 * "1" chip. **Current page click:** no-op (shadcn-style; avoids redundant server/URL updates).
 * Visual hierarchy: `frontend/admin-ui-patterns` (pagination).
 *
 * **Total label:** compact by default (`1 result`, `42 results`). Full "Showing X to Y of Z" copy is
 * kept behind a flag; search **`BLUEPRINT_PAGINATION_RANGE_COPY`** to restore.
 */
"use client";

import { type Table } from "@tanstack/react-table";

import {
  RowsPerPageSelect,
  TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS,
  TablePaginationOffsetPageItems,
  TablePaginationShell,
  TablePaginationSummaryText,
} from "@/components/data-table/table-pagination-shared";
import {
  PaginationContent,
  PaginationItem,
  PaginationNextButton,
  PaginationPreviousButton,
} from "@/components/ui/pagination";
import { getOffsetPaginationItems } from "@/lib/data-table/pagination-pages";

/* --------------------------------------------------------------------------
 * BLUEPRINT_PAGINATION_RANGE_COPY — offset footer left (total / empty state)
 *
 * Default: `No results` | `1 result` | `{total} results` (no "Showing … of …" span).
 * Set to `true` for: `Showing 1 result` and `Showing A to B of C results`.
 *
 * **Search:** `BLUEPRINT_PAGINATION_RANGE_COPY`
 * -------------------------------------------------------------------------- */
/** Phase 1 preview: full `Showing …` range copy. Set `false` to return to compact totals. */
const USE_FULL_OFFSET_PAGINATION_RANGE_LABEL = true;

function offsetPaginationSummaryText(
  totalCount: number,
  pageIndex: number,
  pageSize: number,
): string {
  if (totalCount === 0) return "No results";
  if (USE_FULL_OFFSET_PAGINATION_RANGE_LABEL) {
    if (totalCount === 1) return "Showing 1 result";
    const start = pageIndex * pageSize + 1;
    const end = Math.min((pageIndex + 1) * pageSize, totalCount);
    return `Showing ${start} to ${end} of ${totalCount} results`;
  }
  if (totalCount === 1) return "1 result";
  return `${totalCount} results`;
}

interface DataTablePaginationProps<TData> {
  table: Table<TData>;
  /** Total page count for server-side pagination. Falls back to client-side when omitted. */
  pageCount?: number;
  /** Total row count across all pages (server-side). Drives compact or full range label; see `BLUEPRINT_PAGINATION_RANGE_COPY`. */
  totalCount?: number;
  /** Callback for server-side pagination state changes. */
  onPaginationChange?: (pagination: { pageIndex: number; pageSize: number }) => void;
}

export function DataTablePagination<TData>({
  table,
  pageCount,
  totalCount,
  onPaginationChange,
}: DataTablePaginationProps<TData>) {
  const isServerSide = pageCount !== undefined && onPaginationChange !== undefined;
  const currentPageCount = isServerSide ? pageCount : table.getPageCount();
  const { pageIndex, pageSize } = table.getState().pagination;
  const selectedRowCount = table.getFilteredSelectedRowModel().rows.length;
  const totalRowCount = table.getFilteredRowModel().rows.length;

  function handlePageSizeChange(value: string) {
    const newSize = Number(value);
    table.setPageSize(newSize);
    if (isServerSide) {
      onPaginationChange({ pageIndex: 0, pageSize: newSize });
    }
  }

  function handlePreviousPage() {
    table.previousPage();
    if (isServerSide) {
      onPaginationChange({ pageIndex: pageIndex - 1, pageSize });
    }
  }

  function handleNextPage() {
    table.nextPage();
    if (isServerSide) {
      onPaginationChange({ pageIndex: pageIndex + 1, pageSize });
    }
  }

  function handleGoToPage(index: number) {
    if (index === pageIndex) return;
    table.setPageIndex(index);
    if (isServerSide) {
      onPaginationChange({ pageIndex: index, pageSize });
    }
  }

  const canNext = isServerSide ? pageIndex + 1 < currentPageCount : table.getCanNextPage();
  const pageItems = getOffsetPaginationItems(pageIndex, currentPageCount);

  return (
    <TablePaginationShell
      summary={
        selectedRowCount > 0 ? (
          <TablePaginationSummaryText>
            {selectedRowCount} of {totalRowCount} row(s) selected
          </TablePaginationSummaryText>
        ) : totalCount !== undefined ? (
          <TablePaginationSummaryText>
            {offsetPaginationSummaryText(totalCount, pageIndex, pageSize)}
          </TablePaginationSummaryText>
        ) : null
      }
      controls={
        <>
          <RowsPerPageSelect value={pageSize} onValueChange={handlePageSizeChange} />
          <PaginationContent className="w-auto max-w-none flex-wrap justify-end gap-1">
            <PaginationItem className="list-none">
              <PaginationPreviousButton
                className={TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS}
                disabled={!table.getCanPreviousPage()}
                onClick={handlePreviousPage}
              />
            </PaginationItem>
            <TablePaginationOffsetPageItems
              pageItems={pageItems}
              pageIndex={pageIndex}
              onGoToPage={handleGoToPage}
            />
            <PaginationItem className="list-none">
              <PaginationNextButton
                className={TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS}
                disabled={!canNext}
                onClick={handleNextPage}
              />
            </PaginationItem>
          </PaginationContent>
        </>
      }
    />
  );
}
