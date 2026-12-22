"use client";

import type { MouseEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { errorText } from "@repo/db/errors";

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
import { Spinner } from "@/components/ui/spinner";
import { unwrapAction } from "@/lib/actions/types";
import { generateRecoveryLinkAction } from "@/lib/admin/server-actions";
import { reportFailure } from "@/lib/errors/report-failure";
import { useResetUserPassword, type AdminUser } from "@/lib/hooks/use-admin-users";
import { FormAlert } from "@/components/form-alert";
import { RecoveryLinkView } from "@/components/admin/recovery-link-view";

type Props = {
  user: AdminUser;
  onClose: () => void;
};

function userDisplayName(user: AdminUser): string {
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return name || user.email;
}

function useRecoveryLink(user: AdminUser) {
  return useMutation({
    mutationFn: async () => unwrapAction(await generateRecoveryLinkAction({ email: user.email })),
    onError: (err) => reportFailure("admin.recovery-link", err, { userId: user.id }),
  });
}

export function ResetPasswordDialog({ user, onClose }: Props) {
  const resetPwd = useResetUserPassword();
  const recoveryLink = useRecoveryLink(user);
  const isBusy = resetPwd.isPending || recoveryLink.isPending;

  const handleReset = (event: MouseEvent) => {
    event.preventDefault();
    recoveryLink.reset();
    resetPwd.mutate(
      { userId: user.id, email: user.email },
      {
        onSuccess: () => {
          toast.success(`Password reset email sent to ${user.email}`);
          onClose();
        },
      },
    );
  };

  const handleGetLink = () => {
    resetPwd.reset();
    recoveryLink.mutate();
  };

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
            title="Reset password link"
            description="Copy this link and share it with the user securely. It expires per Supabase auth settings."
            link={recoveryLink.data.actionLink}
          />
        ) : (
          <>
            <ResetPasswordHeader user={user} />
            <FormAlert message={failureText(resetPwd.error ?? recoveryLink.error)} />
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
                {recoveryLink.isPending ? <Pending label="Generating..." /> : "Get reset link"}
              </Button>
              <AlertDialogAction onClick={handleReset} disabled={isBusy} className="min-w-[9rem]">
                {resetPwd.isPending ? <Pending label="Sending..." /> : "Send reset email"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function failureText(error: Error | null): string | null {
  return error && errorText(error);
}

function ResetPasswordHeader({ user }: { user: AdminUser }) {
  return (
    <AlertDialogHeader>
      <AlertDialogTitle>Reset password</AlertDialogTitle>
      <AlertDialogDescription>
        Reset password for{" "}
        <span className="text-foreground font-medium">{userDisplayName(user)}</span>
        {" ("}
        <span className="text-foreground font-medium">{user.email}</span>
        {"). Either send them a reset email or copy a one-time link to share manually."}
      </AlertDialogDescription>
    </AlertDialogHeader>
  );
}

function Pending({ label }: { label: string }) {
  return (
    <>
      <Spinner className="mr-2" aria-hidden="true" />
      {label}
    </>
  );
}
