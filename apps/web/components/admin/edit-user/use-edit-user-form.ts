"use client";

import { useState, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { AdminUser } from "@repo/hooks";
import { adminEditUserSchema, type AdminEditUserInput } from "@repo/validators";
import { toast } from "@/components/ui/sonner";
import { useSaveUser, type AvatarChange } from "@/lib/hooks/use-save-user";

const EMAIL_BEFORE_PROMOTION = "Save the new email first, then make this user an admin.";

export function useEditUserForm(user: AdminUser, onClose: () => void) {
  const form = useForm<AdminEditUserInput>({
    resolver: zodResolver(adminEditUserSchema),
    mode: "onTouched",
    defaultValues: {
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      email: user.email,
      appRole: user.appRole,
    },
  });
  const [avatar, setAvatar] = useState<AvatarChange>({ kind: "none" });
  const [awaitingEmailConfirm, setAwaitingEmailConfirm] = useState<AdminEditUserInput | null>(null);
  const { saveUser, isSaving, isPromotionWithNewEmail } = useSaveUser(user);
  const { isDirty, isSubmitted } = form.formState;

  const save = async (values: AdminEditUserInput) => {
    try {
      await saveUser(values, avatar);
      toast.success("Changes saved.");
      onClose();
    } catch (error) {
      form.setError("root", {
        message: error instanceof Error ? error.message : "Something went wrong. Please try again.",
      });
    }
    setAwaitingEmailConfirm(null);
  };

  const submitValid = form.handleSubmit(async (values) => {
    if (isPromotionWithNewEmail(values)) {
      form.setError("email", { message: EMAIL_BEFORE_PROMOTION });
    } else if (values.email === user.email) {
      await save(values);
    } else {
      setAwaitingEmailConfirm(values);
    }
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    if (!isDirty && !isSubmitted && avatar.kind === "none") {
      toast.info("No changes to save.");
      return;
    }
    await submitValid(event);
  };

  return {
    form,
    setAvatar,
    submit,
    isSaving,
    awaitingEmailConfirm,
    confirmEmailChange: () => awaitingEmailConfirm && save(awaitingEmailConfirm),
    cancelEmailChange: () => setAwaitingEmailConfirm(null),
  };
}
