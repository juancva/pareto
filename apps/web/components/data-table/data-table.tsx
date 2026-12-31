"use client";

import { useEffect } from "react";
import {
  type ColumnDef,
  type ColumnMeta,
  type PaginationState,
  type SortingState,
  type Table,
  flexRender,
  functionalUpdate,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";

import { TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { ResultsTable, type TableEmptyStates } from "@/components/data-table/results-table";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";

const NOT_SORTED: SortingState = [];
const ARIA_SORT = { asc: "ascending", desc: "descending" } as const;

function responsiveHideClass<TData, TValue>(meta?: ColumnMeta<TData, TValue>) {
  if (meta?.hideBelowLg) return "hidden lg:table-cell";
  if (meta?.hideBelowSm) return "hidden sm:table-cell";
  return undefined;
}

function useExistingPageIndex(
  { pageIndex, pageSize }: PaginationState,
  pageCount: number,
  isShowingPreviousRows: boolean,
  onPaginationChange: (pagination: PaginationState) => void,
) {
  const isCountKnown = pageCount > 0 && !isShowingPreviousRows;
  const existing = isCountKnown ? Math.min(Math.max(0, pageIndex), pageCount - 1) : pageIndex;

  useEffect(() => {
    if (existing !== pageIndex) onPaginationChange({ pageIndex: existing, pageSize });
  }, [existing, pageIndex, pageSize, onPaginationChange]);

  return existing;
}

interface DataTableProps<TData extends { id: string }, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  isLoading: boolean;
  isShowingPreviousRows: boolean;
  emptyStates: TableEmptyStates;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  pageCount: number;
  totalCount: number | undefined;
  pagination: PaginationState;
  onPaginationChange: (pagination: PaginationState) => void;
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
}

export function DataTable<TData extends { id: string }, TValue>({
  columns,
  data,
  isLoading,
  isShowingPreviousRows,
  emptyStates,
  hasActiveFilters,
  onClearFilters,
  pageCount,
  totalCount,
  pagination,
  onPaginationChange,
  sorting = NOT_SORTED,
  onSortingChange,
}: DataTableProps<TData, TValue>) {
  const pageIndex = useExistingPageIndex(
    pagination,
    pageCount,
    isShowingPreviousRows,
    onPaginationChange,
  );

  // oxlint-disable-next-line react/incompatible-library -- TanStack Table is not React Compiler-compatible; this is the canonical usage.
  const table = useReactTable({
    data,
    columns,
    getRowId: ({ id }) => id,
    state: { sorting },
    onSortingChange: (updater) => onSortingChange?.(functionalUpdate(updater, sorting)),
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
  });
  const cellClasses = table
    .getVisibleLeafColumns()
    .map(({ columnDef }) => responsiveHideClass(columnDef.meta));

  if (isLoading) return <DataTableSkeleton cellClasses={cellClasses} />;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ResultsTable
        header={<SortableHeader table={table} />}
        pageIndex={pageIndex}
        isShowingPreviousRows={isShowingPreviousRows}
        cellClasses={cellClasses}
        emptyStates={emptyStates}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={onClearFilters}
      >
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id} className="relative">
            {row.getVisibleCells().map((cell) => (
              <TableCell key={cell.id} className={responsiveHideClass(cell.column.columnDef.meta)}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </ResultsTable>

      <DataTablePagination
        pagination={{ pageIndex, pageSize: pagination.pageSize }}
        pageCount={pageCount}
        totalCount={totalCount}
        onPaginationChange={onPaginationChange}
      />
    </div>
  );
}

export function SortableHeader<TData>({ table }: { table: Table<TData> }) {
  return (
    <TableHeader>
      {table.getHeaderGroups().map((headerGroup) => (
        <TableRow key={headerGroup.id} suppressHover>
          {headerGroup.headers.map(({ id, isPlaceholder, column, getContext }) => {
            const sorted = column.getIsSorted();
            const unsorted = column.getCanSort() ? "none" : undefined;
            return (
              <TableHead
                key={id}
                className={responsiveHideClass(column.columnDef.meta)}
                aria-sort={sorted ? ARIA_SORT[sorted] : unsorted}
              >
                {isPlaceholder ? null : flexRender(column.columnDef.header, getContext())}
              </TableHead>
            );
          })}
        </TableRow>
      ))}
    </TableHeader>
  );
}
