import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminUser } from "@repo/hooks";

interface FormFieldProps {
  id: string;
  label: string;
  error: string | undefined;
  children: ReactNode;
}

function FormField({ id, label, error, children }: FormFieldProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      <p
        id={`${id}-error`}
        role="alert"
        aria-live="assertive"
        className="text-destructive text-sm empty:hidden"
      >
        {error ?? ""}
      </p>
    </div>
  );
}

interface TextFieldProps extends Omit<FormFieldProps, "children"> {
  type?: "text" | "email";
  value: string;
  hint?: string;
  onChange: (value: string) => void;
}

export function TextField({ type = "text", value, hint, onChange, ...field }: TextFieldProps) {
  const errorId = `${field.id}-error`;
  const hintId = `${field.id}-hint`;
  return (
    <FormField {...field}>
      <Input
        id={field.id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        aria-required="true"
        aria-invalid={!!field.error}
        aria-describedby={hint ? `${hintId} ${errorId}` : errorId}
      />
      {hint && (
        <p id={hintId} className="text-muted-foreground text-xs leading-none">
          {hint}
        </p>
      )}
    </FormField>
  );
}

interface RoleFieldProps {
  value: AdminUser["appRole"];
  error: string | undefined;
  onChange: (value: AdminUser["appRole"]) => void;
}

export function RoleField({ value, error, onChange }: RoleFieldProps) {
  return (
    <FormField id="edit-role" label="Role" error={error}>
      <Select value={value} onValueChange={(next) => onChange(next as AdminUser["appRole"])}>
        <SelectTrigger
          id="edit-role"
          aria-required="true"
          aria-invalid={!!error}
          aria-describedby="edit-role-error"
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="admin">Admin</SelectItem>
          <SelectItem value="standard">Standard</SelectItem>
        </SelectContent>
      </Select>
    </FormField>
  );
}
