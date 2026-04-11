"use client";

import { useState, useCallback, useEffect } from "react";
import { useQueryStates, parseAsString, parseAsInteger } from "nuqs";
import { CalendarIcon, X } from "lucide-react";
import { format } from "date-fns";
import type { DateRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/data-table/search-input";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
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
import { useAdminAuditLogs, type AuditLogEntry } from "@blueprint/hooks";
import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { getActionVariant } from "@/lib/admin/utils";
import { getInitials } from "@blueprint/utils";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { cn } from "@blueprint/utils";

/* ------------------------------------------------------------------ */
/*  Known filter options — derived from AUDIT_ACTIONS / ENTITY_TYPES   */
/* ------------------------------------------------------------------ */

const ACTION_OPTIONS = [
  { value: AUDIT_ACTIONS.PROFILE_UPDATED, label: "Profile Updated" },
  { value: AUDIT_ACTIONS.PROFILE_CREATED, label: "Profile Created" },
  { value: AUDIT_ACTIONS.USER_SIGNUP, label: "User Signup" },
  { value: AUDIT_ACTIONS.USER_DEACTIVATED, label: "User Deactivated" },
  { value: AUDIT_ACTIONS.USER_REACTIVATED, label: "User Reactivated" },
  { value: AUDIT_ACTIONS.ROLE_CHANGED, label: "Role Changed" },
  { value: AUDIT_ACTIONS.SETTING_UPDATED, label: "Setting Updated" },
];

const ENTITY_TYPE_OPTIONS = [
  { value: ENTITY_TYPES.USER, label: "User" },
  { value: ENTITY_TYPES.SETTING, label: "Setting" },
  { value: ENTITY_TYPES.ORGANIZATION, label: "Organization" },
];

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const DETAIL_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  dateStyle: "full",
  timeStyle: "medium",
});

