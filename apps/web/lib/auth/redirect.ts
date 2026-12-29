import { RELOGIN_AUTH_ROUTES } from "@/lib/auth/routes";

export const DEFAULT_AUTHENTICATED_ROUTE = "/portal";

const NEVER_A_DESTINATION = [...RELOGIN_AUTH_ROUTES, "/logout"];

export function validateRedirectUrl(url: string | null): string | null {
  if (!url) return null;

  if (!url.startsWith("/") || url.startsWith("//")) return null;

  if (url.includes("\\")) return null;

  if (/[\n\r]|%0[aAdD]/i.test(url)) return null;

  if (/[\x00-\x1F\x7F]/.test(url)) return null;

  let resolvedPath: string;
  try {
    const parsed = new URL(url, "http://n");
    if (parsed.host !== "n") return null;
    resolvedPath = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }

  if (resolvedPath.startsWith("//")) return null;

  if (NEVER_A_DESTINATION.some((r) => resolvedPath === r || resolvedPath.startsWith(`${r}/`))) {
    return null;
  }

  return url;
}
