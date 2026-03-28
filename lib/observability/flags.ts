/** Feature flags helper — wraps PostHog feature flags for client and server use. */

import { isObservabilityEnabled } from "./environment";

// ---------- Client-side ----------

export async function getFeatureFlag(flagKey: string): Promise<boolean | string | undefined> {
  if (typeof window === "undefined" || !isObservabilityEnabled()) return undefined;
  const { getPostHogClient } = await import("./posthog-client");
  return getPostHogClient().getFeatureFlag(flagKey);
}

export async function isFeatureEnabled(flagKey: string): Promise<boolean> {
  const value = await getFeatureFlag(flagKey);
  return value === true || typeof value === "string";
}

// ---------- Server-side ----------

export async function getFeatureFlagServer(
  flagKey: string,
  distinctId: string,
): Promise<boolean | string | undefined> {
  const { getPostHogServer } = await import("./posthog-server");
  const posthogServer = getPostHogServer();
  if (!posthogServer) return undefined;

  return posthogServer.getFeatureFlag(flagKey, distinctId);
}

export async function isFeatureEnabledServer(
  flagKey: string,
  distinctId: string,
): Promise<boolean> {
  const value = await getFeatureFlagServer(flagKey, distinctId);
  return value === true || typeof value === "string";
}
