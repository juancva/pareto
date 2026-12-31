const APP_URL = "{{app_url}}";
const SUPPORT_EMAIL = "{{support_email}}";
export const SUPPORT_LINK = `mailto:${SUPPORT_EMAIL}`;
const ADDRESS_WITHOUT_USER = /^https?:\/\/[^/?#@]+(?:[/?#]|$)/i;
const HIDDEN_OR_CONFUSING = /[\s\\{}\p{Cc}]/u;

function isPlainAddress(address: string): boolean {
  return (
    ADDRESS_WITHOUT_USER.test(address) &&
    !HIDDEN_OR_CONFUSING.test(address) &&
    URL.canParse(address)
  );
}

const isAppPage = (href: string) => href.startsWith(`${APP_URL}/`);

export function linkAsSaved(written: string): string {
  const link = written.trim();
  if (/^www\./i.test(link)) return `https://${link}`;
  return /^\/(?!\/)/.test(link) ? `${APP_URL}${link}` : link;
}

export const linkAsWritten = (saved: string) =>
  isAppPage(saved) ? saved.slice(APP_URL.length) : saved;

function isSafe(href: string, appUrl: string): boolean {
  if (isAppPage(href)) return isPlainAddress(href.replace(APP_URL, () => appUrl));
  return /^https:/i.test(href) && isPlainAddress(href);
}

export function isAllowedLink(href: string): boolean {
  return href === SUPPORT_LINK || isSafe(href, "https://app.example.com");
}

export class UnsafeLinkError extends Error {
  constructor() {
    super("A link is not allowed once its variables are filled.");
  }
}

export function fillLink(
  href: string,
  { app_url: appUrl, support_email }: Record<"app_url" | "support_email", string>,
): string {
  if (href === SUPPORT_LINK) return href.replace(SUPPORT_EMAIL, () => support_email);
  if (!isSafe(href, appUrl)) throw new UnsafeLinkError();
  return href.replace(APP_URL, () => appUrl);
}
