/**
 * FormInput: thin wrapper over Input that wires aria-invalid state, reads
 * the enclosing FormField label id so screen readers announce the label,
 * and forwards aria-required for required fields.
 *
 * aria-required: RN 0.71+ supports the aria-required prop on TextInput.
 * It maps to UIAccessibilityTraitRequired on iOS and the "required" hint
 * on Android TalkBack. Derived from FormFieldContext (set via FormField
 * required prop) — no need to pass it directly to FormInput.
 *
 * Margin-free. Never sets mt/mb/pt/pb on its root.
 */
import React from "react";

import { useFormFieldContext } from "@/components/forms/form-field";
import { Input } from "@/components/ui/input";
import { cn } from "@pareto/utils";

type FormInputProps = React.ComponentProps<typeof Input> & {
  invalid?: boolean;
};

export function FormInput({ className, invalid, accessibilityLabelledBy, ...props }: FormInputProps) {
  const { labelId, required } = useFormFieldContext();
  return (
    <Input
      aria-invalid={invalid ? true : undefined}
      aria-required={required ? true : undefined}
      accessibilityLabelledBy={accessibilityLabelledBy ?? labelId ?? undefined}
      className={cn(invalid && "border-destructive", className)}
      {...props}
    />
  );
}
