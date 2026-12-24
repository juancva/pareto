"use client";

import type { MyOrganization, OrganizationMember } from "@repo/hooks";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/ui/sonner";
import { useRemoveMember } from "@/lib/hooks/use-manage-organization";

interface RemoveMemberDialogProps {
  organization: MyOrganization;
  member: OrganizationMember;
  onClose: () => void;
}

export function RemoveMemberDialog({ organization, member, onClose }: RemoveMemberDialogProps) {
  const removal = useRemoveMember(organization.id);

  const confirm = () =>
    removal.mutate(member.id, {
      onSuccess: () => {
        toast.success("Member removed");
        onClose();
      },
    });

  return (
    <ConfirmDialog
      title="Remove member"
      verb="Remove"
      change={removal}
      onConfirm={confirm}
      onClose={onClose}
    >
      Remove <span className="text-foreground font-medium">{member.email}</span> from{" "}
      {organization.name}? They lose access immediately.
    </ConfirmDialog>
  );
}
