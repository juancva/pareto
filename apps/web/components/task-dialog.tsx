"use client";

import type { ComponentProps, ReactNode } from "react";
import { cn } from "@repo/utils";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const FULL_SCREEN_ON_A_PHONE =
  "max-md:top-0 max-md:left-0 max-md:flex max-md:h-dvh max-md:max-h-none max-md:max-w-none! max-md:translate-0 max-md:flex-col max-md:gap-0 max-md:overflow-hidden max-md:rounded-none max-md:p-0 max-md:ring-0";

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
  children,
  ...content
}: TaskDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (open && !next && !isBusy) onClose();
      }}
    >
      <DialogContent className={cn(className, FULL_SCREEN_ON_A_PHONE)} {...content}>
        <DialogHeader className="max-md:shrink-0 max-md:border-b max-md:py-4 max-md:pr-14 max-md:pl-4">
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

export const TASK_LAYOUT = "flex flex-col gap-6 max-md:min-h-0 max-md:flex-1 max-md:gap-0";

export function TaskBody({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 max-md:min-h-0 max-md:flex-1 max-md:overflow-y-auto max-md:p-4">
      {children}
    </div>
  );
}

export function TaskFooter({ children }: { children: ReactNode }) {
  return (
    <DialogFooter className="max-md:mt-auto max-md:shrink-0 max-md:flex-row max-md:border-t max-md:px-4 max-md:pt-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:*:flex-1">
      {children}
    </DialogFooter>
  );
}
