"use client";

import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import { LaptopIcon, MoonIcon, SunIcon } from "lucide-react";
// S5-SF01: use wrapper with dedup guards.
import { toast } from "@/components/ui/sonner";
import { useUpdateProfile } from "@pareto/hooks";
import { isThemePreference } from "@pareto/types/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { reportError } from "@/lib/observability";

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const updateProfile = useUpdateProfile();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mounted flag for next-themes SSR hydration
    setMounted(true);
  }, []);

  const handleChange = (value: string) => {
    if (!isThemePreference(value)) return;
    setTheme(value);
    updateProfile.mutate(
      { themePreference: value },
      {
        onSuccess: () => {
          toast.success("Theme updated");
        },
        onError: (error) => {
          // Theme already applied client-side; DB persistence failed.
          // Toast surfaces it because cross-device sync won't work for this change.
          toast.error("Couldn't save theme preference", {
            description: "Theme is applied on this device but won't sync to others.",
          });
          reportError(error, {
            scope: "appearance-settings.persist-theme",
            themePreference: value,
          });
        },
      },
    );
  };

  if (!mounted) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Theme preferences</CardTitle>
          <CardDescription>
            Customize the appearance of the application. Automatically switches between light and
            dark themes when your system does.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid max-w-md grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="border-muted bg-muted/50 h-[104px] animate-pulse rounded-md border-2" />
            <div className="border-muted bg-muted/50 h-[104px] animate-pulse rounded-md border-2" />
            <div className="border-muted bg-muted/50 h-[104px] animate-pulse rounded-md border-2" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Theme preferences</CardTitle>
        <CardDescription>
          Customize the appearance of the application. Automatically switches between light and dark
          themes when your system does.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <RadioGroup
          value={theme}
          onValueChange={handleChange}
          className="grid max-w-md grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <Label
            htmlFor="theme-light"
            className="border-muted bg-popover hover:bg-accent hover:text-accent-foreground [&:has([data-state=checked])]:border-primary flex cursor-pointer flex-col items-center justify-between rounded-md border-2 p-4"
          >
            <RadioGroupItem value="light" id="theme-light" className="sr-only" />
            <SunIcon className="mb-3 h-6 w-6" />
            Light
          </Label>
          <Label
            htmlFor="theme-dark"
            className="border-muted bg-popover hover:bg-accent hover:text-accent-foreground [&:has([data-state=checked])]:border-primary flex cursor-pointer flex-col items-center justify-between rounded-md border-2 p-4"
          >
            <RadioGroupItem value="dark" id="theme-dark" className="sr-only" />
            <MoonIcon className="mb-3 h-6 w-6" />
            Dark
          </Label>
          <Label
            htmlFor="theme-system"
            className="border-muted bg-popover hover:bg-accent hover:text-accent-foreground [&:has([data-state=checked])]:border-primary flex cursor-pointer flex-col items-center justify-between rounded-md border-2 p-4"
          >
            <RadioGroupItem value="system" id="theme-system" className="sr-only" />
            <LaptopIcon className="mb-3 h-6 w-6" />
            System
          </Label>
        </RadioGroup>
      </CardContent>
    </Card>
  );
}
