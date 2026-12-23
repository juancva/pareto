"use client";

import type { Control, FieldValues, Path } from "react-hook-form";
import { PasswordInput } from "@/components/auth/password-input";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

interface CurrentPasswordFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  description: string;
  autoFocus?: boolean;
}

export function CurrentPasswordField<T extends FieldValues>({
  control,
  name,
  description,
  autoFocus,
}: CurrentPasswordFieldProps<T>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>Current password</FormLabel>
          <FormDescription>{description}</FormDescription>
          <FormControl>
            <PasswordInput
              autoComplete="current-password"
              autoFocus={autoFocus}
              aria-required="true"
              {...field}
            />
          </FormControl>
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}
