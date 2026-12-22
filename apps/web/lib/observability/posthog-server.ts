import { PostHog } from "posthog-node";
import { isObservabilityEnabled } from "./environment";
import { readPostHogConfig } from "./posthog-config";

let instance: PostHog | null = null;

export function getPostHogServer(): PostHog | null {
  const config = readPostHogConfig();
  if (!config || !isObservabilityEnabled()) return null;

  if (!instance) {
    instance = new PostHog(config.key, {
      host: config.host,
      flushAt: 1,
      flushInterval: 0,
      requestTimeout: 3_000,
      fetchRetryCount: 1,
    });
  }

  return instance;
}
