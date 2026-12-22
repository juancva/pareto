import { env } from "@/lib/env";

export function signupRedirectTo(returnUrl: string): string {
  return `${env.NEXT_PUBLIC_SITE_URL}/callback?next=${encodeURIComponent(returnUrl)}&welcome=1`;
}
