import { currentVersions } from "@/lib/auth/current-versions";
import { env } from "@/lib/env";

export function signupRedirectTo(returnUrl: string, { consent }: { consent: boolean }): string {
  const link = `${env.NEXT_PUBLIC_SITE_URL}/callback?next=${encodeURIComponent(returnUrl)}&welcome=1`;
  if (!consent) return link;

  return `${link}&consent=${encodeURIComponent(currentVersions())}`;
}
