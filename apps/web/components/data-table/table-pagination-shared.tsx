"use client";

import type { ReactNode } from "react";

import { cn } from "@repo/utils";
import { formatNumber } from "@repo/utils";
import {
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLinkButton,
  PaginationNextButton,
  PaginationPreviousButton,
} from "@/components/ui/pagination";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** Shared page-size options for admin data tables (offset and cursor). */
export const TABLE_PAGE_SIZE_OPTIONS = [10, 20, 30, 50] as const;

/**
 * Pareto admin tables: hide the rows-per-page `<Select>` but keep server pagination using a
 * fixed size. Set to `true` to show the control again (and wire URL state / hooks if you removed it).
 *
 * **Search:** `PARETO_ADMIN_ROWS_PER_PAGE_UI`
 */
/** Phase 1 preview: `true` surfaces rows-per-page. Set `false` after UX review if you want it hidden again. */
export const SHOW_ADMIN_ROWS_PER_PAGE_SELECT = true;

/** Page size used for admin RPCs while {@link SHOW_ADMIN_ROWS_PER_PAGE_SELECT} is `false`. */
export const FIXED_ADMIN_TABLE_PAGE_SIZE = 10 as const;

/**
 * Shared `className` for {@link PaginationPreviousButton} / {@link PaginationNextButton} in admin
 * table footers (offset + cursor). Single source for touch targets (`min-h-11` below `lg`, compact
 * from `lg` up). **Search:** `TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS`
 */
export const TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS =
  "box-border min-h-11 min-w-28 shrink-0 justify-center lg:h-9 lg:min-h-9 lg:w-auto lg:min-w-0 lg:justify-start [&_span]:block";

/**
 * Left-column summary for admin table pagination (totals, selection count, cursor counts).
 * **Search:** `TABLE_PAGINATION_SUMMARY_TEXT`
 */
export function TablePaginationSummaryText({ children }: { children: ReactNode }) {
  return (
    <span className="text-muted-foreground block min-w-0 truncate text-xs font-normal sm:text-sm">
      {children}
    </span>
  );
}

/** Format large page numbers with locale separators (e.g. 101,001). */
function formatPageNumber(page: number): string {
  return page >= 1000 ? formatNumber(page) : String(page);
}

/** Middle segment of offset/cursor pagination: ellipsis + numbered `PaginationLinkButton`s. */
export function TablePaginationOffsetPageItems({
  pageItems,
  pageIndex,
  onGoToPage,
  /** When set, indices that return `false` render disabled (cursor: only ±1 from current is reachable). */
  canActivatePageIndex,
  /** Override default `Go to page N` (e.g. cursor rail: first chip = "Go to first page"). */
  getPageLinkAriaLabel,
}: {
  pageItems: Array<number | "ellipsis">;
  pageIndex: number;
  onGoToPage: (index: number) => void;
  canActivatePageIndex?: (targetIndex: number) => boolean;
  getPageLinkAriaLabel?: (pageIndexZeroBased: number) => string;
}) {
  return pageItems.map((item, i) => (
    <PaginationItem key={item === "ellipsis" ? `e-${i}` : item} className="flex list-none">
      {item === "ellipsis" ? (
        <PaginationEllipsis />
      ) : (
        <PaginationLinkButton
          isActive={item === pageIndex}
          disabled={
            item !== pageIndex && canActivatePageIndex !== undefined && !canActivatePageIndex(item)
          }
          size="default"
          className={cn(
            "h-9 min-w-9 px-2",
            item === 0 && item !== pageIndex && "text-muted-foreground",
          )}
          aria-label={getPageLinkAriaLabel?.(item) ?? `Go to page ${item + 1}`}
          onClick={() => {
            if (item === pageIndex) return;
            if (canActivatePageIndex !== undefined && !canActivatePageIndex(item)) return;
            onGoToPage(item);
          }}
        >
          {formatPageNumber(item + 1)}
        </PaginationLinkButton>
      )}
    </PaginationItem>
  ));
}

/**
 * Scroll to top after a pagination action so the user sees the new page from the start.
 * Sidebar-aware: queries `[data-sidebar-inset]` first (ADR-0044 scroll container),
 * falls back to `window` for non-sidebar layouts.
 */
