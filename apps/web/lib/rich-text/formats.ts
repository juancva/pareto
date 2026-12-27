export const RICH_TEXT_TAGS_BY_FORMAT = {
  paragraph: ["p"],
  hardBreak: ["br"],
  heading: ["h1", "h2", "h3", "h4", "h5", "h6"],
  bold: ["strong"],
  italic: ["em"],
  underline: ["u"],
  link: ["a"],
  bulletList: ["ul"],
  orderedList: ["ol"],
  listItem: ["li"],
  blockquote: ["blockquote"],
} as const;

export type RichTextFormat = keyof typeof RICH_TEXT_TAGS_BY_FORMAT;

export const RICH_TEXT_TAGS: string[] = Object.values(RICH_TEXT_TAGS_BY_FORMAT).flat();

const LINK_SCHEMES = "https?|mailto";

export const RICH_TEXT_LINK_REGEXP = new RegExp(`^(?:${LINK_SCHEMES}):`, "i");

export const RICH_TEXT_LINK_INPUT_PATTERN = `(?:${LINK_SCHEMES}):.+`;
