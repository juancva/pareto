"use client";

import { useState } from "react";
import type { Control, ControllerRenderProps, FieldValues, Path } from "react-hook-form";
import { cn } from "@repo/utils";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import { PasswordRequirementsChecklist } from "@/components/auth/password-requirements-checklist";

/** Renders a password field with strength meter, requirements checklist, and focus-driven visibility. */
export function PasswordFieldGroup<T extends FieldValues>({
  control,
  name,
  label = "New password",
  autoComplete = "new-password",
  autoFocus,
  required,
  onChange,
}: {
  control: Control<T>;
  name: Path<T>;
  label?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  required?: boolean;
  onChange?: (
    e: React.ChangeEvent<HTMLInputElement>,
    field: ControllerRenderProps<T, Path<T>>,
  ) => void;
}) {
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <div className="flex items-center justify-between">
            <FormLabel>{label}</FormLabel>
            <PasswordStrengthMeter password={field.value} />
          </div>
          <FormControl>
            <PasswordInput
              autoComplete={autoComplete}
              {...field}
              autoFocus={autoFocus}
              aria-required={required ? "true" : undefined}
              onChange={onChange ? (e) => onChange(e, field) : field.onChange}
              onFocus={() => setIsPasswordFocused(true)}
              onBlur={() => {
                field.onBlur();
                setIsPasswordFocused(false);
              }}
            />
          </FormControl>
          {/* Error sits directly under the input as a header for the checklist below it.
              The schema yields a generic "does not meet all requirements" for complexity,
              so it frames the checklist (which shows WHICH rules fail) instead of duplicating a row. */}
          <FormMessage />
          <PasswordRequirementsChecklist
            password={field.value}
            className={cn(!(isPasswordFocused || field.value) && "sr-only")}
          />
        </FormItem>
      )}
    />
  );
}
