"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { isAuthError } from "@supabase/supabase-js";
import { createClient } from "@pareto/db";
import { handleAuthError } from "@pareto/db/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import {
  changeEmailWithCurrentSchema,
  type ChangeEmailWithCurrentValues,
} from "@pareto/validators";
import { AlertCircle, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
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
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PasswordInput } from "@/components/auth/password-input";

interface ChangeEmailDialogProps {
  currentEmail: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChangeEmailDialog({ currentEmail, open, onOpenChange }: ChangeEmailDialogProps) {
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const doneRef = useRef<HTMLButtonElement>(null);

  const form = useForm<ChangeEmailWithCurrentValues>({
    resolver: zodResolver(changeEmailWithCurrentSchema),
    defaultValues: { currentPassword: "", email: "" },
  });

  // Reset on close only when not mid-submit
  useEffect(() => {
    if (!open && !form.formState.isSubmitting) {
      form.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset form state on dialog close
      setPendingEmail(null);
    }
  }, [open, form]);

  // Move focus to Done so screen readers announce the success Alert reliably.
  useEffect(() => {
    if (pendingEmail && doneRef.current) doneRef.current.focus();
  }, [pendingEmail]);

  // Block close while submitting
  const handleOpenChange = (next: boolean) => {
    if (!next && form.formState.isSubmitting) return;
    onOpenChange(next);
  };

  const onSubmit = async (values: ChangeEmailWithCurrentValues) => {
    // NFC + lowercase to match send-email function's email comparison.
    const newNorm = values.email.normalize("NFC").toLowerCase();
    const currentNorm = currentEmail.normalize("NFC").toLowerCase();
    if (newNorm === currentNorm) {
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
      logAuthEvent("email_update_failed").catch(() => {});
      if (isAuthError(err)) {
        const code = err.code ?? "";
        if (code === "email_exists") {
          form.setError("email", { message: handleAuthError(err) });
          return;
        }
      }
      form.setError("root", { message: handleAuthError(err) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        {/* Title and description update on success so screen readers announce the right context.
            The Alert in the success branch carries the detail; DialogDescription stays brief. */}
        <DialogHeader>
          <DialogTitle>{pendingEmail ? "Confirmation sent" : "Change email address"}</DialogTitle>
          {!pendingEmail && (
            <DialogDescription>Enter your new email address below.</DialogDescription>
          )}
        </DialogHeader>

        {pendingEmail ? (
          <div className="flex flex-col gap-4">
            <Alert role="status">
              <Mail className="h-4 w-4" aria-hidden="true" />
              <AlertDescription id="email-change-success-description">
                Check your email at <strong>{pendingEmail}</strong>. Your current address{" "}
                <strong>{currentEmail}</strong> stays active until you confirm the change.
              </AlertDescription>
            </Alert>
            <DialogFooter>
              <Button
                ref={doneRef}
                type="button"
                onClick={() => onOpenChange(false)}
                aria-describedby="email-change-success-description"
              >
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
              {form.formState.errors.root && (
                <Alert variant="destructive" role="alert">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col gap-4">
                <p className="text-muted-foreground text-sm">
                  Current address:{" "}
                  <span className="text-foreground font-medium">{currentEmail}</span>
                </p>
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>New email address</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          autoComplete="email"
                          autoFocus
                          aria-required="true"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <Separator />

              <div className="flex flex-col gap-4">
                <FormField
                  control={form.control}
                  name="currentPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Current password</FormLabel>
                      <FormDescription>
                        Just confirming it&rsquo;s you before we update your email.
                      </FormDescription>
                      <FormControl>
                        <PasswordInput
                          autoComplete="current-password"
                          aria-required="true"
                          {...field}
                        />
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
                  {form.formState.isSubmitting ? "Sending..." : "Change email"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
