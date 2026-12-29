import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { createLoader } from "nuqs/server";
import { AdminAuditLogTable } from "@/components/admin/admin-audit-log-table";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { adminAuditLogsQueryOptions } from "@repo/hooks";
import { adminAuditLogsSearchParams, toAdminAuditLogsParams } from "./search-params";

const DESCRIPTION = "Review recorded account, organization and administration changes.";

export const metadata: Metadata = { title: "Audit logs", description: DESCRIPTION };

const loadSearchParams = createLoader(adminAuditLogsSearchParams);

export default async function AdminAuditLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole("admin");

  const queryClient = getQueryClient();
  const supabase = await createClient();

  const params = toAdminAuditLogsParams(await loadSearchParams(searchParams), null);
  await queryClient.prefetchQuery(adminAuditLogsQueryOptions(supabase, params));

  return (
    <PageShell title="Audit logs" description={DESCRIPTION}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AdminAuditLogTable />
      </HydrationBoundary>
    </PageShell>
  );
}
