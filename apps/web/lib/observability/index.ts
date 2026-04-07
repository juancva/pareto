/**
 * Centralized observability API.
 * All application code should import from here — never from posthog-js or posthog-node directly.
 * Internal implementation: PostHog. If a fork needs Sentry, modify only the internal files.
 */

import { isObservabilityEnabled } from "./environment";

const isServer = typeof window === "undefined";

// ---------- Error reporting ----------

export function reportError(error: unknown, context?: Record<string, unknown>) {
  if (!isObservabilityEnabled()) return;
  if (isServer) {
    import("./posthog-server")
      .then(({ getPostHogServer }) => {
        const posthog = getPostHogServer();
        // posthog-node signature: captureException(error, distinctId?, additionalProperties?)
        const distinctId = (context?.distinctId as string) ?? "anonymous";
        posthog?.captureException(error, distinctId, context);
      })
      .catch((e: unknown) => {
        if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
      });
  } else {
    import("./posthog-client")
      .then(({ getPostHogClient }) => {
        // posthog-js signature: captureException(error, additionalProperties?)
        getPostHogClient().captureException(error, context);
      })
      .catch((e: unknown) => {
        if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
      });
  }
}

// ---------- Event tracking ----------

export function trackEvent(name: string, properties?: Record<string, unknown>) {
  if (!isObservabilityEnabled()) return;
  if (isServer) {
    import("./posthog-server")
      .then(({ getPostHogServer }) => {
        const posthog = getPostHogServer();
        if (!posthog || !properties?.distinctId) return;
        posthog.capture({
          distinctId: properties.distinctId as string,
          event: name,
          properties,
        });
      })
      .catch((e: unknown) => {
        if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
      });
  } else {
    import("./posthog-client")
      .then(({ getPostHogClient }) => {
        getPostHogClient().capture(name, properties);
      })
      .catch((e: unknown) => {
        if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
      });
  }
}

// ---------- User identification ----------

export function identifyUser(userId: string, traits?: Record<string, unknown>) {
  if (!isObservabilityEnabled()) return;
  if (isServer) {
    import("./posthog-server")
      .then(({ getPostHogServer }) => {
        getPostHogServer()?.identify({ distinctId: userId, properties: traits });
      })
      .catch((e: unknown) => {
        if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
      });
  } else {
    import("./posthog-client")
      .then(({ getPostHogClient }) => {
        getPostHogClient().identify(userId, traits);
      })
      .catch((e: unknown) => {
        if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
      });
  }
}

export function resetUser() {
  if (!isObservabilityEnabled()) return;
  if (!isServer) {
    import("./posthog-client")
      .then(({ getPostHogClient }) => {
        getPostHogClient().reset();
      })
      .catch((e: unknown) => {
        if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
      });
  }
}

// ---------- Feature flags (client) ----------

export { getFeatureFlag, isFeatureEnabled } from "./flags";

// ---------- Feature flags (server) ----------
// Server-only flag helpers are NOT re-exported from the barrel to avoid
// pulling posthog-node (which uses node:async_hooks) into the client bundle.
// Import directly: import { getFeatureFlagServer } from "@/lib/observability/flags-server";
