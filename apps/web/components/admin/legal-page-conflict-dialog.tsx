"use client";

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

interface LegalPageConflictDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoadLatest: () => void;
}

export function LegalPageConflictDialog({
  open,
  onOpenChange,
  onLoadLatest,
}: LegalPageConflictDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Another admin edited this page</AlertDialogTitle>
          <AlertDialogDescription>
            Someone else saved changes while you were editing. Loading the latest version will
            replace your in-progress edits. You can keep editing and try again later if you want to
            compare first.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus>Keep editing</AlertDialogCancel>
          <AlertDialogAction onClick={onLoadLatest}>Load latest</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
