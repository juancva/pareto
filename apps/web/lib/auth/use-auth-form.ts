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

import { errorText } from "@repo/db/errors";
import { reportFailure } from "@/lib/errors/report-failure";

interface UseAuthFormOptions<T extends FieldValues> {
  source: string;
  schema: ZodType<T>;
  defaultValues?: DefaultValues<T>;
  onSubmit: (values: T, form: UseFormReturn<T>) => Promise<void>;
}

interface UseAuthFormReturn<T extends FieldValues> {
  form: UseFormReturn<T>;
  isSubmitting: boolean;
  submit: (e?: React.BaseSyntheticEvent) => Promise<void>;
}

export function useAuthForm<T extends FieldValues>(
  opts: UseAuthFormOptions<T>,
): UseAuthFormReturn<T> {
  const resolver = zodResolver(opts.schema as never) as unknown as Resolver<T>;

  const form = useForm<T>({
    resolver,
    defaultValues: opts.defaultValues,
    mode: "onTouched",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);

  // eslint-disable-next-line react-hooks/refs -- the ref is read when the form submits, not during render
  const submit = form.handleSubmit(async (values) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      await opts.onSubmit(values as T, form);
    } catch (err) {
      form.setError("root" as never, { message: errorText(reportFailure(opts.source, err)) });
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  });

  return { form, isSubmitting, submit };
}
