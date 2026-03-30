import type { Metadata } from "next";
import { Suspense } from "react";
import { Separator } from "@/components/ui/separator";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { AdminAuditLogTable } from "@/components/admin/admin-audit-log-table";

export const metadata: Metadata = { title: "Audit Log" };

export default function AdminAuditLogPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Audit Log</h1>
        <p className="text-muted-foreground mt-1">Track all user and system actions.</p>
      </div>

      <Separator />

      <Suspense fallback={<DataTableSkeleton columnCount={4} />}>
        <AdminAuditLogTable />
      </Suspense>
    </div>
  );
}
