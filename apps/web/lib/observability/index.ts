/**
 * Centralized observability API.
 * All application code should import from here — never from posthog-js or posthog-node directly.
 * Internal implementation: PostHog. If a fork needs Sentry, modify only the internal files.
 *
 * Every PII-bearing payload (error context, event properties, identify traits)
 * is scrubbed via scrubContext() before crossing the SDK boundary so emails,
 * JWTs, and UUIDs in URL paths never reach PostHog.
 */

import { isObservabilityEnabled } from "./environment";
import { scrubContext } from "./scrub";

const isServer = typeof window === "undefined";

type ServerFn = (posthog: typeof import("./posthog-server")) => void | Promise<void>;
type ClientFn = (m: typeof import("posthog-js")) => void | Promise<void>;

/**
 * Dispatcher: runs the right loader on server vs client and silences import
 * failures (observability is best-effort and must never throw into the call site).
 */
function withPostHog(serverFn: ServerFn, clientFn: ClientFn | null): void {
  if (!isObservabilityEnabled()) return;
  const loader = isServer
    ? import("./posthog-server").then(serverFn)
    : clientFn
      ? import("posthog-js").then(clientFn)
      : null;
  loader?.catch((e: unknown) => {
    if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
  });
}

// ---------- Error reporting ----------

export function reportError(error: unknown, context?: Record<string, unknown>) {
  const safeContext = scrubContext(context);
  withPostHog(
    ({ getPostHogServer }) => {
      const posthog = getPostHogServer();
      // posthog-node signature: captureException(error, distinctId?, additionalProperties?)
      const distinctId = (safeContext?.distinctId as string) ?? "anonymous";
      posthog?.captureException(error, distinctId, safeContext);
    },
    (m) => {
      // posthog-js signature: captureException(error, additionalProperties?)
      m.default.captureException(error, safeContext);
    },
  );
}

// ---------- Event tracking ----------

export function trackEvent(name: string, properties?: Record<string, unknown>) {
  const safeProps = scrubContext(properties);
  withPostHog(
    ({ getPostHogServer }) => {
      const posthog = getPostHogServer();
      if (!posthog || !safeProps?.distinctId) return;
      posthog.capture({
        distinctId: safeProps.distinctId as string,
        event: name,
        properties: safeProps,
      });
    },
    (m) => {
      m.default.capture(name, safeProps);
    },
  );
}

// ---------- User identification ----------

export function identifyUser(userId: string, traits?: Record<string, unknown>) {
  const safeTraits = scrubContext(traits);
  withPostHog(
    ({ getPostHogServer }) => {
      getPostHogServer()?.identify({ distinctId: userId, properties: safeTraits });
    },
    (m) => {
      m.default.identify(userId, safeTraits);
    },
  );
}

export function resetUser() {
  // Reset only applies to the browser SDK (server has no user state to clear).
  withPostHog(
    () => {},
    (m) => {
      m.default.reset();
    },
  );
}

// ---------- Feature flags (client) ----------

export { getFeatureFlag, isFeatureEnabled } from "./flags";

// ---------- Feature flags (server) ----------
// Server-only flag helpers are NOT re-exported from the barrel to avoid
// pulling posthog-node (which uses node:async_hooks) into the client bundle.
// Import directly: import { getFeatureFlagServer } from "@/lib/observability/flags-server";
