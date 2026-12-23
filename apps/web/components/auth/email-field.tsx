"use client";

import { useEffect } from "react";
import type { Control, FieldValues, Path } from "react-hook-form";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

interface EmailFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label?: string;
  autoFocus?: boolean;
}

function useRemoveEmailFromAddress() {
  useEffect(() => {
    const address = new URL(window.location.href);
    if (!address.searchParams.has("email")) return;
    address.searchParams.delete("email");
    window.history.replaceState(null, "", address);
  }, []);
}

export function EmailField<T extends FieldValues>({
  control,
  name,
  label = "Email",
  autoFocus,
}: EmailFieldProps<T>) {
  useRemoveEmailFromAddress();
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
              autoFocus={autoFocus}
              autoComplete="email"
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
