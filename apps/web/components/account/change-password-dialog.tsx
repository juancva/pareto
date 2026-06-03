"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { isAuthError } from "@supabase/supabase-js";
import { createClient } from "@pareto/db";
import { handleAuthError } from "@pareto/db/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import {
  changePasswordWithCurrentSchema,
  type ChangePasswordWithCurrentValues,
} from "@pareto/validators";
import { AlertCircle } from "lucide-react";
// S5-SF01: use wrapper with dedup guards (300ms window); never import toast
// directly from "sonner".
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
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordFieldGroup } from "@/components/auth/password-field-group";

interface ChangePasswordDialogProps {
  email: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChangePasswordDialog({ email, open, onOpenChange }: ChangePasswordDialogProps) {
  const form = useForm<ChangePasswordWithCurrentValues>({
    resolver: zodResolver(changePasswordWithCurrentSchema),
    defaultValues: { currentPassword: "", password: "", confirmPassword: "" },
  });

  // Reset on close, but only when not mid-submit (avoids race with pending setError)
  useEffect(() => {
    if (!open && !form.formState.isSubmitting) form.reset();
  }, [open, form]);

  // Block close while submitting to prevent unmount with pending promise
  const handleOpenChange = (next: boolean) => {
    if (!next && form.formState.isSubmitting) return;
    onOpenChange(next);
  };

  const onSubmit = async (values: ChangePasswordWithCurrentValues) => {
    // Reject same-as-current up front. Prevents an unnecessary JWT rotation
    // by signInWithPassword + updateUser when the user typed the same value.
    if (values.currentPassword === values.password) {
      form.setError("password", {
        message: "New password must be different from current password",
      });
      return;
    }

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

      // Step 3: Revoke other sessions (OWASP best practice after password change).
      // If the revoke fails (network), the password is already changed; we MUST
      // not lie to the user about other sessions being signed out.
      const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });

      logAuthEvent("password_changed").catch(() => {});
      if (signOutError) {
        logAuthEvent("password_signout_others_failed").catch(() => {});
        toast.success("Password updated. Sign out of other devices manually.");
      } else {
        toast.success("Password updated. All other sessions have been signed out.");
      }
      onOpenChange(false);
    } catch (err: unknown) {
      logAuthEvent("password_update_failed").catch(() => {});
      if (isAuthError(err)) {
        const code = err.code ?? "";
        if (code === "weak_password" || code === "same_password") {
          form.setError("password", { message: handleAuthError(err) });
          return;
        }
      }
      form.setError("root", { message: handleAuthError(err) });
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
            {form.formState.errors.root && (
              <Alert variant="destructive" role="alert">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
              </Alert>
            )}

            <FormField
              control={form.control}
              name="currentPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Current password</FormLabel>
                  <FormDescription>
                    Just confirming it&rsquo;s you before we change your password.
                  </FormDescription>
                  <FormControl>
                    <PasswordInput
                      autoComplete="current-password"
                      autoFocus
                      aria-required="true"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Separator />

            <div className="flex flex-col gap-4">
              <PasswordFieldGroup
                control={form.control}
                name="password"
                label="New password"
                required
              />

              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confirm new password</FormLabel>
                    <FormControl>
                      <PasswordInput autoComplete="new-password" aria-required="true" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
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
