export function authPageHref(path: "/login" | "/sign-up", returnUrl: string | null): string {
  if (!returnUrl) return path;
  return `${path}?${new URLSearchParams({ "return-url": returnUrl })}`;
}
