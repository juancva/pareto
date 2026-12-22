import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod/v4";

const legalVersion = z.string().regex(/^[^,]*$/, "A legal version cannot contain a comma");

export const env = createEnv({
  server: {
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    POSTHOG_API_KEY: z.string().optional(),
    POSTHOG_PROJECT_ID: z.string().optional(),
    RESEND_API_KEY: z.string().optional(),
    RESEND_FROM_EMAIL: z.string().optional(),
    LOCAL_EMAIL_CAPTURE: z.string().optional(),
    PREVIOUS_TERMS_VERSIONS: z.string().optional(),
    PREVIOUS_PRIVACY_VERSIONS: z.string().optional(),
  },
  client: {
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
    NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),
    NEXT_PUBLIC_POSTHOG_HOST: z.url().optional(),
    NEXT_PUBLIC_OBSERVABILITY_ENABLED: z
      .string()
      .transform((v) => v === "true")
      .optional(),
    NEXT_PUBLIC_SITE_URL: z.url(),
    NEXT_PUBLIC_TERMS_VERSION: legalVersion.optional(),
    NEXT_PUBLIC_PRIVACY_VERSION: legalVersion.optional(),
    NEXT_PUBLIC_AUTH_PROVIDERS: z.string().optional(),
  },
  runtimeEnv: {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    POSTHOG_API_KEY: process.env.POSTHOG_API_KEY,
    POSTHOG_PROJECT_ID: process.env.POSTHOG_PROJECT_ID,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
    LOCAL_EMAIL_CAPTURE: process.env.LOCAL_EMAIL_CAPTURE,
    PREVIOUS_TERMS_VERSIONS: process.env.PREVIOUS_TERMS_VERSIONS,
    PREVIOUS_PRIVACY_VERSIONS: process.env.PREVIOUS_PRIVACY_VERSIONS,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    NEXT_PUBLIC_OBSERVABILITY_ENABLED: process.env.NEXT_PUBLIC_OBSERVABILITY_ENABLED,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_TERMS_VERSION: process.env.NEXT_PUBLIC_TERMS_VERSION,
    NEXT_PUBLIC_PRIVACY_VERSION: process.env.NEXT_PUBLIC_PRIVACY_VERSION,
    NEXT_PUBLIC_AUTH_PROVIDERS: process.env.NEXT_PUBLIC_AUTH_PROVIDERS,
  },
});
