"use client";

import { useState } from "react";
import type { MyWorkspace, WorkspaceMember } from "@repo/hooks";
import type { WorkspaceRole } from "@repo/types/auth";
import { personName } from "@repo/utils";

import { ConflictDialog } from "@/components/conflict-dialog";
import { RolePicker } from "@/components/workspaces/role-picker";
import { TaskBody, TaskDialog, TaskError, TaskFooter } from "@/components/task-dialog";
import { Button } from "@/components/ui/button";
import { useSaveFailure } from "@/lib/hooks/use-save-failure";
import { useChangeMemberRole } from "@/lib/hooks/use-manage-workspace";
import { rolesManagedBy } from "@/lib/workspaces/workspace-roles";

interface ChangeRoleDialogProps {
  workspace: MyWorkspace;
  member: WorkspaceMember;
  onClose: () => void;
}

export function ChangeRoleDialog({ workspace, member, onClose }: ChangeRoleDialogProps) {
  const [draft, setDraft] = useState<{
    workspaceRole: WorkspaceRole;
    expectedRole: WorkspaceRole;
  } | null>(null);
  const workspaceRole = draft?.workspaceRole ?? member.workspaceRole;
  const { mutate, isPending, error } = useChangeMemberRole(workspace.id, onClose);
  const { message, conflict } = useSaveFailure(error);

  const save = () => {
    if (draft) mutate({ userId: member.id, ...draft });
  };

  return (
    <>
      <TaskDialog
        open={!conflict.open}
        title="Change role"
        description={
          <>
            Role of <span className="text-foreground font-medium">{personName(member)}</span> in{" "}
            {workspace.name}.
          </>
        }
        isBusy={isPending}
        onClose={onClose}
      >
        <TaskBody>
          <RolePicker
            roles={rolesManagedBy(workspace.workspaceRole)}
            value={workspaceRole}
            onChange={(next) =>
              setDraft({
                workspaceRole: next,
                expectedRole: draft?.expectedRole ?? member.workspaceRole,
              })
            }
            disabled={isPending}
          />
        </TaskBody>
        <TaskError message={message} />
        <TaskFooter>
          <Button variant="outline" disabled={isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={isPending || workspaceRole === member.workspaceRole} onClick={save}>
            {isPending ? "Saving..." : "Save role"}
          </Button>
        </TaskFooter>
      </TaskDialog>
      <ConflictDialog
        title={`Someone else changed the role of ${personName(member)}`}
        {...conflict}
        onLoadLatest={() => setDraft(null)}
      />
    </>
  );
}
