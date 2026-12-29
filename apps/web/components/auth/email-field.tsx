"use client";

import type { ComponentProps } from "react";
import type { Control, FieldValues, Path } from "react-hook-form";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export const EMAIL_ERRORS = {
  email_exists: "email",
  invalid_email: "email",
  invalid_input: "email",
} as const;

interface EmailFieldProps<T extends FieldValues> extends Pick<
  ComponentProps<typeof Input>,
  "autoFocus" | "autoComplete" | "readOnly" | "className"
> {
  control: Control<T>;
  name: Path<T>;
  label?: string;
}

export function EmailField<T extends FieldValues>({
  control,
  name,
  label = "Email",
  autoComplete = "email",
  ...input
}: EmailFieldProps<T>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type="email"
              autoComplete={autoComplete}
              aria-required="true"
              {...input}
              {...field}
            />
          </FormControl>
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}
