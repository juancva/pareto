/**
 * Shared email design-token constants.
 * Consumed by React Email templates (JSX) and baked into plain-HTML auth
 * email templates (Supabase Auth SMTP overrides).
 *
 * Values mirror the project design system where possible:
 * - Background and container colors match globals.css :root tokens.
 * - Brand button color matches --primary (oklch → nearest hex for email clients).
 * - Font stack matches the system sans-serif stack used across the app.
 */

/** Page background behind the email card. */
export const COLOR_BACKGROUND = "#f6f9fc";

/** White card container. */
export const COLOR_CONTAINER = "#ffffff";

/** Primary heading and body text. */
export const COLOR_TEXT_PRIMARY = "#1a1a1a";

/** Secondary / paragraph text. */
export const COLOR_TEXT_SECONDARY = "#4a4a4a";

/** Footer and muted text. */
export const COLOR_TEXT_MUTED = "#8c8c8c";

/** Divider / border color. */
export const COLOR_BORDER = "#e6e6e6";

/** Primary action button background (matches --primary in the design system). */
export const COLOR_BUTTON_BG = "#171717";

/** Button text color. */
export const COLOR_BUTTON_TEXT = "#ffffff";

/** System font stack — safe for email clients. */
export const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif';

/** Base paragraph font size in pixels. */
export const FONT_SIZE_BASE = "16px";

/** Footer / small text font size in pixels. */
export const FONT_SIZE_SMALL = "12px";

/** Border radius for card container and buttons. */
export const BORDER_RADIUS_CARD = "8px";

/** Border radius for buttons. */
export const BORDER_RADIUS_BUTTON = "6px";

/** Container max-width — keeps content readable on desktop clients. */
export const CONTAINER_MAX_WIDTH = "600px";

/** Standard container padding (top/bottom 40px, left/right 24px). */
export const CONTAINER_PADDING = "40px 24px";
