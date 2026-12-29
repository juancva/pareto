"use client";

import { useState, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type UseFormReturn } from "react-hook-form";
import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import { isConflict, type AdminUser } from "@repo/hooks";
import { adminEditUserSchema, type AdminEditUserInput } from "@repo/validators";
import { toast } from "@/components/ui/sonner";
import { partsSummary, type PartsFailure } from "@/lib/errors/save-parts";
import {
  changedParts,
  isNewEmailOfAdmin,
  useSaveUser,
  valuesOf,
  type UserPart,
} from "@/lib/hooks/use-save-user";
import { useStagedAvatar } from "@/lib/hooks/use-staged-avatar";

const EMAIL_OF_AN_ADMIN =
  "The email of an admin cannot change. Save the new email with the Standard role.";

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
  const { saveUser, readLatest, isSaving, readSaved } = useSaveUser(user);
  const form = useForm<AdminEditUserInput>({
    resolver: (values, context, options) =>
      zodResolver(adminEditUserSchema(readSaved()))(values, context, options),
    mode: "onTouched",
    defaultValues: valuesOf(user),
  });
  const avatar = useStagedAvatar();
  const [awaitingEmailConfirm, setAwaitingEmailConfirm] = useState<AdminEditUserInput | null>(null);
  const [theirVersion, setTheirVersion] = useState<AdminUser>();

  const offerTheirVersion = async (error: unknown) => {
    if (isConflict(error)) setTheirVersion(await readLatest());
  };

  const save = async (values: AdminEditUserInput) => {
    try {
      const failure = await saveUser(values, avatar.staged);
      if (failure) {
        if (failure.saved.some(({ key }) => key === "profile")) avatar.markSaved();
        showFailure(form, failure);
        await offerTheirVersion(failure.error);
      } else {
        toast.success("Changes saved.");
        onClose();
      }
    } catch (error) {
      form.setError("root", { message: `Nothing was saved. ${errorText(error)}` });
      await offerTheirVersion(error);
    }
    setAwaitingEmailConfirm(null);
  };

  const submitValid = form.handleSubmit(async (values) => {
    if (isNewEmailOfAdmin(readSaved(), values)) {
      form.setError("email", { message: EMAIL_OF_AN_ADMIN }, { shouldFocus: true });
    } else if (changedParts(readSaved(), values, avatar.staged).includes("email")) {
      setAwaitingEmailConfirm(values);
    } else {
      await save(values);
    }
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    if (changedParts(readSaved(), form.getValues(), avatar.staged).length === 0) {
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
    avatar,
    submit,
    isSaving,
    theirVersion,
    keepEditing: () => setTheirVersion(undefined),
    awaitingEmailConfirm,
    confirmEmailChange: () => awaitingEmailConfirm && save(awaitingEmailConfirm),
    cancelEmailChange: () => setAwaitingEmailConfirm(null),
  };
}
