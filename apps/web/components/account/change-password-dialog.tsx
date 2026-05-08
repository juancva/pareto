"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClient } from "@pareto/db";
import { handleAuthError } from "@pareto/db/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import {
  changePasswordWithCurrentSchema,
  type ChangePasswordWithCurrentValues,
} from "@pareto/validators";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordFieldGroup } from "@/components/auth/password-field-group";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogClose,
} from "@/components/responsive-dialog";

interface ChangePasswordDialogProps {
  email: string;
}

export function ChangePasswordDialog({ email }: ChangePasswordDialogProps) {
  const [open, setOpen] = useState(false);

  const form = useForm<ChangePasswordWithCurrentValues>({
    resolver: zodResolver(changePasswordWithCurrentSchema),
    defaultValues: { currentPassword: "", password: "", confirmPassword: "" },
    mode: "onTouched",
  });

  // Portal cleanup per modal-sheet-drawer-patterns
  useEffect(() => () => setOpen(false), []);

  // Reset on close, but only when not mid-submit (avoids race with pending setError)
  useEffect(() => {
    if (!open && !form.formState.isSubmitting) form.reset();
  }, [open, form]);

  // Block close while submitting to prevent unmount with pending promise
  const handleOpenChange = (next: boolean) => {
    if (!next && form.formState.isSubmitting) return;
    setOpen(next);
  };

  const onSubmit = async (values: ChangePasswordWithCurrentValues) => {
    if (form.formState.isSubmitting) return;
    try {
      const supabase = createClient();

      // Step 1: Re-auth with current password (silently refreshes JWT)
      const { error: reauthError } = await supabase.auth.signInWithPassword({
        email,
        password: values.currentPassword,
      });
      if (reauthError) {
        logAuthEvent("password_reauth_failed").catch(() => {});
        form.setError("currentPassword", { message: "Current password is incorrect" });
        return;
      }

      // Step 2: Update password
      const { error } = await supabase.auth.updateUser({ password: values.password });
      if (error) throw error;

      // Step 3: Revoke other sessions (OWASP best practice after password change)
      await supabase.auth.signOut({ scope: "others" });

      logAuthEvent("password_changed").catch(() => {});
      toast.success("Password updated. All other sessions have been signed out.");
      setOpen(false);
    } catch (err: unknown) {
      form.setError("root", { message: handleAuthError(err) });
    }
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={handleOpenChange}>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Change
      </Button>
      <ResponsiveDialogContent className="sm:max-w-md">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Change password</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            Enter your current password and choose a new one.
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4 px-4 sm:px-0">
            <FormField
              control={form.control}
              name="currentPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Current password</FormLabel>
                  <FormControl>
                    <PasswordInput autoComplete="current-password" autoFocus {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <PasswordFieldGroup control={form.control} name="password" label="New password" />

            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm new password</FormLabel>
                  <FormControl>
                    <PasswordInput autoComplete="new-password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {form.formState.errors.root && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
              </Alert>
            )}

            <ResponsiveDialogFooter>
              <ResponsiveDialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </ResponsiveDialogClose>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || !form.formState.isValid}
              >
                {form.formState.isSubmitting ? "Updating..." : "Update password"}
              </Button>
            </ResponsiveDialogFooter>
          </form>
        </Form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
