"use client";

import { useRef, useState } from "react";
import {
  useForm,
  useWatch,
  type DefaultValues,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ZodType } from "zod/v4";

import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import { reportFailure } from "@/lib/errors/report-failure";

interface SubmitFormOptions<T extends FieldValues> {
  source?: string;
  schema: ZodType<T, T>;
  defaultValues: DefaultValues<T>;
  fieldOf?: Partial<Record<AppErrorCode, Path<T>>>;
  onSubmit: (values: T) => Promise<"leaving" | void>;
}

interface SubmitFormReturn<T extends FieldValues> {
  form: UseFormReturn<T>;
  isSubmitting: boolean;
  canSubmit: boolean;
  submit: (e?: React.BaseSyntheticEvent) => Promise<void>;
}

export function useSubmitForm<T extends FieldValues>({
  source,
  schema,
  defaultValues,
  fieldOf,
  onSubmit,
}: SubmitFormOptions<T>): SubmitFormReturn<T> {
  const form = useForm<T>({ resolver: zodResolver(schema), defaultValues, mode: "onTouched" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const isComplete = schema.safeParse(useWatch({ control: form.control })).success;

  const showFailure = (error: unknown) => {
    const failure = source ? reportFailure(source, error) : error;
    const { code } = toAppError(failure);
    form.setError(
      fieldOf?.[code] ?? "root",
      { type: code, message: errorText(failure) },
      { shouldFocus: true },
    );
  };

  // oxlint-disable-next-line react/refs -- the ref is read when the form submits, not during render
  const submit = form.handleSubmit(async (values) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      if ((await onSubmit(values)) === "leaving") return;
    } catch (error) {
      showFailure(error);
    }
    isSubmittingRef.current = false;
    setIsSubmitting(false);
  });

  return { form, isSubmitting, canSubmit: isComplete && !isSubmitting, submit };
}
