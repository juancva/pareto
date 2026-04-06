"use client";

import { useCallback, useState, useTransition } from "react";
import { toast } from "@/components/ui/sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { updateBrandSettingsAction } from "@/lib/actions/brand-settings";
import { DEFAULT_BRAND_SETTINGS, type BrandSettings } from "@/types/brand-settings";
import { BrandSettingsFields } from "@/components/admin/brand-settings-fields";

interface BrandSettingsFormProps {
  /** Current saved brand settings from the DB. Null if never configured. */
  initialSettings: BrandSettings | null;
}

/**
 * Brand settings form for the admin General tab.
 * Thin wrapper: owns state + Card + save button, delegates fields to BrandSettingsFields.
 */
export function BrandSettingsForm({ initialSettings }: BrandSettingsFormProps) {
  const defaults = initialSettings ?? DEFAULT_BRAND_SETTINGS;

  const [appName, setAppName] = useState(defaults.appName);
  const [primaryColor, setPrimaryColor] = useState(defaults.primaryColor);
  const [fontFamily, setFontFamily] = useState(defaults.fontFamily);
  const [borderRadius, setBorderRadius] = useState(defaults.borderRadius);
  const [logoPath, setLogoPath] = useState(defaults.logoPath);
  const [isPending, startTransition] = useTransition();

  const handleSave = useCallback(() => {
    const settings: BrandSettings = {
      appName,
      primaryColor,
      fontFamily,
      borderRadius,
      logoPath,
    };

    startTransition(async () => {
      const result = await updateBrandSettingsAction(settings);
      if (result.success) {
        toast.success("Brand settings saved");
      } else {
        toast.error(result.error ?? "Failed to save brand settings");
      }
    });
  }, [appName, primaryColor, fontFamily, borderRadius, logoPath]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Brand</CardTitle>
        <CardDescription>
          Customize your app&apos;s visual identity. Changes preview live; click Save to persist.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
          className="flex flex-col gap-6"
        >
          <BrandSettingsFields
            appName={appName}
            primaryColor={primaryColor}
            fontFamily={fontFamily}
            borderRadius={borderRadius}
            logoPath={logoPath}
            onAppNameChange={setAppName}
            onPrimaryColorChange={setPrimaryColor}
            onFontFamilyChange={setFontFamily}
            onBorderRadiusChange={setBorderRadius}
            onLogoPathChange={setLogoPath}
          />

          {/* Save */}
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving..." : "Save brand settings"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
