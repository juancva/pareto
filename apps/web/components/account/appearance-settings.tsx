"use client";

import { useTheme } from "next-themes";
import { LaptopIcon, MoonIcon, SunIcon, type LucideIcon } from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import { useUpdateTheme } from "@repo/hooks";
import type { ThemePreference } from "@repo/types/auth";
import { ThemeOptionsSkeleton } from "@/components/account/account-page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useIsHydrated } from "@/lib/hooks/use-is-hydrated";

const THEMES: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: LaptopIcon },
];

export function AppearanceSettings() {
  const isHydrated = useIsHydrated();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Theme preferences</CardTitle>
        <CardDescription>
          Customize the appearance of the application. Automatically switches between light and dark
          themes when your system does.
        </CardDescription>
      </CardHeader>
      <CardContent>{!isHydrated ? <ThemeOptionsSkeleton /> : <ThemeOptions />}</CardContent>
    </Card>
  );
}

function ThemeOptions() {
  const { theme, setTheme } = useTheme();
  const updateTheme = useUpdateTheme();

  const handleChange = (value: string) => {
    const chosen = THEMES.find((option) => option.value === value)?.value;
    if (!chosen) return;
    setTheme(chosen);
    updateTheme.mutate(chosen, {
      onSuccess: () => {
        toast.success("Theme updated");
      },
      onError: (error) => {
        toast.error("Theme applied on this device only", { description: errorText(error) });
      },
    });
  };

  return (
    <RadioGroup
      aria-label="Theme"
      value={theme}
      onValueChange={handleChange}
      className="grid max-w-md grid-cols-1 gap-4 sm:grid-cols-3"
    >
      {THEMES.map(({ value, label, icon: Icon }) => (
        <Label
          key={value}
          htmlFor={`theme-${value}`}
          className="border-muted bg-popover hover:bg-accent hover:text-accent-foreground has-data-[state=checked]:border-primary flex cursor-pointer flex-col items-center justify-between rounded-md border-2 p-4"
        >
          <Icon className="mb-3 size-6" aria-hidden="true" />
          <span className="flex items-center gap-2">
            <RadioGroupItem value={value} id={`theme-${value}`} />
            {label}
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
}
