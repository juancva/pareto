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
  const withdrawal = useWithdrawInvitation(organization.id);

  const confirm = () =>
    withdrawal.mutate(invitation.id, {
      onSuccess: () => {
        toast.success("Invitation withdrawn");
        onClose();
      },
    });

  return (
    <ConfirmDialog
      title="Withdraw invitation"
      verb="Withdraw"
      change={withdrawal}
      onConfirm={confirm}
      onClose={onClose}
    >
      The link sent to <span className="text-foreground font-medium">{invitation.email}</span> stops
      working.
    </ConfirmDialog>
  );
}
