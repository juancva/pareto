"use client";

import {
  RowsPerPageSelect,
  scrollToTop,
  TablePaginationShell,
  TablePaginationSummaryText,
} from "@/components/data-table/table-pagination-shared";
import {
  PaginationContent,
  PaginationItem,
  PaginationLinkButton,
} from "@/components/ui/pagination";
import { formatNumber } from "@repo/utils";

function summaryText(shown: number, total: number | undefined, isEstimate: boolean): string {
  if (shown === 0) return "No results";
  const isTotalKnown = total !== undefined && total >= shown;
  const about = isEstimate ? "about " : "";
  const ofTotal = isTotalKnown ? ` of ${about}${formatNumber(total)}` : "";
  const noun = (isTotalKnown ? total : shown) === 1 ? "result" : "results";
  return `Showing ${formatNumber(shown)}${ofTotal} ${noun}`;
}

interface CursorPaginationProps {
  isFirstPage: boolean;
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
  isFirstPage,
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
  const steps = [
    { text: "First", label: "Go to first page", isOff: isFirstPage, go: onGoToFirst },
    { text: "Previous", label: "Go to previous page", isOff: isFirstPage, go: onPrevious },
    { text: "Next", label: "Go to next page", isOff: !hasNext, go: onNext },
  ];

  return (
    <TablePaginationShell
      summary={
        <TablePaginationSummaryText>
          {summaryText(currentCount, totalCount, isTotalEstimated)}
        </TablePaginationSummaryText>
      }
      controls={
        <>
          <RowsPerPageSelect value={pageSize} onValueChange={(v) => onPageSizeChange(Number(v))} />
          <PaginationContent className="w-full justify-between lg:w-auto">
            {steps.map(({ text, label, isOff, go }) => (
              <PaginationItem key={text} className="list-none">
                <PaginationLinkButton
                  size="default"
                  className="min-h-11 lg:h-9 lg:min-h-9"
                  aria-label={label}
                  disabled={isOff}
                  onClick={() => {
                    go();
                    scrollToTop();
                  }}
                >
                  {text}
                </PaginationLinkButton>
              </PaginationItem>
            ))}
          </PaginationContent>
        </>
      }
    />
  );
}
