"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch, type UseFormReturn } from "react-hook-form";
import { errorText, toAppError } from "@repo/db/errors";
import { isConflict, type AdminUser } from "@repo/hooks";
import { adminEditUserSchema, type AdminEditUserInput } from "@repo/validators";
import { EMAIL_ERRORS } from "@/components/auth/email-field";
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

function showFailure(form: UseFormReturn<AdminEditUserInput>, failure: PartsFailure<UserPart>) {
  const { notSaved, error } = failure;
  const belongsToTheEmailField =
    notSaved[0]?.key === "email" && toAppError(error).code in EMAIL_ERRORS;
  if (belongsToTheEmailField) form.setError("email", { message: errorText(error) });
  form.setError("root", {
    message: partsSummary(failure, { withReason: !belongsToTheEmailField }),
  });
}

export function useEditUserForm(user: AdminUser, onClose: () => void) {
  const { saveUser, readLatest, isSaving, saved } = useSaveUser(user);
  const schema = adminEditUserSchema(saved);
  const form = useForm<AdminEditUserInput>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: valuesOf(user),
  });
  const avatar = useStagedAvatar();
  const typed = schema.safeParse(useWatch({ control: form.control }));
  const hasChanges = typed.success && changedParts(saved, typed.data, avatar.staged).length > 0;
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
        onClose();
      }
    } catch (error) {
      form.setError("root", { message: `Nothing was saved. ${errorText(error)}` });
      await offerTheirVersion(error);
    }
    setAwaitingEmailConfirm(null);
  };

  const submit = form.handleSubmit(async (values) => {
    if (isNewEmailOfAdmin(saved, values)) {
      form.setError("email", { message: EMAIL_OF_AN_ADMIN }, { shouldFocus: true });
    } else if (changedParts(saved, values, avatar.staged).includes("email")) {
      setAwaitingEmailConfirm(values);
    } else {
      await save(values);
    }
  });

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
    canSubmit: hasChanges && !isSaving,
    theirVersion,
    keepEditing: () => setTheirVersion(undefined),
    awaitingEmailConfirm,
    confirmEmailChange: () => awaitingEmailConfirm && save(awaitingEmailConfirm),
    cancelEmailChange: () => setAwaitingEmailConfirm(null),
  };
}
