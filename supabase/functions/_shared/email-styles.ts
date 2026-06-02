/**
 * Email design token constants for Deno Edge Functions.
 *
 * ADR-0080: Two-adapters parity copy of apps/web/lib/email/styles.ts. Keep in sync.
 *
 * When Fase 2 of the email-design-system plan creates apps/web/lib/email/styles.ts,
 * its exports MUST match these constants verbatim (same values, same names).
 * Any visual change must land in BOTH files in the same review cycle.
 *
 * Note: email CSS must be inline (no Tailwind/CSS classes). Email clients —
 * especially Outlook and older Gmail — strip <style> blocks. Every property
 * must be a direct style attribute on the element.
 */

// ── Palette (do not use these directly; use the semantic tokens below) ────────

const COLOR_BACKGROUND_PAGE = "#f6f9fc";
const COLOR_BACKGROUND_CARD = "#ffffff";
const COLOR_TEXT_PRIMARY = "#1a1a1a";
const COLOR_TEXT_BODY = "#4a4a4a";
const COLOR_TEXT_MUTED = "#8c8c8c";
const COLOR_BORDER = "#e6e6e6";
const COLOR_BUTTON_BG = "#171717";
const COLOR_BUTTON_TEXT = "#ffffff";
const COLOR_CODE_BG = "#f4f4f4";

// ── System font stack (same as web — no web fonts; maximum compatibility) ────

export const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif';

// ── Layout ────────────────────────────────────────────────────────────────────

export const MAX_WIDTH = "600px";

// ── Style objects (React.CSSProperties-compatible) ────────────────────────────

/** Outer <Body> wrapper — sets the page background. */
export const styles = {
  body: {
    backgroundColor: COLOR_BACKGROUND_PAGE,
    fontFamily: FONT_FAMILY,
    margin: "0",
    padding: "0",
  },

  /** White card containing all email content. Table-based centering for Outlook compat. */
  container: {
    backgroundColor: COLOR_BACKGROUND_CARD,
    margin: "0 auto",
    padding: "40px 24px",
    borderRadius: "8px",
    maxWidth: MAX_WIDTH,
  },

  /** Logo / wordmark header rendered above main content. */
  header: {
    marginBottom: "24px",
  },

  /** Primary heading — email title. */
  heading: {
    fontSize: "24px",
    fontWeight: "bold" as const,
    color: COLOR_TEXT_PRIMARY,
    margin: "0 0 16px",
  },

  /** Body paragraph text. */
  paragraph: {
    fontSize: "16px",
    lineHeight: "26px",
    color: COLOR_TEXT_BODY,
    margin: "0 0 16px",
  },

  /** Primary CTA button. */
  button: {
    backgroundColor: COLOR_BUTTON_BG,
    borderRadius: "6px",
    color: COLOR_BUTTON_TEXT,
    fontSize: "16px",
    fontWeight: "bold" as const,
    textDecoration: "none",
    textAlign: "center" as const,
    display: "block",
    padding: "12px 24px",
    boxSizing: "border-box" as const,
  },

  /** Horizontal rule / divider. */
  hr: {
    borderColor: COLOR_BORDER,
    margin: "24px 0",
  },

  /** Small footer text below the divider. */
  footer: {
    fontSize: "12px",
    lineHeight: "20px",
    color: COLOR_TEXT_MUTED,
    margin: "0",
  },

  /** Inline code / monospace snippet (e.g., email address in email-change). */
  code: {
    backgroundColor: COLOR_CODE_BG,
    borderRadius: "4px",
    padding: "2px 6px",
    fontFamily: "monospace",
    fontSize: "14px",
  },

  /** Muted link style used in fallback URL lines. */
  linkMuted: {
    color: COLOR_TEXT_MUTED,
  },
} as const;
