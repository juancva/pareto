"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { cn } from "@repo/utils";
import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { useRecoverySession } from "@/lib/auth/use-recovery-session";
import { updatePasswordSchema, type UpdatePasswordValues } from "@repo/validators";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordFieldGroup } from "@/components/auth/password-field-group";

const REDIRECT_DELAY_MS = 3000;

async function saveNewPassword(password: string): Promise<void> {
  const { error } = await createClient().auth.updateUser({ password });
  if (!error) return;
  const failure = toAppError(error);
  const theLinkRanOut = failure.code === "auth_required";
  throw theLinkRanOut ? new AppError("link_expired", { cause: error }) : failure;
}

export function UpdatePasswordForm({
  cameViaRecovery = false,
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & { cameViaRecovery?: boolean }) {
  const hasSession = useRecoverySession(cameViaRecovery);
  const [success, setSuccess] = useState(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const handleSaved = () => {
    logAuthEvent("password_reset_completed").catch(() => {});
    setSuccess(true);
    redirectTimerRef.current = setTimeout(() => router.push("/login"), REDIRECT_DELAY_MS);
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {success ? "Password updated. Redirecting to login in a few seconds." : ""}
      </div>
      {hasSession === null ? (
        <LoadingCard />
      ) : !hasSession ? (
        <LinkExpiredCard />
      ) : success ? (
        <PasswordUpdatedCard />
      ) : (
        <NewPasswordCard onSaved={handleSaved} />
      )}
    </div>
  );
}

function LoadingCard() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-7 w-48" />
        <Skeleton className="mt-1 h-4 w-64" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-10 w-full" />
      </CardContent>
    </Card>
  );
}

function LinkExpiredCard() {
  return (
    <Card>
      <CardHeader>
        <h1 className="sr-only">Link expired</h1>
        <CardTitle className="text-2xl">Link expired</CardTitle>
        <CardDescription>Your password reset link has expired or is invalid.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild className="w-full">
          <Link href="/forgot-password">Request a new reset link</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function PasswordUpdatedCard() {
  return (
    <Card>
      <CardHeader>
        <h1 className="sr-only">Password updated</h1>
        <CardTitle className="text-2xl">Password updated</CardTitle>
        <CardDescription>Your password has been changed successfully.</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground text-sm">Redirecting to login in a few seconds...</p>
        <Button asChild className="mt-4 w-full">
          <Link href="/login">Go to login now</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function NewPasswordCard({ onSaved }: { onSaved: () => void }) {
  const { form, isSubmitting, submit } = useAuthForm<UpdatePasswordValues>({
    schema: updatePasswordSchema,
    defaultValues: { password: "", confirmPassword: "" },
    onSubmit: async ({ password }) => {
      await saveNewPassword(password);
      onSaved();
    },
  });

  return (
    <Card>
      <CardHeader>
        <h1 className="sr-only">Reset your password</h1>
        <CardTitle className="text-2xl">Reset your password</CardTitle>
        <CardDescription>Please enter your new password below.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={submit}>
            <div className="flex flex-col gap-6">
              <PasswordFieldGroup control={form.control} name="password" required autoFocus />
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
              <AuthFormError form={form} />
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save new password"}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
