"use client";

import { useState } from "react";
import type { Control } from "react-hook-form";
import { createClient } from "@repo/db";
import { changeEmailSchema, type ChangeEmailValues } from "@repo/validators";
import { confirmCurrentPassword } from "@/lib/auth/confirm-current-password";
import { useHumanCheck, type SendAsHuman } from "@/lib/auth/use-human-check";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { CurrentPasswordField } from "@/components/auth/current-password-field";
import { EmailField } from "@/components/auth/email-field";
import { SubmitForm } from "@/components/submit-form";

interface ChangeEmailDialogProps {
  currentEmail: string;
  onClose: () => void;
}

const FIELD_OF_REFUSAL = {
  wrong_current_password: "currentPassword",
  email_exists: "email",
  invalid_email: "email",
} as const;

async function requestEmailChange(
  currentEmail: string,
  { currentPassword, email }: ChangeEmailValues,
  asHuman: SendAsHuman,
): Promise<void> {
  await asHuman((captchaToken) =>
    confirmCurrentPassword({ email: currentEmail, password: currentPassword }, captchaToken),
  );

  const { error } = await createClient().auth.updateUser({ email });
  if (error) throw error;
}

export function ChangeEmailDialog({ currentEmail, onClose }: ChangeEmailDialogProps) {
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const { humanCheck, asHuman } = useHumanCheck();
  const { form, isSubmitting, submit } = useSubmitForm<ChangeEmailValues>({
    source: "change-email",
    schema: changeEmailSchema(currentEmail),
    defaultValues: { currentPassword: "", email: "" },
    fieldOf: FIELD_OF_REFUSAL,
    onSubmit: async (values) => {
      await requestEmailChange(currentEmail, values, asHuman);
      setPendingEmail(values.email);
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !isSubmitting) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{pendingEmail ? "Confirmation sent" : "Change email address"}</DialogTitle>
          <DialogDescription role="status" className="wrap-anywhere">
            {pendingEmail ? (
              <SentLinks currentEmail={currentEmail} pendingEmail={pendingEmail} />
            ) : (
              "Enter your new email address below."
            )}
          </DialogDescription>
        </DialogHeader>
        {pendingEmail ? (
          <DialogFooter>
            <Button type="button" autoFocus onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        ) : (
          <SubmitForm form={form} submit={submit} className="flex flex-col gap-6">
            <NewEmailFields control={form.control} currentEmail={currentEmail} />
            {humanCheck}
            <AuthFormError form={form} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Sending..." : "Change email"}
              </Button>
            </DialogFooter>
          </SubmitForm>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SentLinks({ currentEmail, pendingEmail }: { currentEmail: string; pendingEmail: string }) {
  return (
    <>
      We sent a link to <strong>{pendingEmail}</strong> and another to{" "}
      <strong>{currentEmail}</strong>. You may need to open both to finish the change. Your current
      address stays active until then.
    </>
  );
}

interface NewEmailFieldsProps {
  control: Control<ChangeEmailValues>;
  currentEmail: string;
}

function NewEmailFields({ control, currentEmail }: NewEmailFieldsProps) {
  return (
    <>
      <div className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          Current address: <span className="text-foreground font-medium">{currentEmail}</span>
        </p>
        <EmailField control={control} name="email" label="New email address" autoFocus />
      </div>
      <Separator />
      <CurrentPasswordField
        control={control}
        name="currentPassword"
        description="Just confirming it’s you before we update your email."
      />
    </>
  );
}
