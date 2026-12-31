import { Children, type ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { SearchXIcon, type LucideIcon } from "lucide-react";

import { SkeletonRows } from "@/components/data-table/data-table-skeleton";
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
  filtered?: EmptyText;
  empty: EmptyText & { icon: LucideIcon; action?: ReactNode };
}

interface ResultsTableProps<TData, TValue> {
  header: ReactNode;
  columns: ColumnDef<TData, TValue>[];
  pageIndex: number;
  isShowingPreviousRows: boolean;
  emptyStates: TableEmptyStates;
  hasActiveFilters: boolean;
  onClearFilters?: () => void;
  children: ReactNode;
}

export function ResultsTable<TData, TValue>({
  header,
  columns,
  pageIndex,
  isShowingPreviousRows,
  emptyStates: { filtered, empty },
  hasActiveFilters,
  onClearFilters,
  children,
}: ResultsTableProps<TData, TValue>) {
  const showsSkeleton = useHasLasted(isShowingPreviousRows, SHOW_SKELETON_AFTER_MS);
  const couldBeADoubleTap = useJustChanged(pageIndex, DOUBLE_TAP_MS);
  const rowCount = Children.count(children);
  const { title, description } = (hasActiveFilters && filtered) || empty;
  const announcement = rowCount === 0 ? `${title}. ${description}` : "";

  return (
    <div className="@container min-w-0">
      <p role="status" className="sr-only">
        {isShowingPreviousRows ? "Loading results" : announcement}
      </p>
      <TableWithOverflowHint>
        {header}
        <TableBody inert={isShowingPreviousRows || couldBeADoubleTap}>
          {showsSkeleton && <SkeletonRows columns={columns} rowCount={rowCount || undefined} />}
          {!showsSkeleton && children}
          {!showsSkeleton && rowCount === 0 && (
            <TableRow suppressHover>
              <TableCell colSpan={columns.length}>
                <EmptyState
                  icon={hasActiveFilters ? SearchXIcon : empty.icon}
                  title={title}
                  description={description}
                >
                  {hasActiveFilters ? (
                    <Button variant="outline" size="sm" onClick={onClearFilters}>
                      Clear filters
                    </Button>
                  ) : (
                    empty.action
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
