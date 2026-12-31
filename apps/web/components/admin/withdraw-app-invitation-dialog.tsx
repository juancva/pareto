"use client";

import type { AppInvitation } from "@repo/hooks";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/ui/sonner";
import { useWithdrawAppInvitation } from "@/lib/hooks/use-admin-users";

interface WithdrawAppInvitationDialogProps {
  invitation: AppInvitation;
  onClose: () => void;
}

export function WithdrawAppInvitationDialog({
  invitation,
  onClose,
}: WithdrawAppInvitationDialogProps) {
  const withdrawal = useWithdrawAppInvitation();

  return (
    <ConfirmDialog
      title="Withdraw invitation"
      verb="Withdraw"
      change={withdrawal}
      onConfirm={() =>
        withdrawal.mutate(invitation.id, {
          onSuccess: () => {
            toast.success("Invitation withdrawn");
            onClose();
          },
        })
      }
      onClose={onClose}
    >
      The link sent to <span className="text-foreground font-medium">{invitation.email}</span> stops
      working.
    </ConfirmDialog>
  );
}
