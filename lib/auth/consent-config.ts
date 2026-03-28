/**
 * Consent configuration for terms of service and privacy policy.
 * Feature flag: when NEXT_PUBLIC_TERMS_VERSION is not set, T&C checkbox
 * is hidden in the signup form. Forks set the env var to activate.
 */
export const CONSENT_CONFIG = {
  enabled: !!process.env.NEXT_PUBLIC_TERMS_VERSION,
  termsVersion: process.env.NEXT_PUBLIC_TERMS_VERSION ?? "1.0",
  privacyVersion: process.env.NEXT_PUBLIC_PRIVACY_VERSION ?? "1.0",
  termsUrl: "/legal/terms",
  privacyUrl: "/legal/privacy",
} as const;
