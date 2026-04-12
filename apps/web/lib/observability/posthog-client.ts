/** Internal PostHog client-side re-export. Do NOT import directly — use @/lib/observability. */
import posthog from "posthog-js";

/** Returns the posthog-js singleton. Initialization is handled by PostHogProvider. */
export function getPostHogClient() {
  return posthog;
}
