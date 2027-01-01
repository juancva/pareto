"use client";

import type { MyOrganization, OrganizationMember } from "@repo/hooks";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useRemoveMember } from "@/lib/hooks/use-manage-organization";

interface RemoveMemberDialogProps {
  organization: MyOrganization;
  member: OrganizationMember;
  onClose: () => void;
}

export function RemoveMemberDialog({ organization, member, onClose }: RemoveMemberDialogProps) {
  const removal = useRemoveMember(organization.id, onClose);

  return (
    <ConfirmDialog
      title="Remove member"
      verb="Remove"
      change={removal}
      onConfirm={() => removal.mutate(member.id)}
      onClose={onClose}
    >
      Remove <span className="text-foreground font-medium">{member.email}</span> from{" "}
      {organization.name}? They lose access immediately.
    </ConfirmDialog>
  );
}
