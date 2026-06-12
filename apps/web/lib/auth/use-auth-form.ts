"use client";

import { useRef, useState } from "react";
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Resolver,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ZodType } from "zod/v4";

import { handleAuthError } from "@repo/db/errors";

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
 * - Re-entrant guard: a ref mirrors isSubmitting so a double-click (before the first
 *   setIsSubmitting(true) paint) cannot fire two concurrent signInWithPassword calls.
 *   Standard: .claude/skills/project-standards/reference/frontend-ui.md
 * - Form-specific logic (redirect-by-role, consent recording, cooldowns) lives in the
 *   onSubmit callback — this hook stays generic.
 *
 * Standard: .claude/skills/project-standards/reference/frontend-ui.md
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
  // Ref mirrors state so the guard at the top of the async callback is
  // synchronous — React state reads are stale until the next render.
  const isSubmittingRef = useRef(false);

  // eslint-disable-next-line react-hooks/refs
  const submit = form.handleSubmit(async (values) => {
    // Guard against re-entrant calls (Finding #4: double-click before paint).
    // Standard: form-handler-guard — if (isLoading) return at first line.
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      await opts.onSubmit(values as T, form);
    } catch (err) {
      const message = handleAuthError(err);
      // setError accepts "root" for form-level errors; cast satisfies the generic Path<T>.
      form.setError("root" as never, { message });
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  });

  return { form, isSubmitting, submit };
}
