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

interface ConflictDialogProps {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoadLatest: () => void;
}

export function ConflictDialog({ title, open, onOpenChange, onLoadLatest }: ConflictDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            Someone else saved changes while you were editing, so yours cannot be saved. Loading the
            latest version replaces your edits. To keep a copy, choose Keep editing and copy your
            text first.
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
