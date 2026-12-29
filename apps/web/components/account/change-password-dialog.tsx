"use client";

import { useEffect, type ReactNode } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClient } from "@repo/db";
import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import {
  changePasswordWithCurrentSchema,
  type ChangePasswordWithCurrentValues,
} from "@repo/validators";
import { confirmCurrentPassword } from "@/lib/auth/confirm-current-password";
import { useHumanCheck, type SendAsHuman } from "@/lib/auth/use-human-check";
import { reportFailure, reportHiddenFailure } from "@/lib/errors/report-failure";
import { keepFocusOnPress } from "@/lib/keep-focus-on-press";
import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { ConfirmPasswordField } from "@/components/auth/confirm-password-field";
import { CurrentPasswordField } from "@/components/auth/current-password-field";
import { PasswordFieldGroup } from "@/components/auth/password-field-group";

interface ChangePasswordDialogProps {
  email: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const FIELD_BY_CODE: Partial<Record<AppErrorCode, keyof ChangePasswordWithCurrentValues>> = {
  wrong_current_password: "currentPassword",
  weak_password: "password",
  same_password: "password",
};

async function changePassword(
  email: string,
  { currentPassword, password }: ChangePasswordWithCurrentValues,
  asHuman: SendAsHuman,
): Promise<{ otherSessionsClosed: boolean }> {
  await asHuman((captchaToken) =>
    confirmCurrentPassword({ email, password: currentPassword }, captchaToken),
  );

  const { auth } = createClient();
  const { error } = await auth.updateUser({ password, current_password: currentPassword });
  if (error) throw toAppError(error);

  const { error: signOutError } = await auth.signOut({ scope: "others" });
  if (signOutError) reportHiddenFailure("change-password/other-sessions", signOutError);
  return { otherSessionsClosed: !signOutError };
}

export function ChangePasswordDialog({ email, open, onOpenChange }: ChangePasswordDialogProps) {
  const { humanCheck, asHuman } = useHumanCheck();
  const form = useForm<ChangePasswordWithCurrentValues>({
    resolver: zodResolver(changePasswordWithCurrentSchema),
    mode: "onTouched",
    defaultValues: { currentPassword: "", password: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (!open && !form.formState.isSubmitting) form.reset();
  }, [open, form]);

  const handleOpenChange = (next: boolean) => {
    if (!next && form.formState.isSubmitting) return;
    onOpenChange(next);
  };

  const onSubmit = async (values: ChangePasswordWithCurrentValues) => {
    try {
      const { otherSessionsClosed } = await changePassword(email, values, asHuman);
      toast.success(
        otherSessionsClosed
          ? "Password updated. All other sessions have been signed out."
          : "Password updated. Sign out of other devices manually.",
      );
      onOpenChange(false);
    } catch (err: unknown) {
      const failure = reportFailure("change-password", err);
      form.setError(
        FIELD_BY_CODE[failure.code] ?? "root",
        { message: errorText(failure) },
        { shouldFocus: true },
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>Enter your current password and choose a new one.</DialogDescription>
        </DialogHeader>

        <NewPasswordForm form={form} humanCheck={humanCheck} onSubmit={onSubmit} />
      </DialogContent>
    </Dialog>
  );
}

function NewPasswordForm({
  form,
  humanCheck,
  onSubmit,
}: {
  form: UseFormReturn<ChangePasswordWithCurrentValues>;
  humanCheck: ReactNode;
  onSubmit: (values: ChangePasswordWithCurrentValues) => Promise<void>;
}) {
  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        onMouseDown={keepFocusOnPress}
        className="flex flex-col gap-6"
        noValidate
      >
        <AuthFormError form={form} />
        <CurrentPasswordField
          control={form.control}
          name="currentPassword"
          description="Just confirming it’s you before we change your password."
          autoFocus
        />

        <Separator />

        <div className="flex flex-col gap-4">
          <PasswordFieldGroup control={form.control} name="password" required />
          <ConfirmPasswordField
            control={form.control}
            name="confirmPassword"
            label="Confirm new password"
          />
        </div>

        {humanCheck}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Updating..." : "Update password"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
