import sanitizeHtml from "sanitize-html";

import { RICH_TEXT_LINK_REGEXP, RICH_TEXT_TAGS } from "@/lib/rich-text/formats";

const keepSafeLink = ({ href = "" }: sanitizeHtml.Attributes): sanitizeHtml.Attributes =>
  RICH_TEXT_LINK_REGEXP.test(href) ? { href } : {};

const LEGAL_PAGE_HTML_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: RICH_TEXT_TAGS,
  allowedAttributes: { a: ["href"] },
  transformTags: {
    a: (tagName, attribs) => ({ tagName, attribs: keepSafeLink(attribs) }),
  },
};

export function sanitizeLegalPageHtml(html: string): string {
  return sanitizeHtml(html, LEGAL_PAGE_HTML_OPTIONS);
}
