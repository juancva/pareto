import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

const ROW = "flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between";

interface SettingSwitchProps {
  id: string;
  label: string;
  description: ReactNode;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export function SettingSwitch({ id, label, description, ...control }: SettingSwitchProps) {
  return (
    <div className={ROW}>
      <div className="min-w-0">
        <Label htmlFor={id}>{label}</Label>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>
      <Switch className="shrink-0" id={id} {...control} />
    </div>
  );
}

export function SettingSwitchLoading() {
  return (
    <div className={ROW}>
      <div className="flex min-w-0 flex-col gap-2">
        <Skeleton className="h-4 w-full max-w-40" />
        <Skeleton className="h-3 w-full max-w-72" />
      </div>
      <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
    </div>
  );
}
