"use client";

import { useCallback, useState, useTransition } from "react";
import { toast } from "@/components/ui/sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { FileUpload } from "@/components/file-upload";
import { ColorPicker } from "@/components/color-picker";
import { useTokenPreview } from "@/lib/hooks/use-token-preview";
import { updateBrandSettingsAction } from "@/lib/actions/brand-settings";
import {
  BRAND_FONT_OPTIONS,
  DEFAULT_BRAND_SETTINGS,
  type BrandSettings,
} from "@/types/brand-settings";

interface BrandSettingsFormProps {
  /** Current saved brand settings from the DB. Null if never configured. */
  initialSettings: BrandSettings | null;
}

/**
 * Brand settings form for the admin General tab.
 * Provides live preview of color, font, and radius changes via useTokenPreview.
 * Persists on Save via server action.
 */
export function BrandSettingsForm({ initialSettings }: BrandSettingsFormProps) {
  const defaults = initialSettings ?? DEFAULT_BRAND_SETTINGS;

  const [appName, setAppName] = useState(defaults.appName);
  const [primaryColor, setPrimaryColor] = useState(defaults.primaryColor);
  const [fontFamily, setFontFamily] = useState(defaults.fontFamily);
  const [borderRadius, setBorderRadius] = useState(defaults.borderRadius);
  const [logoPath, setLogoPath] = useState(defaults.logoPath);
  const [isPending, startTransition] = useTransition();

  // Live preview: apply changes to CSS vars as user edits
  useTokenPreview({ primaryColor, fontFamily, borderRadius });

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

  const handleLogoUpload = useCallback((result: { fileId: string; path: string }) => {
    setLogoPath(result.path);
  }, []);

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
          {/* App name */}
          <div className="grid gap-2">
            <Label htmlFor="brand-app-name">Application name</Label>
            <Input
              id="brand-app-name"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="My Application"
              maxLength={100}
            />
            <p className="text-muted-foreground text-xs">
              Displayed in the browser tab, sidebar, and emails.
            </p>
          </div>

          {/* Primary color */}
          <div className="grid gap-2">
            <Label>Primary color</Label>
            <ColorPicker value={primaryColor} onChange={setPrimaryColor} />
            <p className="text-muted-foreground text-xs">
              Main brand color applied across buttons, links, and active states.
            </p>
          </div>

          {/* Font family */}
          <div className="grid gap-2">
            <Label htmlFor="brand-font">Font family</Label>
            <Select value={fontFamily} onValueChange={setFontFamily}>
              <SelectTrigger id="brand-font" className="w-full max-w-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BRAND_FONT_OPTIONS.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={opt.value}
                    style={{
                      fontFamily: opt.value === "system-ui" ? "system-ui" : `"${opt.value}"`,
                    }} /* ds-exception: dynamic font preview */
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Border radius */}
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <Label>Border radius</Label>
              <span className="text-muted-foreground font-mono text-xs">{borderRadius}px</span>
            </div>
            <Slider
              value={[borderRadius]}
              onValueChange={([v]) => setBorderRadius(v)}
              min={0}
              max={16}
              step={1}
              className="w-full max-w-sm"
              aria-label="Border radius in pixels"
            />
          </div>

          {/* Logo */}
          <div className="grid gap-2">
            <Label>Logo</Label>
            <FileUpload
              bucket="app-assets"
              entityType="logos"
              onUploadComplete={handleLogoUpload}
              accept={["image/png", "image/svg+xml", "image/jpeg", "image/webp"]}
              maxSize={2 * 1024 * 1024}
            />
            {logoPath && (
              <p className="text-muted-foreground text-xs">Current: {logoPath.split("/").pop()}</p>
            )}
          </div>

          {/* Live preview */}
          <div className="grid gap-2">
            <Label>Preview</Label>
            <div className="bg-muted/50 flex items-center gap-4 rounded-lg p-4">
              <Button type="button" size="sm">
                Sample button
              </Button>
              <span className="text-foreground text-sm">
                {appName || "My App"} with {fontFamily}
              </span>
            </div>
          </div>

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
