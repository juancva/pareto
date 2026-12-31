import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { ManagedUsers } from "@/components/admin/managed-users";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { adminUsersQueryOptions, appInvitationsQueryOptions } from "@repo/hooks";
import {
  APP_INVITATIONS_COUNT_PARAMS,
  loadAdminUsersSearchParams,
  toAdminUsersParams,
  toAppInvitationsParams,
} from "./search-params";

export const metadata: Metadata = {
  title: "Users",
  description: "Manage user accounts, app roles, and access permissions.",
};

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { profile } = await requireRole("admin");

  const queryClient = getQueryClient();
  const supabase = await createClient();

  const state = await loadAdminUsersSearchParams(searchParams);
  await Promise.all([
    queryClient.prefetchQuery(adminUsersQueryOptions(supabase, toAdminUsersParams(state, ""))),
    queryClient.prefetchQuery(
      appInvitationsQueryOptions(supabase, toAppInvitationsParams(state, "")),
    ),
    queryClient.prefetchQuery(appInvitationsQueryOptions(supabase, APP_INVITATIONS_COUNT_PARAMS)),
  ]);

  return (
    <PageShell title="Users" description="Manage user accounts, roles, and access.">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <ManagedUsers currentUserId={profile.id} />
      </HydrationBoundary>
    </PageShell>
  );
}
