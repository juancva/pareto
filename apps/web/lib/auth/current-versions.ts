import { CONSENT_CONFIG } from "@/lib/auth/consent-config";

export const currentVersions = (): string =>
  `${CONSENT_CONFIG.termsVersion},${CONSENT_CONFIG.privacyVersion}`;
