"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { cn } from "@repo/utils";
import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { getAppRoleClaim, resolveDestination } from "@/lib/auth/resolve-destination";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { useRecoverySession } from "@/lib/auth/use-recovery-session";
import { updatePasswordSchema, type UpdatePasswordValues } from "@repo/validators";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { Form } from "@/components/ui/form";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { ConfirmPasswordField } from "@/components/auth/confirm-password-field";
import { PasswordFieldGroup } from "@/components/auth/password-field-group";

async function saveNewPassword(password: string): Promise<void> {
  const { error } = await createClient().auth.updateUser({ password });
  if (!error) return;
  const failure = toAppError(error);
  const theLinkRanOut = failure.code === "auth_required";
  throw theLinkRanOut ? new AppError("link_expired", { cause: error }) : failure;
}

async function homeOfSignedInUser(): Promise<string> {
  const supabase = createClient();
  const role = await getAppRoleClaim(supabase);
  return resolveDestination({ role, returnUrl: DEFAULT_AUTHENTICATED_ROUTE, supabase });
}

export function UpdatePasswordForm({
  cameViaRecovery = false,
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & { cameViaRecovery?: boolean }) {
  const hasSession = useRecoverySession(cameViaRecovery);

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      {hasSession === null ? (
        <LoadingCard />
      ) : !hasSession ? (
        <LinkExpiredCard />
      ) : (
        <NewPasswordCard />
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

function NewPasswordCard() {
  const router = useRouter();
  const [isSaved, setIsSaved] = useState(false);
  const { form, isSubmitting, submit } = useAuthForm<UpdatePasswordValues>({
    source: "update-password",
    schema: updatePasswordSchema,
    defaultValues: { password: "", confirmPassword: "" },
    onSubmit: async ({ password }) => {
      await saveNewPassword(password);
      setIsSaved(true);
      logAuthEvent("password_reset_completed").catch(() => {});
      toast.success("Password updated");
      router.replace(await homeOfSignedInUser());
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
              <ConfirmPasswordField
                control={form.control}
                name="confirmPassword"
                label="Confirm new password"
              />
              <AuthFormError form={form} />
              <Button type="submit" className="w-full" disabled={isSubmitting || isSaved}>
                {isSubmitting || isSaved ? "Saving..." : "Save new password"}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
