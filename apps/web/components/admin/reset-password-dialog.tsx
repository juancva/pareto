"use client";

import { useState, type MouseEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { errorText } from "@repo/db/errors";
import { personName } from "@repo/utils";

import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { callAction } from "@/lib/actions/call-action";
import { generateRecoveryLinkAction } from "@/lib/admin/server-actions";
import { reportFailure } from "@/lib/errors/report-failure";
import type { AdminUser } from "@repo/hooks";
import { useResetUserPassword } from "@/lib/hooks/use-admin-users";
import { FormAlert } from "@/components/form-alert";
import { RecoveryLinkView } from "@/components/admin/recovery-link-view";

type Props = {
  user: AdminUser;
  onClose: () => void;
};

function useRecoveryLink(user: AdminUser) {
  return useMutation({
    mutationFn: () => callAction(() => generateRecoveryLinkAction({ userId: user.id })),
    onError: (err) => reportFailure("admin.recovery-link", err, { userId: user.id }),
  });
}

export function ResetPasswordDialog({ user, onClose }: Props) {
  const [emailAtOpening] = useState(user.email);
  const resetPwd = useResetUserPassword();
  const recoveryLink = useRecoveryLink(user);
  const isBusy = resetPwd.isPending || recoveryLink.isPending;

  const handleReset = (event: MouseEvent) => {
    event.preventDefault();
    recoveryLink.reset();
    resetPwd.mutate(user.id, {
      onSuccess: ({ email }) => {
        toast.success(`Password reset email sent to ${email}`);
        onClose();
      },
    });
  };

  const handleGetLink = () => {
    resetPwd.reset();
    recoveryLink.mutate();
  };
  const failure = resetPwd.error ?? recoveryLink.error;

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next && !isBusy) onClose();
      }}
    >
      <AlertDialogContent>
        {recoveryLink.data ? (
          <RecoveryLinkView
            link={recoveryLink.data.actionLink}
            email={recoveryLink.data.email}
            emailAtOpening={emailAtOpening}
          />
        ) : (
          <>
            <ResetPasswordHeader user={user} />
            <FormAlert message={failure && errorText(failure)} />
            <AlertDialogFooter className="gap-3 sm:gap-3">
              <AlertDialogCancel variant="ghost" disabled={isBusy}>
                Cancel
              </AlertDialogCancel>
              <Button
                type="button"
                variant="outline"
                onClick={handleGetLink}
                disabled={isBusy}
                className="min-w-[8rem]"
              >
                {recoveryLink.isPending ? "Generating..." : "Get reset link"}
              </Button>
              <AlertDialogAction onClick={handleReset} disabled={isBusy} className="min-w-[9rem]">
                {resetPwd.isPending ? "Sending..." : "Send reset email"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ResetPasswordHeader({ user }: { user: AdminUser }) {
  return (
    <AlertDialogHeader>
      <AlertDialogTitle>Reset password</AlertDialogTitle>
      <AlertDialogDescription>
        Reset password for <span className="text-foreground font-medium">{personName(user)}</span>
        {" ("}
        <span className="text-foreground font-medium">{user.email}</span>
        {"). Either send them a reset email or copy a one-time link to share manually."}
      </AlertDialogDescription>
    </AlertDialogHeader>
  );
}
