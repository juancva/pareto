import { appConfig } from "@/lib/config/app";
import { RELOGIN_AUTH_ROUTES } from "@/lib/auth/routes";

export const DEFAULT_AUTHENTICATED_ROUTE = appConfig.defaultAuthenticatedRoute;

const NEVER_A_DESTINATION = [...RELOGIN_AUTH_ROUTES, "/logout"];

export function validateRedirectUrl(url: string | null, fallback?: string): string {
  const safeFallback = fallback ?? DEFAULT_AUTHENTICATED_ROUTE;

  if (!url) return safeFallback;

  if (!url.startsWith("/") || url.startsWith("//")) return safeFallback;

  if (url.includes("\\")) return safeFallback;

  if (/[\n\r]|%0[aAdD]/i.test(url)) return safeFallback;

  if (/[\x00-\x1F\x7F]/.test(url)) return safeFallback;

  let resolvedPath: string;
  try {
    const parsed = new URL(url, "http://n");
    if (parsed.host !== "n") return safeFallback;
    resolvedPath = decodeURIComponent(parsed.pathname);
  } catch {
    return safeFallback;
  }

  if (resolvedPath.startsWith("//")) return safeFallback;

  if (NEVER_A_DESTINATION.some((r) => resolvedPath === r || resolvedPath.startsWith(`${r}/`))) {
    return safeFallback;
  }

  return url;
}
