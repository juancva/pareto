"use client";

import { AuditLogFilters } from "@/components/admin/audit-log/filters";
import { AuditLogPagedRows } from "@/components/admin/audit-log/paged-rows";
import { useAuditLogFilters } from "@/components/admin/audit-log/use-audit-log-filters";

export function AdminAuditLogTable() {
  const filterState = useAuditLogFilters();

  return (
    <>
      <AuditLogFilters filterState={filterState} />
      <div className="flex min-w-0 flex-col gap-4">
        <AuditLogPagedRows filterState={filterState} />
      </div>
    </>
  );
}
