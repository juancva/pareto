import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { createLoader } from "nuqs/server";
import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { adminUsersQueryOptions } from "@pareto/hooks";
import { adminUsersSearchParams, toAdminUsersParams } from "./search-params";

export const metadata: Metadata = {
  title: "Users",
  description: "Manage user accounts, app roles, and access permissions.",
  openGraph: {
    title: "Users",
    description: "Manage user accounts, app roles, and access permissions.",
  },
};

const loadSearchParams = createLoader(adminUsersSearchParams);

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // requireRole is cached; the layout already called it, so this is a free
  // re-read. Needed here to surface the current admin's id for the
  // self-vs-other guard on the Reset password action.
  const { profile } = await requireRole("admin");

  const queryClient = getQueryClient();
  const supabase = await createClient();

  // Read the SAME nuqs searchParams the table reads, so the prefetch queryKey
  // matches the client useQuery. The shared parser map + toAdminUsersParams is
  // the SSoT; if it drifted, the prefetch would land on a different cache slot
  // and the client would skeleton + refetch.
  const params = toAdminUsersParams(await loadSearchParams(searchParams));
  await queryClient.prefetchQuery(adminUsersQueryOptions(supabase, params));

  return (
    <PageShell title="Users" description="Manage user accounts, roles, and access.">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AdminUsersTable currentUserId={profile.id} />
      </HydrationBoundary>
    </PageShell>
  );
}
