import { checkRateLimit } from "./rate-limit.ts";
import { writeInBackground } from "./write-in-background.ts";

const ALERT_LIMIT = { maxRequests: 10, windowSeconds: 60 };

export function alertInBackground(
  source: string,
  message: string,
  reportFailure: Parameters<typeof writeInBackground>[1],
): void {
  const key = Deno.env.get("NEXT_PUBLIC_POSTHOG_KEY");
  const fingerprint = `${source}: ${message}`;
  if (!key || !checkRateLimit(`alert:${fingerprint}`, ALERT_LIMIT).allowed) return;

  writeInBackground(async () => {
    const { PostHog } = await import("npm:posthog-node@5.74.0");
    const host = Deno.env.get("NEXT_PUBLIC_POSTHOG_HOST") || "https://us.i.posthog.com";
    const posthog = new PostHog(key, {
      host,
      requestTimeout: 3_000,
      fetchRetryCount: 1,
      disableCompression: true,
    });
    let error: Error | null = null;
    posthog.on("error", (refusal: Error) => {
      error = refusal;
    });
    await posthog.captureExceptionImmediate(new Error(message), "anonymous", {
      source,
      $exception_fingerprint: fingerprint,
    });
    return { error };
  }, reportFailure);
}
