import type { Json } from "./database.types.ts";
import { logger } from "./logger.ts";
import { checkRateLimit } from "./rate-limit.ts";
import { redacted } from "./redact.ts";

type Context = { [key: string]: Json | undefined };

const ALERT_LIMIT = { maxRequests: 10, windowSeconds: 60 };
const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi;

function withoutPeople<T>(value: T): T {
  return JSON.parse(JSON.stringify(redacted(value)).replace(UUID, "[REDACTED]"));
}

async function capture(key: string, message: string, properties: Context): Promise<Error | null> {
  const { PostHog } = await import("npm:posthog-node@5.74.0");
  const host = Deno.env.get("NEXT_PUBLIC_POSTHOG_HOST") || "https://us.i.posthog.com";
  const posthog = new PostHog(key, {
    host,
    requestTimeout: 3_000,
    fetchRetryCount: 1,
    disableCompression: true,
  });
  let refusal: Error | null = null;
  posthog.on("error", (error: Error) => {
    refusal = error;
  });
  await posthog.captureExceptionImmediate(new Error(message), "anonymous", properties);
  return refusal;
}

export async function sendAlert(
  source: string,
  rawMessage: string,
  rawContext: Context,
): Promise<{ error: Error | null }> {
  const key = Deno.env.get("NEXT_PUBLIC_POSTHOG_KEY");
  const message = withoutPeople(rawMessage);
  const fingerprint = `${source}: ${message}`;
  if (!key || !checkRateLimit(`alert:${fingerprint}`, ALERT_LIMIT).allowed) return { error: null };

  const error = await capture(key, message, {
    ...withoutPeople(rawContext),
    source,
    $exception_fingerprint: fingerprint,
  }).catch((thrown: unknown) => (thrown instanceof Error ? thrown : new Error(String(thrown))));
  if (error) logger.error(source, "PostHog alert failed", { err: error.message });
  return { error };
}
