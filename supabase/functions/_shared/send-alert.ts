import { checkRateLimit } from "./rate-limit.ts";

const ALERT_LIMIT = { maxRequests: 10, windowSeconds: 60 };

export async function sendAlert(source: string, message: string): Promise<{ error: Error | null }> {
  const key = Deno.env.get("NEXT_PUBLIC_POSTHOG_KEY");
  const fingerprint = `${source}: ${message}`;
  if (!key || !checkRateLimit(`alert:${fingerprint}`, ALERT_LIMIT).allowed) return { error: null };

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
}
