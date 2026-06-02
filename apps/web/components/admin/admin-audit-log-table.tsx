"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useQueryStates } from "nuqs";
import type { DateRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/error-state";
import {
  TableWithOverflowHint,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { CursorPagination } from "@/components/data-table/cursor-pagination";
import { columns } from "@/app/(app)/admin/audit-logs/columns";
import { useAdminAuditLogs, type AuditLogEntry } from "@pareto/hooks";
import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { AuditLogFilters } from "@/components/admin/audit-log/filters";
import { AuditLogDetailSheet } from "@/components/admin/audit-log/detail-sheet";
import { adminAuditLogsSearchParams } from "@/app/(app)/admin/audit-logs/search-params";

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function AdminAuditLogTable() {
  const [filters, setFilters] = useQueryStates(adminAuditLogsSearchParams, {
    history: "replace",
  });

  // Cursor stack for Previous/Next navigation
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [currentCursor, setCurrentCursor] = useState<string | null>(null);
  const [cachedTotalCount, setCachedTotalCount] = useState<number | undefined>();
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Row that opened the detail sheet, so focus can return to it on close (a11y).
  const triggerRowRef = useRef<HTMLTableRowElement | null>(null);

  // Extract filter values for stable hook and useEffect dependencies
  const filterUserId = filters["user-id"];
  const filterAction = filters.action;
  const filterEntityType = filters["entity-type"];
  const filterDateFrom = filters["date-from"];
  const filterDateTo = filters["date-to"];
  const filterPageSize = filters["page-size"];
  const filterSearch = filters.search;

  const { data, isLoading, isError, refetch } = useAdminAuditLogs({
    cursor: currentCursor,
    pageSize: filterPageSize,
    search: filterSearch,
    userId: filterUserId,
    action: filterAction,
    entityType: filterEntityType,
    dateFrom: filterDateFrom,
    dateTo: filterDateTo,
  });

  // Cache totalCount from first page (subsequent pages return undefined)
  useEffect(() => {
    if (data?.totalCount != null) {
      setCachedTotalCount(data.totalCount);
    }
  }, [data?.totalCount]);

  // Reset cursor and cached count when filters change
  useEffect(() => {
    setCursorStack([]);
    setCurrentCursor(null);
    setCachedTotalCount(undefined);
  }, [
    filterSearch,
    filterUserId,
    filterAction,
    filterEntityType,
    filterDateFrom,
    filterDateTo,
    filterPageSize,
  ]);

  const handleNext = useCallback(() => {
    if (!data?.nextCursor) return;
    setCursorStack((prev) => [...prev, currentCursor ?? ""]);
    setCurrentCursor(data.nextCursor);
  }, [data?.nextCursor, currentCursor]);

  const handlePrevious = useCallback(() => {
    const prevCursor = cursorStack[cursorStack.length - 1];
    setCurrentCursor(prevCursor === "" ? null : (prevCursor ?? null));
    setCursorStack((prev) => prev.slice(0, -1));
  }, [cursorStack]);

  const handleGoToFirst = useCallback(() => {
    setCursorStack([]);
    setCurrentCursor(null);
  }, []);

  const handlePageSizeChange = useCallback(
    (newSize: number) => {
      void setFilters({ "page-size": newSize });
    },
    [setFilters],
  );

  const handleRowClick = useCallback((entry: AuditLogEntry, row: HTMLTableRowElement) => {
    triggerRowRef.current = row;
    setSelectedEntry(entry);
    setSheetOpen(true);
  }, []);

  // Return focus to the triggering row when the detail sheet closes (a11y).
  // Guard isConnected: if the row unmounted (filter/page changed while the sheet
  // was open) the ref is a detached node; let Radix fall back to its default
  // instead of focusing a node no longer in the DOM.
  const handleSheetCloseAutoFocus = useCallback((event: Event) => {
    if (triggerRowRef.current?.isConnected) {
      event.preventDefault();
      triggerRowRef.current.focus();
    }
  }, []);

  const handleSearchChange = useCallback(
    (value: string) => {
      void setFilters({ search: value || null });
    },
    [setFilters],
  );

  const hasActiveFilters = !!(
    filters.search ||
    filters["user-id"] ||
    filters.action ||
    filters["entity-type"] ||
    filters["date-from"] ||
    filters["date-to"]
  );

  const handleClearFilters = useCallback(() => {
    void setFilters({
      search: null,
      "user-id": null,
      action: null,
      "entity-type": null,
      "date-from": null,
      "date-to": null,
    });
  }, [setFilters]);

  // Date range for calendar
  const dateRange: DateRange | undefined =
    filters["date-from"] || filters["date-to"]
      ? {
          from: filters["date-from"] ? new Date(filters["date-from"]) : undefined,
          to: filters["date-to"] ? new Date(filters["date-to"]) : undefined,
        }
      : undefined;

  const handleDateRangeChange = useCallback(
    (range: DateRange | undefined) => {
      void setFilters({
        "date-from": range?.from ? range.from.toISOString() : null,
        "date-to": range?.to
          ? new Date(
              range.to.getFullYear(),
              range.to.getMonth(),
              range.to.getDate(),
              23,
              59,
              59,
              999,
            ).toISOString()
          : null,
      });
    },
    [setFilters],
  );

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table is not React Compiler-compatible; this is the canonical usage.
  const table = useReactTable({
    data: data?.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  // Filters stay mounted in every state (loading, error, empty) so they remain
  // reachable; only the table + pagination region swaps for skeleton/error.
  return (
    <>
      <AuditLogFilters
        filters={{
          search: filters.search,
          "user-id": filters["user-id"],
          action: filters.action,
          "entity-type": filters["entity-type"],
          "date-from": filters["date-from"],
          "date-to": filters["date-to"],
        }}
        hasActiveFilters={hasActiveFilters}
        dateRange={dateRange}
        onSearchChange={handleSearchChange}
        onActionChange={(v) => void setFilters({ action: v === "all" ? null : v })}
        onEntityTypeChange={(v) => void setFilters({ "entity-type": v === "all" ? null : v })}
        onDateRangeChange={handleDateRangeChange}
        onClearFilters={handleClearFilters}
      />

      <div className="flex min-w-0 flex-col gap-4">
        {isError ? (
          <ErrorState
            description="Failed to load audit logs. Please try again."
            onRetry={() => refetch()}
          />
        ) : isLoading && !data ? (
          <DataTableSkeleton columnCount={4} />
        ) : (
          <>
            {/* Table + Pagination */}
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
                {table.getRowModel().rows.length > 0 ? (
                  table.getRowModel().rows.map((row) => (
                    <TableRow
                      key={row.id}
                      className="hover:bg-accent/50 cursor-pointer transition-colors"
                      tabIndex={0}
                      aria-label={`View audit log: ${row.original.action}`}
                      onClick={(e) => handleRowClick(row.original, e.currentTarget)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleRowClick(row.original, e.currentTarget);
                        }
                      }}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={columns.length}
                      className="text-muted-foreground h-24 text-center"
                    >
                      {hasActiveFilters ? (
                        <div className="flex flex-col items-center gap-2">
                          <span>No audit logs match your filters.</span>
                          <Button variant="ghost" size="sm" onClick={handleClearFilters}>
                            Clear filters
                          </Button>
                        </div>
                      ) : (
                        "No audit logs yet."
                      )}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </TableWithOverflowHint>

            {hasActiveFilters && table.getRowModel().rows.length === 0 && (
              <div role="status" className="sr-only">
                No audit logs match your current filters.
              </div>
            )}

            <CursorPagination
              pageDepth={cursorStack.length}
              hasPrevious={cursorStack.length > 0}
              hasNext={data?.hasMore ?? false}
              onPrevious={handlePrevious}
              onNext={handleNext}
              onGoToFirst={handleGoToFirst}
              currentCount={data?.data.length}
              totalCount={cachedTotalCount ?? data?.totalCount}
              pageSize={filters["page-size"]}
              onPageSizeChange={handlePageSizeChange}
            />
          </>
        )}
      </div>

      <AuditLogDetailSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        entry={selectedEntry}
        onCloseAutoFocus={handleSheetCloseAutoFocus}
      />
    </>
  );
}
