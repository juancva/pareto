/** Feature flags helper (client-side) — wraps PostHog feature flags. */

import { isObservabilityEnabled } from "./environment";

export async function getFeatureFlag(flagKey: string): Promise<boolean | string | undefined> {
  if (typeof window === "undefined" || !isObservabilityEnabled()) return undefined;
  const { getPostHogClient } = await import("./posthog-client");
  return getPostHogClient().getFeatureFlag(flagKey);
}

export async function isFeatureEnabled(flagKey: string): Promise<boolean> {
  const value = await getFeatureFlag(flagKey);
  return value === true || typeof value === "string";
}
