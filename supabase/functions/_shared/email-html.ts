/**
 * Shared HTML helpers for Edge Function email templates.
 *
 * Centralizes XSS-critical primitives (escape, safe URL, button) so every
 * template renders sanitized output. Forks adding new templates should reuse
 * these helpers; do not inline raw `${...}` interpolation into HTML strings.
 */

/** Escape user-supplied text for safe HTML interpolation. */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Returns the URL only if it parses as http(s); otherwise "#".
 * Returns parsed.href (not raw input) so the URL grammar normalises and
 * URL-encodes dangerous characters such as `"`, `<`, `>` that could break
 * out of an HTML attribute if the raw string were interpolated directly. */
export function safeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
  } catch {
    // invalid URL
  }
  return "#";
}

/** Wraps inner content in the project's standard email shell. */
export function baseLayout(content: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="background-color:#f6f9fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Ubuntu,sans-serif;margin:0;padding:40px 0;">
<div style="background-color:#ffffff;margin:0 auto;padding:40px 24px;border-radius:8px;max-width:600px;">
${content}
</div>
</body>
</html>`;
}

/** Renders a primary action button. Sanitizes both href (safeUrl) and label (escapeHtml). */
export function buttonHtml(href: string, label: string): string {
  return `<a href="${safeUrl(href)}" style="background-color:#171717;border-radius:6px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none;text-align:center;display:block;padding:12px 24px;box-sizing:border-box;">${escapeHtml(label)}</a>`;
}
