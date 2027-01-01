"use client";

import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import { toAppError, type AppErrorCode } from "@repo/db/errors";
import type { AdminUser, AppInvitation } from "@repo/hooks";
import { inviteToAppSchema, isSameEmail, type InviteToAppValues } from "@repo/validators";

import { AccountWarning } from "@/components/admin/account-warning";
import { AppRoleField } from "@/components/admin/app-role-field";
import { NameFields } from "@/components/admin/name-fields";
import { PendingInvitationWarning } from "@/components/admin/pending-invitation-warning";
import { WarningAlert } from "@/components/admin/warning-alert";
import { EMAIL_ERRORS, EmailField } from "@/components/auth/email-field";
import { FormDialog } from "@/components/form-dialog";
import { toast } from "@/components/ui/sonner";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { useInviteToApp } from "@/lib/hooks/use-admin-users";

const ABOUT_THE_ADDRESS = {
  ...EMAIL_ERRORS,
  too_many_app_invitations_to_address: "email",
} as const;

const FIRST_TIME = {
  title: "Invite a user",
  description: "They get an email with a link to open their account. It expires in 7 days.",
  submitLabel: "Send invitation",
};

const AGAIN = {
  title: "Send invitation again",
  description: "They get an email with a new link, and the earlier one stops working.",
  submitLabel: "Send again",
};

interface KnownAddress {
  email: string;
  has: "account" | "pending invitation";
}

const WHAT_THE_REFUSAL_FOUND: Partial<Record<AppErrorCode, KnownAddress["has"]>> = {
  has_account: "account",
  already_invited: "pending invitation",
  invitation_not_sent: "pending invitation",
};

const valuesOf = (sentBefore?: AppInvitation): InviteToAppValues => ({
  firstName: sentBefore?.firstName ?? "",
  lastName: sentBefore?.lastName ?? "",
  email: sentBefore?.email ?? "",
  appRole: sentBefore?.appRole ?? "standard",
  repeatedEmail: "",
  replaces: sentBefore?.id,
});

interface InviteUserDialogProps {
  sentBefore?: AppInvitation;
  currentUserId: string;
  onEditUser: (user: AdminUser) => void;
  onShowUser: (user: AdminUser) => void;
  onClose: () => void;
}

export function InviteUserDialog({ sentBefore, onClose, ...account }: InviteUserDialogProps) {
  const { mutateAsync } = useInviteToApp();
  const [known, setKnown] = useState<KnownAddress | null>(null);

  const submission = useSubmitForm<InviteToAppValues>({
    schema: inviteToAppSchema,
    defaultValues: valuesOf(sentBefore),
    fieldOf: ABOUT_THE_ADDRESS,
    onSubmit: async (values) => {
      try {
        await mutateAsync(values);
      } catch (error) {
        const { code } = toAppError(error);
        const has = WHAT_THE_REFUSAL_FOUND[code];
        if (has) setKnown({ email: values.email, has });
        if (!has || code === "invitation_not_sent") throw error;
        submission.form.setFocus("email");
        return;
      }
      toast.success(`Invitation sent to ${values.email}`);
      onClose();
    },
  });
  const { form, isSubmitting, submit } = submission;
  const [email, appRole] = form.watch(["email", "appRole"]);
  const found = known && isSameEmail(known.email, email) ? known.has : null;

  const sendAgain = async (seen: AppInvitation) => {
    const typed = form.getValues();
    if (!typed.firstName.trim() && !typed.lastName.trim()) {
      form.setValue("firstName", seen.firstName ?? "");
      form.setValue("lastName", seen.lastName ?? "");
    }
    form.setValue("replaces", seen.id);
    await submit();
    form.setValue("replaces", undefined);
    form.setValue("firstName", typed.firstName);
    form.setValue("lastName", typed.lastName);
  };

  return (
    <FormDialog
      {...submission}
      {...(sentBefore ? AGAIN : FIRST_TIME)}
      submittingLabel="Sending..."
      onClose={onClose}
    >
      <NameFields readOnly={isSubmitting} />
      <EmailField
        control={form.control}
        name="email"
        autoComplete="off"
        readOnly={isSubmitting || sentBefore !== undefined}
        className={sentBefore && "bg-muted"}
      />
      {found === "account" && <AccountWarning key={email} email={email} {...account} />}
      {found === "pending invitation" && !sentBefore && (
        <PendingInvitationWarning
          key={email}
          email={email}
          isSending={isSubmitting}
          onSendAgain={(seen) => void sendAgain(seen)}
        />
      )}
      <AppRoleField disabled={isSubmitting} />
      {appRole === "admin" && <AdminConfirmation isSubmitting={isSubmitting} />}
    </FormDialog>
  );
}

function AdminConfirmation({ isSubmitting }: { isSubmitting: boolean }) {
  const { control, watch, getValues, trigger } = useFormContext<InviteToAppValues>();

  useEffect(() => {
    const recheck = () => getValues("repeatedEmail") && void trigger("repeatedEmail");
    recheck();
    const edits = watch((_values, { name }) => name === "email" && recheck());
    return () => edits.unsubscribe();
  }, [watch, getValues, trigger]);

  return (
    <>
      <WarningAlert>
        An Admin can change every user and setting of the app. Repeat the address to confirm who
        gets this access.
      </WarningAlert>
      <EmailField
        control={control}
        name="repeatedEmail"
        label="Repeat the email"
        autoComplete="off"
        readOnly={isSubmitting}
      />
    </>
  );
}
