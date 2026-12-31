import { useFormContext } from "react-hook-form";
import type { AppRole } from "@repo/types/auth";

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { APP_ROLE_OPTIONS } from "@/lib/admin/utils";

interface AppRoleFieldProps {
  disabled?: boolean;
  hint?: string;
}

export function AppRoleField({ disabled, hint }: AppRoleFieldProps) {
  const { control } = useFormContext<{ appRole: AppRole }>();
  return (
    <FormField
      control={control}
      name="appRole"
      render={({ field: { value, onChange, onBlur } }) => (
        <FormItem>
          <FormLabel>Role</FormLabel>
          <Select value={value} onValueChange={onChange} disabled={disabled}>
            <FormControl>
              <SelectTrigger aria-required="true" className="w-full" onBlur={onBlur}>
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {APP_ROLE_OPTIONS.map((role) => (
                <SelectItem key={role.value} value={role.value}>
                  {role.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hint && <FormDescription className="text-xs leading-none">{hint}</FormDescription>}
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}
