"use client";

import { EMAIL_COLUMNS } from "@/components/admin/emails/email-columns";
import { TablePageSkeleton } from "@/components/data-table/table-page-skeleton";
import { PageShell } from "@/components/page-shell";
import { EMAILS_PAGE } from "@/lib/pages";
import { EMAILS_TOOLBAR } from "@/lib/data-table/toolbar-shapes";

export default function Loading() {
  return (
    <PageShell {...EMAILS_PAGE}>
      <TablePageSkeleton toolbar={EMAILS_TOOLBAR} columns={EMAIL_COLUMNS} />
    </PageShell>
  );
}
