"use client";

import { useState } from "react";
import { useMyWorkspaces } from "@repo/hooks";

import { InviteDialog } from "@/components/workspaces/invite-dialog";
import { InvitePersonButton } from "@/components/workspaces/invite-person-button";
import { LeaveWorkspace } from "@/components/workspaces/leave-workspace";
import { ManagedPeople } from "@/components/workspaces/managed-people";
import { MembersTable } from "@/components/workspaces/members-table";
import { WorkspaceNameForm } from "@/components/workspaces/workspace-name-form";
import { PageShell } from "@/components/page-shell";
import { managesWorkspace } from "@/lib/workspaces/workspace-roles";

interface WorkspacePageProps {
  publicId: string;
  viewerId: string;
}

export function WorkspacePage({ publicId, viewerId }: WorkspacePageProps) {
  const { data: workspaces } = useMyWorkspaces();
  const [isInviting, setIsInviting] = useState(false);
  const workspace = workspaces?.find((mine) => mine.publicId === publicId);
  if (!workspace) return null;
  const isManager = managesWorkspace(workspace.workspaceRole);
  if (isInviting && !isManager) setIsInviting(false);
  const invite = () => setIsInviting(true);

  return (
    <PageShell title="Workspace" description={`Name and people of ${workspace.name}.`}>
      {isManager && <WorkspaceNameForm workspace={workspace} />}
      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{isManager ? "People" : "Members"}</h2>
          {isManager && <InvitePersonButton onClick={invite} />}
        </div>
        {isManager ? (
          <ManagedPeople workspace={workspace} viewerId={viewerId} onInvite={invite} />
        ) : (
          <MembersTable workspace={workspace} viewerId={viewerId} />
        )}
      </section>
      <LeaveWorkspace workspace={workspace} viewerId={viewerId} />
      {isInviting && <InviteDialog workspace={workspace} onClose={() => setIsInviting(false)} />}
    </PageShell>
  );
}
