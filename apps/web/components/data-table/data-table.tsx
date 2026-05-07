"use client";

import { useState, useEffect, useMemo, useRef } from "react";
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
  TableWithOverflowHint,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { FIXED_ADMIN_TABLE_PAGE_SIZE } from "@/components/data-table/table-pagination-shared";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";
import { cn } from "@blueprint/utils";

/** Tailwind responsive hide class for table header/cells (mobile width relief). */
function columnMetaResponsiveHideClass(meta: unknown): string | undefined {
  if (!meta || typeof meta !== "object") return undefined;
  const m = meta as { hideBelowSm?: boolean; hideBelowMd?: boolean; hideBelowLg?: boolean };
  if (m.hideBelowLg) return "hidden lg:table-cell";
  if (m.hideBelowMd) return "hidden md:table-cell";
  if (m.hideBelowSm) return "hidden sm:table-cell";
  return undefined;
}

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  isLoading?: boolean;
  /** Empty state message. Pass an object to differentiate filtered vs truly empty. */
  emptyMessage?: string | { filtered: string; empty: string };
  enableRowSelection?: boolean;
  enableColumnVisibility?: boolean;
  enableGlobalFilter?: boolean;
  /** When true, empty state shows the filtered message variant. */
  hasActiveFilters?: boolean;
  /** Total page count for server-side pagination. */
  pageCount?: number;
  /** Total row count across all pages (server-side). Enables compact or full total label in pagination; see `BLUEPRINT_PAGINATION_RANGE_COPY`. */
  totalCount?: number;
  /** Callback for server-side pagination changes. */
  onPaginationChange?: (pagination: { pageIndex: number; pageSize: number }) => void;
  /** Controlled sorting state for server-side sorting. */
  sorting?: SortingState;
  /** Callback for server-side sorting changes. */
  onSortingChange?: (sorting: SortingState) => void;
  /** Callback for server-side filtering. When provided, bypasses client-side global filter. */
  onGlobalFilterChange?: (value: string) => void;
  /** When using `onPaginationChange`, syncs TanStack state from URL (or parent) after navigation. */
  paginationSeed?: { pageIndex: number; pageSize: number };
}

export function DataTable<TData, TValue>({
  columns,
  data,
  isLoading = false,
  emptyMessage = "No results.",
  enableRowSelection = false,
  enableColumnVisibility = false,
  enableGlobalFilter = false,
  hasActiveFilters = false,
  pageCount,
  totalCount,
  onPaginationChange,
  sorting: controlledSorting,
  onSortingChange,
  onGlobalFilterChange,
  paginationSeed,
}: DataTableProps<TData, TValue>) {
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [internalPagination, setInternalPagination] = useState<PaginationState>({
    pageIndex: paginationSeed?.pageIndex ?? 0,
    pageSize: paginationSeed?.pageSize ?? FIXED_ADMIN_TABLE_PAGE_SIZE,
  });
  const [globalFilter, setGlobalFilter] = useState("");

  // Derive pagination from seed when controlled (server-side); use internal state otherwise.
  // Clamp pageIndex to valid range to prevent stale URL indices from causing empty pages.
  const pagination = useMemo(() => {
    if (!paginationSeed) return internalPagination;
    let pageIndex = paginationSeed.pageIndex;
    if (pageCount !== undefined && pageCount > 0) {
      const maxIndex = pageCount - 1;
      pageIndex = Math.min(Math.max(0, pageIndex), maxIndex);
    }
    return { pageIndex, pageSize: paginationSeed.pageSize };
  }, [paginationSeed, pageCount, internalPagination]);

  // Notify parent when clamping changed the pageIndex
  const onPaginationChangeRef = useRef(onPaginationChange);
  useEffect(() => {
    onPaginationChangeRef.current = onPaginationChange;
  });
  useEffect(() => {
    if (!paginationSeed || !onPaginationChangeRef.current) return;
    if (pagination.pageIndex !== paginationSeed.pageIndex) {
      onPaginationChangeRef.current(pagination);
    }
  }, [pagination, paginationSeed]);

  const isServerSideSorting = controlledSorting !== undefined && onSortingChange !== undefined;
  const sorting = isServerSideSorting ? controlledSorting : internalSorting;

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table is not React Compiler-compatible; this is the canonical usage.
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
    onPaginationChange: paginationSeed
      ? (updater) => {
          const next = typeof updater === "function" ? updater(pagination) : updater;
          onPaginationChange?.(next);
        }
      : setInternalPagination,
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
    <div className="flex min-w-0 flex-col gap-4">
      {(enableGlobalFilter || enableColumnVisibility) && (
        <DataTableToolbar
          table={table}
          onGlobalFilterChange={onGlobalFilterChange}
          enableGlobalFilter={enableGlobalFilter}
          enableColumnVisibility={enableColumnVisibility}
        />
      )}

      <TableWithOverflowHint>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} suppressHover>
              {headerGroup.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                return (
                  <TableHead
                    key={header.id}
                    className={cn(columnMetaResponsiveHideClass(header.column.columnDef.meta))}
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
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length > 0 ? (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={cn(columnMetaResponsiveHideClass(cell.column.columnDef.meta))}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={table.getVisibleLeafColumns().length}
                className="text-muted-foreground h-24 text-center"
              >
                {typeof emptyMessage === "string"
                  ? emptyMessage
                  : hasActiveFilters || globalFilter
                    ? emptyMessage.filtered
                    : emptyMessage.empty}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </TableWithOverflowHint>

      {/* For cursor-based pagination, see agent-os/standards/database/cursor-pagination.md */}
      <DataTablePagination
        table={table}
        pageCount={pageCount}
        totalCount={totalCount}
        onPaginationChange={onPaginationChange}
      />
    </div>
  );
}
