import { getConsentStatus } from "@/lib/consent";
import { getEnvironment, isObservabilityEnabled } from "./environment";
import { readPostHogConfig, type PostHogConfig } from "./posthog-config";
import { PRIVATE_CAPTURE_OPTIONS } from "./scrub-event";
import { POSTHOG_POLICY, scrub } from "@/lib/sanitization/scrub";
import { scrubError } from "./scrub";

const isServer = typeof window === "undefined";

type PostHogClient = typeof import("posthog-js").default;

let activeClient: PostHogClient | null = null;

export function revokePostHog() {
  if (!activeClient) return;
  activeClient.reset();
  activeClient.opt_out_capturing();
  activeClient = null;
}

function canCapture() {
  return !isServer && window.location.pathname !== "/confirm" && getConsentStatus() === "granted";
}

function startCapture(client: PostHogClient, { key, host }: PostHogConfig) {
  const resuming = client.__loaded && activeClient !== client;
  if (!client.__loaded) {
    client.init(key, { api_host: host, defaults: "2026-01-30", ...PRIVATE_CAPTURE_OPTIONS });
  }
  if (resuming || client.has_opted_out_capturing()) client.opt_in_capturing();
  if (activeClient !== client) client.register({ environment: getEnvironment() });
  activeClient = client;
}

export async function loadConsentedPostHog(signal?: AbortSignal) {
  const config = readPostHogConfig();
  if (!config || !isObservabilityEnabled() || !canCapture()) return null;
  try {
    const { default: client } = await import("posthog-js");
    if (signal?.aborted || !canCapture()) return null;
    startCapture(client, config);
    return client;
  } catch (error) {
    if (process.env.NODE_ENV === "development") console.warn("[observability]", error);
    return null;
  }
}

function cleanReport(error: unknown, context?: Record<string, unknown>) {
  try {
    return { safeError: scrubError(error), safeContext: context && scrub(context, POSTHOG_POLICY) };
  } catch {
    const safeError = new Error("An error could not be cleaned, so its details were discarded");
    return { safeError, safeContext: undefined };
  }
}

export async function reportError(
  error: unknown,
  context?: Record<string, unknown>,
): Promise<void> {
  if (!isObservabilityEnabled()) return;
  const { safeError, safeContext } = cleanReport(error, context);
  try {
    if (isServer) {
      const { getPostHogServer } = await import("./posthog-server");
      await getPostHogServer()?.captureExceptionImmediate(safeError, "anonymous", {
        ...safeContext,
        environment: getEnvironment(),
      });
    } else {
      const client = await loadConsentedPostHog();
      client?.captureException(safeError, safeContext);
    }
  } catch (e) {
    if (process.env.NODE_ENV === "development") console.warn("[observability]", e);
  }
}
