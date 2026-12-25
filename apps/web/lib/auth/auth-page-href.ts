import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

export function authPageHref(path: "/login" | "/sign-up", returnUrl: string): string {
  if (returnUrl === DEFAULT_AUTHENTICATED_ROUTE) return path;
  return `${path}?${new URLSearchParams({ "return-url": returnUrl })}`;
}
