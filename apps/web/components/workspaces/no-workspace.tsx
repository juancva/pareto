"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMyWorkspaces } from "@repo/hooks";

import { WorkspaceNotice } from "@/components/workspaces/workspace-notice";
import { workspaceRoot } from "@/lib/routes";

export function NoWorkspace() {
  const router = useRouter();
  const { data: workspaces, error, isFetching, isPaused } = useMyWorkspaces();
  const isCurrent = !isFetching && !isPaused && !error;
  const joined = isCurrent ? workspaces?.[0] : undefined;
  const joinedRoot = joined && workspaceRoot(joined.publicId);

  useEffect(() => {
    if (joinedRoot) router.replace(joinedRoot);
  }, [joinedRoot, router]);

  return (
    <WorkspaceNotice
      title="You do not belong to a workspace"
      description="Your account stays as it is."
    />
  );
}
