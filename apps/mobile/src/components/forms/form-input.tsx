/**
 * FormInput: thin wrapper over Input that wires aria-invalid state and reads
 * the enclosing FormField label id so screen readers announce the label.
 *
 * Margin-free. Never sets mt/mb/pt/pb on its root.
 */
import React from "react";

import { useFormFieldLabelId } from "@/components/forms/form-field";
import { Input } from "@/components/ui/input";
import { cn } from "@pareto/utils";

type FormInputProps = React.ComponentProps<typeof Input> & {
  invalid?: boolean;
};

export function FormInput({ className, invalid, accessibilityLabelledBy, ...props }: FormInputProps) {
  const contextLabelId = useFormFieldLabelId();
  return (
    <Input
      aria-invalid={invalid ? true : undefined}
      accessibilityLabelledBy={accessibilityLabelledBy ?? contextLabelId ?? undefined}
      className={cn(invalid && "border-destructive", className)}
      {...props}
    />
  );
}
