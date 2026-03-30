import type { Metadata } from "next";
import { Suspense } from "react";
import { Separator } from "@/components/ui/separator";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { AdminUsersTable } from "@/components/admin/admin-users-table";

export const metadata: Metadata = { title: "Users" };

export default function AdminUsersPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Users</h1>
        <p className="text-muted-foreground mt-1">Manage user accounts, roles, and access.</p>
      </div>

      <Separator />

      <Suspense fallback={<DataTableSkeleton columnCount={5} />}>
        <AdminUsersTable />
      </Suspense>
    </div>
  );
}
