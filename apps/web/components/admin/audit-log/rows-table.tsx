import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import type { AuditLogEntry } from "@repo/hooks";

import { columns } from "@/app/(app)/admin/audit-logs/columns";
import { Button } from "@/components/ui/button";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWithOverflowHint,
} from "@/components/ui/table";

type OnRowOpen = (entry: AuditLogEntry, row: HTMLTableRowElement) => void;

interface AuditLogRowsTableProps {
  entries: AuditLogEntry[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onRowOpen: OnRowOpen;
}

function EmptyRow({
  hasActiveFilters,
  onClearFilters,
}: Pick<AuditLogRowsTableProps, "hasActiveFilters" | "onClearFilters">) {
  return (
    <TableRow>
      <TableCell colSpan={columns.length} className="text-muted-foreground h-24 text-center">
        {hasActiveFilters ? (
          <div className="flex flex-col items-center gap-2">
            <span>No audit logs match your filters.</span>
            <Button variant="ghost" size="sm" onClick={onClearFilters}>
              Clear filters
            </Button>
          </div>
        ) : (
          "No audit logs yet."
        )}
      </TableCell>
    </TableRow>
  );
}

export function AuditLogRowsTable({
  entries,
  hasActiveFilters,
  onClearFilters,
  onRowOpen,
}: AuditLogRowsTableProps) {
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table is not React Compiler-compatible; this is the canonical usage.
  const table = useReactTable({ data: entries, columns, getCoreRowModel: getCoreRowModel() });
  const { rows } = table.getRowModel();

  return (
    <>
      <TableWithOverflowHint>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} suppressHover>
              {headerGroup.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.id}
              className="hover:bg-accent/50 cursor-pointer transition-colors"
              tabIndex={0}
              aria-label={`View audit log: ${row.original.action}`}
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
          {rows.length === 0 && (
            <EmptyRow hasActiveFilters={hasActiveFilters} onClearFilters={onClearFilters} />
          )}
        </TableBody>
      </TableWithOverflowHint>

      {hasActiveFilters && rows.length === 0 && (
        <div role="status" className="sr-only">
          No audit logs match your current filters.
        </div>
      )}
    </>
  );
}
