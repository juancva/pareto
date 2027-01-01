const LIGHT = {
  page: "#ffffff",
  title: "#18181b",
  text: "#3f3f46",
  quiet: "#5f5f68",
  line: "#e4e4e7",
  button: "#18181b",
  onButton: "#ffffff",
};

const DARK: typeof LIGHT = {
  page: "#111113",
  title: "#fafafa",
  text: "#d4d4d8",
  quiet: "#a1a1aa",
  line: "#2e2e33",
  button: "#fafafa",
  onButton: "#18181b",
};

export const EMAIL_FONT = { family: "Inter", path: "/email-font.woff2" };

const FONT_STACK = `${EMAIL_FONT.family}, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
const CODE_FONT_STACK = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const CLASSES = {
  page: "email-page",
  title: "email-title",
  text: "email-text",
  quiet: "email-quiet",
  line: "email-line",
  button: "email-button",
};

const FONT_CSS = (url: string) =>
  `@font-face { font-family: ${EMAIL_FONT.family}; font-style: normal; font-weight: 100 900; font-display: swap; mso-font-alt: Arial; src: url(${url}) format(woff2); }`;

const PHONE_CSS = `@media (max-width: 480px) { .${CLASSES.button} { display: block !important; } }`;

const DARK_CSS = `@media (prefers-color-scheme: dark) {
  .${CLASSES.page}, .${CLASSES.page} td { background-color: ${DARK.page} !important; }
  .${CLASSES.title} { color: ${DARK.title} !important; }
  .${CLASSES.text} { color: ${DARK.text} !important; }
  .${CLASSES.quiet} { color: ${DARK.quiet} !important; }
  .${CLASSES.line} { border-color: ${DARK.line} !important; }
  .${CLASSES.button} { background-color: ${DARK.button} !important; color: ${DARK.onButton} !important; }
}`;

export const BUTTON_PADDING = { vertical: 12, horizontal: 24 };

export const emailCss = (fontUrl: string | undefined) =>
  [fontUrl && FONT_CSS(fontUrl), PHONE_CSS, DARK_CSS].filter(Boolean).join("\n");

const withItsDarkColor = <S extends object>(color: keyof typeof CLASSES, style: S) => ({
  className: CLASSES[color],
  style,
});

const paragraph = {
  fontSize: "16px",
  lineHeight: "24px",
  color: LIGHT.text,
  margin: "0 0 16px",
  overflowWrap: "anywhere" as const,
};

const title = { color: LIGHT.title, fontWeight: 600 };

const heading = {
  ...title,
  fontSize: "24px",
  lineHeight: "32px",
  letterSpacing: "-0.2px",
  margin: "0 0 16px",
};

export const looks = {
  body: withItsDarkColor("page", {
    backgroundColor: LIGHT.page,
    fontFamily: FONT_STACK,
    margin: "0",
    padding: "40px 24px",
  }),

  container: { style: { margin: "0 auto", maxWidth: "520px" } },

  logo: {
    style: {
      display: "block",
      outline: "none",
      border: "none",
      borderRadius: "8px",
      margin: "0 0 28px",
    },
  },

  nameInPlaceOfLogo: withItsDarkColor("title", { ...heading, margin: "0 0 28px" }),

  heading: withItsDarkColor("title", heading),

  paragraph: withItsDarkColor("text", paragraph),

  small: withItsDarkColor("quiet", {
    ...paragraph,
    fontSize: "14px",
    lineHeight: "20px",
    color: LIGHT.quiet,
  }),

  subheading: withItsDarkColor("title", {
    ...title,
    fontSize: "18px",
    lineHeight: "26px",
    margin: "24px 0 8px",
  }),

  list: withItsDarkColor("text", {
    color: LIGHT.text,
    fontSize: "16px",
    lineHeight: "24px",
    margin: "0 0 16px",
    padding: "0 0 0 24px",
  }),

  quote: withItsDarkColor("line", {
    borderLeft: `3px solid ${LIGHT.line}`,
    margin: "0 0 16px",
    padding: "0 0 0 16px",
  }),

  button: withItsDarkColor("button", {
    backgroundColor: LIGHT.button,
    borderRadius: "8px",
    color: LIGHT.onButton,
    fontSize: "16px",
    lineHeight: "24px",
    fontWeight: 500,
    textDecoration: "none",
    textAlign: "center" as const,
    display: "inline-block",
    maxWidth: "100%",
    msoPaddingAlt: "0px",
    margin: "8px 0 24px",
    padding: `${BUTTON_PADDING.vertical}px ${BUTTON_PADDING.horizontal}px`,
    boxSizing: "border-box" as const,
  }),

  code: withItsDarkColor("title", {
    ...title,
    fontFamily: CODE_FONT_STACK,
    fontSize: "30px",
    lineHeight: "40px",
    letterSpacing: "6px",
    margin: "8px 0 24px",
  }),

  hr: withItsDarkColor("line", {
    width: "100%",
    border: "none",
    borderTop: `1px solid ${LIGHT.line}`,
    margin: "24px 0 20px",
  }),

  footer: withItsDarkColor("quiet", {
    fontSize: "13px",
    lineHeight: "20px",
    color: LIGHT.quiet,
    margin: "0 0 8px",
    overflowWrap: "anywhere" as const,
  }),

  footerLink: withItsDarkColor("quiet", { color: LIGHT.quiet, textDecoration: "underline" }),

  writtenLink: withItsDarkColor("text", { color: LIGHT.text, textDecoration: "underline" }),
};
