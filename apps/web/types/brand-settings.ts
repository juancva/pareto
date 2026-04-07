/**
 * Brand settings stored as JSONB in organizations.brand_settings.
 * Controls the app's visual identity: colors, typography, border radius, and logo.
 */
export interface BrandSettings {
  /** Primary brand color as hex (e.g., "#3B82F6"). Applied to --primary CSS var. */
  primaryColor: string;
  /** Font family name (e.g., "Geist Sans", "Inter", "DM Sans", "System"). */
  fontFamily: string;
  /** Border radius in pixels (0-16). Applied to --radius CSS var. */
  borderRadius: number;
  /** App display name shown in browser tab, sidebar, and emails. */
  appName: string;
  /** Logo file path in app-assets storage bucket. Null if no logo uploaded. */
  logoPath: string | null;
}

/** Font options available in the brand settings form. */
export const BRAND_FONT_OPTIONS = [
  { value: "Geist Sans", label: "Geist Sans (default)" },
  { value: "Inter", label: "Inter" },
  { value: "Plus Jakarta Sans", label: "Plus Jakarta Sans" },
  { value: "DM Sans", label: "DM Sans" },
  { value: "system-ui", label: "System" },
] as const;

/** Default brand settings for new organizations. */
export const DEFAULT_BRAND_SETTINGS: BrandSettings = {
  primaryColor: "#171717",
  fontFamily: "Geist Sans",
  borderRadius: 8,
  appName: "Blueprint",
  logoPath: null,
};
