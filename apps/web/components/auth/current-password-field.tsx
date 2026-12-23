"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import type { Control, FieldValues, Path } from "react-hook-form";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { PasswordInput } from "@/components/auth/password-input";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

const keepFocusSoNoErrorMovesTheLink = (event: MouseEvent) => event.preventDefault();

interface CurrentPasswordFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  email: string;
  description: string;
  autoFocus?: boolean;
}

export function CurrentPasswordField<T extends FieldValues>({
  control,
  name,
  email,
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
          <p className="text-muted-foreground text-sm">
            No password yet, or forgot it?{" "}
            <Link
              href={authPageHref("/forgot-password", { email })}
              onMouseDown={keepFocusSoNoErrorMovesTheLink}
              className="text-foreground underline underline-offset-4"
            >
              Reset it by email
            </Link>
          </p>
        </FormItem>
      )}
    />
  );
}
