"use client";

import {
  RowsPerPageSelect,
  TablePaginationNumberedRail,
  TablePaginationShell,
  TablePaginationSummaryText,
} from "@/components/data-table/table-pagination-shared";
import {
  canActivateCursorPageIndex,
  getCursorVirtualPageCount,
  getOffsetPaginationItems,
} from "@/lib/data-table/pagination-pages";

/* BLUEPRINT_PAGINATION_RANGE_COPY — cursor footer left (current page count only)
 * Default: `No results` | `1 result` | `{n} results`
 * Set `true` for: `Showing N result(s)` prefix. **Search:** `BLUEPRINT_PAGINATION_RANGE_COPY` */
/** Phase 1 preview: `Showing N result(s)`. Set `false` for compact totals. */
const USE_FULL_CURSOR_PAGINATION_RANGE_PREFIX = true;

function cursorPaginationSummaryText(currentCount: number): string {
  if (currentCount === 0) return "No results";
  if (USE_FULL_CURSOR_PAGINATION_RANGE_PREFIX) {
    return `Showing ${currentCount} ${currentCount === 1 ? "result" : "results"}`;
  }
  return currentCount === 1 ? "1 result" : `${currentCount} results`;
}

interface CursorPaginationProps {
  /** 0-based depth from the first page (e.g. `cursorStack.length`). Drives the numbered rail. */
  pageDepth: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  /** Number of rows on the current page. Drives compact `1 result` / `{n} results` (see `BLUEPRINT_PAGINATION_RANGE_COPY`). */
  currentCount?: number;
  /** Current page size. When provided with onPageSizeChange, shows the "Rows per page" selector. */
  pageSize?: number;
  /** Callback when page size changes. Resets to first page. */
  onPageSizeChange?: (pageSize: number) => void;
  /** When set, page chip `1` (index 0) is clickable from deeper pages to jump back to the first cursor page. */
  onGoToFirst?: () => void;
}

export function CursorPagination({
  pageDepth,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  currentCount,
  pageSize,
  onPageSizeChange,
  onGoToFirst,
}: CursorPaginationProps) {
  const showPageSize = pageSize !== undefined && onPageSizeChange !== undefined;

  const pageIndex = pageDepth;
  const virtualPageCount = getCursorVirtualPageCount(pageIndex, hasNext);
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
            {cursorPaginationSummaryText(currentCount)}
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
