"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClient } from "@pareto/db";
import { handleAuthError } from "@pareto/db/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import {
  changeEmailWithCurrentSchema,
  type ChangeEmailWithCurrentValues,
} from "@pareto/validators";
import { AlertCircle, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PasswordInput } from "@/components/auth/password-input";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogClose,
} from "@/components/responsive-dialog";

interface ChangeEmailDialogProps {
  currentEmail: string;
}

export function ChangeEmailDialog({ currentEmail }: ChangeEmailDialogProps) {
  const [open, setOpen] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  const form = useForm<ChangeEmailWithCurrentValues>({
    resolver: zodResolver(changeEmailWithCurrentSchema),
    defaultValues: { currentPassword: "", email: "" },
    mode: "onTouched",
  });

  // Portal cleanup per modal-sheet-drawer-patterns
  useEffect(() => () => setOpen(false), []);

  // Reset on close only when not mid-submit
  useEffect(() => {
    if (!open && !form.formState.isSubmitting) {
      form.reset();
      setPendingEmail(null);
    }
  }, [open, form]);

  // Block close while submitting
  const handleOpenChange = (next: boolean) => {
    if (!next && form.formState.isSubmitting) return;
    setOpen(next);
  };

  const onSubmit = async (values: ChangeEmailWithCurrentValues) => {
    if (form.formState.isSubmitting) return;

    if (values.email.toLowerCase() === currentEmail.toLowerCase()) {
      form.setError("email", {
        message: "New email must be different from your current address",
      });
      return;
    }

    try {
      const supabase = createClient();

      // Step 1: Re-auth with current password
      const { error: reauthError } = await supabase.auth.signInWithPassword({
        email: currentEmail,
        password: values.currentPassword,
      });
      if (reauthError) {
        logAuthEvent("email_reauth_failed").catch(() => {});
        form.setError("currentPassword", { message: "Current password is incorrect" });
        return;
      }

      // Step 2: Request email change (Supabase sends confirmation to new address)
      const { error } = await supabase.auth.updateUser({ email: values.email });
      if (error) throw error;

      logAuthEvent("email_change_requested").catch(() => {});
      setPendingEmail(values.email);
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
          <ResponsiveDialogTitle>Change email address</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            Enter your current password and the new email address.
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        {pendingEmail ? (
          <div className="flex flex-col gap-4 px-4 sm:px-0">
            <Alert>
              <Mail className="h-4 w-4" />
              <AlertDescription>
                Check your email at <strong>{pendingEmail}</strong>. Your current address{" "}
                <strong>{currentEmail}</strong> stays active until you confirm the change.
              </AlertDescription>
            </Alert>
            <ResponsiveDialogFooter>
              <Button type="button" onClick={() => setOpen(false)}>
                Done
              </Button>
            </ResponsiveDialogFooter>
          </div>
        ) : (
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="flex flex-col gap-4 px-4 sm:px-0"
            >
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

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>New email address</FormLabel>
                    <FormControl>
                      <Input type="email" autoComplete="email" {...field} />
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
                  {form.formState.isSubmitting ? "Sending..." : "Change email"}
                </Button>
              </ResponsiveDialogFooter>
            </form>
          </Form>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
