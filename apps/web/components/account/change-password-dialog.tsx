"use client";

import { createClient } from "@repo/db";
import {
  changePasswordWithCurrentSchema,
  type ChangePasswordWithCurrentValues,
} from "@repo/validators";
import { confirmCurrentPassword } from "@/lib/auth/confirm-current-password";
import { useHumanCheck, type SendAsHuman } from "@/lib/auth/use-human-check";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { CurrentPasswordField } from "@/components/auth/current-password-field";
import {
  NEW_PASSWORD_ERRORS,
  NewPasswordFields,
  PASSWORD_UPDATED,
} from "@/components/auth/new-password-fields";
import { SubmitForm } from "@/components/submit-form";

interface ChangePasswordDialogProps {
  email: string;
  onClose: () => void;
}

async function changePassword(
  email: string,
  { currentPassword, password }: ChangePasswordWithCurrentValues,
  asHuman: SendAsHuman,
): Promise<void> {
  await asHuman((captchaToken) =>
    confirmCurrentPassword({ email, password: currentPassword }, captchaToken),
  );

  const { error } = await createClient().auth.updateUser({
    password,
    current_password: currentPassword,
  });
  if (error) throw error;
}

export function ChangePasswordDialog({ email, onClose }: ChangePasswordDialogProps) {
  const { humanCheck, asHuman } = useHumanCheck();
  const { form, isSubmitting, submit } = useSubmitForm<ChangePasswordWithCurrentValues>({
    source: "change-password",
    schema: changePasswordWithCurrentSchema,
    defaultValues: { currentPassword: "", password: "", confirmPassword: "" },
    fieldOf: { ...NEW_PASSWORD_ERRORS, wrong_current_password: "currentPassword" },
    onSubmit: async (values) => {
      await changePassword(email, values, asHuman);
      toast.success(PASSWORD_UPDATED);
      onClose();
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !isSubmitting) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>Enter your current password and choose a new one.</DialogDescription>
        </DialogHeader>
        <SubmitForm form={form} submit={submit} className="flex flex-col gap-6">
          <CurrentPasswordField
            control={form.control}
            name="currentPassword"
            description="Just confirming it’s you before we change your password."
            autoFocus
          />
          <Separator />
          <div className="flex flex-col gap-4">
            <NewPasswordFields />
          </div>
          {humanCheck}
          <AuthFormError form={form} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Updating..." : "Update password"}
            </Button>
          </DialogFooter>
        </SubmitForm>
      </DialogContent>
    </Dialog>
  );
}
