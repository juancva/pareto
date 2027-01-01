"use client";

import type { MouseEvent } from "react";
import { errorText } from "@repo/db/errors";
import { personName } from "@repo/utils";

import { toast } from "@/components/ui/sonner";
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
import type { AdminUser } from "@repo/hooks";
import { useResetUserPassword } from "@/lib/hooks/use-admin-users";
import { FormAlert } from "@/components/form-alert";

type Props = {
  user: AdminUser;
  onClose: () => void;
};

export function ResetPasswordDialog({ user, onClose }: Props) {
  const resetPwd = useResetUserPassword();

  const handleReset = (event: MouseEvent) => {
    event.preventDefault();
    resetPwd.mutate(user.id, {
      onSuccess: ({ email }) => {
        toast.success(`Password reset email sent to ${email}`);
        onClose();
      },
    });
  };

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next && !resetPwd.isPending) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reset password</AlertDialogTitle>
          <AlertDialogDescription>
            Email <span className="text-foreground font-medium">{personName(user)}</span>
            {" ("}
            <span className="text-foreground font-medium">{user.email}</span>
            {") a link to set a new password."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={resetPwd.error && errorText(resetPwd.error)} />
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost" disabled={resetPwd.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleReset}
            disabled={resetPwd.isPending}
            className="min-w-[9rem]"
          >
            {resetPwd.isPending ? "Sending..." : "Send reset email"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