function scrollToTop() {
  const mainContent = document.getElementById("main-content");
  if (mainContent) {
    mainContent.scrollTo({ top: 0, behavior: "smooth" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

/** Prev + numbered rail + Next; shared by offset (`DataTablePagination`) and cursor (`CursorPagination`). `flex-nowrap` prevents the rail from wrapping to multiple lines on narrow viewports. */
export function TablePaginationNumberedRail({
  pageItems,
  pageIndex,
  onGoToPage,
  canPrevious,
  canNext,
  onPrevious,
  onNext,
  canActivatePageIndex,
  getPageLinkAriaLabel,
}: {
  pageItems: Array<number | "ellipsis">;
  pageIndex: number;
  onGoToPage: (index: number) => void;
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  canActivatePageIndex?: (targetIndex: number) => boolean;
  getPageLinkAriaLabel?: (pageIndexZeroBased: number) => string;
}) {
  return (
    <PaginationContent className="w-full max-w-none flex-nowrap justify-between gap-1 lg:w-auto lg:justify-end">
      <PaginationItem className="list-none">
        <PaginationPreviousButton
          className={TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS}
          disabled={!canPrevious}
          onClick={() => {
            onPrevious();
            scrollToTop();
          }}
        />
      </PaginationItem>
      <TablePaginationOffsetPageItems
        pageItems={pageItems}
        pageIndex={pageIndex}
        onGoToPage={(idx) => {
          onGoToPage(idx);
          scrollToTop();
        }}
        canActivatePageIndex={canActivatePageIndex}
        getPageLinkAriaLabel={getPageLinkAriaLabel}
      />
      <PaginationItem className="list-none">
        <PaginationNextButton
          className={TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS}
          disabled={!canNext}
          onClick={() => {
            onNext();
            scrollToTop();
          }}
        />
      </PaginationItem>
    </PaginationContent>
  );
}

export function TablePaginationShell({
  summary,
  controls,
}: {
  summary: ReactNode;
  controls: ReactNode;
}) {
  return (
    <nav
      aria-label="Pagination"
      className="flex max-w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-2 px-2 sm:gap-x-4"
    >
      <div className="min-w-0 basis-full pr-1 lg:flex-1 lg:basis-0">{summary}</div>
      <div className="flex max-w-full basis-full flex-nowrap items-center justify-between gap-2 sm:gap-4 md:gap-6 lg:shrink-0 lg:basis-auto lg:justify-end lg:gap-8">
        {controls}
      </div>
    </nav>
  );
}

export function RowsPerPageSelect({
  value,
  onValueChange,
}: {
  value: number;
  onValueChange: (value: string) => void;
}) {
  if (!SHOW_ADMIN_ROWS_PER_PAGE_SELECT) {
    return null;
  }

  return (
    <div className="hidden items-center gap-2 lg:flex">
      <p className="text-foreground text-sm font-medium">Rows per page</p>
      <Select
        value={`${value}`}
        onValueChange={(v) => {
          onValueChange(v);
          scrollToTop();
        }}
      >
        {/* ds-exception: match compact numeric select width from shadcn data-table pattern */}
        <SelectTrigger className="h-8 w-[70px]" aria-label="Rows per page">
          <SelectValue placeholder={`${value}`} />
        </SelectTrigger>
        <SelectContent side="top" align="center">
          <SelectGroup>
            {TABLE_PAGE_SIZE_OPTIONS.map((size) => (
              <SelectItem key={size} value={`${size}`}>
                {size}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}

/**
 * Cursor (and any) prev/next cluster: same primitives as offset pagination
 * (`PaginationPreviousButton` / `PaginationNextButton` + {@link TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS}).
 * Parent `TablePaginationShell` stays the only `nav`.
 */
export function TablePaginationPrevNext({
  canPrevious,
  canNext,
  onPrevious,
  onNext,
}: {
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <PaginationContent className="w-full max-w-none flex-nowrap justify-between gap-1 lg:w-auto lg:justify-end">
      <PaginationItem className="list-none">
        <PaginationPreviousButton
          className={TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS}
          disabled={!canPrevious}
          onClick={() => {
            onPrevious();
            scrollToTop();
          }}
        />
      </PaginationItem>
      <PaginationItem className="list-none">
        <PaginationNextButton
          className={TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS}
          disabled={!canNext}
          onClick={() => {
            onNext();
            scrollToTop();
          }}
        />
      </PaginationItem>
    </PaginationContent>
  );
}
