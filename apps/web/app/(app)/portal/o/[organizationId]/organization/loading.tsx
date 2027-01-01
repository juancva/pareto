"use client";

import { TablePageSkeleton } from "@/components/data-table/table-page-skeleton";
import { memberColumns } from "@/components/organizations/members-table";
import { PageShell } from "@/components/page-shell";

export default function Loading() {
  return (
    <PageShell title="Organization">
      <TablePageSkeleton controlCount={0} columns={memberColumns("member", "", () => undefined)} />
    </PageShell>
  );
}
