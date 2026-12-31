"use client";

import type { UseMutationResult } from "@tanstack/react-query";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/ui/sonner";

interface WithdrawInvitationDialogProps {
  invitation: { id: string; email: string };
  withdrawal: UseMutationResult<unknown, Error, string>;
  onClose: () => void;
}

export function WithdrawInvitationDialog({
  invitation,
  withdrawal,
  onClose,
}: WithdrawInvitationDialogProps) {
  const close = () => {
    withdrawal.reset();
    onClose();
  };

  return (
    <ConfirmDialog
      title="Withdraw invitation"
      verb="Withdraw"
      change={withdrawal}
      onConfirm={() =>
        withdrawal.mutate(invitation.id, {
          onSuccess: () => {
            toast.success("Invitation withdrawn");
            close();
          },
        })
      }
      onClose={close}
    >
      The link sent to <span className="text-foreground font-medium">{invitation.email}</span> stops
      working.
    </ConfirmDialog>
  );
}
