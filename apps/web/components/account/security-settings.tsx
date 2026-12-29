"use client";

import { useState, type ReactNode } from "react";
import { SecurityTabSkeleton } from "@/components/account/account-page-skeleton";
import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { ChangePasswordDialog } from "@/components/account/change-password-dialog";
import { LoadedProfile } from "@/components/account/loaded-profile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function SecuritySettings() {
  return (
    <LoadedProfile skeleton={<SecurityTabSkeleton />}>
      {({ email }) => <Credentials email={email} />}
    </LoadedProfile>
  );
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
          aria-label={`Change ${title.toLowerCase()}`}
          data-testid={triggerTestId}
        >
          Change
        </Button>
        {children}
      </div>
    </CardHeader>
  );
}
