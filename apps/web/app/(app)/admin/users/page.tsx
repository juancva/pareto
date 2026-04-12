import type { Metadata } from "next";
import { Suspense } from "react";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = { title: "Users" };

export default function AdminUsersPage() {
  return (
    <PageShell title="Users" description="Manage user accounts, roles, and access.">
      <Suspense fallback={<DataTableSkeleton columnCount={5} />}>
        <AdminUsersTable />
      </Suspense>
    </PageShell>
  );
}
