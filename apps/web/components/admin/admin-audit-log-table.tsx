"use client";

import { useRef, useState } from "react";
import type { AuditLogEntry } from "@repo/hooks";

import { toAdminAuditLogsParams } from "@/app/(app)/admin/audit-logs/search-params";
import { Button } from "@/components/ui/button";
import { AuditLogDetailSheet } from "@/components/admin/audit-log/detail-sheet";
import { AuditLogFilters } from "@/components/admin/audit-log/filters";
import { AuditLogPagedRows } from "@/components/admin/audit-log/paged-rows";
import { useAuditLogFilters } from "@/components/admin/audit-log/use-audit-log-filters";

export function AdminAuditLogTable() {
  const filterState = useAuditLogFilters();
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const triggerRowRef = useRef<HTMLTableRowElement | null>(null);

  const params = toAdminAuditLogsParams(filterState.filters);
  if (!params) {
    return (
      <div role="alert">
        <p>Invalid user ID. Clear the filters to see all audit logs.</p>
        <Button variant="outline" onClick={filterState.clearFilters}>
          Clear filters
        </Button>
      </div>
    );
  }

  const handleRowOpen = (entry: AuditLogEntry, row: HTMLTableRowElement) => {
    triggerRowRef.current = row;
    setSelectedEntry(entry);
    setSheetOpen(true);
  };

  const returnFocusToRow = (event: Event) => {
    if (triggerRowRef.current?.isConnected) {
      event.preventDefault();
      triggerRowRef.current.focus();
    }
  };

  return (
    <>
      <AuditLogFilters
        filters={filterState.filters}
        hasActiveFilters={filterState.hasActiveFilters}
        dateRange={filterState.dateRange}
        onSearchChange={filterState.changeSearch}
        onActionChange={filterState.changeAction}
        onEntityTypeChange={filterState.changeEntityType}
        onDateRangeChange={filterState.changeDateRange}
        onClearFilters={filterState.clearFilters}
      />

      <div className="flex min-w-0 flex-col gap-4">
        <AuditLogPagedRows params={params} filterState={filterState} onRowOpen={handleRowOpen} />
      </div>

      <AuditLogDetailSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        entry={selectedEntry}
        onCloseAutoFocus={returnFocusToRow}
      />
    </>
  );
}
