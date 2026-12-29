import type { ReactNode } from "react";

import { TableBody, TableWithOverflowHint } from "@/components/ui/table";

interface ResultsTableProps {
  header: ReactNode;
  isShowingPreviousRows: boolean;
  noResults: string | false;
  children: ReactNode;
}

export function ResultsTable({
  header,
  isShowingPreviousRows,
  noResults,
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
        </TableBody>
      </TableWithOverflowHint>
    </div>
  );
}
