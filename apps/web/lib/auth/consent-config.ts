/**
 * Consent configuration for terms of service and privacy policy.
 * Feature flag: when NEXT_PUBLIC_TERMS_VERSION is not set, T&C checkbox
 * is hidden in the signup form. Forks set the env var to activate.
 *
 * SSoT for valid document_type values: DB CHECK constraint in
 * supabase/migrations/20260328221619_user_consents.sql.
 * The TypeScript union in actions.ts must stay in sync.
 */
import { env } from "@/lib/env";

export const CONSENT_CONFIG = {
  enabled: !!env.NEXT_PUBLIC_TERMS_VERSION,
  termsVersion: env.NEXT_PUBLIC_TERMS_VERSION ?? "1.0",
  privacyVersion: env.NEXT_PUBLIC_PRIVACY_VERSION ?? "1.0",
  termsUrl: "/legal/terms",
  privacyUrl: "/legal/privacy",
} as const;
