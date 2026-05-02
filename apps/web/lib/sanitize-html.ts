import DOMPurify from "isomorphic-dompurify";
import type { Config } from "dompurify";

/**
 * Permissive whitelist matching what Tiptap (the rich-text editor used by
 * legal pages) emits. Anything outside this list is stripped.
 *
 * Why this list and not the DOMPurify default:
 *  - DOMPurify defaults are sufficient for general XSS but allow tags like
 *    iframe and form which legal pages have no business storing.
 *  - We want a stable, auditable surface: forks reading this file see exactly
 *    what their stored HTML can contain.
 *
 * Blocks: script, iframe, style, on* event handler attrs, javascript:
 * URIs, data: URIs.
 */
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

/**
 * Sanitize HTML at render time. The default DOMPurify config is permissive
 * but blocks scripts and event handlers; suitable for HTML that has already
 * been server-sanitized.
 *
 * For storing user-submitted HTML server-side, prefer
 * sanitizeLegalPageHtml() which applies the legal-page whitelist.
 */
export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html);
}

/**
 * Sanitize HTML before persisting it as a legal page (terms, privacy).
 * Used in the upsert server action so an admin cookie cannot be used to
 * write XSS payloads directly via the RPC. The same subset is what the
 * HtmlRenderer filters at render time, so output stays valid.
 */
export function sanitizeLegalPageHtml(html: string): string {
  // RETURN_TRUSTED_TYPE is not enabled, so the runtime returns a string.
  return DOMPurify.sanitize(html, LEGAL_PAGE_HTML_CONFIG) as unknown as string;
}
