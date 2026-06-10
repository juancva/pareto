"use client";

import {
  RowsPerPageSelect,
  TablePaginationNumberedRail,
  TablePaginationShell,
  TablePaginationSummaryText,
} from "@/components/data-table/table-pagination-shared";
import { getOffsetPaginationItems } from "@/lib/data-table/pagination-pages";
import { formatNumber } from "@repo/utils";

/**
 * Cursor pagination has no total page count from the API. Use a **virtual** page count so the
 * numbered rail matches offset layout: `currentIndex + 1` pages known, plus one placeholder when
 * `hasMore` implies another page ahead. Parent UIs should only enable navigation to adjacent
 * indices (prev/next); farther chips are visual parity with offset ellipsis patterns.
 */
export function getCursorVirtualPageCount(pageIndex: number, hasMore: boolean): number {
  return pageIndex + 1 + (hasMore ? 1 : 0);
}

/**
 * Which numbered rail indices are reachable in one action for cursor pagination
 * (adjacent pages, optional jump to first when `onGoToFirst` is wired).
 */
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

/**
 * Trust gate for the server-provided total. totalCount can be a stale planner
 * estimate (e.g. reltuples = 0 right after a reset) while the page carries real
 * rows. A total below the rows on screen would corrupt both the summary
 * ("No results" under a full table) and the numbered rail (0 pages), so it is
 * dropped and the estimate-free rendering paths take over.
 */
export function getTrustedCursorTotalCount(
  currentCount: number | undefined,
  totalCount: number | undefined,
): number | undefined {
  if (totalCount === undefined || currentCount === undefined) return totalCount;
  return totalCount < currentCount ? undefined : totalCount;
}

/* PARETO_PAGINATION_RANGE_COPY — cursor footer left (current page count only)
 * Default: `No results` | `1 result` | `{n} results`
 * Set `true` for: `Showing N result(s)` prefix. **Search:** `PARETO_PAGINATION_RANGE_COPY` */
/** Phase 1 preview: `Showing N result(s)`. Set `false` for compact totals. */
const USE_FULL_CURSOR_PAGINATION_RANGE_PREFIX = true;

function cursorPaginationSummaryText(currentCount: number, totalCount?: number): string {
  // Emptiness is judged by the rows actually rendered, never by totalCount:
  // a zero/absent total with rows on screen is a stale estimate, not an empty set.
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
  /** 0-based depth from the first page (e.g. `cursorStack.length`). Drives the numbered rail. */
  pageDepth: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  /** Number of rows on the current page. Drives compact `1 result` / `{n} results` (see `PARETO_PAGINATION_RANGE_COPY`). */
  currentCount?: number;
  /** Total row count across all pages (from server). When provided, shows "X of Y results". */
  totalCount?: number;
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
