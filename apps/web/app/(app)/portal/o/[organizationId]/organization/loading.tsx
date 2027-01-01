"use client";

import { cn } from "@repo/utils";

import { TablePageSkeleton } from "@/components/data-table/table-page-skeleton";
import { SHOWN_LATE } from "@/components/late-skeleton";
import { memberColumns } from "@/components/organizations/members-table";
import { PageShell } from "@/components/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { MEMBERS_TOOLBAR } from "@/lib/data-table/toolbar-shapes";

export default function Loading() {
  return (
    <PageShell title="Organization">
      <div className="flex min-w-0 flex-col gap-4">
        <div className={cn("flex min-h-11 items-center", SHOWN_LATE)}>
          <Skeleton className="h-7 w-24" />
        </div>
        <TablePageSkeleton
          toolbar={MEMBERS_TOOLBAR}
          columns={memberColumns("member", "", () => undefined)}
        />
      </div>
    </PageShell>
  );
}
