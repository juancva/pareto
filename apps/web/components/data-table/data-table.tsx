"use client";

import { useEffect } from "react";
import {
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type Table,
  flexRender,
  functionalUpdate,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";

import { TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DataTablePagination,
  type ShownByCursor,
} from "@/components/data-table/data-table-pagination";
import { ResultsTable, type TableEmptyStates } from "@/components/data-table/results-table";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import { ListSort } from "@/components/data-table/list-sort";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { REPLACE_ENTRY, type UrlEntryOptions } from "@/lib/data-table/replace-entry";
import { cellClassOf, TABLE_ONLY_HEADER } from "@/lib/data-table/list-or-table";

type OnPaginationChange = (pagination: PaginationState, options?: UrlEntryOptions) => void;

const NOT_SORTED: SortingState = [];
const ARIA_SORT = { asc: "ascending", desc: "descending" } as const;

function useExistingPageIndex(
  { pageIndex, pageSize }: PaginationState,
  pageCount: number,
  isShowingPreviousRows: boolean,
  onPaginationChange: OnPaginationChange,
) {
  const isCountKnown = pageCount > 0 && !isShowingPreviousRows;
  const existing = isCountKnown ? Math.min(Math.max(0, pageIndex), pageCount - 1) : pageIndex;

  useEffect(() => {
    if (existing !== pageIndex)
      onPaginationChange({ pageIndex: existing, pageSize }, REPLACE_ENTRY);
  }, [existing, pageIndex, pageSize, onPaginationChange]);

  return existing;
}

interface DataTableProps<TData extends { id: string }, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  rowId?: (row: TData) => string;
  isLoading: boolean;
  isShowingPreviousRows?: boolean;
  emptyStates: TableEmptyStates;
  hasActiveFilters?: boolean;
  pageCount: number;
  totalCount: number | undefined;
  shownByCursor?: ShownByCursor;
  pagination: PaginationState;
  onPaginationChange: OnPaginationChange;
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
}

export function DataTable<TData extends { id: string }, TValue>({
  columns,
  data,
  rowId = ({ id }) => id,
  isLoading,
  isShowingPreviousRows = false,
  emptyStates,
  hasActiveFilters = false,
  pageCount,
  totalCount,
  shownByCursor,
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
    getRowId: rowId,
    state: { sorting },
    onSortingChange: (updater) => onSortingChange?.(functionalUpdate(updater, sorting)),
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
  });

  if (isLoading) return <DataTableSkeleton columns={columns} />;

  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <ListSort table={table} />
      <ResultsTable
        header={<SortableHeader table={table} />}
        pageIndex={pageIndex}
        isShowingPreviousRows={isShowingPreviousRows}
        columns={columns}
        emptyStates={emptyStates}
        hasActiveFilters={hasActiveFilters}
      >
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id} className="relative">
            {row.getVisibleCells().map((cell) => (
              <TableCell key={cell.id} className={cellClassOf(cell.column.columnDef)}>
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
        shownByCursor={shownByCursor}
        onPaginationChange={onPaginationChange}
      />
    </div>
  );
}

function SortableHeader<TData>({ table }: { table: Table<TData> }) {
  return (
    <TableHeader className={TABLE_ONLY_HEADER}>
      {table.getHeaderGroups().map((headerGroup) => (
        <TableRow key={headerGroup.id} suppressHover>
          {headerGroup.headers.map(({ id, isPlaceholder, column, getContext }) => {
            const sorted = column.getIsSorted();
            const unsorted = column.getCanSort() ? "none" : undefined;
            return (
              <TableHead
                key={id}
                className={cellClassOf(column.columnDef)}
                aria-sort={sorted ? ARIA_SORT[sorted] : unsorted}
              >
                {column.getCanSort() && typeof column.columnDef.header === "string" ? (
                  <DataTableColumnHeader column={column} title={column.columnDef.header} />
                ) : (
                  !isPlaceholder && flexRender(column.columnDef.header, getContext())
                )}
              </TableHead>
            );
          })}
        </TableRow>
      ))}
    </TableHeader>
  );
}
