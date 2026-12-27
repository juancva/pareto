import { useId } from "react";
import type { OrgRole } from "@repo/types/auth";

import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ORG_ROLE_DESCRIPTION, ORG_ROLE_LABEL } from "@/lib/organizations/org-roles";

interface RolePickerProps {
  roles: readonly OrgRole[];
  value: OrgRole;
  onChange: (role: OrgRole) => void;
  disabled: boolean;
  "aria-labelledby"?: string;
}

export function RolePicker({
  roles,
  value,
  onChange,
  disabled,
  "aria-labelledby": labelledBy,
}: RolePickerProps) {
  const id = useId();
  return (
    <RadioGroup
      aria-label={labelledBy ? undefined : "Role"}
      aria-labelledby={labelledBy}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        const chosen = roles.find((role) => role === next);
        if (chosen) onChange(chosen);
      }}
      className="gap-1"
    >
      {roles.map((role) => (
        <div key={role} className="flex min-h-11 items-start gap-3 p-2">
          <RadioGroupItem
            id={`${id}-${role}`}
            value={role}
            aria-describedby={`${id}-${role}-about`}
          />
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-${role}`} className="cursor-pointer">
              {ORG_ROLE_LABEL[role]}
            </Label>
            <p id={`${id}-${role}-about`} className="text-muted-foreground text-sm">
              {ORG_ROLE_DESCRIPTION[role]}
            </p>
          </div>
        </div>
      ))}
    </RadioGroup>
  );
}
