"use client";

import type { MyWorkspace, WorkspaceMember } from "@repo/hooks";
import { personName } from "@repo/utils";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useRemoveMember } from "@/lib/hooks/use-manage-workspace";

interface RemoveMemberDialogProps {
  workspace: MyWorkspace;
  member: WorkspaceMember;
  onClose: () => void;
}

export function RemoveMemberDialog({ workspace, member, onClose }: RemoveMemberDialogProps) {
  const removal = useRemoveMember(workspace.id, onClose);

  return (
    <ConfirmDialog
      title="Remove member"
      verb="Remove"
      change={removal}
      onConfirm={() => removal.mutate(member.id)}
      onClose={onClose}
    >
      Remove <span className="text-foreground font-medium">{personName(member)}</span> from{" "}
      {workspace.name}? They lose access immediately.
    </ConfirmDialog>
  );
}
