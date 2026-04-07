/** Internal PostHog server-side client. Do NOT import directly, use @/lib/observability. */
import { PostHog } from "posthog-node";
import { env } from "@/lib/env";
import { isObservabilityEnabled } from "./environment";

let instance: PostHog | null = null;

export function getPostHogServer(): PostHog | null {
  const key = env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key || !isObservabilityEnabled()) return null;

  if (!instance) {
    instance = new PostHog(key, {
      host: env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
      flushAt: 1,
      flushInterval: 0,
    });
  }

  return instance;
}
