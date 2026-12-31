"use client";

import type { PaginationState } from "@tanstack/react-table";

import {
  RowsPerPageSelect,
  scrollToTop,
  TablePaginationShell,
} from "@/components/data-table/table-pagination-shared";
import {
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLinkButton,
  PaginationNextButton,
  PaginationPreviousButton,
} from "@/components/ui/pagination";
import { PAGE_SIZE_OPTIONS } from "@/lib/data-table/page-size";
import { getOffsetPaginationItems } from "@/lib/data-table/pagination-pages";
import { cn, formatNumber } from "@repo/utils";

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

const PREV_NEXT_CLASS =
  "min-w-28 shrink-0 justify-center lg:w-auto lg:min-w-0 lg:justify-start [&_span]:block";

interface NumberedPagesProps {
  pageIndex: number;
  pageCount: number;
  onGoToPage: (index: number) => void;
}

function NumberedPages({ pageIndex, pageCount, onGoToPage }: NumberedPagesProps) {
  const siblingCount = pageCount >= 100 ? 0 : 1;
  const goTo = (index: number) => {
    onGoToPage(index);
    scrollToTop();
  };

  return (
    <PaginationContent className="w-full max-w-none flex-nowrap justify-between gap-1 lg:w-auto lg:justify-end">
      <PaginationItem className="list-none">
        <PaginationPreviousButton
          className={PREV_NEXT_CLASS}
          disabled={pageIndex <= 0}
          onClick={() => goTo(pageIndex - 1)}
        />
      </PaginationItem>
      {getOffsetPaginationItems(pageIndex, pageCount, siblingCount).map((item, i) => (
        <PaginationItem
          key={item === "ellipsis" ? `e-${i}` : item}
          className={cn("list-none", item === pageIndex ? "flex" : "hidden lg:flex")}
        >
          {item === "ellipsis" ? (
            <PaginationEllipsis />
          ) : (
            <PaginationLinkButton
              isActive={item === pageIndex}
              size={item + 1 < 1000 ? "icon" : "default"}
              className={cn(item === 0 && item !== pageIndex && "text-muted-foreground")}
              aria-label={`Go to page ${item + 1}`}
              onClick={() => {
                if (item !== pageIndex) goTo(item);
              }}
            >
              {formatNumber(item + 1)}
            </PaginationLinkButton>
          )}
        </PaginationItem>
      ))}
      <PaginationItem className="list-none">
        <PaginationNextButton
          className={PREV_NEXT_CLASS}
          disabled={pageIndex + 1 >= pageCount}
          onClick={() => goTo(pageIndex + 1)}
        />
      </PaginationItem>
    </PaginationContent>
  );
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
  const canChangePageSize = pageCount > 1 || (totalCount ?? 0) > PAGE_SIZE_OPTIONS[0];

  return (
    <TablePaginationShell
      summary={
        totalCount !== undefined ? offsetPaginationSummaryText(totalCount, pagination) : null
      }
      controls={
        <>
          {canChangePageSize && (
            <RowsPerPageSelect
              value={pageSize}
              onValueChange={(size) => onPaginationChange({ pageIndex: 0, pageSize: size })}
            />
          )}
          {pageCount > 1 && (
            <NumberedPages
              pageIndex={pageIndex}
              pageCount={pageCount}
              onGoToPage={(target) => onPaginationChange({ pageIndex: target, pageSize })}
            />
          )}
        </>
      }
    />
  );
}
