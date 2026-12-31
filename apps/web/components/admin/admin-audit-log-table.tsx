"use client";

import { AuditLogFilters } from "@/components/admin/audit-log/filters";
import { AuditLogPagedRows } from "@/components/admin/audit-log/paged-rows";
import { useAuditLogFilters } from "@/components/admin/audit-log/use-audit-log-filters";

export function AdminAuditLogTable() {
  const filterState = useAuditLogFilters();

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <AuditLogFilters filterState={filterState} />
      <AuditLogPagedRows filterState={filterState} />
    </div>
  );
}
