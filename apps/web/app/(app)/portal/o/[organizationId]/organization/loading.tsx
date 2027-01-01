"use client";

import { TablePageSkeleton } from "@/components/data-table/table-page-skeleton";
import { memberColumns } from "@/components/organizations/members-table";
import { PageShell } from "@/components/page-shell";
import { MEMBERS_TOOLBAR } from "@/lib/data-table/toolbar-shapes";

export default function Loading() {
  return (
    <PageShell title="Organization">
      <TablePageSkeleton
        toolbar={MEMBERS_TOOLBAR}
        columns={memberColumns("member", "", () => undefined)}
      />
    </PageShell>
  );
}
