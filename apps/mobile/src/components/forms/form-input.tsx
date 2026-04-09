/**
 * FormInput: thin wrapper over Input that wires aria-invalid state.
 *
 * Margin-free. Never sets mt/mb/pt/pb on its root.
 */
import React from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type FormInputProps = React.ComponentProps<typeof Input> & {
  invalid?: boolean;
};

export function FormInput({ className, invalid, ...props }: FormInputProps) {
  return (
    <Input
      aria-invalid={invalid ? true : undefined}
      className={cn(invalid && "border-destructive", className)}
      {...props}
    />
  );
}
