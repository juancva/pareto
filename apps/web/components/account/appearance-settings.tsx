"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { LaptopIcon, MoonIcon, SunIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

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
          defaultValue={theme}
          onValueChange={(value) => setTheme(value)}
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
