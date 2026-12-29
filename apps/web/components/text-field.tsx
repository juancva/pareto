import type { ComponentProps, ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface TextFieldProps extends ComponentProps<typeof Input> {
  id: string;
  label: string;
  error: string | undefined;
  hint?: string;
  action?: ReactNode;
}

export function TextField({ id, label, error, hint, action, ...input }: TextFieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          autoComplete="off"
          aria-required="true"
          aria-invalid={Boolean(error)}
          aria-describedby={hint ? `${hintId} ${errorId}` : errorId}
          {...input}
        />
        {action}
      </div>
      {hint && (
        <p id={hintId} className="text-muted-foreground text-xs leading-none">
          {hint}
        </p>
      )}
      <p id={errorId} aria-live="polite" className="text-destructive text-sm empty:hidden">
        {error ?? ""}
      </p>
    </div>
  );
}
