import DOMPurify, { type Config } from "isomorphic-dompurify";

const LEGAL_PAGE_HTML_CONFIG: Config = {
  ALLOWED_TAGS: [
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "strong",
    "em",
    "u",
    "a",
    "ul",
    "ol",
    "li",
    "blockquote",
    "br",
  ],
  ALLOWED_ATTR: ["href"],
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):)/i,
};

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html);
}

export function sanitizeLegalPageHtml(html: string): string {
  return DOMPurify.sanitize(html, LEGAL_PAGE_HTML_CONFIG) as unknown as string;
}
