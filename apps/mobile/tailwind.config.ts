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
        border: tokens.light.border,
        input: tokens.light.input,
        ring: tokens.light.ring,
      },
      borderRadius: {
        DEFAULT: tokens.radius,
      },
    },
  },
  plugins: [],
} satisfies Config;
