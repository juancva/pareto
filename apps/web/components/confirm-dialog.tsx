"use client";

import type { ReactNode } from "react";
import { errorText } from "@repo/db/errors";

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

interface ConfirmDialogProps {
  title: string;
  verb: string;
  variant?: "destructive" | "default";
  change: { isPending: boolean; error: Error | null };
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function ConfirmDialog({
  title,
  verb,
  variant = "destructive",
  change: { isPending, error },
  onConfirm,
  onClose,
  children,
}: ConfirmDialogProps) {
  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next && !isPending) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">{title}</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">{children}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={error && errorText(error)} />
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11" disabled={isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant={variant}
            className="min-h-11"
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {isPending ? "Processing..." : verb}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
