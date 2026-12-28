"use client";

import { useState, type ReactNode } from "react";
import { ERROR_TEXT, errorText } from "@repo/db/errors";
import { useProfile } from "@repo/hooks";
import { SecurityTabSkeleton } from "@/components/account/account-page-skeleton";
import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { ChangePasswordDialog } from "@/components/account/change-password-dialog";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useIsHydrated } from "@/lib/hooks/use-is-hydrated";

export function SecuritySettings() {
  const { data: profile, isPending, error, refetch } = useProfile();
  const isHydrated = useIsHydrated();

  if (!isHydrated || isPending) return <SecurityTabSkeleton />;
  if (!profile) {
    return (
      <ErrorState
        title="Could not load your profile"
        description={error ? errorText(error) : ERROR_TEXT.not_found}
        onRetry={() => refetch()}
      />
    );
  }
  return <Credentials email={profile.email} />;
}

function Credentials({ email }: { email: string }) {
  const [openDialog, setOpenDialog] = useState<"password" | "email" | null>(null);

  return (
    <>
      <Card>
        <CredentialHeader
          title="Password"
          description="Update your password. We recommend a strong, unique password."
          onChange={() => setOpenDialog("password")}
          triggerTestId="change-password-trigger"
        >
          <ChangePasswordDialog
            email={email}
            open={openDialog === "password"}
            onOpenChange={(next) => setOpenDialog(next ? "password" : null)}
          />
        </CredentialHeader>
      </Card>

      <Card>
        <CredentialHeader
          title="Email address"
          description="Change the email associated with your account."
          onChange={() => setOpenDialog("email")}
          triggerTestId="change-email-trigger"
        >
          <ChangeEmailDialog
            currentEmail={email}
            open={openDialog === "email"}
            onOpenChange={(next) => setOpenDialog(next ? "email" : null)}
          />
        </CredentialHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            Current address: <span className="text-foreground font-medium">{email}</span>
          </p>
        </CardContent>
      </Card>
    </>
  );
}

interface CredentialHeaderProps {
  title: string;
  description: string;
  onChange: () => void;
  triggerTestId: string;
  children: ReactNode;
}

function CredentialHeader({
  title,
  description,
  onChange,
  triggerTestId,
  children,
}: CredentialHeaderProps) {
  return (
    <CardHeader>
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onChange}
          aria-haspopup="dialog"
          data-testid={triggerTestId}
        >
          Change
        </Button>
        {children}
      </div>
    </CardHeader>
  );
}
