import type { Metadata } from "next";
import { Suspense } from "react";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { AdminAuditLogTable } from "@/components/admin/admin-audit-log-table";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = { title: "Audit logs" };

export default function AdminAuditLogPage() {
  return (
    <PageShell title="Audit logs" description="Track all user and system actions.">
      <Suspense fallback={<DataTableSkeleton columnCount={4} />}>
        <AdminAuditLogTable />
      </Suspense>
    </PageShell>
  );
}
