"use client";

import { EMAIL_COLUMNS } from "@/components/admin/emails/email-columns";
import { TablePageSkeleton } from "@/components/data-table/table-page-skeleton";
import { PageShell } from "@/components/page-shell";
import { EMAILS_PAGE } from "@/lib/pages";

export default function Loading() {
  return (
    <PageShell {...EMAILS_PAGE}>
      <TablePageSkeleton columns={EMAIL_COLUMNS} />
    </PageShell>
  );
}
