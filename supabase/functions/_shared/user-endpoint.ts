import { allowBrowsers } from "./cors.ts";
import { endpoint, type EndpointCall, type Handler, readObject } from "./endpoint.ts";
import { envelopeError, envelopeUnexpected } from "./envelope.ts";
import { isOutage } from "./is-outage.ts";
import { checkRateLimit } from "./rate-limit.ts";
import { createAuthClient } from "./supabase-client.ts";
import { trackOncePerMinute } from "./track-error.ts";

const MAX_BODY_BYTES = 32_000;

const OVER_CALL_LIMIT = "rate_limit_exceeded";

const STATUS_OF_REFUSAL: Record<string, number> = {
  "22023": 400,
  "28000": 401,
  "42501": 403,
  "40001": 409,
  [OVER_CALL_LIMIT]: 429,
};

type DatabaseError = Record<"code" | "message" | "details", string>;

export interface UserCall extends EndpointCall {
  userId: string;
  confirmedEmail: string | null;
  body: Record<string, unknown>;
  supabase: ReturnType<typeof createAuthClient>;
  refuse: (error: DatabaseError, whatFailed: string, ownCodes?: Record<string, number>) => Response;
}

const isMissingGrant = ({ code, message }: DatabaseError) =>
  code === "42501" && message.startsWith("permission denied for");

function refusalFor({ code, message, details }: DatabaseError, status: number): Response {
  const refusal = envelopeError(code, message, status);
  if (status === 429 && details) refusal.headers.set("Retry-After", details);
  return refusal;
}

const unavailable = () => envelopeError("unavailable", "Please try again in a moment.", 503);

async function openCall(
  req: Request,
  { source, maxRequestsPerMinute }: { source: string; maxRequestsPerMinute: number },
  call: EndpointCall,
): Promise<UserCall | Response> {
  const { trackError, errorContext } = call;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return envelopeError("unauthorized", "Missing or invalid Authorization header", 401);
  }
  const supabase = createAuthClient(authHeader);
  const { data, error } = await supabase.auth.getUser();
  if (error && isOutage(error)) {
    trackOncePerMinute(`${source}:auth-outage`, trackError, "Auth could not check the session", {
      status: error.status,
      error: error.message,
    });
    return unavailable();
  }
  if (error || !data.user) return envelopeError("unauthorized", "Unauthorized", 401);
  const { email, email_confirmed_at } = data.user;
  const { data: userId, error: actorError } = await supabase.rpc("get_my_actor_id");
  if (actorError) {
    if (actorError.code === OVER_CALL_LIMIT) return refusalFor(actorError, 429);
    trackError("App actor could not be checked", { code: actorError.code });
    return unavailable();
  }
  if (!userId) return envelopeError("forbidden", "Not authorized.", 403);
  errorContext.user_id = userId;

  const limit = checkRateLimit(`${source}:${userId}`, {
    maxRequests: maxRequestsPerMinute,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    const refusal = envelopeError(
      "rate_limit_exceeded",
      "Too many requests. Please slow down.",
      429,
    );
    const secondsToWait = Math.ceil((limit.resetAt - Date.now()) / 1000);
    refusal.headers.set("Retry-After", String(secondsToWait));
    return refusal;
  }

  const body = await readObject(req, MAX_BODY_BYTES);
  if (body instanceof Response) return body;

  const refuse: UserCall["refuse"] = (refused, whatFailed, ownCodes = {}) => {
    const status = ownCodes[refused.code] ?? STATUS_OF_REFUSAL[refused.code];
    if (status && !isMissingGrant(refused)) return refusalFor(refused, status);
    trackError(whatFailed, { ...errorContext, code: refused.code, error: refused.message });
    return envelopeUnexpected();
  };
  const confirmedEmail = (email_confirmed_at && email) || null;
  return { ...call, userId, confirmedEmail, body, supabase, refuse };
}

export function userEndpoint(
  source: string,
  handle: (call: UserCall) => Promise<Response>,
  { maxRequestsPerMinute = 20 } = {},
): Handler {
  return allowBrowsers(
    endpoint(source, async (req, endpointCall) => {
      const call = await openCall(req, { source, maxRequestsPerMinute }, endpointCall);
      return call instanceof Response ? call : handle(call);
    }),
  );
}
