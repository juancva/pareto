import { getConsentStatus } from "@/lib/consent";
import { isObservabilityEnabled } from "./environment";
import { scrubContext, scrubError } from "./scrub";

const isServer = typeof window === "undefined";

export async function loadConsentedPostHog() {
  if (!isObservabilityEnabled() || getConsentStatus() !== "granted") return null;
  try {
    const { default: client } = await import("posthog-js");
    return getConsentStatus() === "granted" ? client : null;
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
