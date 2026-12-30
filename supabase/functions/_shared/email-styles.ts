const COLOR_BACKGROUND_PAGE = "#f5f5f4";
const COLOR_BACKGROUND_CARD = "#ffffff";
const COLOR_TEXT_PRIMARY = "#1a1a1a";
const COLOR_TEXT_BODY = "#4a4a4a";
const COLOR_TEXT_MUTED = "#6b6b6b";
const COLOR_BORDER = "#e6e6e6";
const COLOR_BUTTON_BG = "#171717";
const COLOR_BUTTON_TEXT = "#ffffff";
const COLOR_CODE_BG = "#f4f4f4";

export const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif';

export const MAX_WIDTH = "600px";

export const BUTTON_CLASS = "email-button";

export const PHONE_CSS = `@media (max-width: 480px) { .${BUTTON_CLASS} { display: block !important; } }`;

export const styles = {
  body: {
    backgroundColor: COLOR_BACKGROUND_PAGE,
    fontFamily: FONT_FAMILY,
    margin: "0",
    padding: "40px 16px",
  },

  container: {
    backgroundColor: COLOR_BACKGROUND_CARD,
    margin: "0 auto",
    padding: "40px 24px",
    borderRadius: "8px",
    maxWidth: MAX_WIDTH,
  },

  header: {
    marginBottom: "24px",
  },

  heading: {
    fontSize: "24px",
    fontWeight: "bold" as const,
    color: COLOR_TEXT_PRIMARY,
    margin: "0 0 16px",
  },

  paragraph: {
    fontSize: "16px",
    lineHeight: "26px",
    color: COLOR_TEXT_BODY,
    margin: "0 0 16px",
  },

  subheading: {
    fontSize: "18px",
    lineHeight: "26px",
    fontWeight: "bold" as const,
    color: COLOR_TEXT_PRIMARY,
    margin: "24px 0 8px",
  },

  list: {
    color: COLOR_TEXT_BODY,
    fontSize: "16px",
    lineHeight: "26px",
    margin: "0 0 16px",
    padding: "0 0 0 24px",
  },

  quote: {
    borderLeft: `3px solid ${COLOR_BORDER}`,
    margin: "0 0 16px",
    padding: "0 0 0 16px",
  },

  button: {
    backgroundColor: COLOR_BUTTON_BG,
    borderRadius: "6px",
    color: COLOR_BUTTON_TEXT,
    fontSize: "16px",
    fontWeight: "bold" as const,
    textDecoration: "none",
    textAlign: "center" as const,
    display: "inline-block",
    margin: "8px 0 16px",
    padding: "12px 24px",
    boxSizing: "border-box" as const,
  },

  hr: {
    borderColor: COLOR_BORDER,
    margin: "24px 0",
  },

  footer: {
    fontSize: "12px",
    lineHeight: "20px",
    color: COLOR_TEXT_MUTED,
    margin: "0",
  },

  code: {
    backgroundColor: COLOR_CODE_BG,
    borderRadius: "4px",
    padding: "2px 6px",
    fontFamily: "monospace",
    fontSize: "14px",
  },

  link: {
    color: COLOR_TEXT_BODY,
  },

  writtenLink: {
    color: COLOR_TEXT_BODY,
    textDecoration: "underline",
  },

  linkMuted: {
    color: COLOR_TEXT_MUTED,
  },
} as const;
