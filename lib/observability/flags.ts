/** Feature flags helper — wraps PostHog feature flags for client and server use. */
import posthog from "posthog-js";

// ---------- Client-side ----------

export function getFeatureFlag(flagKey: string): boolean | string | undefined {
  if (typeof window === "undefined") return undefined;
  return posthog.getFeatureFlag(flagKey);
}

export function isFeatureEnabled(flagKey: string): boolean {
  const value = getFeatureFlag(flagKey);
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
