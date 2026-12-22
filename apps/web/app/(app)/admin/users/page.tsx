import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { createLoader } from "nuqs/server";
import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { adminUsersQueryOptions } from "@repo/hooks";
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
  const { profile } = await requireRole("admin");

  const queryClient = getQueryClient();
  const supabase = await createClient();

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
