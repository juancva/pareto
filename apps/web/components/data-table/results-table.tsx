import { Children, type ReactNode } from "react";
import { SearchXIcon, type LucideIcon } from "lucide-react";

import { SkeletonRows, type CellClasses } from "@/components/data-table/data-table-skeleton";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableRow, TableWithOverflowHint } from "@/components/ui/table";
import { useHasLasted } from "@/lib/hooks/use-has-lasted";
import { useJustChanged } from "@/lib/hooks/use-just-changed";

const SHOW_SKELETON_AFTER_MS = 300;
const DOUBLE_TAP_MS = 500;

interface EmptyText {
  title: string;
  description: string;
}

export interface TableEmptyStates {
  filtered: EmptyText;
  empty: EmptyText & { icon: LucideIcon };
}

interface ResultsTableProps {
  header: ReactNode;
  cellClasses: CellClasses;
  pageIndex: number;
  isShowingPreviousRows: boolean;
  emptyStates: TableEmptyStates;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  children: ReactNode;
}

export function ResultsTable({
  header,
  cellClasses,
  pageIndex,
  isShowingPreviousRows,
  emptyStates: { filtered, empty },
  hasActiveFilters,
  onClearFilters,
  children,
}: ResultsTableProps) {
  const showsSkeleton = useHasLasted(isShowingPreviousRows, SHOW_SKELETON_AFTER_MS);
  const couldBeADoubleTap = useJustChanged(pageIndex, DOUBLE_TAP_MS);
  const rowCount = Children.count(children);
  const { title, description } = hasActiveFilters ? filtered : empty;
  const announcement = rowCount === 0 ? `${title}. ${description}` : "";

  return (
    <div className="min-w-0">
      <p role="status" className="sr-only">
        {isShowingPreviousRows ? "Loading results" : announcement}
      </p>
      <TableWithOverflowHint>
        {header}
        <TableBody inert={isShowingPreviousRows || couldBeADoubleTap}>
          {showsSkeleton && (
            <SkeletonRows cellClasses={cellClasses} rowCount={rowCount || undefined} />
          )}
          {!showsSkeleton && children}
          {!showsSkeleton && rowCount === 0 && (
            <TableRow suppressHover>
              <TableCell colSpan={cellClasses.length}>
                <EmptyState
                  icon={hasActiveFilters ? SearchXIcon : empty.icon}
                  title={title}
                  description={description}
                >
                  {hasActiveFilters && (
                    <Button variant="outline" size="sm" onClick={onClearFilters}>
                      Clear filters
                    </Button>
                  )}
                </EmptyState>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </TableWithOverflowHint>
    </div>
  );
}
