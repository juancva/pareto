"use client";

import { toAdminAuditLogsParams } from "@/app/(app)/admin/audit-logs/search-params";
import { AuditLogFilters } from "@/components/admin/audit-log/filters";
import { AuditLogPagedRows } from "@/components/admin/audit-log/paged-rows";
import { UnavailableUserId } from "@/components/admin/audit-log/unavailable-user-id";
import { useAuditLogFilters } from "@/components/admin/audit-log/use-audit-log-filters";

export function AdminAuditLogTable() {
  const filterState = useAuditLogFilters();

  const params = toAdminAuditLogsParams(filterState.filters);
  if (!params) return <UnavailableUserId onClearFilters={filterState.clearFilters} />;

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
        <AuditLogPagedRows params={params} filterState={filterState} />
      </div>
    </>
  );
}
