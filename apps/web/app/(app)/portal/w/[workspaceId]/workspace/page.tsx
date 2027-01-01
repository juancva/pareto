import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { createLoader } from "nuqs/server";
import {
  myWorkspacesQueryOptions,
  workspaceInvitationsQueryOptions,
  workspaceMembersQueryOptions,
} from "@repo/hooks";

import { WorkspacePage } from "@/components/workspaces/workspace-page";
import { requireActiveUser } from "@/lib/auth/guards";
import { getQueryClient } from "@/lib/get-query-client";
import { managesWorkspace } from "@/lib/workspaces/workspace-roles";
import { notFound } from "next/navigation";
import { isWorkspaceId } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import { membersSearchParams, toMembersParams } from "./search-params";

export const metadata: Metadata = {
  title: "Workspace",
  description:
    "Rename your workspace, see who belongs to it, invite people by email, change their roles, or leave it when you no longer need it.",
};

const loadSearchParams = createLoader(membersSearchParams);

interface PageProps {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function Page({ params, searchParams }: PageProps) {
  const { profile } = await requireActiveUser();
  const { workspaceId } = await params;
  if (!isWorkspaceId(workspaceId)) notFound();
  const members = toMembersParams(await loadSearchParams(searchParams), "");

  const supabase = await createClient();
  const queryClient = getQueryClient();
  const mine = myWorkspacesQueryOptions(supabase);
  await queryClient.prefetchQuery(mine);
  const workspace = queryClient
    .getQueryData(mine.queryKey)
    ?.find(({ publicId }) => publicId === workspaceId);
  if (workspace) {
    await Promise.all([
      queryClient.prefetchQuery(workspaceMembersQueryOptions(supabase, workspace.id, members)),
      managesWorkspace(workspace.workspaceRole) &&
        queryClient.prefetchQuery(workspaceInvitationsQueryOptions(supabase, workspace.id)),
    ]);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <WorkspacePage publicId={workspaceId} viewerId={profile.id} />
    </HydrationBoundary>
  );
}
