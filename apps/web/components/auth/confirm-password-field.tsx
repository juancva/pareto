"use client";

import type { Control, FieldValues, Path } from "react-hook-form";
import { PasswordInput } from "@/components/auth/password-input";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

interface ConfirmPasswordFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
}

export function ConfirmPasswordField<T extends FieldValues>({
  control,
  name,
  label,
}: ConfirmPasswordFieldProps<T>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <PasswordInput autoComplete="new-password" aria-required="true" {...field} />
          </FormControl>
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}
