import { env } from "@/lib/env";

export const CONSENT_CONFIG = {
  enabled: !!env.NEXT_PUBLIC_TERMS_VERSION,
  termsVersion: env.NEXT_PUBLIC_TERMS_VERSION ?? "1.0",
  privacyVersion: env.NEXT_PUBLIC_PRIVACY_VERSION ?? "1.0",
  termsUrl: "/legal/terms",
  privacyUrl: "/legal/privacy",
} as const;
