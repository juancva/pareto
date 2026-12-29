"use client";

import type { ReactNode, SubmitEventHandler } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { Form } from "@/components/ui/form";
import { keepFocusOnPress } from "@/lib/keep-focus-on-press";

interface SubmitFormProps<T extends FieldValues> {
  form: UseFormReturn<T>;
  submit: SubmitEventHandler<HTMLFormElement>;
  className?: string;
  children: ReactNode;
}

export function SubmitForm<T extends FieldValues>({
  form,
  submit,
  className,
  children,
}: SubmitFormProps<T>) {
  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={submit}
        onMouseDown={keepFocusOnPress}
        className={className}
        noValidate
      >
        {children}
      </form>
    </Form>
  );
}
