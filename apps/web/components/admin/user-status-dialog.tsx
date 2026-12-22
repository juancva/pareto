"use client";

import type { MouseEvent } from "react";
import { errorText } from "@repo/db/errors";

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
import { FormAlert } from "@/components/form-alert";
import { useDeactivateUser, useReactivateUser, type AdminUser } from "@/lib/hooks/use-admin-users";

const DEACTIVATE = {
  verb: "Deactivate",
  consequence: "This user will lose access immediately.",
  done: "User deactivated",
  unchanged: "User was already deactivated",
  variant: "destructive",
} as const;

const REACTIVATE = {
  verb: "Reactivate",
  consequence: "This user will regain access.",
  done: "User reactivated",
  unchanged: "User was already active",
  variant: "default",
} as const;

type Props = { user: AdminUser; onClose: () => void };

export function UserStatusDialog({ user, onClose }: Props) {
  const deactivate = useDeactivateUser();
  const reactivate = useReactivateUser();
  const change = user.isActive ? deactivate : reactivate;
  const copy = user.isActive ? DEACTIVATE : REACTIVATE;

  const handleConfirm = (event: MouseEvent) => {
    event.preventDefault();
    change.mutate(user.id, {
      onSuccess: (data) => {
        toast.success(data?.status === "no_change" ? copy.unchanged : copy.done);
        onClose();
      },
    });
  };

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next && !change.isPending) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.verb} user</AlertDialogTitle>
          <AlertDialogDescription>
            {copy.verb} <span className="text-foreground font-medium">{user.email}</span>?{" "}
            {copy.consequence}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={change.error && errorText(change.error)} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={change.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={copy.variant}
            onClick={handleConfirm}
            disabled={change.isPending}
          >
            {change.isPending ? "Processing..." : copy.verb}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
