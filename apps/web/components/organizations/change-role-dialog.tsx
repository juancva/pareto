"use client";

import { useState } from "react";
import { errorText } from "@repo/db/errors";
import type { MyOrganization, OrganizationMember } from "@repo/hooks";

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
import { useChangeMemberRole } from "@/lib/hooks/use-manage-organization";
import { rolesManagedBy } from "@/lib/organizations/org-roles";

interface ChangeRoleDialogProps {
  organization: MyOrganization;
  member: OrganizationMember;
  onClose: () => void;
}

export function ChangeRoleDialog({ organization, member, onClose }: ChangeRoleDialogProps) {
  const [orgRole, setOrgRole] = useState(member.orgRole);
  const { mutate, isPending, error } = useChangeMemberRole(organization.id);

  const save = () =>
    mutate(
      { userId: member.id, orgRole },
      {
        onSuccess: () => {
          toast.success("Role changed");
          onClose();
        },
      },
    );

  return (
    <Dialog
      open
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
          onChange={setOrgRole}
          disabled={isPending}
        />
        <FormAlert message={error && errorText(error)} />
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
  );
}
