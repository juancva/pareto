import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableRow, TableWithOverflowHint } from "@/components/ui/table";

interface ResultsTableProps {
  header: ReactNode;
  columnCount: number;
  isShowingPreviousRows: boolean;
  noResults: string | false;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  children: ReactNode;
}

export function ResultsTable({
  header,
  columnCount,
  isShowingPreviousRows,
  noResults,
  hasActiveFilters,
  onClearFilters,
  children,
}: ResultsTableProps) {
  return (
    <div className="relative min-w-0">
      <p
        role="status"
        className={
          isShowingPreviousRows
            ? "bg-background text-foreground absolute top-14 left-1/2 z-10 -translate-x-1/2 rounded-md border px-3 py-1 text-sm shadow-sm"
            : "sr-only"
        }
      >
        {isShowingPreviousRows ? "Loading results…" : noResults}
      </p>
      <TableWithOverflowHint>
        {header}
        <TableBody
          inert={isShowingPreviousRows}
          className={isShowingPreviousRows ? "opacity-50" : undefined}
        >
          {children}
          {noResults && (
            <TableRow>
              <TableCell colSpan={columnCount} className="text-muted-foreground h-24 text-center">
                <div className="flex flex-col items-center gap-2">
                  <span>{noResults}</span>
                  {hasActiveFilters && (
                    <Button variant="ghost" size="sm" onClick={onClearFilters}>
                      Clear filters
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </TableWithOverflowHint>
    </div>
  );
}
