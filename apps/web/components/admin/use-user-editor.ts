"use client";

import { useState } from "react";
import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import type { AdminUser } from "@repo/hooks";
import { adminEditUserSchema, type AdminEditUserInput } from "@repo/validators";
import { firstErrorByField } from "@/lib/errors/field-errors";
import { reportFailure } from "@/lib/errors/report-failure";
import { partsSummary, saveParts, type FailedPart, type SavePart } from "@/lib/errors/save-parts";
import { useAdminUpdateEmail, useAdminUpdateProfile } from "@/lib/hooks/use-admin-update-user";
import { useUpdateUserRole } from "@/lib/hooks/use-admin-users";
import { useStagedAvatar } from "@/lib/hooks/use-staged-avatar";

type PartKey = "profile" | "role" | "email";
type FieldErrors = Partial<Record<keyof AdminEditUserInput, string>>;

const FIXED_IN_THE_EMAIL_FIELD: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "email_exists",
  "invalid_email",
]);

function valuesOf(user: AdminUser): AdminEditUserInput {
  return {
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    email: user.email,
    appRole: user.appRole,
  };
}

function belongsToTheEmailField({ key, error }: FailedPart<PartKey>): boolean {
  return key === "email" && FIXED_IN_THE_EMAIL_FIELD.has(toAppError(error).code);
}

function useUserParts(userId: string) {
  const updateProfile = useAdminUpdateProfile();
  const updateEmail = useAdminUpdateEmail();
  const updateRole = useUpdateUserRole();

  return (
    { firstName, lastName, email, appRole }: AdminEditUserInput,
    avatar: { avatarUrl?: string; clearAvatar: boolean },
  ): SavePart<PartKey>[] => [
    {
      key: "profile",
      label: "name and photo",
      save: () => updateProfile.mutateAsync({ userId, firstName, lastName, ...avatar }),
    },
    {
      key: "role",
      label: "role",
      save: () => updateRole.mutateAsync({ userId, newRole: appRole }),
    },
    {
      key: "email",
      label: "email",
      save: () => updateEmail.mutateAsync({ userId, newEmail: email }),
    },
  ];
}

export function useUserEditor(user: AdminUser, onSaved: () => void) {
  const [saved, setSaved] = useState(() => valuesOf(user));
  const [values, setValues] = useState(saved);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const avatar = useStagedAvatar(user.id);
  const partsOf = useUserParts(user.id);

  const changed: Record<PartKey, boolean> = {
    profile:
      values.firstName !== saved.firstName ||
      values.lastName !== saved.lastName ||
      avatar.isChanged,
    role: values.appRole !== saved.appRole,
    email: values.email !== saved.email,
  };

  const validate = (): boolean => {
    const parsed = adminEditUserSchema.safeParse(values);
    setFieldErrors(
      parsed.success ? {} : firstErrorByField<keyof AdminEditUserInput>(parsed.error.issues),
    );
    return parsed.success;
  };

  const rememberSaved = (key: PartKey) => {
    const { firstName, lastName, appRole, email } = values;
    const part = { profile: { firstName, lastName }, role: { appRole }, email: { email } }[key];
    setSaved((current) => ({ ...current, ...part }));
    if (key === "profile") avatar.reset();
  };

  const saveChangedParts = async () => {
    const avatarUrl = await avatar.upload();
    const parts = partsOf(values, { avatarUrl, clearAvatar: avatar.isRemoved });
    const result = await saveParts(parts.filter((part) => changed[part.key]));
    if (result.failed.length === 0) return onSaved();

    for (const { key } of result.saved) rememberSaved(key);
    const emailFailure = result.failed.find(belongsToTheEmailField);
    if (emailFailure) setFieldErrors({ email: errorText(emailFailure.error) });
    setSubmitError(partsSummary(result, belongsToTheEmailField));
  };

  const save = async () => {
    setSubmitError(null);
    setIsSaving(true);
    try {
      await saveChangedParts();
    } catch (err) {
      const failure = reportFailure("edit-user-dialog.avatar", err, { userId: user.id });
      setSubmitError(`Nothing was saved. ${errorText(failure)}`);
    } finally {
      setIsSaving(false);
    }
  };

  return {
    values,
    setValue: (change: Partial<AdminEditUserInput>) =>
      setValues((current) => ({ ...current, ...change })),
    avatar,
    fieldErrors,
    submitError,
    isSaving,
    hasChanges: changed.profile || changed.role || changed.email,
    emailChanged: changed.email,
    savedEmail: saved.email,
    validate,
    save,
  };
}
