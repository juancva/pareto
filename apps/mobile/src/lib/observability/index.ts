/**
 * Minimal observability shim for Blueprint mobile.
 *
 * Phase 5: console-backed implementations. Phase 6+ swaps these for
 * posthog-react-native + Sentry without touching callers.
 *
 * Never import posthog-js or posthog-node here — mobile uses posthog-react-native.
 * All callers MUST go through these functions (never import directly).
 */

export type ErrorContext = Record<string, unknown>;

/**
 * Report an error to the observability stack.
 * Must never throw; swallow transport failures.
 * Never pass tokens, passwords, or PII in the context.
 */
export function reportError(error: unknown, context?: ErrorContext): void {
  try {
    console.error("[blueprint/mobile] error", {
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
      ...(context ?? {}),
    });
  } catch {
    // transport failure — swallow so callers never see observability crashes
  }
}

export type EventProps = Record<string, string | number | boolean | null>;

/** Record a product analytics event. Non-blocking, best-effort. */
export function trackEvent(name: string, props?: EventProps): void {
  try {
    console.info("[blueprint/mobile] event", name, props ?? {});
  } catch {
    // swallow
  }
}
