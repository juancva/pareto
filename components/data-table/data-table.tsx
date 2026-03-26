"use client";

import { useState } from "react";
import {
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type VisibilityState,
  type RowSelectionState,
  type PaginationState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  isLoading?: boolean;
  emptyMessage?: string;
  enableRowSelection?: boolean;
  enableColumnVisibility?: boolean;
  enableGlobalFilter?: boolean;
  /** Total page count for server-side pagination. */
  pageCount?: number;
  /** Callback for server-side pagination changes. */
  onPaginationChange?: (pagination: { pageIndex: number; pageSize: number }) => void;
  /** Controlled sorting state for server-side sorting. */
  sorting?: SortingState;
  /** Callback for server-side sorting changes. */
  onSortingChange?: (sorting: SortingState) => void;
  /** Callback for server-side filtering. When provided, bypasses client-side global filter. */
  onGlobalFilterChange?: (value: string) => void;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  isLoading = false,
  emptyMessage = "No results.",
  enableRowSelection = false,
  enableColumnVisibility = false,
  enableGlobalFilter = false,
  pageCount,
  onPaginationChange,
  sorting: controlledSorting,
  onSortingChange,
  onGlobalFilterChange,
}: DataTableProps<TData, TValue>) {
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [globalFilter, setGlobalFilter] = useState("");

  const isServerSideSorting = controlledSorting !== undefined && onSortingChange !== undefined;
  const sorting = isServerSideSorting ? controlledSorting : internalSorting;

  const table = useReactTable({
    data,
    columns,
    pageCount: pageCount ?? -1,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
      pagination,
      globalFilter,
    },
    enableRowSelection,
    onSortingChange: isServerSideSorting
      ? (updater) => {
          const next = typeof updater === "function" ? updater(sorting) : updater;
          onSortingChange(next);
        }
      : setInternalSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: isServerSideSorting ? undefined : getSortedRowModel(),
    getFilteredRowModel: onGlobalFilterChange ? undefined : getFilteredRowModel(),
    getPaginationRowModel: onPaginationChange ? undefined : getPaginationRowModel(),
    manualPagination: onPaginationChange !== undefined,
    manualSorting: isServerSideSorting,
    manualFiltering: onGlobalFilterChange !== undefined,
  });

  if (isLoading) {
    return <DataTableSkeleton columnCount={columns.length} />;
  }

  return (
    <div>
      {(enableGlobalFilter || enableColumnVisibility) && (
        <DataTableToolbar
          table={table}
          onGlobalFilterChange={onGlobalFilterChange}
          enableGlobalFilter={enableGlobalFilter}
          enableColumnVisibility={enableColumnVisibility}
        />
      )}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : header.column.getCanSort()
                              ? "none"
                              : undefined
                      }
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length > 0 ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() ? "selected" : undefined}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center text-muted-foreground"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* For cursor-based pagination, see agent-os/standards/database/cursor-pagination.md */}
      <DataTablePagination
        table={table}
        pageCount={pageCount}
        onPaginationChange={onPaginationChange}
      />
    </div>
  );
}
