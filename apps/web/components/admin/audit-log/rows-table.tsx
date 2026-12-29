import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import type { AuditLogEntry } from "@repo/hooks";

import { columns } from "@/app/(app)/admin/audit-logs/columns";
import { SortableHeader } from "@/components/data-table/data-table";
import { ResultsTable } from "@/components/data-table/results-table";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";

type OnRowOpen = (entry: AuditLogEntry, row: HTMLTableRowElement) => void;

interface AuditLogRowsTableProps {
  entries: AuditLogEntry[];
  isShowingPreviousRows: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onRowOpen: OnRowOpen;
}

export function AuditLogRowsTable({
  entries,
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
  const { rows } = table.getRowModel();
  const noResults =
    rows.length === 0 &&
    (hasActiveFilters ? "No audit logs match your filters." : "No audit logs yet.");

  return (
    <ResultsTable
      isShowingPreviousRows={isShowingPreviousRows}
      header={<SortableHeader table={table} />}
      noResults={noResults}
    >
      {rows.map((row) => (
        <TableRow
          key={row.id}
          className="hover:bg-accent/50 cursor-pointer transition-colors"
          tabIndex={0}
          onClick={(e) => onRowOpen(row.original, e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onRowOpen(row.original, e.currentTarget);
            }
          }}
        >
          {row.getVisibleCells().map((cell) => (
            <TableCell key={cell.id}>
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </TableCell>
          ))}
        </TableRow>
      ))}
      {noResults && (
        <TableRow>
          <TableCell colSpan={columns.length} className="text-muted-foreground h-24 text-center">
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
    </ResultsTable>
  );
}
