import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { ScrollTextIcon } from "lucide-react";
import type { AuditLogEntry } from "@repo/hooks";

import { columns } from "@/app/(app)/admin/audit-logs/columns";
import { SortableHeader } from "@/components/data-table/data-table";
import { ResultsTable, type TableEmptyStates } from "@/components/data-table/results-table";
import { RowButton } from "@/components/row-button";
import { TableCell, TableRow } from "@/components/ui/table";

export const AUDIT_LOG_CELL_CLASSES = columns.map(() => undefined);

const EMPTY_STATES: TableEmptyStates = {
  filtered: {
    title: "No matching logs",
    description: "Try fewer filters or a different search.",
  },
  empty: {
    icon: ScrollTextIcon,
    title: "No activity yet",
    description: "Changes to accounts, organizations and settings show up here.",
  },
};

const OPENING_COLUMN = "timestamp";

type OnRowOpen = (entry: AuditLogEntry, openedFrom: HTMLElement) => void;

interface AuditLogRowsTableProps {
  entries: AuditLogEntry[];
  pageIndex: number;
  isShowingPreviousRows: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onRowOpen: OnRowOpen;
}

export function AuditLogRowsTable({
  entries,
  pageIndex,
  isShowingPreviousRows,
  hasActiveFilters,
  onClearFilters,
  onRowOpen,
}: AuditLogRowsTableProps) {
  // oxlint-disable-next-line react/incompatible-library -- TanStack Table is not React Compiler-compatible; this is the canonical usage.
  const table = useReactTable({
    data: entries,
    columns,
    getRowId: ({ id }) => id,
    getCoreRowModel: getCoreRowModel(),
  });
  return (
    <ResultsTable
      pageIndex={pageIndex}
      isShowingPreviousRows={isShowingPreviousRows}
      header={<SortableHeader table={table} />}
      cellClasses={AUDIT_LOG_CELL_CLASSES}
      emptyStates={EMPTY_STATES}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
    >
      {table.getRowModel().rows.map((row) => (
        <TableRow key={row.id} className="relative">
          {row.getVisibleCells().map((cell) => {
            const content = flexRender(cell.column.columnDef.cell, cell.getContext());
            return (
              <TableCell key={cell.id}>
                {cell.column.id === OPENING_COLUMN ? (
                  <RowButton onClick={(event) => onRowOpen(row.original, event.currentTarget)}>
                    {content}
                  </RowButton>
                ) : (
                  content
                )}
              </TableCell>
            );
          })}
        </TableRow>
      ))}
    </ResultsTable>
  );
}
