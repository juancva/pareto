"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/ui/sonner";
import type { AdminUser } from "@repo/hooks";
import { useDeactivateUser, useReactivateUser } from "@/lib/hooks/use-admin-users";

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

  const confirm = () =>
    change.mutate(user.id, {
      onSuccess: ({ status }) => {
        toast.success(status === "no_change" ? copy.unchanged : copy.done);
        onClose();
      },
    });

  return (
    <ConfirmDialog
      title={`${copy.verb} user`}
      verb={copy.verb}
      variant={copy.variant}
      change={change}
      onConfirm={confirm}
      onClose={onClose}
    >
      {copy.verb} <span className="text-foreground font-medium">{user.email}</span>?{" "}
      {copy.consequence}
    </ConfirmDialog>
  );
}
