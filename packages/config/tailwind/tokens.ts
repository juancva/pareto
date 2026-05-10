/**
 * Design token SSoT for Pareto.
 *
 * Extracted from apps/web/app/globals.css :root / .dark CSS custom properties.
 * Consumed by:
 *   - apps/web/tailwind.config.ts (web, via CSS variables)
 *   - apps/mobile/tailwind.config.ts (mobile, via NativeWind v4)
 *
 * Values are OKLCH strings matching the CSS custom properties exactly.
 * The radius token uses the base value; scale multipliers are applied in CSS.
 */

export const tokens = {
  light: {
    background: "oklch(1 0 0)",
    foreground: "oklch(0.147 0.004 49.25)",
    card: "oklch(1 0 0)",
    cardForeground: "oklch(0.147 0.004 49.25)",
    popover: "oklch(1 0 0)",
    popoverForeground: "oklch(0.147 0.004 49.25)",
    primary: "oklch(0.488 0.243 264.376)",
    primaryForeground: "oklch(0.97 0.014 254.604)",
    secondary: "oklch(0.967 0.001 286.375)",
    secondaryForeground: "oklch(0.21 0.006 285.885)",
    muted: "oklch(0.97 0.001 106.424)",
    mutedForeground: "oklch(0.553 0.013 58.071)",
    accent: "oklch(0.97 0.001 106.424)",
    accentForeground: "oklch(0.216 0.006 56.043)",
    destructive: "oklch(0.577 0.245 27.325)",
    destructiveForeground: "oklch(0.985 0 0)",
    success: "oklch(0.696 0.17 162.48)",
    successForeground: "oklch(0.985 0 0)",
    warning: "oklch(0.75 0.183 76)",
    warningForeground: "oklch(0.145 0 0)",
    border: "oklch(0.923 0.003 48.717)",
    borderDivider: "oklch(0.91 0.003 48.717)",
    input: "oklch(0.923 0.003 48.717)",
    ring: "oklch(0.709 0.01 56.259)",
    chart1: "oklch(0.809 0.105 251.813)",
    chart2: "oklch(0.623 0.214 259.815)",
    chart3: "oklch(0.546 0.245 262.881)",
    chart4: "oklch(0.488 0.243 264.376)",
    chart5: "oklch(0.424 0.199 265.638)",
    sidebar: "oklch(0.985 0.001 106.423)",
    sidebarForeground: "oklch(0.147 0.004 49.25)",
    sidebarPrimary: "oklch(0.546 0.245 262.881)",
    sidebarPrimaryForeground: "oklch(0.97 0.014 254.604)",
    sidebarAccent: "oklch(0.97 0.001 106.424)",
    sidebarAccentForeground: "oklch(0.216 0.006 56.043)",
    sidebarBorder: "oklch(0.923 0.003 48.717)",
    sidebarRing: "oklch(0.709 0.01 56.259)",
  },
  dark: {
    background: "oklch(0.147 0.004 49.25)",
    foreground: "oklch(0.985 0.001 106.423)",
    card: "oklch(0.216 0.006 56.043)",
    cardForeground: "oklch(0.985 0.001 106.423)",
    popover: "oklch(0.216 0.006 56.043)",
    popoverForeground: "oklch(0.985 0.001 106.423)",
    primary: "oklch(0.424 0.199 265.638)",
    primaryForeground: "oklch(0.97 0.014 254.604)",
    secondary: "oklch(0.274 0.006 286.033)",
    secondaryForeground: "oklch(0.985 0 0)",
    muted: "oklch(0.268 0.007 34.298)",
    mutedForeground: "oklch(0.709 0.01 56.259)",
    accent: "oklch(0.268 0.007 34.298)",
    accentForeground: "oklch(0.985 0.001 106.423)",
    destructive: "oklch(0.704 0.191 22.216)",
    destructiveForeground: "oklch(0.985 0 0)",
    success: "oklch(0.72 0.17 162.48)",
    successForeground: "oklch(0.985 0 0)",
    warning: "oklch(0.8 0.183 76)",
    warningForeground: "oklch(0.145 0 0)",
    border: "oklch(1 0 0 / 10%)",
    borderDivider: "oklch(1 0 0 / 15%)",
    input: "oklch(1 0 0 / 15%)",
    ring: "oklch(0.553 0.013 58.071)",
    chart1: "oklch(0.809 0.105 251.813)",
    chart2: "oklch(0.623 0.214 259.815)",
    chart3: "oklch(0.546 0.245 262.881)",
    chart4: "oklch(0.488 0.243 264.376)",
    chart5: "oklch(0.424 0.199 265.638)",
    sidebar: "oklch(0.216 0.006 56.043)",
    sidebarForeground: "oklch(0.985 0.001 106.423)",
    sidebarPrimary: "oklch(0.623 0.214 259.815)",
    sidebarPrimaryForeground: "oklch(0.97 0.014 254.604)",
    sidebarAccent: "oklch(0.268 0.007 34.298)",
    sidebarAccentForeground: "oklch(0.985 0.001 106.423)",
    sidebarBorder: "oklch(1 0 0 / 10%)",
    sidebarRing: "oklch(0.553 0.013 58.071)",
  },
  /** Base radius (0.625rem). Scale multipliers applied in CSS via calc(). */
  radius: "0.625rem",
} as const;

export type DesignTokens = typeof tokens;
