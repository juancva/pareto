"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClient } from "@repo/db";
import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import {
  changePasswordWithCurrentSchema,
  type ChangePasswordWithCurrentValues,
} from "@repo/validators";
import { confirmCurrentPassword } from "@/lib/auth/confirm-current-password";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { reportFailure } from "@/lib/errors/report-failure";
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
): Promise<{ otherSessionsClosed: boolean }> {
  await confirmCurrentPassword({ email, password: currentPassword }, "password_reauth_failed");

  const { auth } = createClient();
  const { error } = await auth.updateUser({ password });
  if (error) {
    logAuthEvent("password_update_failed").catch(() => {});
    throw toAppError(error);
  }
  logAuthEvent("password_changed").catch(() => {});

  const { error: signOutError } = await auth.signOut({ scope: "others" });
  if (signOutError) logAuthEvent("password_signout_others_failed").catch(() => {});
  return { otherSessionsClosed: !signOutError };
}

export function ChangePasswordDialog({ email, open, onOpenChange }: ChangePasswordDialogProps) {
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
    if (values.currentPassword === values.password) {
      form.setError("password", {
        message: "New password must be different from current password",
      });
      return;
    }

    try {
      const { otherSessionsClosed } = await changePassword(email, values);
      toast.success(
        otherSessionsClosed
          ? "Password updated. All other sessions have been signed out."
          : "Password updated. Sign out of other devices manually.",
      );
      onOpenChange(false);
    } catch (err: unknown) {
      const failure = reportFailure("change-password", err);
      form.setError(FIELD_BY_CODE[failure.code] ?? "root", { message: errorText(failure) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>Enter your current password and choose a new one.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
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
      </DialogContent>
    </Dialog>
  );
}
