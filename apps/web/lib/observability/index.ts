import { isObservabilityEnabled } from "./environment";
import { scrubContext, scrubError } from "./scrub";

const isServer = typeof window === "undefined";

type ServerFn = (posthog: typeof import("./posthog-server")) => void | Promise<void>;
type ClientFn = (m: typeof import("posthog-js")) => void | Promise<void>;

async function withPostHog(serverFn: ServerFn, clientFn: ClientFn): Promise<void> {
  if (!isObservabilityEnabled()) return;
  try {
    if (isServer) await serverFn(await import("./posthog-server"));
    else await clientFn(await import("posthog-js"));
  } catch (e) {
    if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
  }
}

function textId(context: Record<string, unknown> | undefined): string | undefined {
  return typeof context?.distinctId === "string" ? context.distinctId : undefined;
}

export function reportError(error: unknown, context?: Record<string, unknown>): Promise<void> {
  const safeError = scrubError(error);
  const safeContext = scrubContext(context);
  return withPostHog(
    async ({ getPostHogServer }) => {
      const posthog = getPostHogServer();
      const distinctId = textId(safeContext) ?? "anonymous";
      await posthog?.captureExceptionImmediate(safeError, distinctId, safeContext);
    },
    (m) => {
      m.default.captureException(safeError, safeContext);
    },
  );
}
