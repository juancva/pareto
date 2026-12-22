"use client";

import { useState, type FormEvent } from "react";
import type { AdminUser } from "@repo/hooks";
import { adminEditUserSchema, type AdminEditUserInput } from "@repo/validators";
import { toast } from "@/components/ui/sonner";
import { useSaveUser, type AvatarChange } from "@/lib/hooks/use-save-user";

type FieldErrors = Partial<Record<keyof AdminEditUserInput, string>>;

const FIELDS = ["firstName", "lastName", "email", "appRole"] as const;

function findFieldErrors(values: AdminEditUserInput): FieldErrors {
  const { error } = adminEditUserSchema.safeParse(values);
  const errors: FieldErrors = {};
  for (const issue of error?.issues ?? []) {
    errors[issue.path[0] as keyof FieldErrors] ??= issue.message;
  }
  return errors;
}

export function useEditUserForm(user: AdminUser, onClose: () => void) {
  const [initialValues] = useState<AdminEditUserInput>({
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    email: user.email,
    appRole: user.appRole,
  });
  const [values, setValues] = useState(initialValues);
  const [avatar, setAvatar] = useState<AvatarChange>({ kind: "none" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isConfirmingEmail, setIsConfirmingEmail] = useState(false);
  const { saveUser, isSaving } = useSaveUser(user);

  const hasChanges =
    avatar.kind !== "none" || FIELDS.some((field) => values[field] !== initialValues[field]);

  const save = async () => {
    setSubmitError(null);
    try {
      await saveUser(values, avatar);
      toast.success("Changes saved.");
      onClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Something went wrong. Please try again.",
      );
    }
    setIsConfirmingEmail(false);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    if (!hasChanges) {
      toast.info("No changes to save.");
      return;
    }
    const errors = findFieldErrors(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    if (values.email !== user.email) setIsConfirmingEmail(true);
    else await save();
  };

  return {
    values,
    setField: <Field extends keyof AdminEditUserInput>(
      field: Field,
      value: AdminEditUserInput[Field],
    ) => setValues((current) => ({ ...current, [field]: value })),
    setAvatar,
    fieldErrors,
    submitError,
    submit,
    save,
    isSaving,
    isConfirmingEmail,
    cancelEmailChange: () => setIsConfirmingEmail(false),
  };
}
