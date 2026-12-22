import DOMPurify, { type Config } from "isomorphic-dompurify";

import { RICH_TEXT_LINK_REGEXP, RICH_TEXT_TAGS } from "@/lib/rich-text/formats";

const LEGAL_PAGE_HTML_CONFIG: Config = {
  ALLOWED_TAGS: RICH_TEXT_TAGS,
  ALLOWED_ATTR: ["href"],
  ALLOWED_URI_REGEXP: RICH_TEXT_LINK_REGEXP,
};

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html);
}

export function sanitizeLegalPageHtml(html: string): string {
  return DOMPurify.sanitize(html, LEGAL_PAGE_HTML_CONFIG) as unknown as string;
}
