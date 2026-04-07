/** Feature flags helper (server-side) — wraps PostHog server feature flags. */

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
