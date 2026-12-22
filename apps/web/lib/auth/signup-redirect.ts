import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { env } from "@/lib/env";

export function signupRedirectTo(returnUrl: string, { consent }: { consent: boolean }): string {
  const link = `${env.NEXT_PUBLIC_SITE_URL}/callback?next=${encodeURIComponent(returnUrl)}&welcome=1`;
  if (!consent) return link;

  const acceptedVersions = `${CONSENT_CONFIG.termsVersion},${CONSENT_CONFIG.privacyVersion}`;
  return `${link}&consent=${encodeURIComponent(acceptedVersions)}`;
}
