import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

export function authPageHref(
  path: "/login" | "/sign-up" | "/forgot-password" | "/sign-up-success",
  { email, returnUrl }: { email?: string; returnUrl?: string },
): string {
  const params = new URLSearchParams();
  if (email) params.set("email", email);
  if (returnUrl && returnUrl !== DEFAULT_AUTHENTICATED_ROUTE) params.set("return-url", returnUrl);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
