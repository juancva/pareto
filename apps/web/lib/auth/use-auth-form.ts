"use client";

import { useState } from "react";
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Resolver,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ZodType } from "zod/v4";

import { handleAuthError } from "@blueprint/db/errors";

interface UseAuthFormOptions<T extends FieldValues> {
  schema: ZodType<T>;
  defaultValues?: DefaultValues<T>;
  /**
   * Called with parsed values + the form instance.
   * Throw to surface as a root-level error (mapped via handleAuthError).
   * Resolve to indicate success; caller handles redirects/state.
   */
  onSubmit: (values: T, form: UseFormReturn<T>) => Promise<void>;
}

interface UseAuthFormReturn<T extends FieldValues> {
  form: UseFormReturn<T>;
  isSubmitting: boolean;
  submit: (e?: React.BaseSyntheticEvent) => Promise<void>;
}

/**
 * Encapsulates the auth form submission pipeline used by login, sign-up, forgot-password,
 * update-password, and magic-link.
 *
 * - Forces mode="onTouched" (ADR-0075).
 * - try/catch wraps onSubmit; thrown errors land on form.errors.root via handleAuthError.
 * - Form-specific logic (redirect-by-role, consent recording, cooldowns) lives in the
 *   onSubmit callback — this hook stays generic.
 *
 * Standard: agent-os/standards/frontend/form-patterns.md
 */
export function useAuthForm<T extends FieldValues>(
  opts: UseAuthFormOptions<T>,
): UseAuthFormReturn<T> {
  // Zod v4 + RHF resolver type inference requires explicit cast; runtime is correct.
  const resolver = zodResolver(opts.schema as never) as unknown as Resolver<T>;

  const form = useForm<T>({
    resolver,
    defaultValues: opts.defaultValues,
    mode: "onTouched",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = form.handleSubmit(async (values) => {
    setIsSubmitting(true);
    try {
      await opts.onSubmit(values as T, form);
    } catch (err) {
      const message = handleAuthError(err);
      // setError accepts "root" for form-level errors; cast satisfies the generic Path<T>.
      form.setError("root" as never, { message });
    } finally {
      setIsSubmitting(false);
    }
  });

  return { form, isSubmitting, submit };
}
