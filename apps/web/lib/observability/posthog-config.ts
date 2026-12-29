export interface PostHogConfig {
  key: string;
  host: string;
}

export function readPostHogConfig(): PostHogConfig | null {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return null;
  return { key, host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com" };
}
