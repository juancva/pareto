"use client";

import { useEffect } from "react";
import { errorText, type AppError, type AppErrorCode } from "@repo/db/errors";
import { updatePasswordSchema, type UpdatePasswordValues } from "@repo/validators";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { NEW_PASSWORD_ERRORS, NewPasswordFields } from "@/components/auth/new-password-fields";
import { SubmitForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";

const FIELD_OF: Partial<Record<AppErrorCode, "password">> = NEW_PASSWORD_ERRORS;

export interface FailedPassword {
  password: string;
  failure: AppError;
}

interface NewPasswordFormProps {
  source: string;
  label?: string;
  failed?: FailedPassword;
  onSave: (password: string) => Promise<"leaving">;
}

export function NewPasswordForm({
  source,
  label = "New password",
  failed,
  onSave,
}: NewPasswordFormProps) {
  const typed = failed?.password ?? "";
  const { form, isSubmitting, canSubmit, submit } = useSubmitForm<UpdatePasswordValues>({
    source,
    schema: updatePasswordSchema,
    defaultValues: { password: typed, confirmPassword: typed },
    fieldOf: FIELD_OF,
    onSubmit: ({ password }) => onSave(password),
  });
  const { setError } = form;

  useEffect(() => {
    if (!failed) return;
    const { code } = failed.failure;
    setError(FIELD_OF[code] ?? "root", { type: code, message: errorText(failed.failure) });
  }, [failed, setError]);

  return (
    <SubmitForm form={form} submit={submit} className="flex flex-col gap-6">
      <NewPasswordFields label={label} autoFocus />
      <AuthFormError form={form} />
      <Button type="submit" className="w-full" disabled={!canSubmit}>
        {isSubmitting ? "Saving..." : `Save ${label.toLowerCase()}`}
      </Button>
    </SubmitForm>
  );
}
