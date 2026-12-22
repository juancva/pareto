"use client";

import type { FieldValues, UseFormReturn } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";

interface AuthFormErrorProps<T extends FieldValues> {
  form: UseFormReturn<T>;
}

export function AuthFormError<T extends FieldValues>({ form }: AuthFormErrorProps<T>) {
  const message = form.formState.errors.root?.message;
  if (!message) return null;
  return (
    <Alert variant="destructive">
      <AlertDescription>{message as string}</AlertDescription>
    </Alert>
  );
}
