import { readWithBodyCap } from "./body-cap.ts";
import { corsHeaders } from "./cors.ts";
import { envelopeError, envelopeOk } from "./envelope.ts";
import { isOutage } from "./is-outage.ts";
import { OverCallLimit, throwIfOverCallLimit } from "./over-call-limit.ts";
import { parseObject } from "./parse-object.ts";
import { checkRateLimit } from "./rate-limit.ts";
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

function tooManyRequests(secondsToWait: string, origin: string | null): Response {
  const response = envelopeError(
    "rate_limit_exceeded",
    "Too many requests. Please slow down.",
    429,
    { origin },
  );
  response.headers.set("Retry-After", secondsToWait);
  return response;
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
    throwIfOverCallLimit(actorError);
    shared.trackError("App actor could not be checked", { code: actorError.code });
    return answers.fail("unavailable", "Please try again in a moment.", 503);
  }
  if (!userId) return answers.fail("forbidden", "Not authorized.", 403);

  const limit = checkRateLimit(`${source}:${userId}`, {
    maxRequests: maxRequestsPerMinute,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return tooManyRequests(String(Math.ceil((limit.resetAt - Date.now()) / 1000)), origin);
  }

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
    const origin = req.headers.get("Origin");
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

    let userId: string | undefined;
    try {
      const call = await openCall(req, { source, maxRequestsPerMinute }, { admin, trackError });
      if (call instanceof Response) return call;
      userId = call.userId;
      return await handle(call);
    } catch (err) {
      if (err instanceof OverCallLimit) return tooManyRequests(err.secondsToWait, origin);
      trackError(`Unexpected error in ${source}`, {
        user_id: userId,
        error: err instanceof Error ? err.message : String(err),
      });
      return answersFor(origin).failUnexpectedly();
    }
  };
}
