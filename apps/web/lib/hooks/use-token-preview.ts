"use client";

import { useEffect, useRef } from "react";
import { parse, converter } from "culori";
import type { BrandSettings } from "@/types/brand-settings";

const toOklch = converter("oklch");

/**
 * CSS custom properties affected by brand settings.
 * Maps BrandSettings fields to CSS variable names.
 */
const TOKEN_MAP: Record<string, string> = {
  primaryColor: "--primary",
  borderRadius: "--radius",
};

/**
 * Convert a hex color to an OKLCH CSS string.
 * Returns null if the input is not a valid color.
 */
function hexToOklch(hex: string): string | null {
  const parsed = parse(hex);
  if (!parsed) return null;
  const oklch = toOklch(parsed);
  if (!oklch) return null;
  return `oklch(${oklch.l.toFixed(3)} ${oklch.c.toFixed(3)} ${oklch.h ?? 0})`;
}

/**
 * Derive a foreground color (white or dark) based on OKLCH lightness.
 * Uses the perceptual lightness threshold of 0.6.
 */
function deriveForeground(hex: string): string {
  const parsed = parse(hex);
  if (!parsed) return "oklch(0.985 0 0)";
  const oklch = toOklch(parsed);
  if (!oklch) return "oklch(0.985 0 0)";
  return oklch.l > 0.6 ? "oklch(0.141 0.005 285.823)" : "oklch(0.985 0 0)";
}

/**
 * Applies brand settings to CSS custom properties for live preview.
 * Saves original values on mount and restores them on unmount.
 *
 * Converts hex colors to OKLCH (the design system color space) and
 * derives an appropriate --primary-foreground for contrast.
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
    originalValues.current.set(
      "--primary-foreground",
      style.getPropertyValue("--primary-foreground").trim(),
    );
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

    // Primary color: convert hex to OKLCH (design system color space)
    const oklchColor = hexToOklch(settings.primaryColor);
    if (oklchColor) {
      root.style.setProperty("--primary", oklchColor);
      root.style.setProperty("--primary-foreground", deriveForeground(settings.primaryColor));
    }

    // Border radius: convert px to rem
    root.style.setProperty("--radius", `${settings.borderRadius / 16}rem`);

    // Font family
    root.style.fontFamily =
      settings.fontFamily === "system-ui"
        ? "system-ui, sans-serif"
        : `"${settings.fontFamily}", sans-serif`;
  }, [settings.primaryColor, settings.borderRadius, settings.fontFamily]);
}
