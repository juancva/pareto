import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { myWorkspacesQueryOptions } from "@repo/hooks";

import { WorkspaceGate } from "@/components/workspaces/workspace-gate";
import { requireActiveUser } from "@/lib/auth/guards";
import { getQueryClient } from "@/lib/get-query-client";
import { notFound } from "next/navigation";
import { isWorkspaceId } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

interface WorkspaceLayoutProps {
  children: React.ReactNode;
  params: Promise<{ workspaceId: string }>;
}

export default async function WorkspaceLayout({ children, params }: WorkspaceLayoutProps) {
  await requireActiveUser();
  const { workspaceId } = await params;
  if (!isWorkspaceId(workspaceId)) notFound();
  const queryClient = getQueryClient();
  await queryClient.prefetchQuery(myWorkspacesQueryOptions(await createClient()));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <WorkspaceGate key={workspaceId} publicId={workspaceId}>
        {children}
      </WorkspaceGate>
    </HydrationBoundary>
  );
}
