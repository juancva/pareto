"use client";

import { columnsFor } from "@/app/(app)/admin/audit-logs/columns";
import { TablePageSkeleton } from "@/components/data-table/table-page-skeleton";
import { PageShell } from "@/components/page-shell";
import { AUDIT_LOGS_PAGE } from "@/lib/pages";
import { AUDIT_LOG_TOOLBAR } from "@/lib/data-table/toolbar-shapes";

export default function Loading() {
  return (
    <PageShell {...AUDIT_LOGS_PAGE}>
      <TablePageSkeleton toolbar={AUDIT_LOG_TOOLBAR} columns={columnsFor(() => undefined)} />
    </PageShell>
  );
}
