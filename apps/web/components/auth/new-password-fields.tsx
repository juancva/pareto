"use client";

import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import type { ChangePasswordWithCurrentValues } from "@repo/validators";
import { cn } from "@repo/utils";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import { PasswordRequirementsChecklist } from "@/components/auth/password-requirements-checklist";

export const NEW_PASSWORD_ERRORS = {
  weak_password: "password",
  same_password: "password",
} as const;

export const PASSWORD_UPDATED = "Password updated. Your other sessions were logged out.";

type NewPasswordValues = Pick<ChangePasswordWithCurrentValues, "password" | "confirmPassword"> &
  Partial<ChangePasswordWithCurrentValues>;

function useRecheckOfDependentPasswords() {
  const { watch, getValues, getFieldState, trigger } = useFormContext<NewPasswordValues>();

  useEffect(() => {
    const edits = watch((_values, { name }) => {
      if (name === "password" && getValues("confirmPassword")) void trigger("confirmPassword");
      const brokeALocalRule = getFieldState("password").error?.type === "custom";
      if (name === "currentPassword" && brokeALocalRule) void trigger("password");
    });
    return () => edits.unsubscribe();
  }, [watch, getValues, getFieldState, trigger]);
}

interface NewPasswordFieldsProps {
  label?: string;
  autoFocus?: boolean;
}

export function NewPasswordFields({ label = "New password", autoFocus }: NewPasswordFieldsProps) {
  const { control } = useFormContext<NewPasswordValues>();
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  useRecheckOfDependentPasswords();

  return (
    <>
      <FormField
        control={control}
        name="password"
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center justify-between">
              <FormLabel>{label}</FormLabel>
              <PasswordStrengthMeter password={field.value} />
            </div>
            <FormControl>
              <PasswordInput
                autoComplete="new-password"
                autoFocus={autoFocus}
                aria-required="true"
                {...field}
                onFocus={() => setIsPasswordFocused(true)}
                onBlur={() => {
                  field.onBlur();
                  setIsPasswordFocused(false);
                }}
              />
            </FormControl>
            <FormMessage role="alert" />
            <PasswordRequirementsChecklist
              password={field.value}
              className={cn(!(isPasswordFocused || field.value) && "sr-only")}
            />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="confirmPassword"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Confirm {label.toLowerCase()}</FormLabel>
            <FormControl>
              <PasswordInput autoComplete="new-password" aria-required="true" {...field} />
            </FormControl>
            <FormMessage role="alert" />
          </FormItem>
        )}
      />
    </>
  );
}
