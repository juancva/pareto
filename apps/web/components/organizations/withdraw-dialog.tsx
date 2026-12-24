"use client";

import type { MyOrganization, PendingInvitation } from "@repo/hooks";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/ui/sonner";
import { useWithdrawInvitation } from "@/lib/hooks/use-manage-organization";

interface WithdrawDialogProps {
  organization: MyOrganization;
  invitation: PendingInvitation;
  onClose: () => void;
}

export function WithdrawDialog({ organization, invitation, onClose }: WithdrawDialogProps) {
  const withdrawal = useWithdrawInvitation(organization.id, () => {
    toast.success("Invitation withdrawn");
    onClose();
  });

  return (
    <ConfirmDialog
      title="Withdraw invitation"
      verb="Withdraw"
      change={withdrawal}
      onConfirm={() => withdrawal.mutate(invitation.id)}
      onClose={onClose}
    >
      The link sent to <span className="text-foreground font-medium">{invitation.email}</span> stops
      working.
    </ConfirmDialog>
  );
}