function formatDetailDate(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return "Unknown date";
  return DETAIL_DATE_FORMATTER.format(date);
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function AdminAuditLogTable() {
  const [filters, setFilters] = useQueryStates(
    {
      search: parseAsString,
      "user-id": parseAsString,
      action: parseAsString,
      "entity-type": parseAsString,
      "date-from": parseAsString,
      "date-to": parseAsString,
      "page-size": parseAsInteger.withDefault(10),
    },
    { history: "replace" },
  );

  // Cursor stack for Previous/Next navigation
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [currentCursor, setCurrentCursor] = useState<string | null>(null);
  const [cachedTotalCount, setCachedTotalCount] = useState<number | undefined>();
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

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

  const handleRowClick = useCallback((entry: AuditLogEntry) => {
    setSelectedEntry(entry);
    setSheetOpen(true);
  }, []);

  const handleSearchChange = useCallback(
    (value: string) => {
      void setFilters({ search: value || null });
    },
    [setFilters],
  );

  const hasActiveFilters =
    filters.search ||
    filters["user-id"] ||
    filters.action ||
    filters["entity-type"] ||
    filters["date-from"] ||
    filters["date-to"];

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

  // Sheet cleanup to prevent removeChild crash
  useEffect(() => {
    return () => {
      setSheetOpen(false);
    };
  }, []);

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-12">
        <p className="text-muted-foreground text-sm">
          Failed to load audit logs. Please try again.
        </p>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (isLoading && !data) {
    return <DataTableSkeleton columnCount={4} />;
  }

  return (
    <>
      {/* Sticky toolbar: stays visible while scrolling the table */}
      <div className="border-border/40 bg-background sticky top-0 z-10 border-b pb-4">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-start">
          <SearchInput
            placeholder="Search by user, action, or ID..."
            aria-label="Search audit logs"
            defaultValue={filters.search ?? ""}
            onChange={handleSearchChange}
            className="lg:flex-1"
          />

          <div className="grid w-full min-w-0 grid-cols-2 gap-2 lg:flex lg:w-auto lg:flex-nowrap lg:gap-3">
            <Select
              value={filters.action ?? "all"}
              onValueChange={(v) => void setFilters({ action: v === "all" ? null : v })}
            >
              <SelectTrigger className="w-full min-w-0 lg:w-44" aria-label="Filter by action">
                <SelectValue placeholder="All actions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All actions</SelectItem>
                {ACTION_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={filters["entity-type"] ?? "all"}
              onValueChange={(v) => void setFilters({ "entity-type": v === "all" ? null : v })}
            >
              <SelectTrigger className="w-full min-w-0 lg:w-36" aria-label="Filter by entity type">
                <SelectValue placeholder="All entities" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All entities</SelectItem>
                {ENTITY_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-full justify-start text-left font-normal lg:w-60",
                  !dateRange && "text-muted-foreground",
                )}
              >
                <CalendarIcon className="mr-2 size-4" />
                {dateRange?.from ? (
                  dateRange.to ? (
                    <>
                      {format(dateRange.from, "LLL dd, y")} - {format(dateRange.to, "LLL dd, y")}
                    </>
                  ) : (
                    format(dateRange.from, "LLL dd, y")
                  )
                ) : (
                  "Pick a date range"
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="range"
                selected={dateRange}
                onSelect={handleDateRangeChange}
                numberOfMonths={2}
                autoFocus
              />
            </PopoverContent>
          </Popover>

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={handleClearFilters}>
              <X className="mr-1 size-4" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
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
                  onClick={() => handleRowClick(row.original)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleRowClick(row.original);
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
      </div>

      {/* Detail Sheet: right panel on desktop, full-screen on mobile */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="!w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Audit log entry</SheetTitle>
            <SheetDescription>Full details for this audit entry.</SheetDescription>
          </SheetHeader>

          <Separator />

          {selectedEntry && (
            <div className="flex flex-col gap-6 px-4 pb-4">
              {/* Summary fields */}
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-2">
                  <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">Action</span>
                  <Badge variant={getActionVariant(selectedEntry.action)}>
                    {selectedEntry.action}
                  </Badge>
                </div>

                <div className="flex items-start gap-2">
                  <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">User</span>
                  {selectedEntry.userId ? (
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar className="size-6 shrink-0">
                          {selectedEntry.userAvatarUrl && (
                            <AvatarImage
                              src={selectedEntry.userAvatarUrl}
                              alt={
                                [selectedEntry.userFirstName, selectedEntry.userLastName]
                                  .filter(Boolean)
                                  .join(" ") || "User"
                              }
                            />
                          )}
                          <AvatarFallback className="text-xs">
                            {getInitials(selectedEntry.userFirstName, selectedEntry.userLastName)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate text-sm">
                          {[selectedEntry.userFirstName, selectedEntry.userLastName]
                            .filter(Boolean)
                            .join(" ") || "Unknown"}
                        </span>
                      </div>
                      {selectedEntry.userEmail && (
                        <span className="text-muted-foreground w-full text-xs break-all">
                          {selectedEntry.userEmail}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-muted-foreground text-sm italic">System</span>
                  )}
                </div>

                <div className="flex items-start gap-2">
                  <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">Time</span>
                  <span className="min-w-0 flex-1 text-sm">
                    {formatDetailDate(selectedEntry.createdAt)}
                  </span>
                </div>

                <div className="flex items-start gap-2">
                  <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">Entity</span>
                  <span className="min-w-0 flex-1 text-sm break-words">
                    {selectedEntry.entityType ?? "N/A"}
                    {selectedEntry.entityId && (
                      <span className="text-muted-foreground ml-1">({selectedEntry.entityId})</span>
                    )}
                  </span>
                </div>

                {selectedEntry.ipAddress && (
                  <div className="flex items-start gap-2">
                    <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">IP</span>
                    <span className="min-w-0 flex-1 font-mono text-sm break-all">
                      {selectedEntry.ipAddress}
                    </span>
                  </div>
                )}
              </div>

              <Separator />

              {/* Changes section */}
              {/* Fork enhancement: replace with a key-diff view for richer change visualization */}
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-medium">Changes</h3>

                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground mb-1 text-xs">Before</p>
                    {selectedEntry.beforeData ? (
                      <pre className="bg-muted max-h-64 overflow-auto rounded-md p-4 text-xs">
                        {JSON.stringify(selectedEntry.beforeData, null, 2)}
                      </pre>
                    ) : (
                      <p className="text-muted-foreground text-sm">N/A</p>
                    )}
                  </div>

                  <div>
                    <p className="text-muted-foreground mb-1 text-xs">After</p>
                    {selectedEntry.afterData ? (
                      <pre className="bg-muted max-h-64 overflow-auto rounded-md p-4 text-xs">
                        {JSON.stringify(selectedEntry.afterData, null, 2)}
                      </pre>
                    ) : (
                      <p className="text-muted-foreground text-sm">N/A</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
