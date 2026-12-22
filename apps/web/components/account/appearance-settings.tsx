"use client";

import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import { LaptopIcon, MoonIcon, SunIcon } from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import { useUpdateProfile } from "@repo/hooks";
import { isThemePreference } from "@repo/types/auth";
import { ThemeOptionsSkeleton } from "@/components/account/account-page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { reportFailure } from "@/lib/errors/report-failure";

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
          const failure = reportFailure("appearance-settings.persist-theme", error, {
            themePreference: value,
          });
          toast.error("Theme applied on this device only", { description: errorText(failure) });
        },
      },
    );
  };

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
        {!mounted ? (
          <ThemeOptionsSkeleton />
        ) : (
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
        )}
      </CardContent>
    </Card>
  );
}
