"use client";

import type { FieldValues, UseFormReturn } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";

interface AuthFormErrorProps<T extends FieldValues> {
  form: UseFormReturn<T>;
}

/**
 * Renders the form-level error from useAuthForm (set on `errors.root`).
 * Returns null when no error is present.
 *
 * Standard: .claude/skills/project-standards/reference/frontend-ui.md (root error display)
 */
export function AuthFormError<T extends FieldValues>({ form }: AuthFormErrorProps<T>) {
  const message = form.formState.errors.root?.message;
  if (!message) return null;
  return (
    <Alert variant="destructive">
      <AlertDescription>{message as string}</AlertDescription>
    </Alert>
  );
}
