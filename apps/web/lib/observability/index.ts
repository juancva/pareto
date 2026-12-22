import { isObservabilityEnabled } from "./environment";
import { scrubContext, scrubError } from "./scrub";

const isServer = typeof window === "undefined";

type ServerFn = (posthog: typeof import("./posthog-server")) => void | Promise<void>;
type ClientFn = (m: typeof import("posthog-js")) => void | Promise<void>;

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

export function reportError(error: unknown, context?: Record<string, unknown>) {
  const safeError = scrubError(error);
  const safeContext = scrubContext(context);
  withPostHog(
    ({ getPostHogServer }) => {
      const posthog = getPostHogServer();
      const distinctId = (safeContext?.distinctId as string) ?? "anonymous";
      posthog?.captureException(safeError, distinctId, safeContext);
    },
    (m) => {
      m.default.captureException(safeError, safeContext);
    },
  );
}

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
  withPostHog(
    () => {},
    (m) => {
      m.default.reset();
    },
  );
}
