"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail } from "lucide-react";
import { createClient } from "@repo/db";
import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import { changeEmailWithCurrentSchema, type ChangeEmailWithCurrentValues } from "@repo/validators";
import { confirmCurrentPassword } from "@/lib/auth/confirm-current-password";
import { useHumanCheck, type SendAsHuman } from "@/lib/auth/use-human-check";
import { reportFailure } from "@/lib/errors/report-failure";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { CurrentPasswordField } from "@/components/auth/current-password-field";
import { EmailField } from "@/components/auth/email-field";

interface ChangeEmailDialogProps {
  currentEmail: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const FIELD_BY_CODE: Partial<Record<AppErrorCode, keyof ChangeEmailWithCurrentValues>> = {
  wrong_current_password: "currentPassword",
  email_exists: "email",
  invalid_email: "email",
};

function isSameEmail(a: string, b: string): boolean {
  return a.normalize("NFC").toLowerCase() === b.normalize("NFC").toLowerCase();
}

async function requestEmailChange(
  currentEmail: string,
  { currentPassword, email }: ChangeEmailWithCurrentValues,
  asHuman: SendAsHuman,
): Promise<void> {
  await asHuman((captchaToken) =>
    confirmCurrentPassword({ email: currentEmail, password: currentPassword }, captchaToken),
  );

  const { error } = await createClient().auth.updateUser({ email });
  if (error) throw toAppError(error);
}

export function ChangeEmailDialog({ currentEmail, open, onOpenChange }: ChangeEmailDialogProps) {
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  const { humanCheck, asHuman } = useHumanCheck();
  const form = useForm<ChangeEmailWithCurrentValues>({
    resolver: zodResolver(changeEmailWithCurrentSchema),
    mode: "onTouched",
    defaultValues: { currentPassword: "", email: "" },
  });

  useEffect(() => {
    if (!open && !form.formState.isSubmitting) {
      form.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset form state on dialog close
      setPendingEmail(null);
    }
  }, [open, form]);

  const handleOpenChange = (next: boolean) => {
    if (!next && form.formState.isSubmitting) return;
    onOpenChange(next);
  };

  const onSubmit = async (values: ChangeEmailWithCurrentValues) => {
    if (isSameEmail(values.email, currentEmail)) {
      form.setError(
        "email",
        { message: "New email must be different from your current address" },
        { shouldFocus: true },
      );
      return;
    }

    try {
      await requestEmailChange(currentEmail, values, asHuman);
      setPendingEmail(values.email);
    } catch (err: unknown) {
      const failure = reportFailure("change-email", err);
      form.setError(
        FIELD_BY_CODE[failure.code] ?? "root",
        { message: errorText(failure) },
        { shouldFocus: true },
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{pendingEmail ? "Confirmation sent" : "Change email address"}</DialogTitle>
          {!pendingEmail && (
            <DialogDescription>Enter your new email address below.</DialogDescription>
          )}
        </DialogHeader>
        {pendingEmail ? (
          <ConfirmationSent
            currentEmail={currentEmail}
            pendingEmail={pendingEmail}
            onDone={() => onOpenChange(false)}
          />
        ) : (
          <NewEmailForm
            form={form}
            currentEmail={currentEmail}
            humanCheck={humanCheck}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ConfirmationSent({
  currentEmail,
  pendingEmail,
  onDone,
}: {
  currentEmail: string;
  pendingEmail: string;
  onDone: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Alert role="status">
        <Mail className="h-4 w-4" aria-hidden="true" />
        <AlertDescription id="email-change-success-description">
          We sent a link to <strong>{pendingEmail}</strong> and another to{" "}
          <strong>{currentEmail}</strong>. You may need to open both to finish the change. Your
          current address stays active until then.
        </AlertDescription>
      </Alert>
      <DialogFooter>
        <Button
          type="button"
          autoFocus
          onClick={onDone}
          aria-describedby="email-change-success-description"
        >
          Done
        </Button>
      </DialogFooter>
    </div>
  );
}

function NewEmailForm({
  form,
  currentEmail,
  humanCheck,
  onSubmit,
}: {
  form: UseFormReturn<ChangeEmailWithCurrentValues>;
  currentEmail: string;
  humanCheck: ReactNode;
  onSubmit: (values: ChangeEmailWithCurrentValues) => Promise<void>;
}) {
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
        <AuthFormError form={form} />
        <div className="flex flex-col gap-4">
          <p className="text-muted-foreground text-sm">
            Current address: <span className="text-foreground font-medium">{currentEmail}</span>
          </p>
          <EmailField control={form.control} name="email" label="New email address" autoFocus />
        </div>

        <Separator />

        <CurrentPasswordField
          control={form.control}
          name="currentPassword"
          description="Just confirming it’s you before we update your email."
        />

        {humanCheck}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Sending..." : "Change email"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
