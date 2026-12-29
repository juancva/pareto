"use client";

import { useState } from "react";
import { SecurityTabSkeleton } from "@/components/account/account-skeletons";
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
  const close = () => setOpenDialog(null);

  return (
    <>
      <Card>
        <CredentialHeader
          title="Password"
          description="Update your password. We recommend a strong, unique password."
          onChange={() => setOpenDialog("password")}
          triggerTestId="change-password-trigger"
        />
      </Card>

      <Card>
        <CredentialHeader
          title="Email address"
          description="Change the email associated with your account."
          onChange={() => setOpenDialog("email")}
          triggerTestId="change-email-trigger"
        />
        <CardContent>
          <p className="text-muted-foreground text-sm">
            Current address: <span className="text-foreground font-medium">{email}</span>
          </p>
        </CardContent>
      </Card>

      {openDialog === "password" && <ChangePasswordDialog email={email} onClose={close} />}
      {openDialog === "email" && <ChangeEmailDialog currentEmail={email} onClose={close} />}
    </>
  );
}

interface CredentialHeaderProps {
  title: string;
  description: string;
  onChange: () => void;
  triggerTestId: string;
}

function CredentialHeader({ title, description, onChange, triggerTestId }: CredentialHeaderProps) {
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
      </div>
    </CardHeader>
  );
}
