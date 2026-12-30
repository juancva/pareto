"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { toAppError } from "@repo/db/errors";
import type { AdminUser } from "@repo/hooks";
import { inviteToAppSchema, type InviteToAppValues } from "@repo/validators";

import { AccountWarning } from "@/components/admin/account-warning";
import { AppRoleField } from "@/components/admin/app-role-field";
import { EMAIL_ERRORS, EmailField } from "@/components/auth/email-field";
import { FormDialog } from "@/components/form-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "@/components/ui/sonner";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { useInviteToApp } from "@/lib/hooks/use-admin-users";

const ABOUT_THE_ADDRESS = {
  ...EMAIL_ERRORS,
  already_invited: "email",
  too_many_app_invitations_to_address: "email",
} as const;

interface InviteUserDialogProps {
  currentUserId: string;
  onEditUser: (user: AdminUser) => void;
  onShowUser: (user: AdminUser) => void;
  onClose: () => void;
}

export function InviteUserDialog({ onClose, ...account }: InviteUserDialogProps) {
  const { mutateAsync } = useInviteToApp();
  const [addressWithAccount, setAddressWithAccount] = useState<string | null>(null);

  const submission = useSubmitForm<InviteToAppValues>({
    schema: inviteToAppSchema,
    defaultValues: { email: "", appRole: "standard", repeatedEmail: "" },
    fieldOf: ABOUT_THE_ADDRESS,
    onSubmit: async (values) => {
      setAddressWithAccount(null);
      try {
        await mutateAsync(values);
      } catch (error) {
        if (toAppError(error).code !== "has_account") throw error;
        setAddressWithAccount(values.email);
        submission.form.setFocus("email");
        return;
      }
      toast.success(`Invitation sent to ${values.email}`);
      onClose();
    },
  });
  const { form, isSubmitting } = submission;
  const [email, appRole] = form.watch(["email", "appRole"]);

  return (
    <FormDialog
      {...submission}
      title="Invite a user"
      description="They get an email with a link to open their account. It expires in 7 days."
      submitLabel="Send invitation"
      submittingLabel="Sending..."
      onClose={onClose}
    >
      <EmailField control={form.control} name="email" autoComplete="off" readOnly={isSubmitting} />
      {addressWithAccount === email && <AccountWarning key={email} email={email} {...account} />}
      <AppRoleField disabled={isSubmitting} />
      {appRole === "admin" && (
        <>
          <Alert>
            <TriangleAlert aria-hidden="true" />
            <AlertDescription>
              An Admin can change every user and setting of the app. Repeat the address to confirm
              who gets this access.
            </AlertDescription>
          </Alert>
          <EmailField
            control={form.control}
            name="repeatedEmail"
            label="Repeat the email"
            autoComplete="off"
            readOnly={isSubmitting}
          />
        </>
      )}
    </FormDialog>
  );
}
