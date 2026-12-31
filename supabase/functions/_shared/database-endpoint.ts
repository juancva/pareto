import { endpoint, type EndpointCall, type Handler, readObject } from "./endpoint.ts";
import { refuseWithoutSecretKey } from "./refuse-without-secret-key.ts";

const MAX_BODY_BYTES = 2_000;

export interface DatabaseCall extends EndpointCall {
  body: Record<string, unknown>;
}

export function databaseEndpoint(
  source: string,
  handle: (call: DatabaseCall) => Promise<Response>,
): Handler {
  return endpoint(source, async (req, call) => {
    const refusal = refuseWithoutSecretKey(req, call.trackError);
    if (refusal) return refusal;
    const body = await readObject(req, MAX_BODY_BYTES);
    if (body instanceof Response) {
      call.trackError("the database sent a body that cannot be used", { status: body.status });
      return body;
    }
    return handle({ ...call, body });
  });
}
