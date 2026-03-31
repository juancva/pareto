"use client";

import { type Table } from "@tanstack/react-table";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface DataTablePaginationProps<TData> {
  table: Table<TData>;
  /** Total page count for server-side pagination. Falls back to client-side when omitted. */
  pageCount?: number;
  /** Total row count across all pages (server-side). Enables "Showing X-Y of Z" label. */
  totalCount?: number;
  /** Callback for server-side pagination state changes. */
  onPaginationChange?: (pagination: { pageIndex: number; pageSize: number }) => void;
}

export function DataTablePagination<TData>({
  table,
  pageCount,
  totalCount,
  onPaginationChange,
}: DataTablePaginationProps<TData>) {
  const isServerSide = pageCount !== undefined && onPaginationChange !== undefined;
  const currentPageCount = isServerSide ? pageCount : table.getPageCount();
  const { pageIndex, pageSize } = table.getState().pagination;
  const selectedRowCount = table.getFilteredSelectedRowModel().rows.length;
  const totalRowCount = table.getFilteredRowModel().rows.length;

  function handlePageSizeChange(value: string) {
    const newSize = Number(value);
    table.setPageSize(newSize);
    if (isServerSide) {
      onPaginationChange({ pageIndex: 0, pageSize: newSize });
    }
  }

  function handlePreviousPage() {
    table.previousPage();
    if (isServerSide) {
      onPaginationChange({ pageIndex: pageIndex - 1, pageSize });
    }
  }

  function handleNextPage() {
    table.nextPage();
    if (isServerSide) {
      onPaginationChange({ pageIndex: pageIndex + 1, pageSize });
    }
  }

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between px-2">
      <div className="text-muted-foreground text-sm">
        {selectedRowCount > 0 ? (
          <span>
            {selectedRowCount} of {totalRowCount} row(s) selected
          </span>
        ) : totalCount !== undefined ? (
          <span>
            {totalCount === 0
              ? "No results"
              : `Showing ${pageIndex * pageSize + 1}-${Math.min((pageIndex + 1) * pageSize, totalCount)} of ${totalCount}`}
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-6 lg:gap-8">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium">Rows per page</p>
          <Select value={`${pageSize}`} onValueChange={handlePageSizeChange}>
            <SelectTrigger className="h-8 w-[70px]" aria-label="Rows per page">
              <SelectValue placeholder={`${pageSize}`} />
            </SelectTrigger>
            <SelectContent side="top">
              {[10, 20, 30, 50].map((size) => (
                <SelectItem key={size} value={`${size}`}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex w-[100px] items-center justify-center text-sm font-medium">
          Page {pageIndex + 1} of {Math.max(currentPageCount, 1)}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePreviousPage}
            disabled={!table.getCanPreviousPage()}
            aria-label="Go to previous page"
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleNextPage}
            disabled={isServerSide ? pageIndex + 1 >= currentPageCount : !table.getCanNextPage()}
            aria-label="Go to next page"
          >
            Next
          </Button>
        </div>
      </div>
    </nav>
  );
}
