import { env } from "@/lib/env";

export function signupRedirectTo(returnUrl: string, { consent }: { consent: boolean }): string {
  const link = `${env.NEXT_PUBLIC_SITE_URL}/callback?next=${encodeURIComponent(returnUrl)}&welcome=1`;
  return consent ? `${link}&consent=1` : link;
}
