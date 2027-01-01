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
import { useFocusReturn } from "@/lib/hooks/use-focus-return";

interface ConfirmDialogProps {
  title: string;
  verb: string;
  variant?: "destructive" | "default";
  change?: { isPending: boolean; error: Error | null };
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function ConfirmDialog({
  title,
  verb,
  variant = "destructive",
  change: { isPending, error } = { isPending: false, error: null },
  onConfirm,
  onClose,
  children,
}: ConfirmDialogProps) {
  const { rememberOpener, returnToOpener } = useFocusReturn();

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next && !isPending) onClose();
      }}
    >
      <AlertDialogContent onOpenAutoFocus={rememberOpener} onCloseAutoFocus={returnToOpener}>
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">{title}</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">{children}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={error && errorText(error)} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={variant}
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
