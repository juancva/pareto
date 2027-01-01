"use client";

import { columnsFor } from "@/app/(app)/admin/users/columns";
import { TablePageSkeleton } from "@/components/data-table/table-page-skeleton";
import { PageShell } from "@/components/page-shell";
import { USERS_PAGE } from "@/lib/pages";
import { USERS_TOOLBAR } from "@/lib/data-table/toolbar-shapes";

export default function Loading() {
  return (
    <PageShell {...USERS_PAGE}>
      <TablePageSkeleton
        hasTabs
        toolbar={USERS_TOOLBAR}
        columns={columnsFor("", () => undefined)}
      />
    </PageShell>
  );
}
