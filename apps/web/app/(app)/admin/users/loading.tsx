"use client";

import { columnsFor } from "@/app/(app)/admin/users/columns";
import { TablePageSkeleton } from "@/components/data-table/table-page-skeleton";
import { PageShell } from "@/components/page-shell";
import { USERS_PAGE } from "@/lib/pages";

export default function Loading() {
  return (
    <PageShell {...USERS_PAGE}>
      <TablePageSkeleton hasTabs controlCount={4} columns={columnsFor("", () => undefined)} />
    </PageShell>
  );
}
