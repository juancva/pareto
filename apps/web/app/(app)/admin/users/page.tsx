import type { Metadata } from "next";
import { Suspense } from "react";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Users",
  description: "Manage user accounts, app roles, and access permissions.",
};

export default async function AdminUsersPage() {
  // requireRole is cached; the layout already called it, so this is a free
  // re-read. Needed here to surface the current admin's id for the
  // self-vs-other guard on the Reset password action.
  const { profile } = await requireRole("admin");

  return (
    <PageShell title="Users" description="Manage user accounts, roles, and access.">
      <Suspense fallback={<DataTableSkeleton columnCount={5} />}>
        <AdminUsersTable currentUserId={profile.id} />
      </Suspense>
    </PageShell>
  );
}
