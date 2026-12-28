"use client";

import { useState, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type UseFormReturn } from "react-hook-form";
import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import type { AdminUser } from "@repo/hooks";
import { adminEditUserSchema, type AdminEditUserInput } from "@repo/validators";
import { toast } from "@/components/ui/sonner";
import { partsSummary, type PartsFailure } from "@/lib/errors/save-parts";
import {
  changedParts,
  isPromotionWithNewEmail,
  useSaveUser,
  valuesOf,
  type AvatarChange,
  type UserPart,
} from "@/lib/hooks/use-save-user";

const EMAIL_BEFORE_PROMOTION = "Save the new email first, then make this user an admin.";
const NO_AVATAR_CHANGE: AvatarChange = { kind: "none" };

const FIXED_IN_THE_EMAIL_FIELD: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "email_exists",
  "invalid_email",
]);

function showFailure(form: UseFormReturn<AdminEditUserInput>, failure: PartsFailure<UserPart>) {
  const { notSaved, error } = failure;
  const belongsToTheEmailField =
    notSaved[0]?.key === "email" && FIXED_IN_THE_EMAIL_FIELD.has(toAppError(error).code);
  if (belongsToTheEmailField) form.setError("email", { message: errorText(error) });
  form.setError("root", {
    message: partsSummary(failure, { withReason: !belongsToTheEmailField }),
  });
}

export function useEditUserForm(user: AdminUser, onClose: () => void) {
  const { saveUser, isSaving, readSaved } = useSaveUser(user);
  const form = useForm<AdminEditUserInput>({
    resolver: (values, context, options) =>
      zodResolver(adminEditUserSchema(readSaved()))(values, context, options),
    mode: "onTouched",
    defaultValues: valuesOf(user),
  });
  const [avatar, setAvatar] = useState(NO_AVATAR_CHANGE);
  const [awaitingEmailConfirm, setAwaitingEmailConfirm] = useState<AdminEditUserInput | null>(null);

  const save = async (values: AdminEditUserInput) => {
    try {
      const failure = await saveUser(values, avatar);
      if (failure) {
        if (failure.saved.some(({ key }) => key === "profile")) setAvatar(NO_AVATAR_CHANGE);
        showFailure(form, failure);
      } else {
        toast.success("Changes saved.");
        onClose();
      }
    } catch (error) {
      form.setError("root", { message: `Nothing was saved. ${errorText(error)}` });
    }
    setAwaitingEmailConfirm(null);
  };

  const submitValid = form.handleSubmit(async (values) => {
    if (isPromotionWithNewEmail(readSaved(), values)) {
      form.setError("email", { message: EMAIL_BEFORE_PROMOTION }, { shouldFocus: true });
    } else if (changedParts(readSaved(), values, avatar).includes("email")) {
      setAwaitingEmailConfirm(values);
    } else {
      await save(values);
    }
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    if (changedParts(readSaved(), form.getValues(), avatar).length === 0) {
      toast.info("No changes to save.");
      return;
    }
    await submitValid(event);
  };

  const focusRefusedEmail = (event: Event) => {
    if (!form.formState.errors.email) return;
    event.preventDefault();
    form.setFocus("email");
  };

  return {
    form,
    focusRefusedEmail,
    setAvatar,
    submit,
    isSaving,
    awaitingEmailConfirm,
    confirmEmailChange: () => awaitingEmailConfirm && save(awaitingEmailConfirm),
    cancelEmailChange: () => setAwaitingEmailConfirm(null),
  };
}
