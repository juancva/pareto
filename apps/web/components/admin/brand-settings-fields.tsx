"use client";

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
import { BRAND_FONT_OPTIONS } from "@/types/brand-settings";

export interface BrandSettingsFieldsProps {
  appName: string;
  primaryColor: string;
  fontFamily: string;
  borderRadius: number;
  logoPath: string | null;
  onAppNameChange: (value: string) => void;
  onPrimaryColorChange: (value: string) => void;
  onFontFamilyChange: (value: string) => void;
  onBorderRadiusChange: (value: number) => void;
  onLogoPathChange: (path: string | null) => void;
  /** Hide the live preview strip (useful in compact contexts like a wizard) */
  hidePreview?: boolean;
}

/**
 * Controlled brand settings fields without Card wrapper or save button.
 * Reusable in both the admin settings form and the onboarding wizard.
 */
export function BrandSettingsFields({
  appName,
  primaryColor,
  fontFamily,
  borderRadius,
  logoPath,
  onAppNameChange,
  onPrimaryColorChange,
  onFontFamilyChange,
  onBorderRadiusChange,
  onLogoPathChange,
  hidePreview = false,
}: BrandSettingsFieldsProps) {
  // Live preview: apply changes to CSS vars as user edits
  useTokenPreview({ primaryColor, fontFamily, borderRadius });

  return (
    <div className="flex flex-col gap-6">
      {/* App name */}
      <div className="grid gap-2">
        <Label htmlFor="brand-app-name">Application name</Label>
        <Input
          id="brand-app-name"
          value={appName}
          onChange={(e) => onAppNameChange(e.target.value)}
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
        <ColorPicker value={primaryColor} onChange={onPrimaryColorChange} />
        <p className="text-muted-foreground text-xs">
          Main brand color applied across buttons, links, and active states.
        </p>
      </div>

      {/* Font family */}
      <div className="grid gap-2">
        <Label htmlFor="brand-font">Font family</Label>
        <Select value={fontFamily} onValueChange={onFontFamilyChange}>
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
          onValueChange={([v]) => onBorderRadiusChange(v)}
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
          onUploadComplete={(result) => onLogoPathChange(result.path)}
          accept={["image/png", "image/svg+xml", "image/jpeg", "image/webp"]}
          maxSize={2 * 1024 * 1024}
        />
        {logoPath && (
          <p className="text-muted-foreground text-xs">Current: {logoPath.split("/").pop()}</p>
        )}
      </div>

      {/* Live preview */}
      {!hidePreview && (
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
      )}
    </div>
  );
}
