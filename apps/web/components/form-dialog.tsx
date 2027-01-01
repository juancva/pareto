"use client";

import type { ComponentProps, ReactNode } from "react";
import type { FieldValues } from "react-hook-form";

import { SubmitForm } from "@/components/submit-form";
import { TASK_LAYOUT, TaskBody, TaskDialog, TaskError, TaskFooter } from "@/components/task-dialog";
import { Button } from "@/components/ui/button";

interface FormDialogProps<T extends FieldValues>
  extends
    Pick<ComponentProps<typeof SubmitForm<T>>, "form" | "submit">,
    Pick<ComponentProps<typeof TaskDialog>, "className" | "onOpenAutoFocus"> {
  open?: boolean;
  title: string;
  description: ReactNode;
  isSubmitting: boolean;
  canSubmit: boolean;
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
  canSubmit,
  submitLabel,
  submittingLabel,
  isDone,
  onClose,
  children,
  ...content
}: FormDialogProps<T>) {
  return (
    <TaskDialog
      open={open}
      title={title}
      description={description}
      isDescriptionLive={isDone !== undefined}
      isBusy={isSubmitting}
      onClose={onClose}
      {...content}
    >
      {isDone ? (
        <TaskFooter>
          <Button type="button" autoFocus onClick={onClose}>
            Done
          </Button>
        </TaskFooter>
      ) : (
        <SubmitForm form={form} submit={submit} className={TASK_LAYOUT}>
          <TaskBody>{children}</TaskBody>
          <TaskError message={form.formState.errors.root?.message as string | undefined} />
          <TaskFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit} aria-busy={isSubmitting}>
              {isSubmitting ? submittingLabel : submitLabel}
            </Button>
          </TaskFooter>
        </SubmitForm>
      )}
    </TaskDialog>
  );
}
