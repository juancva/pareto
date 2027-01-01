import { Children, type ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { SearchIcon, type LucideIcon } from "lucide-react";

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
  filtered?: EmptyText & ({ action: ReactNode } | { onClear: () => void });
  empty: EmptyText & { icon: LucideIcon; action?: ReactNode };
}

function nothingFound(filtered: NonNullable<TableEmptyStates["filtered"]>) {
  const { title, description } = filtered;
  const action =
    "action" in filtered ? (
      filtered.action
    ) : (
      <Button variant="outline" size="sm" onClick={filtered.onClear}>
        Clear filters
      </Button>
    );
  return { icon: SearchIcon, title, description, action };
}

interface ResultsTableProps<TData, TValue> {
  header: ReactNode;
  columns: ColumnDef<TData, TValue>[];
  pageIndex: number;
  isShowingPreviousRows: boolean;
  emptyStates: TableEmptyStates;
  hasActiveFilters: boolean;
  children: ReactNode;
}

export function ResultsTable<TData, TValue>({
  header,
  columns,
  pageIndex,
  isShowingPreviousRows,
  emptyStates: { filtered, empty },
  hasActiveFilters,
  children,
}: ResultsTableProps<TData, TValue>) {
  const showsSkeleton = useHasLasted(isShowingPreviousRows, SHOW_SKELETON_AFTER_MS);
  const couldBeADoubleTap = useJustChanged(pageIndex, DOUBLE_TAP_MS);
  const rowCount = Children.count(children);
  const { icon, title, description, action } =
    hasActiveFilters && filtered ? nothingFound(filtered) : empty;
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
                <EmptyState icon={icon} title={title} description={description}>
                  {action}
                </EmptyState>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </TableWithOverflowHint>
    </div>
  );
}
