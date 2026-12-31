import { INVITATION_ROUTE } from "@/lib/routes";

export const RELOGIN_AUTH_ROUTES = [
  "/login",
  "/sign-up",
  "/forgot-password",
  "/confirm",
  "/callback",
] as const;

export const TERMINAL_AUTH_ROUTES = ["/update-password", "/error", "/logout"] as const;

export const PUBLIC_AUTH_ROUTES: readonly string[] = [
  ...RELOGIN_AUTH_ROUTES,
  ...TERMINAL_AUTH_ROUTES,
  INVITATION_ROUTE,
];

export const PUBLIC_ROUTES: readonly string[] = ["/", "/legal"];

export const PUBLIC_FILES: readonly string[] = ["/robots.txt", "/sitemap.xml"];

const PUBLIC_FILES_SET = new Set(PUBLIC_FILES);
const PUBLIC_AUTH_ROUTES_SET = new Set(PUBLIC_AUTH_ROUTES);

export function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_FILES_SET.has(pathname)) return true;
  if (PUBLIC_AUTH_ROUTES_SET.has(pathname)) return true;
  return PUBLIC_ROUTES.some((route) =>
    route === "/" ? pathname === "/" : pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function isApiRoute(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

export const REQUESTED_PAGE_HEADER = "x-requested-page";
