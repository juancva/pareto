"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ERROR_TEXT, errorText } from "@repo/db/errors";
import { workspaceKeys, useMyWorkspaces, type MyWorkspace } from "@repo/hooks";

import { ErrorState } from "@/components/error-state";
import { WorkspaceNotice } from "@/components/workspaces/workspace-notice";
import { rememberLastWorkspace } from "@/lib/workspaces/last-visited";

interface WorkspaceGateProps {
  publicId: string;
  children: React.ReactNode;
}

export function WorkspaceGate({ publicId, children }: WorkspaceGateProps) {
  const { data: workspaces, error, isFetching, isPaused, refetch } = useMyWorkspaces();
  const current = workspaces?.find((mine) => mine.publicId === publicId);
  const isMember = current !== undefined;
  const [lastSeen, setLastSeen] = useState<MyWorkspace>();
  if (current && current !== lastSeen) setLastSeen(current);
  useRememberVisit(current);

  const readFailed = error !== null || isPaused;
  const [isRefused, setIsRefused] = useState(false);
  if (!isRefused && !isMember && !isFetching && !readFailed) setIsRefused(true);

  if (isMember) return children;
  if (isRefused) return <Refusal lastSeen={lastSeen} next={workspaces?.[0]} />;
  if (isFetching) return null;
  return <CouldNotRead error={error} onRetry={() => refetch()} />;
}

function useRememberVisit(workspace: MyWorkspace | undefined) {
  const publicId = workspace?.publicId;
  useEffect(() => {
    if (publicId) rememberLastWorkspace(publicId);
  }, [publicId]);
}

function CouldNotRead({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  return (
    <div className="flex p-4 lg:p-8">
      <ErrorState
        title="Could not load your workspaces"
        description={error ? errorText(error) : ERROR_TEXT.network}
        onRetry={onRetry}
      />
    </div>
  );
}

interface RefusalProps {
  lastSeen?: MyWorkspace;
  next?: MyWorkspace;
}

function Refusal({ lastSeen, next }: RefusalProps) {
  const queryClient = useQueryClient();
  const closedId = lastSeen?.id;
  useEffect(() => {
    if (closedId) queryClient.removeQueries({ queryKey: workspaceKeys.one(closedId) });
  }, [closedId, queryClient]);

  return lastSeen === undefined ? (
    <WorkspaceNotice
      title="This workspace is not available to you"
      description="The link is wrong, or you are not a member."
      next={next}
    />
  ) : (
    <WorkspaceNotice
      title={`You no longer have access to ${lastSeen.name}`}
      description="You are not a member anymore, or the workspace no longer exists."
      next={next}
    />
  );
}
