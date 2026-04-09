import type { Config } from "tailwindcss";
import { tokens } from "@blueprint/config/tailwind/tokens";

/**
 * NativeWind v4 Tailwind config for Blueprint mobile.
 *
 * Uses shared design tokens from @blueprint/config.
 * NativeWind v4 requires Tailwind CSS v3 (not v4).
 */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  // TODO(fork): dark mode. NativeWind v4 does NOT use Tailwind's `darkMode:
  // "class"` strategy (no DOM in React Native). Instead, map dark token values
  // in packages/config/tailwind/tokens.ts (currently only `light` is defined)
  // and drive `dark:` variants via NativeWind's useColorScheme() + the React
  // Native Appearance API at app startup. See ADR-0060 and
  // agent-os/standards/frontend/design-tokens-sync.md.
  theme: {
    extend: {
      colors: {
        background: tokens.light.background,
        foreground: tokens.light.foreground,
        card: {
          DEFAULT: tokens.light.card,
          foreground: tokens.light.cardForeground,
        },
        primary: {
          DEFAULT: tokens.light.primary,
          foreground: tokens.light.primaryForeground,
        },
        secondary: {
          DEFAULT: tokens.light.secondary,
          foreground: tokens.light.secondaryForeground,
        },
        muted: {
          DEFAULT: tokens.light.muted,
          foreground: tokens.light.mutedForeground,
        },
        accent: {
          DEFAULT: tokens.light.accent,
          foreground: tokens.light.accentForeground,
        },
        destructive: {
          DEFAULT: tokens.light.destructive,
          foreground: tokens.light.destructiveForeground,
        },
        success: {
          DEFAULT: tokens.light.success,
          foreground: tokens.light.successForeground,
        },
        warning: {
          DEFAULT: tokens.light.warning,
          foreground: tokens.light.warningForeground,
        },
        popover: {
          DEFAULT: tokens.light.popover,
          foreground: tokens.light.popoverForeground,
        },
        border: tokens.light.border,
        input: tokens.light.input,
        ring: tokens.light.ring,
        chart1: tokens.light.chart1,
        chart2: tokens.light.chart2,
        chart3: tokens.light.chart3,
        chart4: tokens.light.chart4,
        chart5: tokens.light.chart5,
        sidebar: {
          DEFAULT: tokens.light.sidebar,
          foreground: tokens.light.sidebarForeground,
        },
        "sidebar-primary": {
          DEFAULT: tokens.light.sidebarPrimary,
          foreground: tokens.light.sidebarPrimaryForeground,
        },
        "sidebar-accent": {
          DEFAULT: tokens.light.sidebarAccent,
          foreground: tokens.light.sidebarAccentForeground,
        },
        "sidebar-border": tokens.light.sidebarBorder,
        "sidebar-ring": tokens.light.sidebarRing,
      },
      borderRadius: {
        DEFAULT: tokens.radius,
      },
    },
  },
  plugins: [],
} satisfies Config;
