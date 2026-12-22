import { env } from "@/lib/env";

export function signupRedirectTo(returnUrl: string, { consent }: { consent: boolean }): string {
  return `${env.NEXT_PUBLIC_SITE_URL}/callback?next=${encodeURIComponent(returnUrl)}&welcome=1${
    consent ? "&consent=1" : ""
  }`;
}
