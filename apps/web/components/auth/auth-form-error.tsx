"use client";

import type { FieldValues, UseFormReturn } from "react-hook-form";
import { FormAlert } from "@/components/form-alert";

export function AuthFormError<T extends FieldValues>({ form }: { form: UseFormReturn<T> }) {
  return <FormAlert message={form.formState.errors.root?.message as string | undefined} />;
}
