import type { Config } from "tailwindcss";

/**
 * NativeWind v4 Tailwind config for Pareto mobile.
 *
 * Colors reference CSS custom properties defined in `src/global.css` (both
 * `:root` light and `@media (prefers-color-scheme: dark)` dark blocks).
 * NativeWind processes the CSS at build time and generates separate style
 * rules for each variant; React Native's Appearance API then activates the
 * correct set at runtime — no manual colorScheme propagation required.
 *
 * Token SSoT: packages/config/tailwind/tokens.ts
 * Standard:  .claude/skills/project-standards/reference/frontend-ui.md
 *
 * NativeWind v4 requires Tailwind CSS v3 (not v4).
 */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  // "media" reads React Native Appearance.getColorScheme() automatically.
  // "class" is a no-op on mobile because there is no DOM to add a class to.
  // Tailwind v3 type only accepts "class" | "selector" | "variant"; NativeWind reads "media"
  // at runtime regardless. Cast keeps the runtime intent without a misleading TS error.
  darkMode: "media" as unknown as "class",
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
        },
        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        success: {
          DEFAULT: "var(--success)",
          foreground: "var(--success-foreground)",
        },
        warning: {
          DEFAULT: "var(--warning)",
          foreground: "var(--warning-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        border: "var(--border)",
        "border-divider": "var(--border-divider)",
        input: "var(--input)",
        ring: "var(--ring)",
        chart1: "var(--chart-1)",
        chart2: "var(--chart-2)",
        chart3: "var(--chart-3)",
        chart4: "var(--chart-4)",
        chart5: "var(--chart-5)",
        sidebar: {
          DEFAULT: "var(--sidebar)",
          foreground: "var(--sidebar-foreground)",
        },
        "sidebar-primary": {
          DEFAULT: "var(--sidebar-primary)",
          foreground: "var(--sidebar-primary-foreground)",
        },
        "sidebar-accent": {
          DEFAULT: "var(--sidebar-accent)",
          foreground: "var(--sidebar-accent-foreground)",
        },
        "sidebar-border": "var(--sidebar-border)",
        "sidebar-ring": "var(--sidebar-ring)",
      },
      borderRadius: {
        DEFAULT: "var(--radius)",
      },
    },
  },
  plugins: [],
} satisfies Config;
