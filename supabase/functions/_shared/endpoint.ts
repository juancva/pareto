import { readWithBodyCap } from "./body-cap.ts";
import { envelopeError, envelopeUnexpected } from "./envelope.ts";
import { parseObject } from "./parse-object.ts";
import { createServiceClient } from "./supabase-client.ts";
import { type LogContext, type LogError, makeLogError } from "./log-error.ts";

export interface EndpointCall {
  admin: ReturnType<typeof createServiceClient>;
  logError: LogError;
  errorContext: LogContext;
}

export type Handler = (req: Request) => Promise<Response>;

export function endpoint(
  source: string,
  answer: (req: Request, call: EndpointCall) => Promise<Response>,
): Handler {
  const admin = createServiceClient();
  const logError = makeLogError(source);

  return async (req) => {
    if (req.method !== "POST") {
      return envelopeError("method_not_allowed", "Method not allowed", 405);
    }
    const errorContext: LogContext = {};
    try {
      return await answer(req, { admin, logError, errorContext });
    } catch (err) {
      logError(`Unexpected error in ${source}`, {
        ...errorContext,
        error: err instanceof Error ? err.message : String(err),
      });
      return envelopeUnexpected();
    }
  };
}

export async function readObject(
  req: Request,
  maxBytes: number,
): Promise<Record<string, unknown> | Response> {
  const capped = await readWithBodyCap(req, maxBytes);
  if (!capped.ok) return envelopeError("payload_too_large", "Request payload too large", 413);
  return parseObject(capped.raw) ?? envelopeError("invalid_body", "Invalid JSON body", 400);
}
