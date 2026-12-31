"use client";

import { useState } from "react";
import type { MyOrganization, OrganizationMember } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";

import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { RolePicker } from "@/components/organizations/role-picker";
import { TaskBody, TaskDialog, TaskFooter } from "@/components/task-dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useSaveFailure } from "@/lib/hooks/use-save-failure";
import { useChangeMemberRole } from "@/lib/hooks/use-manage-organization";
import { rolesManagedBy } from "@/lib/organizations/org-roles";

interface ChangeRoleDialogProps {
  organization: MyOrganization;
  member: OrganizationMember;
  onClose: () => void;
}

export function ChangeRoleDialog({ organization, member, onClose }: ChangeRoleDialogProps) {
  const [draft, setDraft] = useState<{ orgRole: OrgRole; expectedRole: OrgRole } | null>(null);
  const orgRole = draft?.orgRole ?? member.orgRole;
  const { mutate, isPending, error } = useChangeMemberRole(organization.id, () => {
    toast.success("Role changed");
    onClose();
  });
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
            Role of <span className="text-foreground font-medium">{member.email}</span> in{" "}
            {organization.name}.
          </>
        }
        isBusy={isPending}
        onClose={onClose}
      >
        <TaskBody>
          <RolePicker
            roles={rolesManagedBy(organization.orgRole)}
            value={orgRole}
            onChange={(next) =>
              setDraft({ orgRole: next, expectedRole: draft?.expectedRole ?? member.orgRole })
            }
            disabled={isPending}
          />
          <FormAlert message={message} />
        </TaskBody>
        <TaskFooter>
          <Button variant="outline" disabled={isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={isPending || orgRole === member.orgRole} onClick={save}>
            {isPending ? "Saving..." : "Save role"}
          </Button>
        </TaskFooter>
      </TaskDialog>
      <ConflictDialog
        title={`Someone else changed the role of ${member.email}`}
        {...conflict}
        onLoadLatest={() => setDraft(null)}
      />
    </>
  );
}
