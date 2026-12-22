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
  hasPrevious: boolean,
  hasNext: boolean,
  goToFirstEnabled: boolean,
): boolean {
  return (
    target === pageIndex ||
    (target === pageIndex - 1 && hasPrevious) ||
    (target === pageIndex + 1 && hasNext) ||
    (target === 0 && pageIndex > 0 && goToFirstEnabled)
  );
}

export function getTrustedCursorTotalCount(
  currentCount: number | undefined,
  totalCount: number | undefined,
): number | undefined {
  if (totalCount === undefined || currentCount === undefined) return totalCount;
  return totalCount < currentCount ? undefined : totalCount;
}

const USE_FULL_CURSOR_PAGINATION_RANGE_PREFIX = true;

function cursorPaginationSummaryText(currentCount: number, totalCount?: number): string {
  if (currentCount === 0) return "No results";
  if (USE_FULL_CURSOR_PAGINATION_RANGE_PREFIX) {
    if (totalCount !== undefined) {
      return `Showing ${formatNumber(currentCount)} of ${formatNumber(totalCount)} ${totalCount === 1 ? "result" : "results"}`;
    }
    return `Showing ${formatNumber(currentCount)} ${currentCount === 1 ? "result" : "results"}`;
  }
  if (totalCount !== undefined) {
    return `${formatNumber(currentCount)} of ${formatNumber(totalCount)} results`;
  }
  return currentCount === 1 ? "1 result" : `${formatNumber(currentCount)} results`;
}

interface CursorPaginationProps {
  pageDepth: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  currentCount?: number;
  totalCount?: number;
  pageSize?: number;
  onPageSizeChange?: (pageSize: number) => void;
  onGoToFirst?: () => void;
}

export function CursorPagination({
  pageDepth,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  currentCount,
  totalCount,
  pageSize,
  onPageSizeChange,
  onGoToFirst,
}: CursorPaginationProps) {
  const showPageSize = pageSize !== undefined && onPageSizeChange !== undefined;

  const trustedTotalCount = getTrustedCursorTotalCount(currentCount, totalCount);

  const pageIndex = pageDepth;
  const knownPageCount =
    trustedTotalCount !== undefined && pageSize !== undefined && pageSize > 0
      ? Math.ceil(trustedTotalCount / pageSize)
      : undefined;
  const virtualPageCount = knownPageCount ?? getCursorVirtualPageCount(pageIndex, hasNext);
  const pageItems = getOffsetPaginationItems(pageIndex, virtualPageCount);

  function handleGoToPage(target: number) {
    if (target === pageIndex) return;
    if (target === 0 && pageIndex > 0 && onGoToFirst) {
      onGoToFirst();
      return;
    }
    if (target === pageIndex - 1) onPrevious();
    else if (target === pageIndex + 1) onNext();
  }

  const goToFirstEnabled = onGoToFirst !== undefined;
  const canActivatePageIndex = (target: number) =>
    canActivateCursorPageIndex(target, pageIndex, hasPrevious, hasNext, goToFirstEnabled);

  return (
    <TablePaginationShell
      summary={
        currentCount !== undefined ? (
          <TablePaginationSummaryText>
            {cursorPaginationSummaryText(currentCount, trustedTotalCount)}
          </TablePaginationSummaryText>
        ) : null
      }
      controls={
        <>
          {showPageSize ? (
            <RowsPerPageSelect
              value={pageSize}
              onValueChange={(v) => onPageSizeChange(Number(v))}
            />
          ) : null}
          <TablePaginationNumberedRail
            pageItems={pageItems}
            pageIndex={pageIndex}
            onGoToPage={handleGoToPage}
            canPrevious={hasPrevious}
            canNext={hasNext}
            onPrevious={onPrevious}
            onNext={onNext}
            canActivatePageIndex={canActivatePageIndex}
            getPageLinkAriaLabel={
              onGoToFirst
                ? (idx) =>
                    idx === 0 && pageIndex > 0 ? "Go to first page" : `Go to page ${idx + 1}`
                : undefined
            }
          />
        </>
      }
    />
  );
}
