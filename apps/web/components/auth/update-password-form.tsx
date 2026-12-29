"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@repo/db";
import { AppError, errorText, toAppError } from "@repo/db/errors";
import { resolveDestination } from "@/lib/auth/resolve-destination";
import { reportHiddenFailure } from "@/lib/errors/report-failure";
import { isSignedInAs } from "@/lib/auth/is-signed-in-as";
import { useRecoverySession } from "@/lib/auth/use-recovery-session";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { ErrorState } from "@/components/error-state";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { AuthStep } from "@/components/auth/auth-step";
import { PASSWORD_UPDATED } from "@/components/auth/new-password-fields";
import { NewPasswordForm } from "@/components/auth/new-password-form";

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

  if (userId) return <ChooseNewPassword userId={userId} />;
  if (failure) return <LinkNotChecked failure={failure} />;
  return userId === undefined ? <AuthFormSkeleton /> : <LinkExpired />;
}

function LinkNotChecked({ failure }: { failure: AppError }) {
  return (
    <AuthStep title="Reset your password" isTitleHidden>
      <ErrorState
        title="We could not check your link"
        description={errorText(failure)}
        onRetry={() => window.location.reload()}
      />
    </AuthStep>
  );
}

function LinkExpired() {
  return (
    <AuthStep
      title="Link expired"
      description="Your password reset link has expired or is invalid."
    >
      <Button asChild className="w-full">
        <Link href="/forgot-password">Request a new reset link</Link>
      </Button>
    </AuthStep>
  );
}

function ChooseNewPassword({ userId }: { userId: string }) {
  const router = useRouter();

  return (
    <AuthStep title="Reset your password" description="Please enter your new password below.">
      <NewPasswordForm
        source="update-password"
        onSave={async (password) => {
          await saveNewPassword(userId, password);
          toast.success(PASSWORD_UPDATED);
          router.replace(await homeOfSignedInUser());
          return "leaving";
        }}
      />
    </AuthStep>
  );
}
