"use client";

import { useState } from "react";
import type { MyOrganization, OrganizationMember } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";

import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { RolePicker } from "@/components/organizations/role-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
      <Dialog
        open={!conflict.open}
        onOpenChange={(next) => {
          if (!next && !isPending) onClose();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change role</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              Role of <span className="text-foreground font-medium">{member.email}</span> in{" "}
              {organization.name}.
            </DialogDescription>
          </DialogHeader>
          <RolePicker
            roles={rolesManagedBy(organization.orgRole)}
            value={orgRole}
            onChange={(next) =>
              setDraft({ orgRole: next, expectedRole: draft?.expectedRole ?? member.orgRole })
            }
            disabled={isPending}
          />
          <FormAlert message={message} />
          <DialogFooter>
            <Button variant="outline" className="min-h-11" disabled={isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              className="min-h-11"
              disabled={isPending || orgRole === member.orgRole}
              onClick={save}
            >
              {isPending ? "Saving..." : "Save role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConflictDialog
        title={`Someone else changed the role of ${member.email}`}
        {...conflict}
        onLoadLatest={() => setDraft(null)}
      />
    </>
  );
}
