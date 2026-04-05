"use client";

import { useEffect, useRef } from "react";
import type { BrandSettings } from "@/types/brand-settings";

/**
 * CSS custom properties affected by brand settings.
 * Maps BrandSettings fields to CSS variable names.
 */
const TOKEN_MAP: Record<string, string> = {
  primaryColor: "--primary",
  borderRadius: "--radius",
};

/**
 * Applies brand settings to CSS custom properties for live preview.
 * Saves original values on mount and restores them on unmount or when
 * the component navigates away. Only touches --primary and --radius.
 *
 * Font family is applied via a style attribute on <html>, not a CSS var,
 * because Tailwind's font-sans is configured at build time.
 */
export function useTokenPreview(
  settings: Pick<BrandSettings, "primaryColor" | "borderRadius" | "fontFamily">,
) {
  const originalValues = useRef<Map<string, string>>(new Map());
  const originalFont = useRef<string>("");

  // Capture original values once on mount
  useEffect(() => {
    const root = document.documentElement;
    const style = getComputedStyle(root);

    for (const cssVar of Object.values(TOKEN_MAP)) {
      originalValues.current.set(cssVar, style.getPropertyValue(cssVar).trim());
    }
    originalFont.current = root.style.fontFamily || "";

    const savedValues = originalValues.current;
    const savedFont = originalFont.current;

    // Restore on unmount
    return () => {
      for (const [cssVar, original] of savedValues.entries()) {
        if (original) {
          root.style.setProperty(cssVar, original);
        } else {
          root.style.removeProperty(cssVar);
        }
      }
      root.style.fontFamily = savedFont;
    };
  }, []);

  // Apply preview values reactively
  useEffect(() => {
    const root = document.documentElement;

    // Primary color: set hex directly (CSS vars accept any valid color value)
    root.style.setProperty("--primary", settings.primaryColor);

    // Border radius: convert px to rem
    root.style.setProperty("--radius", `${settings.borderRadius / 16}rem`);

    // Font family
    root.style.fontFamily =
      settings.fontFamily === "system-ui"
        ? "system-ui, sans-serif"
        : `"${settings.fontFamily}", sans-serif`;
  }, [settings.primaryColor, settings.borderRadius, settings.fontFamily]);
}
