"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@repo/db";
import { AppError, errorText, toAppError } from "@repo/db/errors";
import { resolveDestination } from "@/lib/auth/resolve-destination";
import { reportHiddenFailure } from "@/lib/errors/report-failure";
import { isSignedInAs } from "@/lib/auth/is-signed-in-as";
import { useRecoverySession, type RecoverySession } from "@/lib/auth/use-recovery-session";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { updatePasswordSchema, type UpdatePasswordValues } from "@repo/validators";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { ErrorState } from "@/components/error-state";
import { AuthCardSkeleton } from "@/components/auth/auth-form-skeleton";
import { AuthFormError } from "@/components/auth/auth-form-error";
import {
  NEW_PASSWORD_ERRORS,
  NewPasswordFields,
  PASSWORD_UPDATED,
} from "@/components/auth/new-password-fields";
import { SubmitForm } from "@/components/submit-form";

async function saveNewPassword(userId: string, password: string): Promise<void> {
  if (!(await isSignedInAs(userId))) throw new AppError("link_expired");
  const { error } = await createClient().auth.updateUser({ password });
  if (!error) return;
  const failure = toAppError(error);
  const needsANewLink =
    failure.code === "auth_required" || failure.code === "wrong_current_password";
  throw needsANewLink ? new AppError("link_expired", { cause: error }) : failure;
}

async function homeOfSignedInUser(): Promise<string> {
  return resolveDestination(createClient(), null, (error) =>
    reportHiddenFailure("update-password.destination", error),
  );
}

export function UpdatePasswordForm({ recoveredUserId }: { recoveredUserId?: string }) {
  const { userId, failure } = useRecoverySession(recoveredUserId);

  return (
    <div className="flex flex-col gap-6">
      <RecoveryStep userId={userId} failure={failure} />
    </div>
  );
}

function RecoveryStep({ userId, failure }: RecoverySession) {
  if (userId) return <NewPasswordCard userId={userId} />;
  if (failure) return <LinkNotCheckedCard failure={failure} />;
  return userId === undefined ? <AuthCardSkeleton /> : <LinkExpiredCard />;
}

function LinkNotCheckedCard({ failure }: { failure: AppError }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <h1 className="sr-only">Reset your password</h1>
        <ErrorState
          title="We could not check your link"
          description={errorText(failure)}
          onRetry={() => window.location.reload()}
        />
      </CardContent>
    </Card>
  );
}

function LinkExpiredCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">
          <h1>Link expired</h1>
        </CardTitle>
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

function NewPasswordCard({ userId }: { userId: string }) {
  const router = useRouter();
  const { form, isSubmitting, submit } = useSubmitForm<UpdatePasswordValues>({
    source: "update-password",
    schema: updatePasswordSchema,
    defaultValues: { password: "", confirmPassword: "" },
    fieldOf: NEW_PASSWORD_ERRORS,
    onSubmit: async ({ password }) => {
      await saveNewPassword(userId, password);
      toast.success(PASSWORD_UPDATED);
      router.replace(await homeOfSignedInUser());
      return "leaving";
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">
          <h1>Reset your password</h1>
        </CardTitle>
        <CardDescription>Please enter your new password below.</CardDescription>
      </CardHeader>
      <CardContent>
        <SubmitForm form={form} submit={submit} className="flex flex-col gap-6">
          <NewPasswordFields autoFocus />
          <AuthFormError form={form} />
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Save new password"}
          </Button>
        </SubmitForm>
      </CardContent>
    </Card>
  );
}
