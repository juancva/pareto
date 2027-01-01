import type { WELCOME_ROUTE } from "@/lib/routes";

type AuthPage = "/login" | "/sign-up" | "/forgot-password" | typeof WELCOME_ROUTE;

export function authPageHref(
  path: AuthPage,
  returnUrl: string | null | undefined,
  reason?: "deactivated" | "session-ended",
): string {
  const query = new URLSearchParams({
    ...(reason && { reason }),
    ...(returnUrl && { "return-url": returnUrl }),
  });
  return query.size > 0 ? `${path}?${query}` : path;
}
