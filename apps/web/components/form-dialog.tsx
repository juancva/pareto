"use client";

import type { ComponentProps, ReactNode } from "react";
import type { FieldValues } from "react-hook-form";

import { AuthFormError } from "@/components/auth/auth-form-error";
import { SubmitForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface FormDialogProps<T extends FieldValues>
  extends
    Pick<ComponentProps<typeof SubmitForm<T>>, "form" | "submit">,
    Pick<ComponentProps<typeof DialogContent>, "className" | "onOpenAutoFocus"> {
  open?: boolean;
  title: string;
  description: ReactNode;
  isSubmitting: boolean;
  submitLabel: string;
  submittingLabel: string;
  isDone?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function FormDialog<T extends FieldValues>({
  open = true,
  title,
  description,
  form,
  submit,
  isSubmitting,
  submitLabel,
  submittingLabel,
  isDone,
  onClose,
  children,
  ...content
}: FormDialogProps<T>) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (open && !next && !isSubmitting) onClose();
      }}
    >
      <DialogContent {...content}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription
            role={isDone === undefined ? undefined : "status"}
            className="wrap-anywhere"
          >
            {description}
          </DialogDescription>
        </DialogHeader>
        {isDone ? (
          <DialogFooter>
            <Button type="button" autoFocus onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        ) : (
          <SubmitForm form={form} submit={submit} className="flex flex-col gap-6">
            {children}
            <AuthFormError form={form} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
                {isSubmitting ? submittingLabel : submitLabel}
              </Button>
            </DialogFooter>
          </SubmitForm>
        )}
      </DialogContent>
    </Dialog>
  );
}
