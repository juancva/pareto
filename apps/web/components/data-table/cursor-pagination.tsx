"use client";

import {
  RowsPerPageSelect,
  TablePaginationNumberedRail,
  TablePaginationShell,
  TablePaginationSummaryText,
} from "@/components/data-table/table-pagination-shared";
import { getOffsetPaginationItems } from "@/lib/data-table/pagination-pages";
import { formatNumber } from "@repo/utils";

export function getCursorVirtualPageCount(pageIndex: number, hasMore: boolean): number {
  return pageIndex + 1 + (hasMore ? 1 : 0);
}

export function canActivateCursorPageIndex(
  target: number,
  pageIndex: number,
  hasNext: boolean,
): boolean {
  const isFirst = target === 0;
  const isCurrentOrPrevious = target === pageIndex || target === pageIndex - 1;
  return isFirst || isCurrentOrPrevious || (hasNext && target === pageIndex + 1);
}

export function getTrustedCursorTotalCount(
  currentCount: number | undefined,
  totalCount: number | undefined,
): number | undefined {
  if (totalCount === undefined || currentCount === undefined) return totalCount;
  return totalCount < currentCount ? undefined : totalCount;
}

function cursorPaginationSummaryText(
  currentCount: number,
  totalCount: number | undefined,
  isEstimate: boolean,
): string {
  if (currentCount === 0) return "No results";
  if (totalCount !== undefined) {
    return `Showing ${formatNumber(currentCount)} of ${isEstimate ? "about " : ""}${formatNumber(totalCount)} ${totalCount === 1 ? "result" : "results"}`;
  }
  return `Showing ${formatNumber(currentCount)} ${currentCount === 1 ? "result" : "results"}`;
}

interface CursorPaginationProps {
  pageIndex: number;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onGoToFirst: () => void;
  currentCount: number;
  totalCount: number | undefined;
  isTotalEstimated: boolean;
  pageSize: number;
  onPageSizeChange: (pageSize: number) => void;
}

export function CursorPagination({
  pageIndex,
  hasNext,
  onPrevious,
  onNext,
  onGoToFirst,
  currentCount,
  totalCount,
  isTotalEstimated,
  pageSize,
  onPageSizeChange,
}: CursorPaginationProps) {
  const trustedTotalCount = getTrustedCursorTotalCount(currentCount, totalCount);
  const pageCount = Math.max(
    getCursorVirtualPageCount(pageIndex, hasNext),
    Math.ceil((trustedTotalCount ?? 0) / pageSize),
  );

  function handleGoToPage(target: number) {
    if (target === 0) onGoToFirst();
    else if (target < pageIndex) onPrevious();
    else onNext();
  }

  return (
    <TablePaginationShell
      summary={
        <TablePaginationSummaryText>
          {cursorPaginationSummaryText(currentCount, trustedTotalCount, isTotalEstimated)}
        </TablePaginationSummaryText>
      }
      controls={
        <>
          <RowsPerPageSelect value={pageSize} onValueChange={(v) => onPageSizeChange(Number(v))} />
          <TablePaginationNumberedRail
            pageItems={getOffsetPaginationItems(pageIndex, pageCount)}
            pageIndex={pageIndex}
            onGoToPage={handleGoToPage}
            canPrevious={pageIndex > 0}
            canNext={hasNext}
            onPrevious={onPrevious}
            onNext={onNext}
            canActivatePageIndex={(target) =>
              canActivateCursorPageIndex(target, pageIndex, hasNext)
            }
            getPageLinkAriaLabel={(target) =>
              target === 0 && pageIndex > 0 ? "Go to first page" : `Go to page ${target + 1}`
            }
          />
        </>
      }
    />
  );
}
