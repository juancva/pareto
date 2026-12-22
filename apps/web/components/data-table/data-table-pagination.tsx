"use client";

import type { PaginationState } from "@tanstack/react-table";

import {
  RowsPerPageSelect,
  TablePaginationNumberedRail,
  TablePaginationShell,
  TablePaginationSummaryText,
} from "@/components/data-table/table-pagination-shared";
import { useIsMobile } from "@/lib/hooks/use-mobile";
import { getOffsetPaginationItems } from "@/lib/data-table/pagination-pages";
import { formatNumber } from "@repo/utils";

function offsetPaginationSummaryText(
  totalCount: number,
  { pageIndex, pageSize }: PaginationState,
): string {
  if (totalCount === 0) return "No results";
  if (totalCount === 1) return "Showing 1 result";
  const start = pageIndex * pageSize + 1;
  const end = Math.min((pageIndex + 1) * pageSize, totalCount);
  return `Showing ${formatNumber(start)} to ${formatNumber(end)} of ${formatNumber(totalCount)} results`;
}

interface DataTablePaginationProps {
  pagination: PaginationState;
  pageCount: number;
  totalCount: number | undefined;
  onPaginationChange: (pagination: PaginationState) => void;
}

export function DataTablePagination({
  pagination,
  pageCount,
  totalCount,
  onPaginationChange,
}: DataTablePaginationProps) {
  const { pageIndex, pageSize } = pagination;
  const goToPage = (target: number) => onPaginationChange({ pageIndex: target, pageSize });

  const isMobile = useIsMobile();
  const siblingCount = pageCount >= 100 ? 0 : 1;
  const allPageItems = getOffsetPaginationItems(pageIndex, pageCount, siblingCount);
  const pageItems =
    isMobile && pageCount >= 100 ? allPageItems.filter((item) => item === pageIndex) : allPageItems;

  return (
    <TablePaginationShell
      summary={
        totalCount !== undefined ? (
          <TablePaginationSummaryText>
            {offsetPaginationSummaryText(totalCount, pagination)}
          </TablePaginationSummaryText>
        ) : null
      }
      controls={
        pageCount > 1 ? (
          <>
            <RowsPerPageSelect
              value={pageSize}
              onValueChange={(value) =>
                onPaginationChange({ pageIndex: 0, pageSize: Number(value) })
              }
            />
            <TablePaginationNumberedRail
              pageItems={pageItems}
              pageIndex={pageIndex}
              onGoToPage={goToPage}
              canPrevious={pageIndex > 0}
              canNext={pageIndex + 1 < pageCount}
              onPrevious={() => goToPage(pageIndex - 1)}
              onNext={() => goToPage(pageIndex + 1)}
            />
          </>
        ) : null
      }
    />
  );
}
