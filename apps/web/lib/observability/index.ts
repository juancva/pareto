import { getConsentStatus } from "@/lib/consent";
import { getEnvironment, isObservabilityEnabled } from "./environment";
import { readPostHogConfig } from "./posthog-config";
import { PRIVATE_CAPTURE_OPTIONS } from "./scrub-event";
import { scrubContext, scrubError } from "./scrub";

const isServer = typeof window === "undefined";

let activeClient: typeof import("posthog-js").default | null = null;

export function revokePostHog() {
  if (!activeClient) return;
  activeClient.reset();
  activeClient.opt_out_capturing();
  activeClient = null;
}

function canCapture() {
  return !isServer && window.location.pathname !== "/confirm" && getConsentStatus() === "granted";
}

export async function loadConsentedPostHog(signal?: AbortSignal) {
  const config = readPostHogConfig();
  if (!config || !isObservabilityEnabled() || !canCapture()) return null;
  try {
    const { default: client } = await import("posthog-js");
    if (signal?.aborted || !canCapture()) return null;
    const resuming = client.__loaded && activeClient !== client;
    if (!client.__loaded) {
      client.init(config.key, {
        api_host: config.host,
        defaults: "2026-01-30",
        ...PRIVATE_CAPTURE_OPTIONS,
      });
    }
    if (resuming || client.has_opted_out_capturing()) client.opt_in_capturing();
    if (activeClient !== client) client.register({ environment: getEnvironment() });
    activeClient = client;
    return client;
  } catch (error) {
    if (process.env.NODE_ENV === "development") console.warn("[observability]", error);
    return null;
  }
}

function textId(context: Record<string, unknown> | undefined): string | undefined {
  return typeof context?.distinctId === "string" ? context.distinctId : undefined;
}

export async function reportError(
  error: unknown,
  context?: Record<string, unknown>,
): Promise<void> {
  if (!isObservabilityEnabled()) return;
  const safeError = scrubError(error);
  const safeContext = scrubContext(context);
  try {
    if (isServer) {
      const { getPostHogServer } = await import("./posthog-server");
      const distinctId = textId(safeContext) ?? "anonymous";
      await getPostHogServer()?.captureExceptionImmediate(safeError, distinctId, safeContext);
    } else {
      const client = await loadConsentedPostHog();
      client?.captureException(safeError, safeContext);
    }
  } catch (e) {
    if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
  }
}
