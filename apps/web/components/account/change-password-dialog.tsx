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
import { Separator } from "@/components/ui/separator";
import { CurrentPasswordField } from "@/components/auth/current-password-field";
import {
  NEW_PASSWORD_ERRORS,
  NewPasswordFields,
  PASSWORD_UPDATED,
} from "@/components/auth/new-password-fields";
import { FormDialog } from "@/components/form-dialog";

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
  const submission = useSubmitForm<ChangePasswordWithCurrentValues>({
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
    <FormDialog
      {...submission}
      title="Change password"
      description="Enter your current password and choose a new one."
      submitLabel="Update password"
      submittingLabel="Updating..."
      onClose={onClose}
    >
      <CurrentPasswordField
        control={submission.form.control}
        name="currentPassword"
        description="Just confirming it’s you before we change your password."
        autoFocus
      />
      <Separator />
      <div className="flex flex-col gap-4">
        <NewPasswordFields />
      </div>
      {humanCheck}
    </FormDialog>
  );
}
