"use client";

import type { ComponentProps, ReactNode } from "react";
import { cn } from "@repo/utils";

import { FormAlert } from "@/components/form-alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFocusReturn } from "@/lib/hooks/use-focus-return";

const FITS_THE_SCREEN = "flex max-h-[85dvh] flex-col overflow-hidden";
const FULL_SCREEN_ON_A_PHONE =
  "max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-none max-md:max-w-none! max-md:translate-0 max-md:gap-0 max-md:rounded-none max-md:p-0 max-md:ring-0";

interface TaskDialogProps extends Pick<
  ComponentProps<typeof DialogContent>,
  "className" | "onOpenAutoFocus"
> {
  open: boolean;
  title: string;
  description: ReactNode;
  isDescriptionLive?: boolean;
  isBusy: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function TaskDialog({
  open,
  title,
  description,
  isDescriptionLive = false,
  isBusy,
  onClose,
  className,
  onOpenAutoFocus,
  children,
}: TaskDialogProps) {
  const { rememberOpener, returnToOpener } = useFocusReturn();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (open && !next && !isBusy) onClose();
      }}
    >
      <DialogContent
        className={cn(className, FITS_THE_SCREEN, FULL_SCREEN_ON_A_PHONE)}
        onOpenAutoFocus={(event) => {
          rememberOpener();
          onOpenAutoFocus?.(event);
        }}
        onCloseAutoFocus={returnToOpener}
      >
        <DialogHeader className="shrink-0 max-md:border-b max-md:py-4 max-md:pr-14 max-md:pl-4">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription
            role={isDescriptionLive ? "status" : undefined}
            className="wrap-anywhere"
          >
            {description}
          </DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export const TASK_LAYOUT = "flex min-h-0 flex-1 flex-col gap-6 max-md:gap-0";

export function TaskBody({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto max-md:p-4 md:-m-1 md:p-1">
      {children}
    </div>
  );
}

export function TaskError({ message }: { message: string | null | undefined }) {
  return (
    <div className="shrink-0 empty:hidden max-md:px-4 max-md:pb-3">
      <FormAlert message={message} />
    </div>
  );
}

export function TaskFooter({ children }: { children: ReactNode }) {
  return (
    <DialogFooter className="shrink-0 max-md:mt-auto max-md:flex-row max-md:border-t max-md:px-4 max-md:pt-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:*:flex-1">
      {children}
    </DialogFooter>
  );
}
