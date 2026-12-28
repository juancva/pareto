import { readWithBodyCap } from "./body-cap.ts";
import { corsHeaders } from "./cors.ts";
import { envelopeError, envelopeOk } from "./envelope.ts";
import { isRecord } from "./is-record.ts";
import { checkRateLimit, rateLimitHeaders, type RateLimitResult } from "./rate-limit.ts";
import { createAuthClient, createServiceClient } from "./supabase-client.ts";
import { makeTrackError, trackOncePerMinute } from "./track-error.ts";

const MAX_BODY_BYTES = 32_000;

type ServiceClient = ReturnType<typeof createServiceClient>;

export interface UserCall {
  userId: string;
  confirmedEmail: string | null;
  body: Record<string, unknown>;
  supabase: ReturnType<typeof createAuthClient>;
  admin: ServiceClient;
  trackError: ReturnType<typeof makeTrackError>;
  ok: <T>(data: T) => Response;
  fail: (code: string, message: string, status: number) => Response;
  failUnexpectedly: () => Response;
}

function answersFor(origin: string | null): Pick<UserCall, "ok" | "fail" | "failUnexpectedly"> {
  const fail: UserCall["fail"] = (code, message, status) =>
    envelopeError(code, message, status, { origin });
  return {
    ok: (data) => envelopeOk(data, { origin }),
    fail,
    failUnexpectedly: () => fail("unexpected", "An unexpected error occurred.", 500),
  };
}

function tooManyRequests(limit: RateLimitResult, origin: string | null): Response {
  const response = envelopeError(
    "rate_limit_exceeded",
    "Too many requests. Please slow down.",
    429,
    { origin },
  );
  for (const [name, value] of Object.entries(rateLimitHeaders(limit))) {
    response.headers.set(name, value);
  }
  response.headers.set("Retry-After", String(Math.ceil((limit.resetAt - Date.now()) / 1000)));
  return response;
}

function parseObject(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw || "{}");
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

function isOutage({ status }: { status?: number }): boolean {
  const neverAnswered = status === 0;
  return neverAnswered || (status !== undefined && status >= 500);
}

async function openCall(
  req: Request,
  { source, maxRequestsPerMinute }: { source: string; maxRequestsPerMinute: number },
  shared: Pick<UserCall, "admin" | "trackError">,
): Promise<UserCall | Response> {
  const origin = req.headers.get("Origin");
  const answers = answersFor(origin);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return answers.fail("unauthorized", "Missing or invalid Authorization header", 401);
  }
  const supabase = createAuthClient(authHeader);
  const { data, error } = await supabase.auth.getUser();
  if (error && isOutage(error)) {
    trackOncePerMinute(
      `${source}:auth-outage`,
      shared.trackError,
      "Auth could not check the session",
      { status: error.status, error: error.message },
    );
    return answers.fail("unavailable", "Please try again in a moment.", 503);
  }
  if (error || !data.user) return answers.fail("unauthorized", "Unauthorized", 401);
  const { email, email_confirmed_at } = data.user;
  const { data: userId, error: actorError } = await supabase.rpc("get_my_actor_id");
  if (actorError) {
    shared.trackError("App actor could not be checked", { code: actorError.code });
    return answers.fail("unavailable", "Please try again in a moment.", 503);
  }
  if (!userId) return answers.fail("forbidden", "Not authorized.", 403);

  const limit = checkRateLimit(`${source}:${userId}`, {
    maxRequests: maxRequestsPerMinute,
    windowSeconds: 60,
  });
  if (!limit.allowed) return tooManyRequests(limit, origin);

  const capped = await readWithBodyCap(req, MAX_BODY_BYTES);
  if (!capped.ok) return answers.fail("payload_too_large", "Request payload too large", 413);
  const body = parseObject(capped.raw);
  if (!body) return answers.fail("invalid_body", "Invalid JSON body", 400);

  const confirmedEmail = (email_confirmed_at && email) || null;
  return { userId, confirmedEmail, body, supabase, ...shared, ...answers };
}

export function userEndpoint(
  source: string,
  handle: (call: UserCall) => Promise<Response>,
  { maxRequestsPerMinute = 20 } = {},
): (req: Request) => Promise<Response> {
  const admin = createServiceClient();
  const trackError = makeTrackError(source, admin);

  return async (req) => {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(req.headers.get("Origin")) });
    }
    if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

    const call = await openCall(req, { source, maxRequestsPerMinute }, { admin, trackError });
    if (call instanceof Response) return call;
    try {
      return await handle(call);
    } catch (err) {
      trackError(`Unexpected error in ${source}`, {
        user_id: call.userId,
        error: err instanceof Error ? err.message : String(err),
      });
      return call.failUnexpectedly();
    }
  };
}
