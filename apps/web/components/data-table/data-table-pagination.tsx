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
  TablePaginationNumberedRail,
  TablePaginationShell,
  TablePaginationSummaryText,
} from "@/components/data-table/table-pagination-shared";
import { useIsMobile } from "@/hooks/use-mobile";
import { getOffsetPaginationItems } from "@/lib/data-table/pagination-pages";
import { formatNumber } from "@/lib/utils/format-number";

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
    return `Showing ${formatNumber(start)} to ${formatNumber(end)} of ${formatNumber(totalCount)} results`;
  }
  if (totalCount === 1) return "1 result";
  return `${formatNumber(totalCount)} results`;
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

  const isMobile = useIsMobile();
  const canNext = isServerSide ? pageIndex + 1 < currentPageCount : table.getCanNextPage();
  // Large page counts (6+ digit numbers): siblingCount=0 at all breakpoints to prevent overflow
  const siblingCount = currentPageCount >= 100 ? 0 : 1;
  const allPageItems = getOffsetPaginationItems(pageIndex, currentPageCount, siblingCount);
  // Mobile with large page counts: show only current page chip (Prev/Next handles navigation)
  const pageItems =
    isMobile && currentPageCount >= 100
      ? allPageItems.filter((item) => item === pageIndex)
      : allPageItems;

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
        currentPageCount > 1 ? (
          <>
            <RowsPerPageSelect value={pageSize} onValueChange={handlePageSizeChange} />
            <TablePaginationNumberedRail
              pageItems={pageItems}
              pageIndex={pageIndex}
              onGoToPage={handleGoToPage}
              canPrevious={table.getCanPreviousPage()}
              canNext={canNext}
              onPrevious={handlePreviousPage}
              onNext={handleNextPage}
            />
          </>
        ) : null
      }
    />
  );
}
