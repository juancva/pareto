import { MARKETING_PUBLIC_PREFIXES } from "@/lib/marketing/site-config";

export const RELOGIN_AUTH_ROUTES = [
  "/login",
  "/sign-up",
  "/forgot-password",
  "/confirm",
  "/callback",
] as const;

export const TERMINAL_AUTH_ROUTES = [
  "/update-password",
  "/sign-up-success",
  "/error",
  "/logout",
] as const;

export const PUBLIC_AUTH_ROUTES: readonly string[] = [
  ...RELOGIN_AUTH_ROUTES,
  ...TERMINAL_AUTH_ROUTES,
];

// WHY: these match by prefix, so every child path also becomes public.
export const PUBLIC_ROUTES: readonly string[] = ["/", "/legal", ...MARKETING_PUBLIC_PREFIXES];

export const PUBLIC_FILES: readonly string[] = [
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.json",
  "/llms.txt",
];

const PUBLIC_FILES_SET = new Set(PUBLIC_FILES);
const PUBLIC_AUTH_ROUTES_SET = new Set(PUBLIC_AUTH_ROUTES);

export function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_FILES_SET.has(pathname)) return true;
  if (PUBLIC_AUTH_ROUTES_SET.has(pathname)) return true;
  return PUBLIC_ROUTES.some((route) =>
    route === "/" ? pathname === "/" : pathname === route || pathname.startsWith(`${route}/`),
  );
}

// WHY: API routes authenticate themselves and must answer 401 JSON, not a login redirect.
export function isApiRoute(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}
