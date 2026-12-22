"use client";

import { type Table } from "@tanstack/react-table";

import {
  RowsPerPageSelect,
  TablePaginationNumberedRail,
  TablePaginationShell,
  TablePaginationSummaryText,
} from "@/components/data-table/table-pagination-shared";
import { useIsMobile } from "@/lib/hooks/use-mobile";
import { getOffsetPaginationItems } from "@/lib/data-table/pagination-pages";
import { formatNumber } from "@repo/utils";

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
  pageCount?: number;
  totalCount?: number;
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
  const siblingCount = currentPageCount >= 100 ? 0 : 1;
  const allPageItems = getOffsetPaginationItems(pageIndex, currentPageCount, siblingCount);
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
